-- Feed cộng đồng xếp theo mức độ tương tác, không còn thuần thời gian.
--
-- Trước đây app sắp xếp `pinned desc, created_at desc`, nên một bài hay đăng
-- lúc 2 giờ sáng trôi mất trước khi ai kịp thấy. Chủ muốn xếp kiểu Facebook:
-- bài được tương tác nhiều và còn mới thì nổi lên.
--
-- BA THỨ ĐƯỢC THÊM, VÀ VÌ SAO:
--
-- 1. `seed_likes` — ghi lại bao nhiêu lượt thích là mồi, không phải người thật.
--    Migration 202612031100 cho bài TheraHOME khởi điểm 15 tym. Nếu điểm xếp
--    hạng tính cả 15 lượt đó thì MỌI bài TheraHOME sẽ vĩnh viễn đứng trên gần
--    hết bài của khách, vì khách thật hiếm khi đạt 15 tym — cộng đồng thành
--    bảng tin một chiều. Chủ vẫn muốn khách NHÌN THẤY 15, chỉ là không muốn nó
--    quyết định thứ tự.
--
--    Dùng một cột thay vì trừ thẳng 15 trong công thức, vì trừ số cứng sẽ sai
--    lặng lẽ ngay khi ai đó đổi hằng `c_seed_likes`. Cột thì tự nói nó là gì.
--
-- 2. Trigger `protect_privileged_post_columns` phải giữ luôn cột mới. Nếu
--    không, một thành viên sửa bài của chính mình có thể gửi kèm seed_likes và
--    tự đẩy mình lên đầu feed. Mọi cột đếm khác trong hàm đó đã được giữ sẵn.
--
-- 3. View `community_feed_ranked` — công thức sống ở đây chứ không nằm trong
--    app, vì app KHÔNG CÓ OTA: mỗi lần chỉnh trọng số mà phải cắt build lại
--    thì sẽ không ai chỉnh. Để ở view thì sửa là có hiệu lực ngay.
--
--    `security_invoker` để RLS của `community_posts` vẫn áp nguyên: khách chỉ
--    thấy bài đã duyệt, nhân viên thấy tất cả. View không mở thêm gì.

alter table public.community_posts
  add column if not exists seed_likes integer not null default 0;

comment on column public.community_posts.seed_likes is
  'Số lượt thích mồi, không phải người thật. Trừ ra khi xếp hạng feed; vẫn tính vào likes_count mà khách nhìn thấy.';

-- RPC ghi luôn số mồi vào cột mới. Chỉ thêm một cột; mọi kiểm tra quyền và nội
-- dung phía trên giữ nguyên từng chữ.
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
    likes_count, seed_likes
  )
  values (
    true, 'TheraHOME', btrim(p_title), btrim(p_text), coalesce(p_notify, false),
    p_target_markets,
    nullif(btrim(p_title_us), ''), nullif(btrim(p_text_us), ''),
    nullif(btrim(p_title_malay), ''), nullif(btrim(p_text_malay), ''),
    c_seed_likes, c_seed_likes
  )
  returning id into v_post_id;
  return v_post_id;
end;
$function$;

-- Khoá cột mới lại khỏi tay thành viên, cùng chỗ với mọi cột đếm khác.
create or replace function public.protect_privileged_post_columns()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_staff boolean := ('admin' = any (public.current_web_roles()))
                  or ('cskh' = any (public.current_web_roles()));
begin
  -- `pg_trigger_depth() > 1` means this update came from one of our own
  -- triggers — `bump_post_likes` and `bump_post_comments` keep the counters
  -- that way, and freezing them here would silently stop every count.
  if auth.role() = 'service_role' or v_staff or pg_trigger_depth() > 1 then
    return new;
  end if;
  -- Everything a member may edit stays editable (the app only ever sends
  -- `text`). Everything that decides what a post IS comes back unchanged.
  new.status := old.status;
  new.is_official := old.is_official;
  new.pinned := old.pinned;
  new.pinned_markets := old.pinned_markets;
  new.target_markets := old.target_markets;
  new.likes_count := old.likes_count;
  new.comments_count := old.comments_count;
  new.saves_count := old.saves_count;
  new.seed_likes := old.seed_likes;
  new.author_id := old.author_id;
  new.author_name := old.author_name;
  new.author_avatar_url := old.author_avatar_url;
  return new;
end;
$function$;

-- Điểm xếp hạng.
--
-- (tương tác thật + 1) / (số giờ tuổi + 2)^1.5 — cùng họ với công thức "hot"
-- của Hacker News và Reddit. Cộng 1 để một bài chưa ai tương tác vẫn có điểm
-- dương và vẫn tụt dần theo tuổi, thay vì đứng yên ở 0 mãi mãi. Mũ 1.5 cho
-- một bài rơi khỏi đầu feed sau khoảng một ngày nếu không ai đụng vào.
--
-- Bình luận nặng gấp đôi lượt thích và lưu nặng gấp ba, vì chúng tốn công hơn
-- nên nói nhiều hơn về việc bài có đáng đọc không.
create or replace view public.community_feed_ranked
with (security_invoker = true) as
select p.*,
       (
         greatest(p.likes_count - p.seed_likes, 0)
         + 2 * coalesce(p.comments_count, 0)
         + 3 * coalesce(p.saves_count, 0)
         + 1
       )::numeric
       / power(extract(epoch from (now() - p.created_at)) / 3600.0 + 2, 1.5) as rank_score
from public.community_posts p;

comment on view public.community_feed_ranked is
  'community_posts kèm rank_score cho feed app. Sửa công thức ở đây là có hiệu lực ngay, không cần build app.';
