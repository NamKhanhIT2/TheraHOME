-- Pause crm-outbox-every-minute (owner, 2026-12-10: "hiện tại tôi đang chưa
-- dùng cái này vì đang sử dụng pancake nên tạm dừng để tránh vượt mức").
--
-- Orders are chosen and shipped in Pancake, not in the CRM: no waybill has
-- been created in the CRM since 2026-10-29 and `crm.outbox` holds nothing
-- pending. The job still cost two Postgres log lines per run (~720 a day at
-- */2, see 202612101500) for a queue that is always empty.
--
-- What stops while it is paused: retries of a failed Viettel Post/Shopify
-- call and the tail of a bulk waybill run. A SINGLE waybill created in the
-- CRM still goes through, because the CRM drains its own queue right after
-- enqueueing. Anything left `pending` simply waits; nothing is lost.
--
-- Turn it back on BEFORE the team starts creating waybills in the CRM:
--
--   select cron.alter_job(
--     job_id := (select jobid from cron.job where jobname = 'crm-outbox-every-minute'),
--     active := true
--   );

select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'crm-outbox-every-minute'),
  active := false
);
