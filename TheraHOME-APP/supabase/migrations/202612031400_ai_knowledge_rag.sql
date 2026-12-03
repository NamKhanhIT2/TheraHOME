-- The AI assistant's knowledge base (RAG), 2026-12-03.
--
-- Until now everything the assistant knew lived in one long system prompt
-- (`ai_prompts`). The how-to detail moves into `ai_knowledge`: one row per
-- topic, searched per question by `chat-ai-reply` through the tool
-- `search_knowledge`. The system prompt keeps only how to answer, the safety
-- rules and the app's map.
--
-- Search is keyword-based (owner's choice over vector embeddings, so no new
-- AI provider): text is lower-cased and stripped of Vietnamese accents, then
-- matched two ways, full text (any word, ranked) and trigram similarity
-- (typos, partial words). Claude writes the search words itself, so a
-- customer's "may ko len" still finds "Nếu máy không bật được".
--
-- Rows are `draft` until a staff member publishes them. Only `published`
-- rows are ever searched. Drafts come from staff, or from the weekly
-- `learn-from-support` job that turns answered support chats into
-- suggested entries.

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- unaccent() is STABLE because its dictionary could change; pinning the
-- dictionary makes this wrapper safe to use in an index.
create or replace function public.ai_norm(p text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(translate(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p, '')), 'đĐ', 'dd'));
$$;

create table if not exists public.ai_knowledge (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  body text not null check (length(trim(body)) > 0),
  -- Where the entry came from: 'prompt' (split from the old system prompt),
  -- 'faq', 'article', 'product', 'support' (learned from support chats) or
  -- 'manual' (typed in the console).
  source text not null default 'manual',
  source_ref text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  search_norm text not null default '',
  search_tsv tsvector,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  -- For the reviewer only (never sent to the assistant): why a learned
  -- draft was suggested, e.g. what the support team said.
  review_note text
);

create or replace function public.ai_knowledge_index()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.search_norm := public.ai_norm(new.title || ' ' || new.body);
  new.search_tsv := setweight(to_tsvector('simple', public.ai_norm(new.title)), 'A')
                 || setweight(to_tsvector('simple', public.ai_norm(new.body)), 'B');
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists ai_knowledge_index on public.ai_knowledge;
create trigger ai_knowledge_index
  before insert or update of title, body on public.ai_knowledge
  for each row execute function public.ai_knowledge_index();

create index if not exists ai_knowledge_tsv_idx on public.ai_knowledge using gin (search_tsv);
create index if not exists ai_knowledge_trgm_idx on public.ai_knowledge using gin (search_norm extensions.gin_trgm_ops);
create index if not exists ai_knowledge_status_idx on public.ai_knowledge (status);
create unique index if not exists ai_knowledge_source_ref_idx on public.ai_knowledge (source, source_ref) where source_ref is not null;

alter table public.ai_knowledge enable row level security;

drop policy if exists "staff manage ai knowledge" on public.ai_knowledge;
create policy "staff manage ai knowledge" on public.ai_knowledge
  for all to authenticated
  using ('admin' = any (public.current_web_roles()) or 'cskh' = any (public.current_web_roles()))
  with check ('admin' = any (public.current_web_roles()) or 'cskh' = any (public.current_web_roles()));

-- Questions the assistant could not answer from the knowledge base. The
-- model reports them itself (tool `report_gap`) so staff see what to add.
create table if not exists public.ai_knowledge_gaps (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  thread_id uuid references public.chat_threads(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id) on delete set null
);
create index if not exists ai_knowledge_gaps_open_idx on public.ai_knowledge_gaps (created_at desc) where resolved_at is null;

alter table public.ai_knowledge_gaps enable row level security;
drop policy if exists "staff manage ai knowledge gaps" on public.ai_knowledge_gaps;
create policy "staff manage ai knowledge gaps" on public.ai_knowledge_gaps
  for all to authenticated
  using ('admin' = any (public.current_web_roles()) or 'cskh' = any (public.current_web_roles()))
  with check ('admin' = any (public.current_web_roles()) or 'cskh' = any (public.current_web_roles()));

