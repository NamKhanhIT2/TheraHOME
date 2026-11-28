-- The list hid every slot starting within the next hour, while
-- book_appointment accepts anything 30 minutes out. At 15:14 the owner saw
-- 16:30 as the first time of the afternoon although 16:00 was free and
-- bookable (2026-11-13). One rule now: 30 minutes, in both places.
create or replace function public.open_appointment_slots(p_days integer default 14)
returns table (
  slot_id uuid,
  starts_at timestamptz,
  ends_at timestamptz,
  specialist_name text,
  specialist_title text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_review boolean := exists (select 1 from profiles where id = auth.uid() and account_type = 'review');
  v_found boolean := false;
  v_spec public.specialists;
  v_day integer;
  v_hour integer;
  v_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;

  for slot_id, starts_at, ends_at, specialist_name, specialist_title in
    select s.id, s.starts_at, s.ends_at, sp.display_name, sp.title
      from appointment_slots s
      join specialists sp on sp.user_id = s.specialist_id and sp.active and sp.meet_url is not null
     where s.starts_at > now() + interval '30 minutes'
       and s.starts_at < now() + make_interval(days => least(greatest(p_days, 1), 30))
       and not exists (
         select 1 from appointments a where a.slot_id = s.id and a.status <> 'cancelled'
       )
     order by s.starts_at
  loop
    v_found := true;
    return next;
  end loop;

  -- App Review must be able to walk the whole flow even on a day nobody has
  -- opened a slot. Offer 09:00 and 15:00 Vietnam time for the next five
  -- days, on the first active specialist; `book_appointment` creates the
  -- slot when one is picked (slot_id null + starts_at).
  if not v_found and v_review then
    select * into v_spec from specialists where active and meet_url is not null order by created_at limit 1;
    if v_spec.user_id is null then
      return;
    end if;
    for v_day in 1..5 loop
      foreach v_hour in array array[9, 15] loop
        v_at := ((now() at time zone 'Asia/Ho_Chi_Minh')::date + v_day + make_interval(hours => v_hour))
                  at time zone 'Asia/Ho_Chi_Minh';
        slot_id := null;
        starts_at := v_at;
        ends_at := v_at + interval '20 minutes';
        specialist_name := v_spec.display_name;
        specialist_title := v_spec.title;
        return next;
      end loop;
    end loop;
  end if;
end;
$$;
