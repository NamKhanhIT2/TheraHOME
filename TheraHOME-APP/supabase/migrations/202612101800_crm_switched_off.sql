-- The Cloudflare CRM is switched off (owner, 2026-12-10: "tôi làm crm
-- cloudflare để thử nghiệm thôi, tắt đi, ghi nhớ để khi nào cần dùng để bật
-- lại"). Orders run through Pancake.
--
-- Every pg_cron job that belongs to the CRM is paused. crm-outbox-every-minute
-- was already paused by 202612101700; it is included so this one file is the
-- whole switch. The other half of the switch is outside the database: the
-- CRM's three Shopify webhooks (orders/create, orders/updated,
-- orders/cancelled -> https://therahome-crm.therahome-crm.workers.dev/api/shopify/webhook)
-- were removed in Shopify Admin -> Settings -> Notifications -> Webhooks the
-- same day. The app's own `shopify-order-webhook` (supabase.co) stays.
--
-- Nothing is dropped: the `crm` schema, its data, the vault secrets and the
-- Worker itself are all left in place.
--
-- TO TURN THE CRM BACK ON (in this order):
--   1. Re-add the three Shopify webhooks above (JSON format). The signing key
--      at the bottom of that Shopify page is per store, so the Worker's
--      SHOPIFY_WEBHOOK_SECRET should still match; check with "Send test
--      notification" (see the CRM README, "Webhook Shopify").
--   2. Run the statements below with active := true.
--   3. crm-shopify-doi-chieu only looks back a few days, so orders from the
--      switched-off period are NOT pulled in by it; import them on purpose if
--      the CRM needs them.

do $$
declare
  v_name text;
begin
  foreach v_name in array array[
    'crm-outbox-every-minute',
    'crm-shopify-doi-chieu',
    'crm-vtp-locations-monthly',
    'crm-don-nhat-ky'
  ] loop
    perform cron.alter_job(
      job_id := (select jobid from cron.job where jobname = v_name),
      active := false
    );
  end loop;
end $$;
