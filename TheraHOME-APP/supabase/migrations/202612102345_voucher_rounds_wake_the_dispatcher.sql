-- Gift-voucher rounds never went out: the 5-minute cron only calls
-- dispatch-upsell-campaigns when an UPSELL campaign is due (the
-- "only call out when there is work" gate from 202611121200), so a voucher
-- round sat in `scheduled` forever. The function itself already handles
-- voucher rounds first; the gate just has to wake it for them too.
-- Same command as before, with voucher_campaigns added to the EXISTS.
do $$
declare
  v_upsell bigint := (select jobid from cron.job where jobname = 'dispatch-upsell-campaigns-every-5-minutes');
begin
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
  )
  or exists (
    select 1 from public.voucher_campaigns
     where (status = 'scheduled' and enabled and send_at <= now())
        or (status = 'processing' and processing_started_at < now() - interval '15 minutes')
  );
$cmd$);
  end if;
end;
$$;
