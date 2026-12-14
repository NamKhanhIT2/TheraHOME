-- Second half of 202612141000: the reconciliation function exists, now it has
-- to actually run without anyone asking.
--
-- Two triggers for it:
--   1. record_day_video_watch calls it on every play, so a customer who
--      watched ahead sees the credit appear the next time they open any
--      lesson — no waiting.
--   2. An hourly pg_cron job catches whoever watched ahead and then stopped
--      opening lessons; without it their roadmap would sit at 0% until they
--      came back, which is exactly the state that made them complain.
--
-- The in-the-moment mark_day_watched path is left exactly as it was: a day
-- watched on its own calendar day still goes through it, keeping the
-- paid-phase rules and the streak-milestone notification that
-- reconcile_watched_days deliberately does not reproduce.
--
-- Pure SQL on both paths: no edge function, no egress (the Supabase free
-- plan's 5 GB is spent per REQUEST, so an hourly internal job costs nothing).

-- (record_day_video_watch body applied in the same migration — see the
-- project's migration history; only the tail changed, adding:
--
--   perform public.reconcile_watched_days(p_user_program_id);
--   if not v_done then
--     select exists (...) into v_done;
--     v_completed_now := coalesce(v_completed_now, false) or v_done;
--   end if;
--
-- immediately before the jsonb_build_object return.)

select cron.schedule(
  'reconcile-watched-days-hourly',
  '17 * * * *',
  $$select public.reconcile_watched_days();$$
);
