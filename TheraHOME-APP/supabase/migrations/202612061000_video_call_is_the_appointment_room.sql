-- A booked visit with a specialist now happens as a VIDEO CALL INSIDE THE
-- APP (LiveKit); the Google Meet room stays as the fallback (owner,
-- 2026-12-06: "gọi video trong app là chính, link gg meet chỉ dự phòng").
--
-- What changes for a customer:
--   - They can start a call only around one of their own booked visits:
--     from ten minutes before it starts until five minutes after it ends,
--     the same window `appointment_join_url` already opens the Meet room in.
--     Outside it there is no call button, and this function refuses anyway.
--   - Video only. Voice calling is gone (owner, same day: "ko làm gọi voice
--     nữa"). Staff keep the old freedom; only their console calls out.
--   - No plan or minute allowance any more. The visit IS the gate, and the
--     LiveKit free tier (5,000 participant-minutes, 50 GB) is far above what
--     the number of visits can use. That is the owner's call too: "với số
--     lịch hẹn ko nhiều tôi nghĩ gói free là đủ".
--   - Once a call for that visit has been answered and lasted a minute, the
--     visit is marked 'completed'. That closes the window for a second call
--     and the Meet room alike, moves the visit to "Lịch sử · Đã gặp", and
--     needs no app change to do it. A call that drops inside the first
--     minute does not count, so the customer can ring again; staff can always
--     call back from the console.
--
-- App Review (account_type 'review') bypasses every gate, as everywhere: it
-- may call without a visit, and its own visits are never auto-completed.

alter table public.calls
  add column if not exists appointment_id uuid references public.appointments(id) on delete set null;

create index if not exists calls_appointment_id_idx on public.calls (appointment_id) where appointment_id is not null;

/** The visit whose room is open for this customer right now, if any. */
create or replace function public.live_appointment_for(p_user uuid)
returns public.appointments
language sql
stable
security definer
set search_path = public
as $$
  select a.*
    from appointments a
   where a.user_id = p_user
     and a.status = 'booked'
     and (a.is_review
          or now() between a.starts_at - interval '10 minutes' and a.ends_at + interval '5 minutes')
   order by a.is_review, a.starts_at
   limit 1
$$;

revoke all on function public.live_appointment_for(uuid) from public, anon, authenticated;

create or replace function public.start_call(p_thread_id uuid default null, p_callee_id uuid default null, p_media text default 'video')
returns public.calls
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_is_staff boolean := 'admin' = any (public.current_web_roles()) or 'cskh' = any (public.current_web_roles());
  v_is_review boolean;
  v_holds_line boolean;
  v_thread_owner uuid;
  v_thread uuid := p_thread_id;
  v_appointment public.appointments;
  v_id uuid := gen_random_uuid();
  v_call public.calls;
begin
  if v_user is null then
    raise exception 'auth_required' using errcode = '28000';
  end if;
  if p_media not in ('audio', 'video') then
    raise exception 'bad_media' using errcode = '22023';
  end if;

  select account_type = 'review' into v_is_review from profiles where id = v_user;
  v_is_review := coalesce(v_is_review, false);

  if p_callee_id is not null then
    if not v_is_staff then
      raise exception 'staff_required' using errcode = '42501';
    end if;
    select user_id into v_thread_owner from chat_threads where id = p_thread_id;
    if v_thread_owner is null or v_thread_owner <> p_callee_id then
      raise exception 'callee_not_in_thread' using errcode = '42501';
    end if;
    -- Staff calling a customer during that customer's visit: the call is the
    -- visit, so it completes it like a call the customer started.
    v_appointment := public.live_appointment_for(p_callee_id);
  elsif not v_is_staff then
    if p_media <> 'video' then
      raise exception 'video_only' using errcode = '22023';
    end if;
    v_appointment := public.live_appointment_for(v_user);
    if v_appointment.id is null and not v_is_review then
      raise exception 'no_live_appointment' using errcode = '22023';
    end if;
    v_thread := coalesce(v_thread, v_appointment.thread_id);
  end if;

  v_holds_line := not v_is_review;

  perform public.expire_stale_calls();

  begin
    insert into calls (id, room_name, caller_id, callee_id, thread_id, holds_line, media, appointment_id)
    values (v_id, 'call_' || replace(v_id::text, '-', ''), v_user, p_callee_id, v_thread, v_holds_line, p_media, v_appointment.id)
    returning * into v_call;
  exception when unique_violation then
    insert into calls (room_name, caller_id, callee_id, thread_id, status, holds_line, media, end_reason, ended_at, appointment_id)
    values ('call_' || replace(gen_random_uuid()::text, '-', ''), v_user, p_callee_id, v_thread,
            'busy', false, p_media, 'busy', now(), v_appointment.id)
    returning * into v_call;
    perform public.log_call_to_thread(v_call);
  end;

  return v_call;
end;
$$;

revoke all on function public.start_call(uuid, uuid, text) from public, anon;
grant execute on function public.start_call(uuid, uuid, text) to authenticated;

-- Whatever path ends the call (either side hanging up, a dropped connection
-- reconciled later), the row reaches 'ended' with its duration filled in.
-- That is the one moment to judge whether the visit happened.
create or replace function public.complete_appointment_after_call()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.appointment_id is not null
     and new.status = 'ended'
     and new.answered_at is not null
     and coalesce(new.duration_seconds, 0) >= 60 then
    update appointments
       set status = 'completed'
     where id = new.appointment_id
       and status = 'booked'
       and not is_review;
  end if;
  return new;
end;
$$;

revoke all on function public.complete_appointment_after_call() from public, anon, authenticated;

drop trigger if exists complete_appointment_after_call on public.calls;
create trigger complete_appointment_after_call
  after update of status on public.calls
  for each row
  when (new.status = 'ended' and old.status is distinct from 'ended')
  execute function public.complete_appointment_after_call();
