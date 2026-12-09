-- Web app on Cloudflare (TheraHOME-FALLBACK): a change log it pulls from, and
-- one function it writes through. (2026-12-09, owner approved: "làm đi")
--
-- The web app signs people in on Cloudflare and reads everything from D1, so
-- it never calls Supabase while a customer is using it. Two background jobs
-- connect the two, both from the Cloudflare cron worker with the service-role
-- key, at most once every 15 minutes each:
--
--   PULL  web_keo(after_id)      -> rows that changed since the last pull
--   PUSH  web_ghi_ho(commands)   -> what customers did on the web, replayed
--                                   through the app's OWN functions as them
--
-- Why a change log and not "select everything again": egress on the free plan
-- is burned by request count and by bytes. Re-reading profiles alone every 15
-- minutes would be ~1,3 GB a month. With the log, an idle quarter-hour costs
-- one request with an empty answer.
--
-- Nothing here changes how the app behaves:
--   * the triggers are AFTER triggers that swallow every error of their own,
--     so a fault in the mirror can never fail an app write;
--   * no existing function or policy is altered;
--   * every new object is reachable by service_role only.

-- 1. Which tables are mirrored, and how ---------------------------------------
--
-- cot_chu   the owning user's column (who may see the row on the web)
-- cot_nhom  a secondary key the web queries by (program, post, product...)
-- cot_khoa  primary key columns, joined with '|'
-- cot_bo    columns that never leave Supabase (staff notes, store receipts,
--           meeting links, push copy) — dropped before the row is logged
create table if not exists public.web_cau_hinh_bang (
  bang     text primary key,
  cot_chu  text,
  cot_nhom text,
  cot_khoa text[] not null default '{id}',
  cot_bo   text[] not null default '{}'
);
alter table public.web_cau_hinh_bang enable row level security;

insert into public.web_cau_hinh_bang (bang, cot_chu, cot_nhom, cot_khoa, cot_bo) values
  -- content
  ('products',                  null,         null,              '{id}', '{}'),
  ('program_phases',            null,         'product_id',      '{id}', '{}'),
  ('program_days',              null,         'product_id',      '{id}', '{}'),
  ('phase_promos',              null,         'phase_id',        '{id}', '{updated_by}'),
  ('quiz_questions',            null,         'phase_id',        '{id}', '{}'),
  ('store_categories',          null,         'market',          '{id}', '{}'),
  ('store_items',               null,         'market',          '{id}', '{}'),
  ('store_campaigns',           null,         'market',          '{id}', '{}'),
  ('subscription_plans',        null,         null,              '{id}', '{}'),
  ('app_config',                null,         null,              '{key}', '{}'),
  ('challenges',                null,         null,              '{id}', '{created_by}'),
  ('onboarding_question_texts', null,         'language',        '{question_key,language}', '{}'),
  ('specialists',               'user_id',    null,              '{user_id}', '{meet_url}'),
  -- one customer's own data
  ('profiles',                  'id',         null,              '{id}', '{notes,intake_answers,created_by,last_login_at}'),
  ('user_programs',             'user_id',    'product_id',      '{id}', '{}'),
  ('user_program_days',         null,         'user_program_id', '{id}', '{}'),
  ('pain_logs',                 'user_id',    'user_program_id', '{id}', '{}'),
  ('water_logs',                'user_id',    'log_date',        '{id}', '{}'),
  ('phase_purchases',           'user_id',    'phase_id',        '{id}', '{apple_transaction_id,apple_original_transaction_id,google_purchase_token,google_order_id}'),
  ('user_subscriptions',        'user_id',    null,              '{id}', '{store_subscription_id}'),
  ('user_quiz_attempts',        'user_id',    'phase_id',        '{id}', '{}'),
  ('trial_progress',            'user_id',    null,              '{user_id}', '{}'),
  ('day_video_watch',           'user_id',    'user_program_id', '{user_program_id,program_day_id}', '{}'),
  ('notifications',             'user_id',    null,              '{id}', '{push_title,push_body}'),
  ('appointments',              'user_id',    null,              '{id}', '{staff_note,staff_reminded_at}'),
  ('daily_check_ins',           'user_id',    null,              '{id}', '{}'),
  ('challenge_participants',    'user_id',    'challenge_id',    '{id}', '{}'),
  -- community
  ('community_posts',           'author_id',  null,              '{id}', '{}'),
  ('post_comments',             'author_id',  'post_id',         '{id}', '{}'),
  ('post_likes',                'user_id',    'post_id',         '{id}', '{}'),
  ('comment_likes',             'user_id',    'comment_id',      '{id}', '{}'),
  ('post_saves',                'user_id',    'post_id',         '{id}', '{}'),
  ('hidden_community_posts',    'user_id',    'post_id',         '{user_id,post_id}', '{}'),
  ('hidden_community_comments', 'user_id',    'comment_id',      '{user_id,comment_id}', '{}'),
  ('blocked_community_users',   'blocker_id', 'blocked_id',      '{blocker_id,blocked_id}', '{}')
