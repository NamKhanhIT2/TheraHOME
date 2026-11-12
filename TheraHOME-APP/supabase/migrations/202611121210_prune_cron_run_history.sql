-- Keep seven days of pg_cron run history instead of all of it.
--
-- Why: `cron.job_run_details` gets a row for every run of every job and
-- nothing ever deleted one. On 2026-11-12 it held 162.590 rows, 90 MB of the
-- 166 MB database (free plan: 500 MB). Two jobs run every minute, so it
-- grows by ~3.000 rows a day on its own.
--
-- Seven days is enough to answer "did the job run last night, and what did
-- it say?", which is the only thing this table is read for. Note that
-- `succeeded` here only means pg_net QUEUED the HTTP call; whether the call
-- worked is in `function_edge_logs` (see docs/feature-notes.md, 2026-11-07).
--
-- The owner approved deleting the old history on 2026-11-12.

delete from cron.job_run_details where end_time < now() - interval '7 days';

do $$
begin
  if exists (select 1 from cron.job where jobname = 'prune-cron-run-history-daily') then
    perform cron.unschedule('prune-cron-run-history-daily');
  end if;
  perform cron.schedule(
    'prune-cron-run-history-daily',
    '50 4 * * *',
    $cmd$delete from cron.job_run_details where end_time < now() - interval '7 days'$cmd$
  );
end $$;
