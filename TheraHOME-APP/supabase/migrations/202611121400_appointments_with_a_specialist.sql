-- Đặt lịch gặp chuyên viên: a customer books a time, and at that time both
-- sides meet in the specialist's Google Meet room.
--
-- Why Meet and not the app's own calling: the owner did not want the call to
-- depend on infrastructure we run (LiveKit's free tier is ~5.000 participant
-- minutes a month, about 120 twenty-minute video visits). Meet costs nothing,
-- and since 06/2026 an iPhone joins from Safari with no app and no Google
-- account. So the app's part is only the booking, the reminder and the link.
--
-- Shape:
--   specialists         one row per staff member who takes visits: the name
--                       the customer sees and their permanent Meet link.
--   appointment_slots   a time a specialist has opened. Created by staff in
--                       the web console via `open_appointment_slots_for`.
--   appointments        a customer holding a slot. Written only through
--                       `book_appointment` / `cancel_appointment`.
--
-- The Meet link is never readable by a customer as a column. They get it
-- from `appointment_join_url`, and only from ten minutes before their own
-- visit until thirty after it ends. A permanent room is safe to share this
-- way because Meet makes anybody outside the specialist's account knock, and
-- the specialist lets them in: if the previous visit runs over, the next
-- customer waits in the lobby instead of walking into it.
--
-- App Review (`profiles.account_type = 'review'`) bypasses every gate here,
-- per the standing rule: no one-booking limit, no two-hour cancel cutoff, the
-- link at any time, and when no specialist has opened a slot it is offered
-- generated ones so the flow can be reviewed at all.

-- ── Specialists ─────────────────────────────────────────────────────────

