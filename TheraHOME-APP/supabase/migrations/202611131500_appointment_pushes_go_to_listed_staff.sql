-- Thông báo đặt lịch chỉ về những tài khoản được chỉ định.
--
-- Until now a booking reached staff phones only because the app called
-- `dispatch-push` mode 'chat' afterwards, which rings EVERY staff account;
-- and a customer's own cancellation rang nobody. The owner wants booking
-- news on one account (khanha1k59@gmail.com), so it moves to the server:
-- a trigger on `appointments` posts to `notify-staff-alert`, which pushes to
-- the accounts in `appointment_notify_recipients` only. The app no longer
-- calls dispatch-push after booking.
--
-- App Review bookings are not announced: nobody is meant to join those.

create table if not exists public.appointment_notify_recipients (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.appointment_notify_recipients enable row level security;

create policy "web staff manage appointment recipients" on public.appointment_notify_recipients
  for all using (
    'admin' = any (current_web_roles()) or 'cskh' = any (current_web_roles())
  ) with check (
    'admin' = any (current_web_roles()) or 'cskh' = any (current_web_roles())
  );

insert into public.appointment_notify_recipients (user_id)
select id from auth.users where email = 'khanha1k59@gmail.com'
on conflict do nothing;

create or replace function public.push_appointment_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event text;
  v_secret text;
begin
  if new.is_review then
    return new;
  end if;
  if tg_op = 'INSERT' and new.status = 'booked' then
    v_event := 'booked';
  elsif tg_op = 'UPDATE' and old.status = 'booked' and new.status = 'cancelled' and new.cancelled_by = 'customer' then
    v_event := 'cancelled';
  else
    return new;
  end if;

  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'voided_cron_secret';
  if v_secret is null then
    raise warning 'voided_cron_secret missing: appointment % not pushed', new.id;
    return new;
  end if;
  perform net.http_post(
    url := 'https://nyjvtvmllwbyfokldgtj.supabase.co/functions/v1/notify-staff-alert',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-staff-alert-secret', v_secret),
    body := jsonb_build_object('appointmentId', new.id, 'event', v_event)
  );
  return new;
end;
$$;

revoke all on function public.push_appointment_event() from public, anon, authenticated;

drop trigger if exists push_appointment_event on public.appointments;
create trigger push_appointment_event
  after insert or update of status on public.appointments
  for each row execute function public.push_appointment_event();
