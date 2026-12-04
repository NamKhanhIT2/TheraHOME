-- Day lessons can play from Mux, and the app records how much of a lesson
-- was actually watched (owner, 2026-12-04).
--
-- 1. WHERE THE VIDEO COMES FROM
--    `program_days.video_url_*` stays exactly as it is: a YouTube link, which
--    every build already in customers' hands knows how to play. A day that
--    ALSO has `mux_playback_id_*` plays from Mux in builds that know about
--    it (app/day/[dayId].tsx → src/components/day/MuxLessonPlayer.tsx).
--    Clearing the id sends that day back to YouTube with no build and no
--    update — that is the off switch.
--
--    Per market, the same way the YouTube columns work, with one difference:
--    a market with no Mux id of its own but WITH its own YouTube link keeps
--    its YouTube link. It must not fall back to the Vietnamese Mux video,
--    which is a different recording.
--
-- 2. HOW MUCH WAS WATCHED
--    `mark_day_watched` marks a day done on the first second of playback,
--    which says a customer opened the lesson, not that they followed it.
--    `day_video_watch` keeps one row per customer per day:
--      - `buckets`: which 10-second slices of the video have been played.
--        A slice counts once however many times it is replayed, so
--        `watched_sec` is seconds of the LESSON seen, not time spent.
--      - `watched_pct`: that as a share of the video's length.
--      - `last_position_sec`: where they stopped, so the player resumes.
--      - `sessions`: how many times they sat down to it.
--    Written only through `record_day_video_watch`, which the app calls when
--    playback pauses, ends, the app leaves the foreground, the screen closes,
--    and once a minute while playing. Deliberately not more often: the
--    project's ceiling is request COUNT (see docs/feature-notes.md,
--    2026-11-03), and a 28-minute lesson is ~30 calls this way.
--
--    Nothing here changes when a day counts as done.

alter table public.program_days
  add column if not exists mux_playback_id_vn text check (mux_playback_id_vn ~ '^[A-Za-z0-9_-]{8,}$'),
  add column if not exists mux_playback_id_us text check (mux_playback_id_us ~ '^[A-Za-z0-9_-]{8,}$'),
  add column if not exists mux_playback_id_malay text check (mux_playback_id_malay ~ '^[A-Za-z0-9_-]{8,}$');

create table if not exists public.day_video_watch (
  user_program_id uuid not null references public.user_programs(id) on delete cascade,
  program_day_id uuid not null references public.program_days(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Which video the slices below belong to. A lesson that is re-uploaded
  -- gets a new id, and slices of the old recording say nothing about it.
  playback_id text not null,
  duration_sec integer not null default 0 check (duration_sec between 0 and 14400),
  buckets smallint[] not null default '{}',
  watched_sec integer not null default 0,
  watched_pct smallint not null default 0 check (watched_pct between 0 and 100),
  max_position_sec integer not null default 0,
  last_position_sec integer not null default 0,
  sessions integer not null default 0,
  first_watched_at timestamptz not null default now(),
  last_watched_at timestamptz not null default now(),
  primary key (user_program_id, program_day_id)
);
create index if not exists day_video_watch_user_idx on public.day_video_watch (user_id);
create index if not exists day_video_watch_day_idx on public.day_video_watch (program_day_id);

alter table public.day_video_watch enable row level security;

drop policy if exists "own day_video_watch select" on public.day_video_watch;
create policy "own day_video_watch select" on public.day_video_watch
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "web admin cskh select all day_video_watch" on public.day_video_watch;
create policy "web admin cskh select all day_video_watch" on public.day_video_watch
  for select to authenticated
  using (('admin' = any (current_web_roles())) or ('cskh' = any (current_web_roles())));

create or replace function public.record_day_video_watch(
  p_user_program_id uuid,
  p_program_day_id uuid,
  p_playback_id text,
  p_duration_sec integer,
  p_position_sec integer,
  p_buckets integer[],
  p_new_session boolean default false
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_product text;
  v_duration integer;
  v_position integer;
  v_new smallint[];
  v_row day_video_watch%rowtype;
  v_same boolean;
  v_merged smallint[];
  v_watched integer;
begin
  select product_id into v_product
    from user_programs where id = p_user_program_id and user_id = auth.uid();
  if not found then
    raise exception 'not_authorized';
  end if;
  if not exists (select 1 from program_days where id = p_program_day_id and product_id = v_product) then
    raise exception 'day_not_in_program';
  end if;
  if p_playback_id is null or p_playback_id !~ '^[A-Za-z0-9_-]{8,}$' then
    raise exception 'bad_playback_id';
  end if;
  if coalesce(array_length(p_buckets, 1), 0) > 2000 then
    raise exception 'too_many_buckets';
  end if;

  v_duration := greatest(0, least(coalesce(p_duration_sec, 0), 14400));
  v_position := greatest(0, least(coalesce(p_position_sec, 0), v_duration));
  -- Slices past the end of the video are not slices of this video.
  select coalesce(array_agg(distinct b::smallint order by b::smallint), '{}')
    into v_new
    from unnest(coalesce(p_buckets, '{}')) as b
   where b between 0 and v_duration / 10;

  insert into day_video_watch (user_program_id, program_day_id, user_id, playback_id)
  values (p_user_program_id, p_program_day_id, auth.uid(), p_playback_id)
  on conflict (user_program_id, program_day_id) do nothing;

  select * into v_row from day_video_watch
   where user_program_id = p_user_program_id and program_day_id = p_program_day_id
     for update;

  v_same := v_row.playback_id = p_playback_id;
  select coalesce(array_agg(distinct x order by x), '{}')
    into v_merged
    from unnest((case when v_same then v_row.buckets else '{}'::smallint[] end) || v_new) as x;
  v_watched := cardinality(v_merged) * 10;
  if v_duration > 0 then
    v_watched := least(v_watched, v_duration);
  end if;

  update day_video_watch
     set playback_id = p_playback_id,
         duration_sec = case when v_duration > 0 then v_duration else duration_sec end,
         buckets = v_merged,
         watched_sec = v_watched,
         watched_pct = case
           when v_duration > 0 then least(100, round(100.0 * v_watched / v_duration))
           when v_same then watched_pct
           else 0
         end,
         max_position_sec = greatest(case when v_same then max_position_sec else 0 end, v_position),
         last_position_sec = v_position,
         sessions = (case when v_same then sessions else 0 end)
                    + (case when p_new_session or sessions = 0 or not v_same then 1 else 0 end),
         last_watched_at = now()
   where user_program_id = p_user_program_id and program_day_id = p_program_day_id;
end;
$$;

revoke execute on function public.record_day_video_watch(uuid, uuid, text, integer, integer, integer[], boolean) from public, anon;
grant execute on function public.record_day_video_watch(uuid, uuid, text, integer, integer, integer[], boolean) to authenticated;