create table if not exists public.specialists (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) between 1 and 80),
  title text check (title is null or length(title) <= 80),
  -- The room, in its canonical form. The console strips `?authuser=` and the
  -- like before saving, so the check can be strict.
  meet_url text check (meet_url is null or meet_url ~ '^https://meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.specialists enable row level security;

create policy "web staff manage specialists" on public.specialists
  for all using (
    'admin' = any (current_web_roles()) or 'cskh' = any (current_web_roles())
  ) with check (
    'admin' = any (current_web_roles()) or 'cskh' = any (current_web_roles())
  );

-- ── Slots ───────────────────────────────────────────────────────────────

create table if not exists public.appointment_slots (
  id uuid primary key default gen_random_uuid(),
  specialist_id uuid not null references public.specialists(user_id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint appointment_slots_order check (ends_at > starts_at),
  constraint appointment_slots_unique_start unique (specialist_id, starts_at)
);

create index if not exists appointment_slots_starts_idx on public.appointment_slots (starts_at);

alter table public.appointment_slots enable row level security;

create policy "web staff read slots" on public.appointment_slots
  for select using (
    'admin' = any (current_web_roles()) or 'cskh' = any (current_web_roles())
  );

-- ── Appointments ────────────────────────────────────────────────────────

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  -- Nullable so withdrawing a slot keeps the history of a cancelled booking
  -- on it; a slot with a live booking cannot be withdrawn (policy below).
  slot_id uuid references public.appointment_slots(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  specialist_id uuid not null references public.specialists(user_id),
  -- Copied from the slot so a visit keeps saying when it was even if the
  -- slot row is later tidied away.
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  topic text not null check (topic in ('pain', 'form', 'program', 'other')),
  note text check (note is null or length(note) <= 1000),
  status text not null default 'booked'
    check (status in ('booked', 'cancelled', 'completed', 'no_show')),
  cancelled_by text check (cancelled_by in ('customer', 'staff')),
  cancel_reason text check (cancel_reason is null or length(cancel_reason) <= 500),
  cancelled_at timestamptz,
  staff_note text,
  -- The customer's support thread, where the booking is announced and where
  -- the specialist's advice after the visit is written.
  thread_id uuid references public.chat_threads(id) on delete set null,
  is_review boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A slot is held by at most one live booking. Cancelling frees it; a visit
-- that happened (or was missed) keeps it.
create unique index if not exists appointments_one_per_slot
  on public.appointments (slot_id) where status <> 'cancelled';
create index if not exists appointments_user_idx on public.appointments (user_id, starts_at desc);
create index if not exists appointments_starts_idx on public.appointments (starts_at);

create or replace function public.touch_appointment()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists touch_appointment on public.appointments;
create trigger touch_appointment
  before update on public.appointments
  for each row execute function public.touch_appointment();

drop trigger if exists touch_specialist on public.specialists;
create trigger touch_specialist
  before update on public.specialists
  for each row execute function public.touch_appointment();

alter table public.appointments enable row level security;

create policy "customer reads own appointments" on public.appointments
  for select using (user_id = auth.uid());

create policy "web staff read appointments" on public.appointments
  for select using (
    'admin' = any (current_web_roles()) or 'cskh' = any (current_web_roles())
  );

-- Staff mark a visit done / missed and keep a note. Cancelling goes through
-- `cancel_appointment` instead, because it also has to tell the customer.
create policy "web staff update appointments" on public.appointments
  for update using (
    'admin' = any (current_web_roles()) or 'cskh' = any (current_web_roles())
  ) with check (
    'admin' = any (current_web_roles()) or 'cskh' = any (current_web_roles())
  );

-- An open slot may be withdrawn; one somebody holds may not.
create policy "web staff delete open slots" on public.appointment_slots
  for delete using (
    ('admin' = any (current_web_roles()) or 'cskh' = any (current_web_roles()))
    and not exists (
      select 1 from public.appointments a
       where a.slot_id = appointment_slots.id and a.status <> 'cancelled'
    )
  );

-- ── Helpers ─────────────────────────────────────────────────────────────

-- "Thứ Năm 14/11, 09:00" in Vietnam time — for the lines written into the
-- support thread, which staff read.
create or replace function public.appointment_when_vn(p_at timestamptz)
returns text
language sql
stable
set search_path = public
as $$
  select (array['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'])
           [extract(dow from p_at at time zone 'Asia/Ho_Chi_Minh')::int + 1]
         || ' ' || to_char(p_at at time zone 'Asia/Ho_Chi_Minh', 'DD/MM, HH24:MI');
$$;

create or replace function public.appointment_topic_vn(p_topic text)
returns text
language sql
stable
set search_path = public
as $$
  select case p_topic
    when 'pain' then 'Đau cổ, vai, lưng'
    when 'form' then 'Xem lại động tác'
    when 'program' then 'Hỏi về lộ trình'
    else 'Việc khác'
  end;
$$;

-- ── Customer RPCs ───────────────────────────────────────────────────────

-- The times a customer may pick. At least an hour ahead so the specialist
-- is not surprised, at most `p_days` ahead.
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
      join specialists sp on sp.user_id = s.specialist_id and sp.active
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
    select * into v_spec from specialists where active order by created_at limit 1;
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

-- Books a slot. One live booking per customer at a time (App Review
-- exempt). Writes a line into the customer's support thread so staff see it
-- in the Chat tab, unread, with the push the app sends after this returns.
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
    select * into v_spec from specialists where active order by created_at limit 1;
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
  if v_slot.starts_at <= now() then
    raise exception 'slot_past' using errcode = 'P0001';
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

-- Cancels a booking. The customer may cancel up to two hours before (App
-- Review any time); staff any time, with an optional reason the customer
-- reads in their support thread.
create or replace function public.cancel_appointment(p_id uuid, p_reason text default null)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_is_staff boolean := 'admin' = any (public.current_web_roles()) or 'cskh' = any (public.current_web_roles());
  v_row public.appointments;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_by text;
begin
  if v_user is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;

  select * into v_row from appointments where id = p_id for update;
  if v_row.id is null then
    raise exception 'appointment_not_found' using errcode = 'P0002';
  end if;

  if v_row.user_id = v_user then
    v_by := 'customer';
  elsif v_is_staff then
    v_by := 'staff';
  else
    raise exception 'not_yours' using errcode = '42501';
  end if;

  if v_row.status <> 'booked' then
    return v_row;
  end if;

  if v_by = 'customer' and not v_row.is_review and v_row.starts_at < now() + interval '2 hours' then
    raise exception 'too_late_to_cancel' using errcode = 'P0001';
  end if;

  update appointments
     set status = 'cancelled',
         cancelled_by = v_by,
         cancel_reason = left(v_reason, 500),
         cancelled_at = now()
   where id = p_id
  returning * into v_row;

  if v_row.thread_id is not null then
    insert into chat_messages (thread_id, sender_type, sender_id, body)
    values (
      v_row.thread_id,
      case when v_by = 'customer' then 'user' else 'specialist' end,
      v_user,
      case when v_by = 'customer'
        then '📅 Đã huỷ lịch hẹn · ' || appointment_when_vn(v_row.starts_at)
        else '📅 Lịch hẹn ' || appointment_when_vn(v_row.starts_at) || ' đã được huỷ.'
             || coalesce(E'\nLý do: ' || v_reason, '')
             || E'\nBạn có thể đặt một giờ khác trong ứng dụng.'
      end
    );
  end if;

  return v_row;
end;
$$;

-- The customer's own visits, newest first, with the specialist's name and
-- whether a room is set up — but not the room itself.
create or replace function public.my_appointments()
returns table (
  id uuid,
  starts_at timestamptz,
  ends_at timestamptz,
  topic text,
  note text,
  status text,
  cancelled_by text,
  cancel_reason text,
  specialist_name text,
  specialist_title text,
  has_room boolean,
  is_review boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.starts_at, a.ends_at, a.topic, a.note, a.status, a.cancelled_by, a.cancel_reason,
         sp.display_name, sp.title, sp.meet_url is not null, a.is_review
    from appointments a
    join specialists sp on sp.user_id = a.specialist_id
   where a.user_id = auth.uid()
   order by a.starts_at desc
   limit 50;
$$;

-- The Meet link, for the customer's own booked visit, from ten minutes
-- before it starts until thirty after it ends (App Review: any time).
create or replace function public.appointment_join_url(p_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.appointments;
  v_url text;
begin
  select * into v_row from appointments where id = p_id and user_id = auth.uid();
  if v_row.id is null then
    raise exception 'appointment_not_found' using errcode = 'P0002';
  end if;
  if v_row.status <> 'booked' then
    raise exception 'appointment_not_active' using errcode = 'P0001';
  end if;
  if not v_row.is_review
     and (now() < v_row.starts_at - interval '10 minutes' or now() > v_row.ends_at + interval '30 minutes') then
    raise exception 'room_not_open_yet' using errcode = 'P0001';
  end if;
  select meet_url into v_url from specialists where user_id = v_row.specialist_id;
  if v_url is null then
    raise exception 'no_room' using errcode = 'P0002';
  end if;
  return v_url;
end;
$$;

-- ── Staff RPC ───────────────────────────────────────────────────────────

-- Cuts [p_from, p_to) into visits of p_minutes for one specialist, skipping
-- any that would overlap a slot they already have. Returns how many were
-- created.
create or replace function public.open_appointment_slots_for(
  p_specialist uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_minutes integer default 20,
  p_gap_minutes integer default 10
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_at timestamptz := p_from;
  v_end timestamptz;
  v_made integer := 0;
begin
  if not ('admin' = any (public.current_web_roles()) or 'cskh' = any (public.current_web_roles())) then
    raise exception 'staff_only' using errcode = '42501';
  end if;
  if p_minutes not between 10 and 120 or p_gap_minutes not between 0 and 60 then
    raise exception 'bad_length' using errcode = '22023';
  end if;
  if p_to <= p_from or p_to - p_from > interval '14 hours' then
    raise exception 'bad_range' using errcode = '22023';
  end if;
  if not exists (select 1 from specialists where user_id = p_specialist and active) then
    raise exception 'specialist_not_found' using errcode = 'P0002';
  end if;

  loop
    v_end := v_at + make_interval(mins => p_minutes);
    exit when v_end > p_to;
    if v_at > now() and not exists (
      select 1 from appointment_slots
       where specialist_id = p_specialist
         and starts_at < v_end and ends_at > v_at
    ) then
      insert into appointment_slots (specialist_id, starts_at, ends_at, created_by)
      values (p_specialist, v_at, v_end, auth.uid());
      v_made := v_made + 1;
    end if;
    v_at := v_end + make_interval(mins => p_gap_minutes);
  end loop;

  return v_made;
end;
$$;

-- ── Account deletion ────────────────────────────────────────────────────

-- A deleted account must not leave a specialist waiting in an empty room.
create or replace function public.cancel_appointments_of_deleted_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    update appointments
       set status = 'cancelled', cancelled_by = 'customer',
           cancel_reason = 'Tài khoản đã xoá', cancelled_at = now()
     where user_id = new.id and status = 'booked' and starts_at > now();
  end if;
  return new;
end;
$$;

drop trigger if exists cancel_appointments_of_deleted_profile on public.profiles;
create trigger cancel_appointments_of_deleted_profile
  after update of deleted_at on public.profiles
  for each row execute function public.cancel_appointments_of_deleted_profile();

-- ── Grants ──────────────────────────────────────────────────────────────

revoke all on function public.open_appointment_slots(integer) from public, anon;
revoke all on function public.book_appointment(uuid, text, text, timestamptz) from public, anon;
revoke all on function public.cancel_appointment(uuid, text) from public, anon;
revoke all on function public.my_appointments() from public, anon;
revoke all on function public.appointment_join_url(uuid) from public, anon;
revoke all on function public.open_appointment_slots_for(uuid, timestamptz, timestamptz, integer, integer) from public, anon;
revoke all on function public.cancel_appointments_of_deleted_profile() from public, anon, authenticated;

grant execute on function public.open_appointment_slots(integer) to authenticated;
grant execute on function public.book_appointment(uuid, text, text, timestamptz) to authenticated;
grant execute on function public.cancel_appointment(uuid, text) to authenticated;
grant execute on function public.my_appointments() to authenticated;
grant execute on function public.appointment_join_url(uuid) to authenticated;
grant execute on function public.open_appointment_slots_for(uuid, timestamptz, timestamptz, integer, integer) to authenticated;

comment on table public.appointments is
  'Customer visits with a specialist, held in the specialist''s Google Meet room. Written only by book_appointment / cancel_appointment; staff mark completed / no_show from the web console.';
