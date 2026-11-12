-- Two cron jobs stop calling out when there is nothing for them to do.
--
-- Why: both fire an HTTP request on every tick whatever the queue holds, and
-- the queues are almost always empty. Over the 24h to 2026-11-12:
--
--   crm-outbox-every-minute   1.438 requests to rpc/claim_outbox, plus a
--                             Cloudflare Worker run each time. `crm.outbox`
--                             has held 9 rows in its life, the last on
--                             2026-10-29, all `done`.
--   dispatch-upsell-…-5-min     576 requests to upsell_campaigns, plus an
--                             Edge Function invocation each time. The table
--                             holds two rows, both `sent` since 2026-09-03.
--
-- Every one of those requests is a line of Log Ingest and a slice of egress
-- (see the 2026-11-07 migration for why egress is burned by request count).
--
-- The fix keeps each job's schedule and changes only whether it calls out:
-- the same `net.http_post`, under a `where exists` on the very condition the
-- worker itself would look for. So the outbox keeps its one-minute latency —
-- the reason it was left at every minute on 2026-11-07 is that staff sit and
-- wait for a Viettel Post code after pressing "tạo vận đơn" — and an idle
-- minute now costs nothing outside the database.
--
-- The conditions mirror the workers exactly; if a worker learns to look for
-- something new, its gate here must learn it too, or that work will sit:
--
--   outbox  `crm.claim_outbox`: status = 'pending' and next_attempt_at <= now().
--           Retries are covered: a failed attempt stays `pending` with a later
--           next_attempt_at, and the gate opens again when it falls due.
--   upsell  `dispatch-upsell-campaigns`: a due `scheduled` campaign, or one
--           stuck in `processing` for 15 minutes (the function re-queues those).
--
-- `select f() where …` with no FROM is plain Postgres: the call happens only
-- when the WHERE holds. pg_cron still writes its own "starting/completed"
-- lines for each run; those are not under our control on Supabase.
--
-- Undo: run the same cron.alter_job with the `where exists` clause removed.

do $$
declare
  v_outbox bigint := (select jobid from cron.job where jobname = 'crm-outbox-every-minute');
  v_upsell bigint := (select jobid from cron.job where jobname = 'dispatch-upsell-campaigns-every-5-minutes');
begin
  if v_outbox is not null then
    perform cron.alter_job(v_outbox, command := $cmd$
  select net.http_post(
    url := rtrim((select decrypted_secret from vault.decrypted_secrets where name = 'crm_base_url'), '/')
           || '/api/cron/outbox',
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'crm_cron_secret')
    ),
    body := '{}'::jsonb
  )
  where exists (
    select 1 from crm.outbox
     where status = 'pending' and next_attempt_at <= now()
  );
$cmd$);
  end if;

  if v_upsell is not null then
    perform cron.alter_job(v_upsell, command := $cmd$
  select net.http_post(
    url := rtrim((select decrypted_secret from vault.decrypted_secrets where name = 'upsell_project_url'), '/') || '/functions/v1/dispatch-upsell-campaigns',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-upsell-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'upsell_cron_secret')
    ),
    body := jsonb_build_object('triggered_at', now())
  )
  where exists (
    select 1 from public.upsell_campaigns
     where (status = 'scheduled' and scheduled_for <= now())
        or (status = 'processing' and processing_started_at < now() - interval '15 minutes')
  );
$cmd$);
  end if;
end $$;
