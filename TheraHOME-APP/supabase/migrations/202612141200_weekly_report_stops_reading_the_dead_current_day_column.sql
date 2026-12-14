-- user_programs.current_day has not been written since the roadmap moved to
-- calendar unlocking: both clients derive the day from activated_at and say
-- so in comments (TheraHOME-WEB/src/lib/db.ts:1534, "current_day is DEAD").
-- The weekly report never got the message and still read the column, so it
-- told 647 of 651 active customers "bạn đang ở ngày 1" every week — next to
-- a sentence counting the sessions they had just done. One report sent this
-- morning read "đã tập 3 buổi, chuỗi 3 ngày, bạn đang ở ngày 1".
--
-- Derived with the same expression the unlock gate uses
-- (now()::date - activated_at::date + 1) rather than the clients'
-- device-local one: those differ by at most a day for someone who activated
-- around midnight, and this way the report can never name a day the server
-- has not actually unlocked.
--
-- The column itself is left in place. Dropping it is a separate decision —
-- it is still selected (and ignored) by the app's programs query.
create or replace function public.weekly_progress_for(p_user uuid)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with bounds as (
    select (date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') - interval '7 days') as week_start,
           (date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') - interval '14 days') as prev_start
  ), prog as (
    select up.id, up.streak, up.adherence_pct, up.product_id, up.activated_at
      from public.user_programs up
     where up.user_id = p_user
     order by up.activated_at desc nulls last
     limit 1
  )
  select jsonb_build_object(
    'days_done', (
      select count(*) from public.user_program_days d, bounds b
       where d.user_program_id = (select id from prog)
         and d.status = 'done'
         and (d.completed_at at time zone 'Asia/Ho_Chi_Minh') >= b.week_start
    ),
    'streak', coalesce((select streak from prog), 0),
    'adherence_pct', coalesce((select adherence_pct from prog), 0),
    'current_day', coalesce((
      select least(
               greatest((now()::date - p.activated_at::date) + 1, 1),
               coalesce(pr.total_days, 14)
             )
        from prog p
        left join public.products pr on pr.id = p.product_id
       where p.activated_at is not null
    ), 0),
    'pain_avg', (
      select round(avg(score), 1) from public.pain_logs l, bounds b
       where l.user_id = p_user and (l.logged_at at time zone 'Asia/Ho_Chi_Minh') >= b.week_start
    ),
    'pain_avg_prev', (
      select round(avg(score), 1) from public.pain_logs l, bounds b
       where l.user_id = p_user
         and (l.logged_at at time zone 'Asia/Ho_Chi_Minh') >= b.prev_start
         and (l.logged_at at time zone 'Asia/Ho_Chi_Minh') < b.week_start
    )
  )
$function$;
