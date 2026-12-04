-- A Mux lesson day counts as done only after 5 minutes of it have actually
-- been watched, and WEB Admin can see how much of each lesson customers
-- really watch (owner, 2026-12-04: "ở 7 ngày đầu khi người dùng phải xem đủ
-- 5 phút mới tính là hoàn thành, trên admin web theo dõi được người dùng có
-- xem được nhiều không").
--
-- 1. FIVE MINUTES
--    Until now the first second of playback marked a day done
--    (mark_day_watched, called by the app the moment the video started).
--    For a day that plays from Mux the app no longer does that; instead
--    `record_day_video_watch` — which already receives every watched
--    10-second slice — marks the day done itself once the slices add up to
--    `lesson_required_watch_sec(duration)`: 5 minutes, or 90% of a lesson
--    shorter than that. It reuses mark_day_watched, so streak, adherence and
--    the 7/14-day notifications behave exactly as before.
--    It returns what the app needs to show progress and celebrate:
--    {watched_sec, required_sec, done, completed_now}.
--
--    Not affected: days still on YouTube (US/MALAY, days 8+), the YouTube
--    fallback when Mux fails, every build already in customers' hands
--    (they have no Mux player and keep marking on play), and the App Review
--    account, which the app still marks on play — review must never meet a
--    gate (see memory: review account is unrestricted).
--
-- 2. WATCH REPORTS (WEB Admin → "Theo dõi xem bài")
--    Three read-only functions for admin/cskh, aggregated in the database
--    so the page downloads a few rows instead of every customer's slices.
--    Customers only (profiles.account_type = 'normal', not deleted).
--      lesson_watch_overview  one row per lesson day: who could watch it,
--                             who opened it, who reached 5 minutes, how much
--                             of it was seen on average, who got to 50%/90%.
--      lesson_watch_dropoff   for one lesson: share of its viewers who saw
--                             each minute — where people stop.
--      lesson_watch_customers one row per customer: lessons opened /
--                             completed, minutes watched, average share,
--                             last watched — searchable, paged.

create or replace function public.lesson_required_watch_sec(p_duration_sec integer)
returns integer
language sql
immutable
as $$
  select case
    when coalesce(p_duration_sec, 0) <= 0 then 300
    else least(300, ceil(p_duration_sec * 0.9)::integer)
  end;
$$;

-- The return type changes (void → jsonb), which CREATE OR REPLACE cannot do.
drop function if exists public.record_day_video_watch(uuid, uuid, text, integer, integer, integer[], boolean);

create function public.record_day_video_watch(
  p_user_program_id uuid,
  p_program_day_id uuid,
  p_playback_id text,
  p_duration_sec integer,
  p_position_sec integer,
  p_buckets integer[],
  p_new_session boolean default false
)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_product text;
  v_duration integer;
  v_position integer;
  v_new smallint[];
  v_row day_video_watch%rowtype;
  v_same boolean;
  v_merged smallint[];
  v_watched integer;
  v_stored_duration integer;
  v_required integer;
  v_done boolean;
  v_completed_now boolean := false;
begin
  select product_id into v_product
    from user_programs where id = p_user_program_id and user_id = auth.uid();
  if not found then
    raise exception 'not_authorized';
  end if;
  if not exists (select 1 from program_days where id = p_program_day_id and product_id = v_product) then
    raise exception 'day_not_in_program';
  end if;
  if p_playback_id is null or p_playback_id !~ '^[A-Za-z0-9_-]{8,}$' then
    raise exception 'bad_playback_id';
  end if;
  if coalesce(array_length(p_buckets, 1), 0) > 2000 then
    raise exception 'too_many_buckets';
  end if;

  v_duration := greatest(0, least(coalesce(p_duration_sec, 0), 14400));
  v_position := greatest(0, least(coalesce(p_position_sec, 0), v_duration));
  select coalesce(array_agg(distinct b::smallint order by b::smallint), '{}')
    into v_new
    from unnest(coalesce(p_buckets, '{}')) as b
   where b between 0 and v_duration / 10;

  insert into day_video_watch (user_program_id, program_day_id, user_id, playback_id)
  values (p_user_program_id, p_program_day_id, auth.uid(), p_playback_id)
  on conflict (user_program_id, program_day_id) do nothing;

  select * into v_row from day_video_watch
   where user_program_id = p_user_program_id and program_day_id = p_program_day_id
     for update;

  v_same := v_row.playback_id = p_playback_id;
  select coalesce(array_agg(distinct x order by x), '{}')
    into v_merged
    from unnest((case when v_same then v_row.buckets else '{}'::smallint[] end) || v_new) as x;
  v_watched := cardinality(v_merged) * 10;
  if v_duration > 0 then
    v_watched := least(v_watched, v_duration);
  end if;

  update day_video_watch
     set playback_id = p_playback_id,
         duration_sec = case when v_duration > 0 then v_duration else duration_sec end,
         buckets = v_merged,
         watched_sec = v_watched,
         watched_pct = case
           when v_duration > 0 then least(100, round(100.0 * v_watched / v_duration))
           when v_same then watched_pct
           else 0
         end,
         max_position_sec = greatest(case when v_same then max_position_sec else 0 end, v_position),
         last_position_sec = v_position,
         sessions = (case when v_same then sessions else 0 end)
                    + (case when p_new_session or sessions = 0 or not v_same then 1 else 0 end),
         last_watched_at = now()
   where user_program_id = p_user_program_id and program_day_id = p_program_day_id
  returning duration_sec into v_stored_duration;

  v_required := public.lesson_required_watch_sec(v_stored_duration);

  select exists (
    select 1 from user_program_days
     where user_program_id = p_user_program_id and program_day_id = p_program_day_id and status = 'done'
  ) into v_done;

  -- Same calendar rule the app uses for marking (canRecordWatch): today and
  -- earlier only. A lesson opened ahead of its day is tracked, not counted.
  if not v_done and v_watched >= v_required
     and (select pd.day_number from program_days pd where pd.id = p_program_day_id)
         <= (select (now()::date - up.activated_at::date) + 1 from user_programs up where up.id = p_user_program_id)
  then
    begin
      v_completed_now := public.mark_day_watched(p_user_program_id, p_program_day_id);
      v_done := true;
    exception when others then
      -- A day the calendar has not opened yet (day_not_unlocked) still gets
      -- its watch time recorded; it just is not marked done.
      v_completed_now := false;
    end;
  end if;

  return jsonb_build_object(
    'watched_sec', v_watched,
    'required_sec', v_required,
    'done', v_done,
    'completed_now', coalesce(v_completed_now, false)
  );
end;
$$;

revoke execute on function public.record_day_video_watch(uuid, uuid, text, integer, integer, integer[], boolean) from public, anon;
grant execute on function public.record_day_video_watch(uuid, uuid, text, integer, integer, integer[], boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Reports

create or replace function public.lesson_watch_overview(
  p_product_id text default 'neck-plus',
  p_since timestamptz default now() - interval '30 days'
)
returns table (
  day_number integer,
  program_day_id uuid,
  duration_sec integer,
  eligible bigint,
  viewers bigint,
  completed bigint,
  avg_watched_sec integer,
  avg_pct integer,
  reached_50 bigint,
  reached_90 bigint,
  avg_sessions numeric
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
    select p.id from public.profiles p where p.account_type = 'normal' and p.deleted_at is null
  ),
  programs as (
    select up.id, up.activated_at from public.user_programs up
      join customers c on c.id = up.user_id
     where up.product_id = p_product_id
  ),
  days as (
    select pd.id, pd.day_number from public.program_days pd
     where pd.product_id = p_product_id and pd.mux_playback_id_vn is not null
  ),
  w as (
    select w.*, pd.day_number from public.day_video_watch w
      join programs pr on pr.id = w.user_program_id
      join days pd on pd.id = w.program_day_id
     where w.last_watched_at >= p_since
  )
  select d.day_number,
         d.id,
         max(w.duration_sec)::integer,
         -- Customers whose calendar had opened this day inside the window.
         (select count(*) from programs pr
           where (now()::date - pr.activated_at::date) + 1 >= d.day_number
             and pr.activated_at::date + (d.day_number - 1) >= p_since::date),
         count(w.user_program_id),
         count(w.user_program_id) filter (where w.watched_sec >= public.lesson_required_watch_sec(w.duration_sec)),
         coalesce(round(avg(w.watched_sec)), 0)::integer,
         coalesce(round(avg(w.watched_pct)), 0)::integer,
         count(w.user_program_id) filter (where w.watched_pct >= 50),
         count(w.user_program_id) filter (where w.watched_pct >= 90),
         coalesce(round(avg(w.sessions), 1), 0)
    from allowed, days d
    left join w on w.program_day_id = d.id
   group by d.day_number, d.id
   order by d.day_number;
$$;

create or replace function public.lesson_watch_dropoff(
  p_program_day_id uuid,
  p_since timestamptz default now() - interval '30 days'
)
returns table (minute integer, viewers bigint, total bigint)
language sql
stable
security definer
set search_path = public
as $$
  with allowed as (
    select 1 where 'admin' = any (public.current_web_roles()) or 'cskh' = any (public.current_web_roles())
  ),
  w as (
    select w.user_program_id, w.buckets, w.duration_sec from public.day_video_watch w
      join public.profiles p on p.id = w.user_id and p.account_type = 'normal' and p.deleted_at is null
     where w.program_day_id = p_program_day_id and w.last_watched_at >= p_since
  ),
  minutes as (
    select generate_series(0, greatest(0, (select max(duration_sec) from w) / 60)) as minute
  ),
  seen as (
    select distinct w.user_program_id, (b / 6)::integer as minute from w, unnest(w.buckets) as b
  )
  select m.minute,
         (select count(*) from seen s where s.minute = m.minute),
         (select count(*) from w)
    from allowed, minutes m
   order by m.minute;
$$;

create or replace function public.lesson_watch_customers(
  p_product_id text default 'neck-plus',
  p_since timestamptz default now() - interval '30 days',
  p_search text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  user_id uuid,
  full_name text,
  contact text,
  activated_at timestamptz,
  calendar_day integer,
  lessons_available integer,
  lessons_opened integer,
  lessons_completed integer,
  watched_sec integer,
  avg_pct integer,
  last_watched_at timestamptz,
  per_day jsonb,
  total_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with allowed as (
    select 1 where 'admin' = any (public.current_web_roles()) or 'cskh' = any (public.current_web_roles())
  ),
  days as (
    select pd.id, pd.day_number from public.program_days pd
     where pd.product_id = p_product_id and pd.mux_playback_id_vn is not null
  ),
  base as (
    select up.id as user_program_id, up.user_id, up.activated_at,
           p.full_name, coalesce(nullif(p.phone, ''), p.email) as contact,
           (now()::date - up.activated_at::date) + 1 as calendar_day
      from public.user_programs up
      join public.profiles p on p.id = up.user_id and p.account_type = 'normal' and p.deleted_at is null
     where up.product_id = p_product_id
       and (p_search is null or p_search = ''
            or p.full_name ilike '%' || p_search || '%'
            or p.phone ilike '%' || p_search || '%'
            or p.email ilike '%' || p_search || '%')
  ),
  agg as (
    select b.*,
           (select count(*) from days d where d.day_number <= b.calendar_day)::integer as lessons_available,
           count(w.program_day_id)::integer as lessons_opened,
           count(w.program_day_id) filter (where w.watched_sec >= public.lesson_required_watch_sec(w.duration_sec))::integer as lessons_completed,
           coalesce(sum(w.watched_sec), 0)::integer as watched_sec,
           coalesce(round(avg(w.watched_pct)), 0)::integer as avg_pct,
           max(w.last_watched_at) as last_watched_at,
           coalesce(jsonb_object_agg(d.day_number, jsonb_build_object(
             'pct', w.watched_pct, 'sec', w.watched_sec, 'sessions', w.sessions,
             'done', w.watched_sec >= public.lesson_required_watch_sec(w.duration_sec)))
             filter (where w.program_day_id is not null), '{}'::jsonb) as per_day
      from base b
      -- Only Mux lesson days, only inside the window; a customer with no
      -- such row still appears, with zeros.
      left join (public.day_video_watch w join days d on d.id = w.program_day_id)
        on w.user_program_id = b.user_program_id and w.last_watched_at >= p_since
     group by b.user_program_id, b.user_id, b.activated_at, b.full_name, b.contact, b.calendar_day
  )
  select a.user_id, a.full_name, a.contact, a.activated_at, a.calendar_day,
         a.lessons_available, a.lessons_opened, a.lessons_completed, a.watched_sec, a.avg_pct,
         a.last_watched_at, a.per_day, count(*) over ()
    from allowed, agg a
   order by a.last_watched_at desc nulls last, a.activated_at desc
   limit greatest(1, least(coalesce(p_limit, 50), 200)) offset greatest(0, coalesce(p_offset, 0));
$$;

revoke all on function public.lesson_watch_overview(text, timestamptz) from public, anon;
revoke all on function public.lesson_watch_dropoff(uuid, timestamptz) from public, anon;
revoke all on function public.lesson_watch_customers(text, timestamptz, text, integer, integer) from public, anon;
grant execute on function public.lesson_watch_overview(text, timestamptz) to authenticated;
grant execute on function public.lesson_watch_dropoff(uuid, timestamptz) to authenticated;
grant execute on function public.lesson_watch_customers(text, timestamptz, text, integer, integer) to authenticated;
