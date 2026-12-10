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
-- The trade-off. A single waybill does NOT wait for this job: the CRM's
-- create action drains the queue itself right after enqueueing
-- (`drain(OUTBOX_HANDLERS, 5)` in the CRM's src/lib/vtp/actions.ts). The
-- cron only does two things: retries after a Viettel Post/Shopify failure,
-- and the rest of a bulk run (4 done at once, 6 per cron run after that), so
-- a 40-order batch now finishes in ~12 minutes instead of ~6. (The notes of
-- 2026-11-07/12-04 assumed staff wait on the cron for every waybill; they
-- do not.) `crm.outbox` has had no row since 2026-10-29.
--
-- The job's name is kept: earlier migrations look it up by name
-- (202611121200, which also gates the call on there being work).
--
-- Saves ~1,440 log lines a day. Undo: schedule it back to '* * * * *'.

select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'crm-outbox-every-minute'),
  schedule := '*/2 * * * *'
);
