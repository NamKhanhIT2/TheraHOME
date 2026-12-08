-- A spoken COMMAND to the AI assistant ("mở cộng đồng", "ghi mức đau 4") is
-- carried out and leaves nothing in the chat (owner, 2026-12-04: "các câu ra
-- lệnh kiểu thực hiện hành động thì ko gửi tin nhắn vào màn chat mà thực hiện
-- hành động luôn").
--
-- The day's AI allowance is counted from the customer's own rows in
-- chat_messages (ai_chat_used_today). A command that stores no row would
-- therefore be free and uncounted — and since the assistant's answer comes
-- back in the function's response either way, "mở trang chủ, rồi viết cho tôi
-- một bài dài" would be an unmetered way to use the model. So every command
-- that is carried out leaves ONE row here, holding who and when and nothing
-- else, and ai_chat_used_today counts those too.
--
-- No text is kept: what was said is not needed to count it, and the point of
-- the feature is that a command is not a conversation.

create table if not exists public.ai_voice_commands (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists ai_voice_commands_user_created
  on public.ai_voice_commands (user_id, created_at desc);

-- Written by the chat-ai-reply Edge Function (service role) and read only
-- through ai_chat_used_today below. Nobody else has any business here, so
-- RLS is on with no policy at all.
alter table public.ai_voice_commands enable row level security;
revoke all on table public.ai_voice_commands from anon, authenticated;

/** One command carried out for this customer. Also drops their rows from
 * before yesterday: only today's are ever counted, and a table that is only
 * appended to grows for ever. */
create or replace function public.record_ai_voice_command(p_user_id uuid)
returns void
language sql security definer set search_path = public
as $$
  delete from public.ai_voice_commands
   where user_id = p_user_id and created_at < now() - interval '2 days';
  insert into public.ai_voice_commands (user_id) values (p_user_id);
$$;

revoke execute on function public.record_ai_voice_command(uuid) from public, anon, authenticated;
grant execute on function public.record_ai_voice_command(uuid) to service_role;

-- Same definition as 202610121800, plus the commands. `create or replace`
-- keeps the grants (authenticated only — see 202610131400).
create or replace function public.ai_chat_used_today()
returns integer
language sql stable security definer set search_path = public
as $$
  select (
    (select count(*)
       from public.chat_messages m
       join public.chat_threads t on t.id = m.thread_id
      where t.user_id = (select auth.uid())
        and t.kind = 'ai'
        and m.sender_type = 'user'
        and (m.created_at at time zone 'Asia/Ho_Chi_Minh')::date
          = (now() at time zone 'Asia/Ho_Chi_Minh')::date)
    +
    (select count(*)
       from public.ai_voice_commands c
      where c.user_id = (select auth.uid())
        and (c.created_at at time zone 'Asia/Ho_Chi_Minh')::date
          = (now() at time zone 'Asia/Ho_Chi_Minh')::date)
  )::integer
$$;
