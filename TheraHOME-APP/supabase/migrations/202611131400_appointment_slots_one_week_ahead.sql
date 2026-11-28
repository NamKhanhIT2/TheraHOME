-- Giờ trống chỉ mở trước một tuần, không phải hai.
--
-- The owner asked for a week at a time. The daily job now fills the next 7
-- days, and the open slots already generated for days 8–14 are taken back
-- (only ones nobody holds), together with their "filled" marks, so the job
-- fills each of those days again when it comes within the week.

select cron.alter_job(
  (select jobid from cron.job where jobname = 'fill-appointment-slots-daily'),
  command := $cron$select public.fill_appointment_slots(7)$cron$
);

delete from public.appointment_slots s
 where (s.starts_at at time zone 'Asia/Ho_Chi_Minh')::date >= (now() at time zone 'Asia/Ho_Chi_Minh')::date + 7
   and not exists (
     select 1 from public.appointments a where a.slot_id = s.id and a.status <> 'cancelled'
   );

delete from public.appointment_days_filled
 where day >= (now() at time zone 'Asia/Ho_Chi_Minh')::date + 7;