on conflict (bang) do update set
  cot_chu = excluded.cot_chu, cot_nhom = excluded.cot_nhom,
  cot_khoa = excluded.cot_khoa, cot_bo = excluded.cot_bo;

-- 2. The change log -------------------------------------------------------------
create table if not exists public.web_thay_doi (
  id       bigint generated always as identity primary key,
  bang     text not null,
  op       text not null,            -- 'U' upsert, 'D' delete
  khoa     text not null,
  chu      text,
  nhom     text,
  du_lieu  jsonb,                    -- null for 'D'
  luc      timestamptz not null default now()
);
create index if not exists web_thay_doi_luc on public.web_thay_doi (luc);
alter table public.web_thay_doi enable row level security;
-- No policies: only service_role and SECURITY DEFINER functions see it.

create or replace function public.web_khoa_cua(p_dong jsonb, p_cot text[])
returns text language sql immutable as $$
  select string_agg(p_dong ->> c, '|' order by o) from unnest(p_cot) with ordinality u(c, o)
$$;

create or replace function public.web_ghi_thay_doi()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  c   public.web_cau_hinh_bang%rowtype;
  moi jsonb;
  cu  jsonb;
  d   jsonb;
begin
  begin
    select * into c from public.web_cau_hinh_bang where bang = TG_TABLE_NAME;
    if not found then return null; end if;
    if TG_OP <> 'DELETE' then moi := to_jsonb(NEW) - c.cot_bo; end if;
    if TG_OP <> 'INSERT' then cu  := to_jsonb(OLD) - c.cot_bo; end if;
    -- Only columns that leave Supabase count: a login stamp on profiles is
    -- not a change the web needs to hear about.
    if TG_OP = 'UPDATE' and moi = cu then return null; end if;

    if TG_OP = 'UPDATE' and public.web_khoa_cua(cu, c.cot_khoa) is distinct from public.web_khoa_cua(moi, c.cot_khoa) then
      insert into public.web_thay_doi (bang, op, khoa, chu, nhom)
      values (TG_TABLE_NAME, 'D', public.web_khoa_cua(cu, c.cot_khoa), cu ->> c.cot_chu, cu ->> c.cot_nhom);
    end if;

    d := coalesce(moi, cu);
    insert into public.web_thay_doi (bang, op, khoa, chu, nhom, du_lieu)
    values (TG_TABLE_NAME, case when TG_OP = 'DELETE' then 'D' else 'U' end,
            public.web_khoa_cua(d, c.cot_khoa), d ->> c.cot_chu, d ->> c.cot_nhom, moi);
  exception when others then
    -- The mirror is never worth failing the app's own write for. A missed
    -- row is caught by the next web_nap_lai of that table.
    null;
  end;
  return null;
end $$;

