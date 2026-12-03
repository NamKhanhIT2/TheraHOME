-- Claude-written copy, 2026-12-03: the weekly report and the neck check
-- commentary. The chat and the win-back pushes need no schema change.

-- 1. Neck check commentary, written once per set of answers.
--
-- `*_insight_for` is the answers the text was written for. The function
-- `neck-check-insight` compares it with the answers currently saved and only
-- calls the model when they differ, so opening the result screen twice costs
-- one call, and redoing the check with new answers gets fresh text. The
-- customer's own update policy also covers these columns; editing your own
-- commentary changes nothing anyone else sees.
alter table public.trial_progress
  add column if not exists baseline_insight text,
  add column if not exists baseline_insight_for jsonb,
  add column if not exists final_insight text,
  add column if not exists final_insight_for jsonb;

-- 2. Who gets a weekly report.
--
-- It used to be a Premium benefit only, and two subscriptions are active.
-- It now goes to anyone who did something in the app in the last 14 days
-- (finished a programme day, a trial exercise, or logged discomfort), plus
-- the live subscribers and the App Review accounts it always reached. A
-- customer who has gone quiet for two weeks gets the win-back pushes
-- instead, not a report about nothing.
create or replace function public.weekly_report_candidates()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct user_id from (
    select up.user_id
      from public.user_program_days d
      join public.user_programs up on up.id = d.user_program_id
     where d.status = 'done' and d.completed_at > now() - interval '14 days'
    union
    select l.user_id from public.pain_logs l where l.logged_at > now() - interval '14 days'
    union
    select t.user_id from public.trial_progress t where t.updated_at > now() - interval '14 days'
    union
    select s.user_id
      from public.user_subscriptions s
     where s.status = 'active' and s.revoked_at is null
       and (s.current_period_end is null or s.current_period_end > now())
    union
    select p.id from public.profiles p where p.account_type = 'review'
  ) candidates
  where exists (
    select 1 from public.profiles p
     where p.id = candidates.user_id and p.deleted_at is null and not p.locked
  );
$$;

revoke all on function public.weekly_report_candidates() from public, anon, authenticated;
grant execute on function public.weekly_report_candidates() to service_role;

-- 3. The report is now written by Claude, a few customers per request, so
-- one run no longer covers everyone. The job runs every 10 minutes from
-- 08:00 to 09:50 on Monday (Vietnam time) and each run picks up whoever has
-- no report for the week yet (`system_key` = 'weekly_report:<ISO week>').
select cron.alter_job(jobid, schedule := '*/10 1-2 * * 1')
  from cron.job
 where jobname = 'dispatch-weekly-reports';
