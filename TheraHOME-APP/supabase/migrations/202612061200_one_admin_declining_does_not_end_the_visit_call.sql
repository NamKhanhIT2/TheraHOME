-- Two fixes to visit calls found by an audit of the call flow (2026-12-06).
--
-- 1. ONE ADMIN'S DECLINE NO LONGER ENDS THE CALL FOR EVERYONE.
--    A customer's call rings both admin phones. Pressing Decline on one of
--    them called end_call('declined'), which ended the row: the customer saw
--    "Cuộc gọi bị từ chối" and the other admin's phone stopped ringing, even
--    though they might have been about to answer. A team line does not work
--    like that, and Messenger's group ring does not either.
--    Now a decline from an admin on a call to the line only records that
--    admin in `declined_by`; the call keeps ringing on the other phone. When
--    every admin has declined, the call ends as 'declined' exactly as before.
--    The app already stops ringing locally on decline (dismissCall), and it
--    sends no cancel push for a call that is still ringing, so nothing in the
--    app has to change for this.
--
-- 2. A DEAD CONNECTION NO LONGER COUNTS AS A CONVERSATION.
--    When one side's app dies mid-call, the survivor waits for LiveKit to
--    notice (~15 s) and then for the peer to come back (30 s) before ending
--    the row, and `duration_seconds` includes that wait. A 20-second call
--    could therefore cross the one-minute line and mark the visit
--    'completed', hiding the call button from a customer who never really
--    talked to anyone. The trigger now discounts 45 s for calls that ended on
--    a timeout rather than a hang-up.

alter table public.calls
  add column if not exists declined_by uuid[] not null default '{}';

create or replace function public.end_call(p_call_id uuid, p_status text default 'ended', p_reason text default 'hangup')
returns public.calls
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_is_staff boolean := 'admin' = any(public.current_web_roles()) or 'cskh' = any(public.current_web_roles());
  v_call public.calls;
  v_status text;
  v_reason text;
  v_declined uuid[];
begin
  if v_user is null then raise exception 'auth_required' using errcode = '28000'; end if;
  if p_status is null or p_status not in ('declined', 'missed', 'ended') then
    raise exception 'bad_status' using errcode = '22023';
  end if;
  select * into v_call from calls where id = p_call_id for update;
  if v_call.id is null then raise exception 'call_not_found' using errcode = 'P0002'; end if;
  if not coalesce((v_call.caller_id = v_user or v_call.callee_id = v_user or v_call.answered_by = v_user
    or (v_call.callee_id is null and v_is_staff and v_call.answered_by is null)), false) then
    raise exception 'not_a_participant' using errcode = '42501';
  end if;
  if v_call.status in ('declined', 'missed', 'busy', 'ended') then return v_call; end if;

  -- One admin declining a call to the line: stop only their phone, unless
  -- they were the last admin still able to pick up.
  if v_call.status = 'ringing' and v_call.callee_id is null and v_call.caller_id <> v_user
     and p_status = 'declined' then
    v_declined := array(select distinct x from unnest(v_call.declined_by || v_user) x);
    if exists (select 1 from public.call_answerer_ids() a where a <> all (v_declined)) then
      update calls set declined_by = v_declined where id = p_call_id returning * into v_call;
      return v_call;
    end if;
  end if;

  -- A caller's stale ring timer must not end a call someone just answered.
  if p_status = 'missed' and p_reason = 'timeout' and v_call.status = 'accepted' then return v_call; end if;
  v_status := case when v_call.status = 'accepted' then 'ended' else p_status end;
  v_reason := case when v_call.status = 'accepted' and p_reason = 'declined' then 'hangup' else p_reason end;
  if v_call.status = 'ringing' and v_call.caller_id = v_user and p_status = 'ended' and p_reason = 'hangup' then
    v_status := 'missed';
    v_reason := 'cancelled';
  end if;
  update calls set status = v_status, end_reason = v_reason, ended_at = now(),
    duration_seconds = case when answered_at is null then 0
      else greatest(0, extract(epoch from (now() - answered_at))::integer) end
    where id = p_call_id returning * into v_call;
  perform public.log_call_to_thread(v_call);
  return v_call;
end;
$$;

revoke all on function public.end_call(uuid, text, text) from public, anon;
grant execute on function public.end_call(uuid, text, text) to authenticated;

create or replace function public.complete_appointment_after_call()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  -- What was actually talked: a call that ended on a timeout carries the
  -- seconds spent waiting for a dead peer, about 45 of them.
  v_talked integer := coalesce(new.duration_seconds, 0)
    - case when new.end_reason in ('peer_timeout', 'connection_timeout', 'connection_failed') then 45 else 0 end;
begin
  if new.appointment_id is not null
     and new.status = 'ended'
     and new.answered_at is not null
     and v_talked >= 60 then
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
