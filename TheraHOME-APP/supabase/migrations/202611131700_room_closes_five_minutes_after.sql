-- Every customer joins the same Meet room (one specialist, one link —
-- owner, 2026-11-13). With the link handed out until 30 minutes after a
-- visit, the 16:00 customer could still knock at 16:35, in the middle of the
-- 16:30 visit. The owner asked for 5 minutes instead.
--
-- Also tells "too late" apart from "too early": both used to say
-- room_not_open_yet, which the app turns into "the room opens 10 minutes
-- before", wrong for a visit that is over.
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
  if not v_row.is_review then
    if now() < v_row.starts_at - interval '10 minutes' then
      raise exception 'room_not_open_yet' using errcode = 'P0001';
    end if;
    if now() > v_row.ends_at + interval '5 minutes' then
      raise exception 'room_closed' using errcode = 'P0001';
    end if;
  end if;
  select meet_url into v_url from specialists where user_id = v_row.specialist_id;
  if v_url is null then
    raise exception 'no_room' using errcode = 'P0002';
  end if;
  return v_url;
end;
$$;