-- Which entries an answer was built from, for checking a reply after the
-- fact. Kept 90 days.
create table if not exists public.ai_reply_sources (
  id bigint generated always as identity primary key,
  thread_id uuid references public.chat_threads(id) on delete cascade,
  query text not null,
  knowledge_ids uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists ai_reply_sources_created_idx on public.ai_reply_sources (created_at desc);

alter table public.ai_reply_sources enable row level security;
drop policy if exists "staff read ai reply sources" on public.ai_reply_sources;
create policy "staff read ai reply sources" on public.ai_reply_sources
  for select to authenticated
  using ('admin' = any (public.current_web_roles()) or 'cskh' = any (public.current_web_roles()));

-- Where the weekly learning job got to, so each support chat is read once.
create table if not exists public.ai_learning_cursor (
  id boolean primary key default true check (id),
  last_message_at timestamptz not null default (now() - interval '30 days'),
  last_run_at timestamptz
);
insert into public.ai_learning_cursor (id) values (true) on conflict (id) do nothing;
alter table public.ai_learning_cursor enable row level security;

-- The search the assistant's tool runs. Service role only: customers never
-- query the knowledge base directly, the Edge Function does it for them.
create or replace function public.search_ai_knowledge(p_query text, p_limit integer default 5)
returns table (id uuid, title text, body text, score real)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select public.ai_norm(p_query) as nq
  ), words as (
    select string_agg(w || ':*', ' | ') as expr
      from q, regexp_split_to_table(q.nq, '[^a-z0-9]+') w
     where length(w) > 1
  ), tsq as (
    select case when words.expr is null then null else to_tsquery('simple', words.expr) end as query from words
  )
  select k.id, k.title, k.body,
         (coalesce(ts_rank(k.search_tsv, tsq.query), 0) + extensions.word_similarity(q.nq, k.search_norm))::real as score
    from public.ai_knowledge k, q, tsq
   where k.status = 'published'
     and ((tsq.query is not null and k.search_tsv @@ tsq.query) or extensions.word_similarity(q.nq, k.search_norm) > 0.3)
   order by score desc
   limit greatest(1, least(coalesce(p_limit, 5), 10));
$$;

revoke all on function public.search_ai_knowledge(text, integer) from public, anon, authenticated;
grant execute on function public.search_ai_knowledge(text, integer) to service_role;

-- Seed from what already exists. The prompt's how-to sections are inserted
-- separately (published), from supabase/ai/knowledge_seed.sql.
insert into public.ai_knowledge (title, body, source, source_ref, status)
select f.question_vi, f.answer_vi, 'faq', f.id::text, 'published'
  from public.faq_items f
 where f.active and coalesce(trim(f.question_vi), '') <> '' and coalesce(trim(f.answer_vi), '') <> ''
on conflict do nothing;

insert into public.ai_knowledge (title, body, source, source_ref, status)
select a.title, a.body, 'article', a.id::text, 'published'
  from public.articles a
 where coalesce(trim(a.title), '') <> '' and coalesce(trim(a.body), '') <> ''
on conflict do nothing;

insert into public.ai_knowledge (title, body, source, source_ref, status)
select 'Sản phẩm: ' || s.name,
       concat_ws(E'\n', s.description, case when s.price_text is not null then 'Giá: ' || s.price_text end,
                 case when coalesce(s.discount_percent, 0) > 0 then 'Ưu đãi trong app: giảm ' || s.discount_percent || '%' end,
                 'Đặt ở tab Sản phẩm → "Mua ngay", trả tiền khi nhận hàng.'),
       'product', s.id, 'published'
  from public.store_items s
 where coalesce(s.market, 'VN') = 'VN' and coalesce(trim(s.name), '') <> ''
on conflict do nothing;

-- The weekly learning run: Monday 03:00 Vietnam time (Sunday 20:00 UTC),
-- before the team's week starts, so fresh drafts are waiting in Admin → AI.
select cron.unschedule(jobid) from cron.job where jobname = 'learn-from-support-weekly';
select cron.schedule(
  'learn-from-support-weekly',
  '0 20 * * 0',
  $cron$
  select net.http_post(
    url := 'https://nyjvtvmllwbyfokldgtj.supabase.co/functions/v1/learn-from-support',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-learn-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'voided_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  );
  $cron$
);
