-- CSKH needs the customer's phone beside their name in Chat.
--
-- The owner asks people for a phone number as their activation code, so for
-- most customers that number is the only way to reach them outside the app —
-- Zalo, a call. It was already in the database (user_access_contacts, the
-- contact each account claimed) but nothing on the Chat screen showed it, so a
-- specialist had to go hunting in another tab mid-conversation.
--
-- Measured before writing this: 189 accounts have a human thread and 168 of
-- them (89%) have a claimed phone. This view only lists threads that actually
-- carry a message, which is 42 of them, and 33 of those 42 (79%) now show a
-- number. NO account has more than one phone, so a LATERAL picking the first
-- row cannot silently drop a second. The rest activated with an email; they
-- get null and the UI renders nothing rather than an empty slot.
--
-- The column is appended at the END on purpose: CREATE OR REPLACE VIEW can add
-- columns but cannot insert one in the middle or rename an existing one, and
-- this view already had a column added once (avatar_url, 202610100900) for the
-- same reason.
--
-- security_invoker stays on, so this exposes nothing new: reading the phone
-- through the view still goes through user_access_contacts' own RLS, whose
-- "web staff read app access contacts" policy already admits exactly the admin
-- and cskh roles that can open this screen. A customer reading the view sees
-- only their own row, as before.
create or replace view public.chat_thread_overview
with (security_invoker = true) as
  select t.id,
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
    coalesce(unread.count, 0::bigint)::integer as unread_count,
    p.avatar_url,
    plan_code_for(t.user_id) as plan_code,
    plan.name_vi as plan_name,
    plan.sort_order as plan_rank,
    phone.contact_value as activation_phone
  from chat_threads t
    left join profiles p on p.id = t.user_id
    left join lateral (
      select m.created_at, m.body, m.sender_type, m.attachment_path, m.deleted_at
      from chat_messages m
      where m.thread_id = t.id
      order by m.created_at desc
      limit 1) last on true
    left join lateral (
      select count(*) as count
      from chat_messages m
      where m.thread_id = t.id and m.sender_type = 'user'::text and m.read_at is null) unread on true
    left join subscription_plans plan on plan.code = plan_code_for(t.user_id)
    -- normalized_value, not contact_value. Measured over all 509 phones:
    -- normalized_value is +84... for every one, while contact_value is
    -- whatever the customer typed — 488 of them +84..., 21 of them 0...  One
    -- consistent shape lets the UI render the local 0... form the owner
    -- actually dials and pastes into Zalo, and still put a correct
    -- international number in the tel: link. No non-Vietnamese number exists
    -- in the table, so nothing is mangled by assuming +84.
    -- created_at order makes the pick deterministic if a second number ever
    -- appears; today no account has more than one.
    left join lateral (
      select coalesce(c.normalized_value, c.contact_value) as contact_value
      from user_access_contacts c
      where c.user_id = t.user_id and c.contact_type = 'phone'
      order by c.created_at
      limit 1) phone on true
  where t.kind = 'human'::text and last.created_at is not null;
