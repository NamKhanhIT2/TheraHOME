-- Two every-minute cron jobs now run every 5 minutes (owner, 2026-12-04:
-- "log ingestion ... cái nào làm tốn mà không có ích thì bỏ đi").
--
-- Why: pg_cron writes two lines to the Postgres log for EVERY run
-- ("cron job N starting" / "completed"), whether the job did anything or
-- not. `cron.log_statement` is a postmaster setting, so it cannot be turned
-- off from SQL on this plan. Three jobs ran every minute: ~8,600 of the
-- ~10,000 Postgres log lines a day (measured 2026-12-04). Every one of those
-- counts towards Logs Ingest.
--
-- - expire-stale-calls is a janitor. Phones already stop ringing on their
--   own after the ring timeout (src/hooks/useCalls.ts only shows rings newer
--   than RING_TIMEOUT_MS; OngoingCallBar ends its own call), so a ringing
--   row swept 5 minutes late changes nothing anyone sees.
-- - remind-staff-of-visits looks 15 minutes ahead; run every 5 minutes the
--   reminder reaches staff 10-15 minutes before the visit instead of 14-15.
--
-- crm-outbox-every-minute stays every minute: it is how an order reaches
-- the CRM, and it already only calls out when there is work
-- (202611121200_crons_only_call_out_when_there_is_work.sql).
--
-- Saves ~4,600 log lines a day. Undo: schedule them back to '* * * * *'.

select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'expire-stale-calls'),
  schedule := '*/5 * * * *'
);

select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'remind-staff-of-visits-every-minute'),
  schedule := '*/5 * * * *'
);