do $$
declare b text;
begin
  for b in select bang from public.web_cau_hinh_bang loop
    execute format('drop trigger if exists web_mirror on public.%I', b);
    execute format(
      'create trigger web_mirror after insert or update or delete on public.%I
         for each row execute function public.web_ghi_thay_doi()', b);
  end loop;
end $$;

-- 3. Pull ---------------------------------------------------------------------

-- Puts every current row of one table into the log, for the first load or to
-- repair a mirror that missed something. Returns how many rows were queued.
create or replace function public.web_nap_lai(p_bang text)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare
  c public.web_cau_hinh_bang%rowtype;
  n integer;
begin
  select * into c from public.web_cau_hinh_bang where bang = p_bang;
  if not found then raise exception 'unknown_table %', p_bang; end if;
  execute format(
    $q$insert into public.web_thay_doi (bang, op, khoa, chu, nhom, du_lieu)
       select %L, 'U', public.web_khoa_cua(d, %L::text[]), d ->> %L, d ->> %L, d
         from (select to_jsonb(t) - %L::text[] as d from public.%I t) s$q$,
    p_bang, c.cot_khoa, c.cot_chu, c.cot_nhom, c.cot_bo, p_bang);
  get diagnostics n = row_count;
  return n;
end $$;

-- Changes after `p_tu`, newest version of each row only. `den` is the id to
-- pass next time; `con` says whether more are waiting. Rows older than three
-- days are pruned here, so the log needs no cron job of its own.
create or replace function public.web_keo(p_tu bigint, p_gioi_han integer default 500)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  ket jsonb;
begin
  delete from public.web_thay_doi where luc < now() - interval '3 days';
  with lo as (
    select * from public.web_thay_doi
     where id > p_tu
     order by id
     limit greatest(1, least(coalesce(p_gioi_han, 500), 2000))
  ), moi_nhat as (
    select distinct on (bang, khoa) bang, op, khoa, chu, nhom, du_lieu
      from lo order by bang, khoa, id desc
  )
  select jsonb_build_object(
    'den', coalesce((select max(id) from lo), p_tu),
    'con', exists (select 1 from public.web_thay_doi where id > coalesce((select max(id) from lo), p_tu)),
    'hang', coalesce((select jsonb_agg(jsonb_build_object(
                'b', bang, 'o', op, 'k', khoa, 'c', chu, 'n', nhom, 'd', du_lieu)) from moi_nhat), '[]'::jsonb)
  ) into ket;
  return ket;
end $$;

-- 4. Push: write on a customer's behalf ----------------------------------------
--
-- Each command runs with the customer's id in the JWT claims, so auth.uid()
-- inside the app's own functions and triggers is that customer — the day
-- unlock rules, streak, adherence, moderation, rate limit and notifications
-- all apply exactly as they do in the app. Each command is its own
-- subtransaction: one failure is reported and does not undo the others.
--
-- Input:  [{ "ma": <web outbox id>, "user_id": uuid, "loai": text, "du_lieu": {...} }]
-- Output: [{ "ma": ..., "ok": true, "id": ... } | { "ma": ..., "ok": false, "loi": text }]
create or replace function public.web_ghi_ho(p_lenh jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  l    jsonb;
  d    jsonb;
  uid  uuid;
  ra   jsonb := '[]'::jsonb;
  moi  uuid;
  p    public.profiles%rowtype;
begin
  for l in select * from jsonb_array_elements(coalesce(p_lenh, '[]'::jsonb)) loop
    begin
      uid := (l ->> 'user_id')::uuid;
      d   := coalesce(l -> 'du_lieu', '{}'::jsonb);
      moi := null;

      select * into p from public.profiles where id = uid;
      if not found or p.deleted_at is not null then raise exception 'account_gone'; end if;
      if coalesce(p.account_type, '') <> 'review'
         and (coalesce(p.locked, false) or (p.expires_at is not null and p.expires_at < now())) then
        raise exception 'account_locked';
      end if;

      perform set_config('request.jwt.claims', jsonb_build_object('sub', uid, 'role', 'authenticated')::text, true);
      perform set_config('request.jwt.claim.sub', uid::text, true);
      perform set_config('request.jwt.claim.role', 'authenticated', true);

      case l ->> 'loai'
        when 'nuoc' then
          insert into public.water_logs (user_id, log_date, cups_logged)
          values (uid, (d ->> 'ngay')::date, greatest(0, least(8, (d ->> 'coc')::int)))
          on conflict (user_id, log_date) do update set cups_logged = excluded.cups_logged;

        when 'diem_dau' then
          if not exists (select 1 from public.user_programs where id = (d ->> 'user_program_id')::uuid and user_id = uid) then
            raise exception 'not_authorized';
          end if;
          -- pain_logs has no unique key; the app de-duplicates by looking
          -- first, so do the same here.
          if not exists (select 1 from public.pain_logs
                          where user_program_id = (d ->> 'user_program_id')::uuid
                            and program_day_id = (d ->> 'program_day_id')::uuid) then
            insert into public.pain_logs (id, user_id, user_program_id, program_day_id, score)
            values (coalesce((d ->> 'id')::uuid, gen_random_uuid()), uid, (d ->> 'user_program_id')::uuid,
                    (d ->> 'program_day_id')::uuid, greatest(0, least(10, (d ->> 'diem')::int)));
          end if;

        when 'xong_ngay' then
          perform public.mark_day_watched((d ->> 'user_program_id')::uuid, (d ->> 'program_day_id')::uuid);

        when 'xem_video' then
          perform public.record_day_video_watch(
            (d ->> 'user_program_id')::uuid, (d ->> 'program_day_id')::uuid, d ->> 'playback_id',
            (d ->> 'thoi_luong')::int, (d ->> 'vi_tri')::int,
            array(select jsonb_array_elements_text(coalesce(d -> 'buckets', '[]'::jsonb))::int),
            coalesce((d ->> 'phien_moi')::boolean, false));

        when 'ho_so' then
          -- Only what the app's own profile screens may change. Privileged
          -- columns are not reachable from here at all.
          update public.profiles set
            full_name            = case when d ? 'full_name' then nullif(btrim(d ->> 'full_name'), '') else full_name end,
            phone                = case when d ? 'phone' then nullif(btrim(d ->> 'phone'), '') else phone end,
            treatment_area       = case when d ? 'treatment_area' then d ->> 'treatment_area' else treatment_area end,
            goal                 = case when d ? 'goal' then d ->> 'goal' else goal end,
            language             = case when d ? 'language' then d ->> 'language' else language end,
            language_explicit    = case when d ? 'language' then true else language_explicit end,
            data_sharing_enabled = case when d ? 'data_sharing_enabled' then (d ->> 'data_sharing_enabled')::boolean else data_sharing_enabled end,
            notify_comments      = case when d ? 'notify_comments' then (d ->> 'notify_comments')::boolean else notify_comments end,
            notify_replies       = case when d ? 'notify_replies' then (d ->> 'notify_replies')::boolean else notify_replies end,
            notify_reactions     = case when d ? 'notify_reactions' then (d ->> 'notify_reactions')::boolean else notify_reactions end,
            notify_community     = case when d ? 'notify_community' then (d ->> 'notify_community')::boolean else notify_community end,
            updated_at           = now()
          where id = uid;

        when 'cam_xuc_bai' then
          if nullif(d ->> 'cam_xuc', '') is null then
            delete from public.post_likes where post_id = (d ->> 'post_id')::uuid and user_id = uid;
          else
            insert into public.post_likes (post_id, user_id, reaction)
            values ((d ->> 'post_id')::uuid, uid, d ->> 'cam_xuc')
            on conflict (post_id, user_id) do update set reaction = excluded.reaction;
          end if;

        when 'cam_xuc_binh_luan' then
          if nullif(d ->> 'cam_xuc', '') is null then
            delete from public.comment_likes where comment_id = (d ->> 'comment_id')::uuid and user_id = uid;
          else
            insert into public.comment_likes (comment_id, user_id, reaction)
            values ((d ->> 'comment_id')::uuid, uid, d ->> 'cam_xuc')
            on conflict (comment_id, user_id) do update set reaction = excluded.reaction;
          end if;

        when 'luu_bai' then
          if coalesce((d ->> 'luu')::boolean, true) then
            insert into public.post_saves (post_id, user_id) values ((d ->> 'post_id')::uuid, uid)
            on conflict (post_id, user_id) do nothing;
          else
            delete from public.post_saves where post_id = (d ->> 'post_id')::uuid and user_id = uid;
          end if;

        when 'binh_luan' then
          moi := public.create_community_comment((d ->> 'post_id')::uuid, d ->> 'noi_dung',
                                                 nullif(d ->> 'parent_id', '')::uuid, null);

        when 'sua_binh_luan' then
          update public.post_comments set text = d ->> 'noi_dung'
           where id = (d ->> 'comment_id')::uuid and author_id = uid;

        when 'xoa_binh_luan' then
          delete from public.post_comments where id = (d ->> 'comment_id')::uuid and author_id = uid;

        when 'dang_bai' then
          -- BEFORE INSERT triggers fill the author snapshot and set the
          -- moderation status (pending for customers), exactly as in the app.
          insert into public.community_posts (id, author_id, text, tag, post_type, day_milestone, phase_milestone, progress_snapshot)
          values (coalesce((d ->> 'id')::uuid, gen_random_uuid()), uid, d ->> 'noi_dung', 'story',
                  coalesce(d ->> 'loai_bai', 'text'), nullif(d ->> 'day_milestone', '')::int,
                  nullif(d ->> 'phase_milestone', ''), d -> 'progress_snapshot')
          returning id into moi;

        when 'sua_bai' then
          update public.community_posts set text = d ->> 'noi_dung'
           where id = (d ->> 'post_id')::uuid and author_id = uid;

        when 'xoa_bai' then
          delete from public.community_posts where id = (d ->> 'post_id')::uuid and author_id = uid;

        when 'an_bai' then
          insert into public.hidden_community_posts (user_id, post_id) values (uid, (d ->> 'post_id')::uuid)
          on conflict do nothing;

        when 'an_binh_luan' then
          insert into public.hidden_community_comments (user_id, comment_id) values (uid, (d ->> 'comment_id')::uuid)
          on conflict do nothing;

        when 'chan' then
          insert into public.blocked_community_users (blocker_id, blocked_id) values (uid, (d ->> 'blocked_id')::uuid)
          on conflict do nothing;

        when 'bao_cao' then
          insert into public.content_reports (content_type, content_id, reason, reporter_id)
          values (d ->> 'loai_noi_dung', (d ->> 'content_id')::uuid, d ->> 'ly_do', uid)
          on conflict do nothing;

        when 'doc_thong_bao' then
          update public.notifications set read = true
           where user_id = uid and read = false
             and (coalesce((d ->> 'tat_ca')::boolean, false)
                  or id in (select (x)::uuid from jsonb_array_elements_text(coalesce(d -> 'ids', '[]'::jsonb)) x));

        when 'check_in' then
          perform public.submit_daily_check_in(d ->> 'tam_trang', coalesce((d ->> 'chia_se')::boolean, false));

        when 'tham_gia_thu_thach' then
          insert into public.challenge_participants (challenge_id, user_id) values ((d ->> 'challenge_id')::uuid, uid)
          on conflict (challenge_id, user_id) do nothing;

        else
          raise exception 'unsupported_command %', l ->> 'loai';
      end case;

      ra := ra || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('ma', l -> 'ma', 'ok', true, 'id', moi)));
    exception when others then
      ra := ra || jsonb_build_array(jsonb_build_object('ma', l -> 'ma', 'ok', false, 'loi', sqlerrm));
    end;
  end loop;
  return ra;
end $$;

-- 5. Only the service role reaches any of this ---------------------------------
revoke all on table public.web_cau_hinh_bang, public.web_thay_doi from public, anon, authenticated;
revoke all on function public.web_ghi_thay_doi() from public, anon, authenticated;
revoke all on function public.web_khoa_cua(jsonb, text[]) from public, anon, authenticated;
revoke all on function public.web_nap_lai(text) from public, anon, authenticated;
revoke all on function public.web_keo(bigint, integer) from public, anon, authenticated;
revoke all on function public.web_ghi_ho(jsonb) from public, anon, authenticated;
grant execute on function public.web_nap_lai(text) to service_role;
grant execute on function public.web_keo(bigint, integer) to service_role;
grant execute on function public.web_ghi_ho(jsonb) to service_role;
