-- Siết lại điều kiện đặt lịch (tự rà ngày 2026-11-13).
--
-- 1. A time is only offered, and only bookable, when its specialist is
--    active AND has a Meet room. Before, a slot of a specialist without a
--    room could be booked and then failed at "Vào phòng" with no_room.
-- 2. `book_appointment` checked only that the slot had not started. The list
--    offers times at least an hour ahead; booking now needs at least 30
--    minutes, so a direct RPC call cannot take a time minutes away. App
--    Review keeps its exemption.
-- 3. It also now refuses a slot whose specialist is inactive, which the list
--    already hid but a direct call could still take.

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
     where s.starts_at > now() + interval '1 hour'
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

create or replace function public.book_appointment(
  p_slot_id uuid,
  p_topic text,
  p_note text default null,
  p_starts_at timestamptz default null
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_review boolean;
  v_slot public.appointment_slots;
  v_spec public.specialists;
  v_thread uuid;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_row public.appointments;
  v_lead interval;
begin
  if v_user is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  if p_topic not in ('pain', 'form', 'program', 'other') then
    raise exception 'bad_topic' using errcode = '22023';
  end if;
  if v_note is not null and length(v_note) > 1000 then
    raise exception 'note_too_long' using errcode = '22023';
  end if;

  select account_type = 'review' into v_review from profiles where id = v_user;
  v_review := coalesce(v_review, false);

  -- Two taps on "Xác nhận" must not slip two bookings past the check below.
  perform pg_advisory_xact_lock(hashtextextended('appointment:' || v_user::text, 0));

  if not v_review and exists (
    select 1 from appointments
     where user_id = v_user and status = 'booked' and ends_at > now()
  ) then
    raise exception 'already_booked' using errcode = 'P0001';
  end if;

  if p_slot_id is null then
    -- Only App Review is ever offered a slot that does not exist yet.
    if not v_review or p_starts_at is null or p_starts_at <= now() then
      raise exception 'slot_not_found' using errcode = 'P0002';
    end if;
    select * into v_spec from specialists where active and meet_url is not null order by created_at limit 1;
    if v_spec.user_id is null then
      raise exception 'slot_not_found' using errcode = 'P0002';
    end if;
    insert into appointment_slots (specialist_id, starts_at, ends_at, created_by)
    values (v_spec.user_id, p_starts_at, p_starts_at + interval '20 minutes', v_user)
    on conflict (specialist_id, starts_at) do nothing;
    select * into v_slot from appointment_slots
     where specialist_id = v_spec.user_id and starts_at = p_starts_at
     for update;
  else
    select * into v_slot from appointment_slots where id = p_slot_id for update;
  end if;

  if v_slot.id is null then
    raise exception 'slot_not_found' using errcode = 'P0002';
  end if;
  -- The list offers times at least an hour ahead; half an hour of grace
  -- here covers a customer who sat on the confirm screen, and stops anyone
  -- calling this directly from taking a time the specialist cannot prepare
  -- for. App Review only needs the time not to have passed.
  -- (Kept out of the IF: plpgsql would read the CASE's THEN as the IF's.)
  v_lead := case when v_review then interval '0' else interval '30 minutes' end;
  if v_slot.starts_at <= now() + v_lead then
    raise exception 'slot_past' using errcode = 'P0001';
  end if;
  -- A slot of a specialist who has stepped back, or has no room to meet in,
  -- is not offered by the list and must not be bookable around it either.
  if not exists (
    select 1 from specialists where user_id = v_slot.specialist_id and active and meet_url is not null
  ) then
    raise exception 'slot_not_found' using errcode = 'P0002';
  end if;
  if exists (select 1 from appointments where slot_id = v_slot.id and status <> 'cancelled') then
    raise exception 'slot_taken' using errcode = 'P0001';
  end if;

  select id into v_thread from chat_threads
   where user_id = v_user and kind = 'human' and status <> 'closed'
   order by created_at desc limit 1;
  if v_thread is null then
    insert into chat_threads (user_id, kind) values (v_user, 'human') returning id into v_thread;
  end if;

  insert into appointments (slot_id, user_id, specialist_id, starts_at, ends_at, topic, note, thread_id, is_review)
  values (v_slot.id, v_user, v_slot.specialist_id, v_slot.starts_at, v_slot.ends_at, p_topic, v_note, v_thread, v_review)
  returning * into v_row;

  insert into chat_messages (thread_id, sender_type, sender_id, body)
  values (
    v_thread, 'user', v_user,
    '📅 Đặt lịch gặp chuyên viên · ' || appointment_when_vn(v_slot.starts_at)
      || E'\nChủ đề: ' || appointment_topic_vn(p_topic)
      || coalesce(E'\nGhi chú: ' || v_note, '')
  );

  return v_row;
exception
  when unique_violation then
    raise exception 'slot_taken' using errcode = 'P0001';
end;
$$;
