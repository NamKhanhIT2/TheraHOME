-- The specialist side of a visit call is the two ADMIN accounts and nobody
-- else (owner, 2026-12-06: "máy chuyên viên gọi với người dùng sẽ là tài
-- khoản của 2 admin"). Those are the `web_access_contacts` rows carrying the
-- 'admin' role — khanha1k59@gmail.com and hoankenny2002@gmail.com today.
--
-- Before this, a customer's call rang every staff account (`staff_user_ids`,
-- which also takes the password CSKH accounts support@therahomeai.com and
-- cskh01@thera.local), and any of them could answer or call a customer.
-- `staff_user_ids` itself is untouched: support-chat pushes still go to all
-- staff. Only calls move to `call_answerer_ids`.
--
-- Read by: answer_call and start_call below, and the Edge Functions
-- dispatch-push (mode 'call') and dispatch-voip-push, which ring and unring
-- exactly these accounts.

create or replace function public.call_answerer_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select w.claimed_by_user_id
    from public.web_access_contacts w
   where w.disabled = false
     and w.claimed_by_user_id is not null
     and 'admin' = any (w.roles)
$$;

revoke all on function public.call_answerer_ids() from public, anon, authenticated;
grant execute on function public.call_answerer_ids() to service_role;

/** Whether the signed-in account is one of the two that take calls. */
create or replace function public.is_call_answerer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.call_answerer_ids() x where x = (select auth.uid()))
$$;

revoke all on function public.is_call_answerer() from public, anon;
grant execute on function public.is_call_answerer() to authenticated;

create or replace function public.answer_call(p_call_id uuid)
returns public.calls
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_is_answerer boolean := public.is_call_answerer();
  v_call public.calls;
begin
  if v_user is null then raise exception 'auth_required' using errcode = '28000'; end if;
  select * into v_call from calls where id = p_call_id for update;
  if v_call.id is null then raise exception 'call_not_found' using errcode = 'P0002'; end if;
  if v_call.caller_id = v_user then raise exception 'not_the_callee' using errcode = '42501'; end if;
  if not coalesce(((v_call.callee_id is null and v_is_answerer) or v_call.callee_id = v_user), false) then
    raise exception 'not_the_callee' using errcode = '42501';
  end if;
  -- A native event may be replayed after the in-app answer completed.
  if v_call.status = 'accepted' and v_call.answered_by = v_user then return v_call; end if;
  if v_call.status <> 'ringing' then raise exception 'call_not_ringing' using errcode = 'P0002'; end if;
  if v_call.created_at <= now() - interval '45 seconds' then
    update calls set status = 'missed', end_reason = 'timeout', ended_at = now(), duration_seconds = 0
      where id = p_call_id returning * into v_call;
    perform public.log_call_to_thread(v_call);
    return v_call;
  end if;
  update calls set status = 'accepted', answered_by = v_user, answered_at = now()
    where id = p_call_id returning * into v_call;
  return v_call;
end;
$$;

revoke all on function public.answer_call(uuid) from public, anon;
grant execute on function public.answer_call(uuid) to authenticated;

-- start_call as in 202612061000, except that calling a customer OUT is for
-- the two admins only. A non-admin staff account is still not a customer:
-- it gets no visit gate, and no way to call anyone.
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
    if not public.is_call_answerer() then
      raise exception 'staff_required' using errcode = '42501';
    end if;
    select user_id into v_thread_owner from chat_threads where id = p_thread_id;
    if v_thread_owner is null or v_thread_owner <> p_callee_id then
      raise exception 'callee_not_in_thread' using errcode = '42501';
    end if;
    v_appointment := public.live_appointment_for(p_callee_id);
  elsif v_is_staff then
    raise exception 'staff_cannot_call_the_line' using errcode = '42501';
  else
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
