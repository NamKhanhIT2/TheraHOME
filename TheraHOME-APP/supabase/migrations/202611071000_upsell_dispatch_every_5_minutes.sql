-- Slow the Upsale dispatcher from every minute back to every five.
--
-- Why: each run makes two unconditional requests to `upsell_campaigns` (the
-- stuck-`processing` re-queue, then the due SELECT), so a once-a-minute
-- schedule costs ~2.880 requests a day whether or not anything is due. Over
-- the 24h to 2026-11-07 that measured 2.864 — the second-largest source of
-- traffic in the whole project, behind one unpatched iPhone. The free plan's
-- binding limit is egress, and egress is burned by request COUNT, not payload
-- size, so this is ~2.300 requests a day back for nothing given up.
--
-- Nothing is given up because nothing was being done: `upsell_campaigns` has
-- held exactly two rows since 2026-09-03, both already `sent`. The job has
-- been polling an empty table roughly 187.000 times.
--
-- Five minutes is what the function was written for — its own header still
-- says "for example every five minutes". The every-minute schedule arrived by
-- accident on 2026-09-03, as a side effect of renaming the job while fixing
-- the 401 UNAUTHORIZED_NO_AUTH_HEADER (see
-- 202609031600_schedule_upsell_dispatch.sql); the cadence itself was never
-- the point of that change.
--
-- The cost is latency: a campaign now goes out up to five minutes after its
-- `scheduled_for` instead of up to one. These are marketing pushes chosen by
-- hand in WEB Admin, not anything time-critical. If that ever stops being
-- true, put this back to '* * * * *' rather than inventing a middle value.
--
-- The 15-minute stuck-`processing` re-queue inside the function is unaffected:
-- a five-minute cadence still notices a stranded campaign within 20 minutes.

do $$
begin
  if exists (select 1 from cron.job where jobname = 'dispatch-upsell-campaigns-every-minute') then
    perform cron.unschedule('dispatch-upsell-campaigns-every-minute');
  end if;
  if exists (select 1 from cron.job where jobname = 'dispatch-upsell-campaigns-every-5-minutes') then
    perform cron.unschedule('dispatch-upsell-campaigns-every-5-minutes');
  end if;

  -- Same body as the every-minute job it replaces: the Vault lookups are
  -- resolved at run time, so they keep working untouched.
  perform cron.schedule(
    'dispatch-upsell-campaigns-every-5-minutes',
    '*/5 * * * *',
    $job$
      select net.http_post(
        url := rtrim((select decrypted_secret from vault.decrypted_secrets where name = 'upsell_project_url'), '/') || '/functions/v1/dispatch-upsell-campaigns',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-upsell-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'upsell_cron_secret')
        ),
        body := jsonb_build_object('triggered_at', now())
      );
    $job$
  );
end
$$;
