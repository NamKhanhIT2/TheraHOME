-- The owner wants appointment pushes (booked / cancelled / 15 minutes to go)
-- on hoankenny2002's phone as well as khanha1k59's (2026-11-29). Applied to
-- production by hand the same day; this file records it.
insert into public.appointment_notify_recipients (user_id)
select id from auth.users where email = 'hoankenny2002@gmail.com'
on conflict do nothing;
