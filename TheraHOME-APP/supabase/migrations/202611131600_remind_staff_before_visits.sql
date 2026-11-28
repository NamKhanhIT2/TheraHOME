-- Nhắc chuyên viên 15 phút trước mỗi buổi hẹn.
--
-- A per-minute cron marks each booked visit that starts within the next 15
-- minutes as reminded and posts it to `notify-staff-alert` (event
-- "reminder"), which pushes to `appointment_notify_recipients`. The check is
-- plain SQL; an HTTP call happens only when a visit is actually due, so a
-- quiet minute costs no request (see the egress notes, 2026-11-12).
-- `staff_reminded_at` makes it once per visit even if a run is slow or
-- repeats. App Review visits are skipped, as with the other pushes.

alter table public.appointments add column if not exists staff_reminded_at timestamptz;

create or replace function public.remind_staff_of_upcoming_appointments()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
  v_id uuid;
  v_sent integer := 0;
begin
  if not exists (
    select 1 from appointments
     where status = 'booked' and not is_review and staff_reminded_at is null
       and starts_at > now() and starts_at <= now() + interval '15 minutes'
  ) then
    return 0;
  end if;

  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'voided_cron_secret';
  if v_secret is null then
    raise warning 'voided_cron_secret missing: staff visit reminders not sent';
    return 0;
  end if;

  for v_id in
    update appointments
       set staff_reminded_at = now()
     where status = 'booked' and not is_review and staff_reminded_at is null
       and starts_at > now() and starts_at <= now() + interval '15 minutes'
    returning id
  loop
    perform net.http_post(
      url := 'https://nyjvtvmllwbyfokldgtj.supabase.co/functions/v1/notify-staff-alert',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-staff-alert-secret', v_secret),
      body := jsonb_build_object('appointmentId', v_id, 'event', 'reminder')
    );
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end;
$$;

revoke all on function public.remind_staff_of_upcoming_appointments() from public, anon, authenticated;

select cron.schedule('remind-staff-of-visits-every-minute', '* * * * *',
  $cron$select public.remind_staff_of_upcoming_appointments()$cron$);
