-- QA helper: put one account on roadmap day 11 and nag it every 3 minutes.
--
-- Written 2026-11-10 for a reminder test that could not wait for 08:00.
-- Run it against the production project (nyjvtvmllwbyfokldgtj) — there is no
-- staging. Everything here is data, not schema: nothing to migrate, and
-- PART C undoes PART B completely.
--
-- Applied 2026-11-10 for test12@therahomeai.com (cron jobid 18), and the
-- reminder was unscheduled the same day once the test was done — PART B is
-- NOT running now, re-run it to start the pushes again. Day 11 itself
-- survived the unschedule (it is only a timestamp) and drifts forward one
-- day per real day, so re-run PART A to pin it back. It touches
-- exactly that one account: PART A looks it up by email, and the scheduled
-- job's own WHERE clause filters push_tokens down to that account's tokens,
-- so no other phone can be reached by it. Nothing about the app's own
-- notification behaviour was changed for anybody.
--
-- Why day 11 is set by moving a timestamp rather than writing a number:
-- "Ngày N" is derived from the calendar, not stored. `useActivatedPrograms`
-- computes `daysSinceLocal(activated_at) + 1` and ignores the
-- `user_programs.current_day` column entirely (src/hooks/usePrograms.ts:190),
-- so backdating activation by 10 local days IS what makes it day 11. The
-- column is updated below only so a human reading the row is not misled.
--
-- Why the reminder is a server push and not the app's own reminder: the two
-- daily reminders are device-local notifications on a DAILY trigger
-- (src/lib/pushNotifications.ts:231). A 3-minute interval would need a code
-- change, and there is no OTA — it would need a new build on the phone.
-- pg_cron posting straight to Expo needs neither, and because it never
-- crosses Supabase's API gateway it does not burn the request-count egress
-- that the 5 GB/month ceiling is actually made of.


-- ===== PART A — move the account to day 11 ==================================
-- Idempotent: safe to re-run, and re-running on a later date re-centres the
-- account back onto day 11.

do $$
declare
  v_email   text := 'test12@therahomeai.com';
  v_product text := 'neck-plus';
  v_done    int  := 10;   -- days already finished; today becomes v_done + 1
  v_user    uuid;
  v_program uuid;
begin
  select id into v_user from auth.users where lower(email) = lower(v_email);
  if v_user is null then
    raise exception 'No account with email %', v_email;
  end if;

  update user_programs
     set activated_at   = now() - make_interval(days => v_done),
         current_day    = v_done + 1,
         streak         = v_done,
         adherence_pct  = 100
   where user_id = v_user and product_id = v_product
  returning id into v_program;

  -- Only 'review' accounts are auto-provisioned with a program by
  -- admin-manage-account; an 'admin_issued' one has to pass the activation
  -- gate in the app first, so a fresh test account arrives with no program
  -- at all and cannot be put on any day. Stand one up here: the same two
  -- rows provisionFullCatalog writes for a review account, `order_id` left
  -- null exactly as the admin path leaves it. This is also what satisfies
  -- the root layout's activation gate (useActivatedPrograms().length > 0),
  -- so the account lands on Home instead of the activation screen.
  if v_program is null then
    insert into user_programs (user_id, product_id, order_id, current_day, streak, adherence_pct, activated_at)
    values (v_user, v_product, null, v_done + 1, v_done, 100, now() - make_interval(days => v_done))
    returning id into v_program;

    insert into user_program_days (user_program_id, program_day_id, status)
    select v_program, d.id, case when d.day_number = 1 then 'current' else 'locked' end
      from program_days d
     where d.product_id = v_product;
  end if;

  -- Days 1..v_done watched, each on its own day at 09:00, so the roadmap
  -- reads as someone who actually trained rather than ten taps in one
  -- minute. 'done' is the only status the client trusts from the DB —
  -- 'missed'/'upcoming' are derived from the calendar (deriveDayStatus).
  insert into user_program_days (user_program_id, program_day_id, status, completed_at)
  select v_program, d.id, 'done',
         date_trunc('day', now() - make_interval(days => v_done - d.day_number + 1)) + interval '9 hours'
    from program_days d
   where d.product_id = v_product and d.day_number <= v_done
      on conflict (user_program_id, program_day_id)
      do update set status = 'done', completed_at = excluded.completed_at;

  -- Today's day is left for the client to derive as 'current'; anything
  -- after it must not carry a stale 'done' from an earlier run.
  update user_program_days u
     set status = 'locked', completed_at = null
    from program_days d
   where d.id = u.program_day_id
     and u.user_program_id = v_program
     and d.day_number > v_done;

  -- A discomfort score per finished day: Home's chart is empty without
  -- these, and for 'review' accounts the pain log also feeds the day number
  -- (useAccessibleProgress). Falling 6 -> 3 so the trend reads as progress.
  delete from pain_logs where user_program_id = v_program;
  insert into pain_logs (user_id, user_program_id, program_day_id, score, logged_at)
  select v_user, v_program, d.id,
         greatest(3, 6 - (d.day_number / 3)),
         date_trunc('day', now() - make_interval(days => v_done - d.day_number + 1)) + interval '9 hours 20 minutes'
    from program_days d
   where d.product_id = v_product and d.day_number <= v_done;

  -- The app's own 08:00 reminder stays on too, so the local path can be
  -- compared against the pushed one.
  update profiles
     set daily_reminder_enabled = true,
         evening_reminder_enabled = true
   where id = v_user;

  raise notice 'Account % is now on day % of %', v_email, v_done + 1, v_product;
end $$;


-- ===== PART B — remind every 3 minutes =====================================
-- Posts the real `daily_workout` reminder copy straight to Expo. The token is
-- looked up on every run, so this starts working the moment the account signs
-- in on a phone and stays correct if the token is replaced. No token, no post.
--
-- `reminderKind` is included on purpose: it is what makes the app write the
-- reminder into the in-app notification centre
-- (registerLocalReminderInboxSync), so the pushed reminder behaves exactly
-- like the local one — including filling the inbox while this is running.

select cron.schedule(
  'qa-day11-reminder-every-3-minutes',
  '*/3 * * * *',
  $cron$
  select net.http_post(
    url     := 'https://exp.host/--/api/v2/push/send',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body    := jsonb_build_object(
      'to',        t.expo_push_token,
      'title',     tpl.title,
      'body',      replace(tpl.body, '{{day}}', '11'),
      'sound',     'ting.wav',
      'channelId', 'default-v2',
      'priority',  'high',
      'data',      jsonb_build_object('type', 'schedule', 'destination', 'roadmap', 'reminderKind', 'daily')
    )
  )
    from push_tokens t
    join auth.users u on u.id = t.user_id
    join system_notification_templates tpl
      on tpl.template_key = 'daily_workout' and tpl.language = 'vi'
   where lower(u.email) = lower('test12@therahomeai.com')
  $cron$
);


-- ===== PART C — the off switch =============================================
-- Stops the pushes. Day 11 itself survives (it is just a timestamp), and it
-- drifts forward one day per real day from here.

-- select cron.unschedule('qa-day11-reminder-every-3-minutes');
