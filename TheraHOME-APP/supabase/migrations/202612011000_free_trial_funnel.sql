-- A free way in for people who downloaded the app but never bought a device.
--
-- On 2026-11-30, 225 of 745 customer accounts had never activated anything:
-- they could sign in, but the roadmap was locked and nothing on the Roadmap
-- tab gave them a reason to stay. The owner asked for a "đầu phễu miễn phí"
-- (a free top of the funnel): something genuinely useful at no cost, so the
-- device is the obvious next step rather than the only thing on offer.
--
-- What that is:
--   * a 2-minute neck self-check, giving a 0–100 "neck tension" score;
--   * a 7-day challenge of specialist-led camera exercises. The reference
--     clips were already readable by every signed-in account; what was
--     missing was a way to reach them without an activated program;
--   * a re-check on day 7, before vs after, and then the device offer;
--   * 10 free AI chat messages a day instead of 2.
--
-- `trial_progress` holds one row per person. `app_events` is the funnel
-- log: insert-only for the app, readable only by WEB staff.

create table if not exists public.trial_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  product_id text not null default 'neck-plus',
  started_at timestamptz not null default now(),
  baseline_score smallint check (baseline_score between 0 and 100),
  baseline_answers jsonb,
  final_score smallint check (final_score between 0 and 100),
  final_answers jsonb,
  -- {"1": {"at": "<iso>", "score": 82}, ...}, keyed by challenge day 1–7.
  day_log jsonb not null default '{}'::jsonb,
  completed_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.trial_progress enable row level security;

drop policy if exists "own trial progress read" on public.trial_progress;
create policy "own trial progress read" on public.trial_progress
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or 'admin' = any (public.current_web_roles())
    or 'cskh' = any (public.current_web_roles())
  );

drop policy if exists "own trial progress insert" on public.trial_progress;
create policy "own trial progress insert" on public.trial_progress
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "own trial progress update" on public.trial_progress;
create policy "own trial progress update" on public.trial_progress
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table if not exists public.app_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (name ~ '^[a-z][a-z0-9_]{1,39}$'),
  props jsonb not null default '{}'::jsonb check (pg_column_size(props) < 2048),
  created_at timestamptz not null default now()
);

create index if not exists app_events_name_created_idx on public.app_events (name, created_at desc);
create index if not exists app_events_user_idx on public.app_events (user_id);

alter table public.app_events enable row level security;

drop policy if exists "insert own app events" on public.app_events;
create policy "insert own app events" on public.app_events
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "web staff read app events" on public.app_events;
create policy "web staff read app events" on public.app_events
  for select to authenticated
  using (
    'admin' = any (public.current_web_roles())
    or 'cskh' = any (public.current_web_roles())
  );

-- The free tier's AI allowance: 2 → 10 messages a day. Owner, 2026-11-30.
-- This is the floor for EVERY account without a plan, device owners
-- included. Someone who bought the device must never get less than someone
-- trying the app for free. Review and staff accounts are unlimited
-- elsewhere and are not affected.
create or replace function public.baseline_limits()
returns table (ai_chat_per_day integer, call_minutes_per_month integer, form_review_mb_per_month integer)
language sql immutable
set search_path = public
as $$ select 10, 0, 0 $$;

revoke execute on function public.baseline_limits() from public, anon;

-- The funnel, for the WEB console. Counts are per PERSON, not per event.
-- Only customer accounts are counted; staff, review and testers are left out.
create or replace function public.trial_funnel_overview(p_since timestamptz default now() - interval '30 days')
returns table (
  step text,
  people bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with allowed as (
    select 1 where 'admin' = any (public.current_web_roles()) or 'cskh' = any (public.current_web_roles())
  ),
  customers as (
    select p.id from public.profiles p
     where p.account_type = 'normal' and p.deleted_at is null
  ),
  ev as (
    select e.user_id, e.name, e.props from public.app_events e
      join customers c on c.id = e.user_id
     where e.created_at >= p_since
  ),
  tp as (
    select t.* from public.trial_progress t
      join customers c on c.id = t.user_id
     where t.started_at >= p_since
  )
  select step, people from allowed, lateral (values
    (1, 'signed_up_not_activated', (select count(*) from customers c
        where not exists (select 1 from public.user_programs up where up.user_id = c.id)
          and exists (select 1 from public.profiles p where p.id = c.id and p.created_at >= p_since))),
    (2, 'trial_tapped', (select count(distinct user_id) from ev where name = 'trial_tapped')),
    (3, 'neck_check_done', (select count(*) from tp where baseline_score is not null)),
    (4, 'trial_day_1', (select count(*) from tp where day_log ? '1')),
    (5, 'trial_day_3', (select count(*) from tp where day_log ? '3')),
    (6, 'trial_day_7', (select count(*) from tp where day_log ? '7')),
    (7, 'final_check_done', (select count(*) from tp where final_score is not null)),
    (8, 'buy_tapped', (select count(distinct user_id) from ev where name = 'buy_tapped')),
    (9, 'order_placed', (select count(distinct user_id) from ev where name = 'order_placed')),
    (10, 'activated_after_trial', (select count(*) from tp
        where exists (select 1 from public.user_programs up where up.user_id = tp.user_id and up.activated_at > tp.started_at)))
  ) as v(ord, step, people)
  order by ord
$$;

revoke all on function public.trial_funnel_overview(timestamptz) from public, anon;
grant execute on function public.trial_funnel_overview(timestamptz) to authenticated;
