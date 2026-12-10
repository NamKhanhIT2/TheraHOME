-- crm-outbox-every-minute now runs every 2 minutes (owner, 2026-12-10:
-- "tối ưu đi đừng để vượt" about Log Ingestion, approved the trade-off below).
--
-- Why: pg_cron writes two Postgres log lines for every run ("starting" /
-- "completed"), whether the job called out or not, and those lines count
-- towards Logs Ingest. This job was the last one left at every minute:
-- 2,522 lines on 2026-12-09, ~1.6 MB/day, ~5% of the day's ingest. The
-- org's Free quota is 1 GB a cycle and the cycle to 2026-12-15 is heading
-- for ~0.82 GB; the grace period ended 2026-12-08, so going over now means
-- restriction, not a bill.
--
-- The trade-off, as given to the owner: a Viettel Post waybill a staff
-- member creates in the CRM comes back within ~2 minutes instead of ~1.
-- That is why this job was kept at every minute on 2026-11-07 and
-- 2026-12-04. `crm.outbox` has had no row in the 30 days before this
-- change, so today nobody is waiting on it.
--
-- The job's name is kept: earlier migrations look it up by name
-- (202611121200, which also gates the call on there being work).
--
-- Saves ~1,440 log lines a day. Undo: schedule it back to '* * * * *'.

select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'crm-outbox-every-minute'),
  schedule := '*/2 * * * *'
);
