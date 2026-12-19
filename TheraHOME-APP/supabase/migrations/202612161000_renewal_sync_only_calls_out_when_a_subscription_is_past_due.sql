-- sync-subscription-renewals (job 10, '25 * * * *') called its Edge Function
-- every hour whether or not there was anything to ask the stores about. The
-- function only looks at subscriptions that are still 'active', not revoked,
-- and past current_period_end. With IAP switched off there are none: on
-- 2026-12-16 user_subscriptions held 7 rows, none of them both active and
-- auto-renewing, so 24 calls a day each wrote a cron line pair, an
-- edge_logs line and a function log for nothing (Log Ingestion is the 1 GB
-- Free quota that was being watched).
--
-- Same pattern as 202611121200_crons_only_call_out_when_there_is_work.sql:
-- the cron still runs, but net.http_post is only reached when the EXISTS
-- finds a row the function would actually process. Schedule and name are
-- kept so nothing that looks the job up by name breaks.
select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'sync-subscription-renewals-hourly'),
  command := $cmd$
  select net.http_post(
    url := 'https://nyjvtvmllwbyfokldgtj.supabase.co/functions/v1/sync-subscription-renewals',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-renewal-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'voided_cron_secret')
    ),
    body := '{}'::jsonb
  )
  where exists (
    select 1 from public.user_subscriptions
     where status = 'active'
       and revoked_at is null
       and current_period_end is not null
       and current_period_end < now()
  );
  $cmd$
);
