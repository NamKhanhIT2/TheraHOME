-- A lesson watched BEFORE its calendar day arrived was tracked and then
-- forgotten. `record_day_video_watch` decides whether the day counts at the
-- moment the watch is written:
--
--   watched_sec >= required  AND  day_number <= (today - activated) + 1
--
-- A customer who watches tomorrow's lesson today fails the second test, and
-- nothing ever looks at that watch again — when the calendar does reach the
-- day, the minutes they already sat through are not reconsidered. Measured
-- 2026-12-14: 6 watches across 5 customers, every one of them past its
-- calendar day by then, all still showing 0% adherence. One of them had
-- watched 1100 seconds of a lesson that needs 300.
--
-- Two gates also disagreed by a day: this one allows `<= elapsed + 1` while
-- mark_day_watched allows `<= elapsed + 2`. Left alone here — the
-- reconciliation below uses the stricter of the two, so nothing is credited
-- that the calendar has not actually reached.

/** Credits every day whose recorded watching already meets the threshold and
 * whose calendar day has arrived. Deliberately does NOT use auth.uid(): it
 * runs from pg_cron with no session user. Paid phases are skipped — they
 * follow the purchase rule, not the calendar, and must keep going through
 * mark_day_watched. Only UPDATEs an existing user_program_days row; it never
 * invents one, so a day that was never provisioned stays untouched. */
create or replace function public.reconcile_watched_days(p_user_program_id uuid default null)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_marked integer := 0;
  v_touched uuid[] := '{}';
  v_streak integer;
  r record;
begin
  for r in
    select w.user_program_id, w.program_day_id
      from public.day_video_watch w
      join public.program_days pd on pd.id = w.program_day_id
      join public.user_programs up on up.id = w.user_program_id
      join public.user_program_days d
            on d.user_program_id = w.user_program_id
           and d.program_day_id = w.program_day_id
     where (p_user_program_id is null or w.user_program_id = p_user_program_id)
       and d.status <> 'done'
       and w.duration_sec > 0
       and w.watched_sec >= public.lesson_required_watch_sec(w.duration_sec)
       and pd.day_number <= (now()::date - up.activated_at::date) + 1
       and not exists (
         select 1 from public.phase_promos pr
          where pr.phase_id = pd.phase_id
            and (pr.apple_product_id is not null or pr.google_product_id is not null)
       )
  loop
    update public.user_program_days
       set status = 'done', completed_at = coalesce(completed_at, now())
     where user_program_id = r.user_program_id
       and program_day_id = r.program_day_id
       and status <> 'done';
    if found then
      v_marked := v_marked + 1;
      v_touched := v_touched || r.user_program_id;
    end if;
  end loop;

  -- Same streak definition mark_day_watched uses: days done (or rest days)
  -- with no gap between them and the furthest one reached.
  for r in select distinct u as id from unnest(v_touched) as u loop
    with ok_days as (
      select pd.day_number
        from public.user_program_days upd
        join public.program_days pd on pd.id = upd.program_day_id
       where upd.user_program_id = r.id
         and (upd.status = 'done' or pd.day_type = 'rest')
    )
    select count(*) into v_streak
      from ok_days a
     where not exists (
       select 1 from generate_series(a.day_number, (select max(day_number) from ok_days)) g
        where g not in (select day_number from ok_days)
     );
    update public.user_programs
       set adherence_pct = public.adherence_pct_for(r.id),
           streak = coalesce(v_streak, 0)
     where id = r.id;
  end loop;

  return v_marked;
end;
$$;

-- Called with no argument it would credit every customer at once, so it is
-- not something a client may invoke. Only the cron owner and the server.
revoke all on function public.reconcile_watched_days(uuid) from public;
revoke all on function public.reconcile_watched_days(uuid) from anon;
revoke all on function public.reconcile_watched_days(uuid) from authenticated;
grant execute on function public.reconcile_watched_days(uuid) to service_role;
