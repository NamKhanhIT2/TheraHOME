-- Giờ trống tự sinh theo lịch làm việc cố định hằng tuần.
--
-- The owner did not want to open slots by hand. A specialist now has weekly
-- working hours (Vietnam time), and a daily pg_cron job turns the next 14
-- days of those hours into appointment_slots. Opening extra times by hand in
-- the console still works on top.
--
-- A day is filled once per specialist and remembered in
-- `appointment_days_filled`, so a slot staff withdraw is not recreated by the
-- next run. The flip side: changing someone's hours only shapes days that
-- have not been filled yet (today + 14 onwards); nearer days keep what they
-- had and can be adjusted by hand.
--
-- The job is plain SQL — no HTTP call, so it adds no request to the egress
-- or log-ingestion meters.

alter table public.specialists
  add column if not exists slot_minutes integer not null default 20
    check (slot_minutes between 10 and 120),
  add column if not exists gap_minutes integer not null default 10
    check (gap_minutes between 0 and 60);

create table if not exists public.specialist_weekly_hours (
  id uuid primary key default gen_random_uuid(),
  specialist_id uuid not null references public.specialists(user_id) on delete cascade,
  iso_dow smallint not null check (iso_dow between 1 and 7),  -- 1 = Thứ Hai … 7 = Chủ nhật
  starts_at time not null,
  ends_at time not null,
  constraint specialist_weekly_hours_order check (ends_at > starts_at),
  constraint specialist_weekly_hours_unique unique (specialist_id, iso_dow, starts_at)
);

alter table public.specialist_weekly_hours enable row level security;

create policy "web staff manage weekly hours" on public.specialist_weekly_hours
  for all using (
    'admin' = any (current_web_roles()) or 'cskh' = any (current_web_roles())
  ) with check (
    'admin' = any (current_web_roles()) or 'cskh' = any (current_web_roles())
  );

create table if not exists public.appointment_days_filled (
  specialist_id uuid not null references public.specialists(user_id) on delete cascade,
  day date not null,
  filled_at timestamptz not null default now(),
  primary key (specialist_id, day)
);

alter table public.appointment_days_filled enable row level security;

create policy "web staff read filled days" on public.appointment_days_filled
  for select using (
    'admin' = any (current_web_roles()) or 'cskh' = any (current_web_roles())
  );

-- Fills every not-yet-filled day in [today, today + p_days) for every active
-- specialist who has hours on that weekday. Skips anything already past and
-- anything overlapping a slot that exists. Returns how many slots it made.
create or replace function public.fill_appointment_slots(p_days integer default 14)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_spec record;
  v_day date;
  v_win record;
  v_at timestamptz;
  v_end timestamptz;
  v_win_end timestamptz;
  v_made integer := 0;
  v_any boolean;
begin
  for v_spec in
    select sp.user_id, sp.slot_minutes, sp.gap_minutes
      from specialists sp
     where sp.active
       and exists (select 1 from specialist_weekly_hours h where h.specialist_id = sp.user_id)
  loop
    for v_day in select generate_series(v_today, v_today + greatest(p_days, 1) - 1, interval '1 day')::date loop
      continue when exists (
        select 1 from appointment_days_filled f where f.specialist_id = v_spec.user_id and f.day = v_day
      );
      v_any := false;
      for v_win in
        select h.starts_at, h.ends_at from specialist_weekly_hours h
         where h.specialist_id = v_spec.user_id and h.iso_dow = extract(isodow from v_day)
         order by h.starts_at
      loop
        v_any := true;
        v_at := (v_day + v_win.starts_at) at time zone 'Asia/Ho_Chi_Minh';
        v_win_end := (v_day + v_win.ends_at) at time zone 'Asia/Ho_Chi_Minh';
        loop
          v_end := v_at + make_interval(mins => v_spec.slot_minutes);
          exit when v_end > v_win_end;
          if v_at > now() and not exists (
            select 1 from appointment_slots s
             where s.specialist_id = v_spec.user_id and s.starts_at < v_end and s.ends_at > v_at
          ) then
            insert into appointment_slots (specialist_id, starts_at, ends_at, created_by)
            values (v_spec.user_id, v_at, v_end, null);
            v_made := v_made + 1;
          end if;
          v_at := v_end + make_interval(mins => v_spec.gap_minutes);
        end loop;
      end loop;
      if v_any then
        insert into appointment_days_filled (specialist_id, day) values (v_spec.user_id, v_day)
        on conflict do nothing;
      end if;
    end loop;
  end loop;
  return v_made;
end;
$$;

revoke all on function public.fill_appointment_slots(integer) from public, anon, authenticated;

-- Hoan's hours (hoankenny2002@gmail.com, "Bác Long"), as asked on
-- 2026-11-13: office hours with a lunch break, plus 20:00–23:00, every day
-- of the week.
insert into public.specialist_weekly_hours (specialist_id, iso_dow, starts_at, ends_at)
select sp.user_id, d, w.s, w.e
  from public.specialists sp
  join auth.users u on u.id = sp.user_id and u.email = 'hoankenny2002@gmail.com'
  cross join generate_series(1, 7) d
  cross join (values (time '08:00', time '12:00'),
                     (time '13:30', time '17:00'),
                     (time '20:00', time '23:00')) w(s, e)
on conflict (specialist_id, iso_dow, starts_at) do nothing;

-- 00:05 Vietnam time every day.
select cron.schedule('fill-appointment-slots-daily', '5 17 * * *',
  $cron$select public.fill_appointment_slots(14)$cron$);

-- And the first 14 days now.
select public.fill_appointment_slots(14);
