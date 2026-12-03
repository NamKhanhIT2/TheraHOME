-- Bài TheraHOME mới đăng bắt đầu ở 15 lượt thích.
--
-- Owner's call, 2026-12-03, made after being told plainly what it is: the
-- count a reader sees is not 15 real people, and on a health brand that sells
-- trust, a brand-new post already showing 15 hearts is noticeable. Honest
-- alternatives were offered first — pin the post, have the real team tap like,
-- hide the counter below 5 — and the owner chose this. It is their store.
-- Writing the reasoning down so whoever finds this number later knows it was a
-- decision and not a bug.
--
-- Set here rather than in the web client because this RPC is the only way an
-- official post is created (`createOfficialPost` in TheraHOME-WEB/src/lib/db.ts
-- calls nothing else), so one place covers every path and no app build is
-- needed.
--
-- The counter stays live after this: `bump_post_likes` does
-- `likes_count = likes_count + 1` on each new row in post_likes rather than
-- recounting, so a real like makes it 16, and an un-like takes it back to 15.
-- It will never fall below 15, which is the point and also the giveaway.
--
-- Only this insert changes; every check above it is untouched.
create or replace function public.create_official_community_post(
  p_title text,
  p_text text,
  p_notify boolean default false,
  p_target_markets text[] default null::text[],
  p_title_us text default null::text,
  p_text_us text default null::text,
  p_title_malay text default null::text,
  p_text_malay text default null::text
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_post_id uuid;
  -- Thay số này là đổi được mức khởi điểm cho mọi bài TheraHOME về sau.
  c_seed_likes constant integer := 15;
begin
  if not (
    'admin' = any(public.current_web_roles())
    or 'cskh' = any(public.current_web_roles())
  ) then
    raise exception 'staff_required';
  end if;

  if nullif(btrim(p_title), '') is null or nullif(btrim(p_text), '') is null then
    raise exception 'title_and_content_required';
  end if;

  if 'US' = any(p_target_markets) and (nullif(btrim(p_title_us), '') is null or nullif(btrim(p_text_us), '') is null) then
    raise exception 'us_content_required';
  end if;

  if 'MALAY' = any(p_target_markets) and (nullif(btrim(p_title_malay), '') is null or nullif(btrim(p_text_malay), '') is null) then
    raise exception 'malay_content_required';
  end if;

  insert into public.community_posts (
    is_official, author_name, title, text, notify_enabled,
    target_markets, title_us, text_us, title_malay, text_malay,
    likes_count
  )
  values (
    true, 'TheraHOME', btrim(p_title), btrim(p_text), coalesce(p_notify, false),
    p_target_markets,
    nullif(btrim(p_title_us), ''), nullif(btrim(p_text_us), ''),
    nullif(btrim(p_title_malay), ''), nullif(btrim(p_text_malay), ''),
    c_seed_likes
  )
  returning id into v_post_id;
  return v_post_id;
end;
$function$;
