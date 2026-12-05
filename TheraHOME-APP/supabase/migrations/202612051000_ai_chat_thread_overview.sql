-- The console's chat list, for the AI assistant's threads (owner, 2026-12-05:
-- "trên web mục chat chỗ 'Chưa đọc' đổi thành AI để tôi kiểm soát luôn tin
-- nhắn của nó").
--
-- Same shape as chat_thread_overview, which serves the human threads, so the
-- web maps both with one function. Computed in Postgres for the same reason
-- that view exists: the browser should get one row per thread, not every
-- message ever written.
--
-- security_invoker: it reads through the caller's own RLS, where only
-- admin/cskh may see other people's threads ("web admin cskh select all
-- chat_threads" / "... chat_messages"). A customer selecting from it sees at
-- most their own thread.
create or replace view public.ai_chat_thread_overview
with (security_invoker = true) as
select
  t.id,
  t.user_id,
  t.created_at,
  p.full_name,
  p.email,
  p.language,
  p.country,
  last.created_at as last_message_at,
  last.body as last_body,
  last.sender_type as last_sender_type,
  last.attachment_path as last_attachment_path,
  last.deleted_at as last_deleted_at,
  coalesce(asked.count, 0)::integer as user_message_count,
  p.avatar_url,
  phone.contact_value as activation_phone
from chat_threads t
left join profiles p on p.id = t.user_id
left join lateral (
  select m.created_at, m.body, m.sender_type, m.attachment_path, m.deleted_at
  from chat_messages m
  where m.thread_id = t.id
  order by m.created_at desc
  limit 1
) last on true
left join lateral (
  select count(*) as count
  from chat_messages m
  where m.thread_id = t.id and m.sender_type = 'user'
) asked on true
left join lateral (
  select coalesce(c.normalized_value, c.contact_value) as contact_value
  from user_access_contacts c
  where c.user_id = t.user_id and c.contact_type = 'phone'
  order by c.created_at
  limit 1
) phone on true
where t.kind = 'ai' and last.created_at is not null;

revoke all on public.ai_chat_thread_overview from anon, authenticated;
grant select on public.ai_chat_thread_overview to authenticated;
