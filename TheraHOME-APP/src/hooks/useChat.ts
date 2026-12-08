// Phase 5: real chat — realtime threads for both the AI assistant (Claude,
// via the `chat-ai-reply` Edge Function) and the human specialist thread
// (scaffolding only — see CLAUDE.md for what still needs a Customer Care
// client to actually reply). Replaces the Phase 1 mock canned-reply logic
// in app/chat/ai.tsx and app/chat/human.tsx.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { supabase } from '@/lib/supabase';
import { invokeFunction } from '@/lib/invokeFunction';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import { useAppStore, type AppLanguage } from '@/store/useAppStore';
import { reportChatChannelStatus } from '@/lib/chatConnection';

export type ChatKind = 'ai' | 'human';

/** Finds (or creates) the user's single open thread of this kind. Threads
 * are never closed by the client today, so in practice this reuses the same
 * thread across app sessions. */
export function useChatThread(kind: ChatKind, userId: string | undefined) {
  return useQuery({
    queryKey: ['chat_thread', kind, userId],
    queryFn: async (): Promise<string> => {
      const { data: existing, error: selectError } = await supabase
        .from('chat_threads')
        .select('id')
        .eq('user_id', userId!)
        .eq('kind', kind)
        .neq('status', 'closed')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (selectError) throw selectError;
      if (existing) return existing.id;

      const { data: created, error: insertError } = await supabase
        .from('chat_threads')
        .insert({ user_id: userId!, kind })
        .select('id')
        .single();
      if (insertError) throw insertError;
      return created.id;
    },
    enabled: !!userId,
    staleTime: Infinity,
  });
}

export interface ChatMessageRow {
  id: string;
  senderType: 'user' | 'ai' | 'specialist';
  body: string;
  createdAt: string;
  attachmentPath: string | null;
  imageUrl: string | null;
  attachmentKind: 'image' | 'video' | null;
  readAt: string | null;
  editedAt: string | null;
  deletedAt: string | null;
  replyToMessageId: string | null;
  reactions: { id: string; userId: string; emoji: string }[];
  /** Set only on rows the outbox is still holding — a send in flight or one
   * that failed and is waiting for the user to retry. Server rows never
   * carry these, so `sendStatus` is also how a bubble knows it is local. */
  outboxId?: string;
  sendStatus?: 'sending' | 'failed';
}

const CHAT_PAGE_SIZE = 30;
type ChatMessagesPage = { messages: ChatMessageRow[]; nextOffset: number | null };
type ChatMessagesData = InfiniteData<ChatMessagesPage, number>;

export function useChatMessages(threadId: string | undefined) {
  const queryClient = useQueryClient();
  const key = ['chat_messages', threadId] as const;

  // Through useRealtimeSync rather than a bare .subscribe(): a socket the OS
  // suspended while the app was backgrounded used to stay dead, and nothing
  // refetched to cover what was written meanwhile, so the thread only caught
  // up when the user left the screen and came back (owner, 2026-09-07).
  useRealtimeSync({
    enabled: !!threadId,
    channelName: `chat_messages_${threadId}`,
    bind: (channel) =>
      channel
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'chat_messages', filter: `thread_id=eq.${threadId}` },
          () => queryClient.invalidateQueries({ queryKey: key }),
        )
        .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_message_reactions' }, () =>
          queryClient.invalidateQueries({ queryKey: key }),
        ),
    onSync: () => queryClient.invalidateQueries({ queryKey: key }),
    onConnectionChange: reportChatChannelStatus,
  });

  return useInfiniteQuery({
    queryKey: key,
    initialPageParam: 0,
    queryFn: async ({ pageParam }): Promise<ChatMessagesPage> => {
      const { data, error } = await supabase
        .from('chat_messages')
        .select('id, sender_type, body, created_at, attachment_path, read_at, edited_at, deleted_at, reply_to_message_id')
        .eq('thread_id', threadId!)
        .order('created_at', { ascending: false })
        .range(pageParam, pageParam + CHAT_PAGE_SIZE - 1);
      if (error) throw error;
      const ids = data.map((row) => row.id);
      const { data: reactions, error: reactionError } = ids.length
        ? await supabase.from('chat_message_reactions').select('id, message_id, user_id, emoji').in('message_id', ids)
        : { data: [], error: null };
      if (reactionError) throw reactionError;
      const attachmentPaths = data.flatMap((row) => row.attachment_path ? [row.attachment_path] : []);
      const signedUrlByPath = new Map<string, string>();
      if (attachmentPaths.length) {
        const { data: signedRows, error: signedError } = await supabase.storage.from('chat-attachments').createSignedUrls(attachmentPaths, 3600);
        if (signedError) throw signedError;
        for (const signed of signedRows) {
          if (signed.path && signed.signedUrl) signedUrlByPath.set(signed.path, signed.signedUrl);
        }
      }
      const messages = data.map((r) => {
        const attachmentKind = r.attachment_path?.match(/\.(mp4|mov|m4v|webm)(?:$|\?)/i) ? 'video' as const : r.attachment_path ? 'image' as const : null;
        return {
          id: r.id,
          senderType: r.sender_type as ChatMessageRow['senderType'],
          body: r.body,
          createdAt: r.created_at,
          attachmentPath: r.attachment_path,
          imageUrl: r.attachment_path ? signedUrlByPath.get(r.attachment_path) ?? null : null,
          attachmentKind,
          readAt: r.read_at,
          editedAt: r.edited_at,
          deletedAt: r.deleted_at,
          replyToMessageId: r.reply_to_message_id,
          reactions: (reactions ?? []).filter((reaction) => reaction.message_id === r.id).map((reaction) => ({
            id: reaction.id,
            userId: reaction.user_id,
            emoji: reaction.emoji,
          })),
        };
      });
      return { messages, nextOffset: data.length === CHAT_PAGE_SIZE ? pageParam + CHAT_PAGE_SIZE : null };
    },
    getNextPageParam: (lastPage) => lastPage.nextOffset,
    enabled: !!threadId,
  });
}

/** Sends a user message; for `kind: 'ai'` threads, also invokes the
 * `chat-ai-reply` Edge Function and waits for it to insert Claude's reply
 * (which then arrives at the caller through `useChatMessages`'s realtime
 * subscription, same as any other row). */
export interface SendChatMessageInput {
  body: string;
  attachmentPath?: string | null;
  attachmentLocalUri?: string | null;
  attachmentKind?: 'image' | 'video' | null;
  attachmentMimeType?: string | null;
  attachmentWidth?: number;
  attachmentHeight?: number;
  replyToMessageId?: string | null;
}

/**
 * Uploads any attachment, writes the row, and kicks off whatever the thread
 * kind needs afterwards. Deliberately a plain function, not a hook: both the
 * staff mutation below and the customer screens' outbox
 * (`src/hooks/useChatOutbox.ts`) have to perform exactly this work, and the
 * outbox has to be able to run it again on demand for a retry.
 *
 * Throws on anything that failed, so the caller can keep the message and
 * offer to send it again rather than losing what the user typed.
 */
export async function sendChatMessageRequest({
  threadId,
  userId,
  kind,
  senderType,
  input,
}: {
  threadId: string;
  userId: string;
  kind: ChatKind;
  senderType: 'user' | 'specialist';
  input: string | SendChatMessageInput;
  /** The id of the message that was written. Callers that only send and
   * forget ignore it; the form-review flow needs it, because the review row
   * has to point AT the clip rather than describe it. */
}): Promise<string> {
  const message: SendChatMessageInput = typeof input === 'string' ? { body: input } : input;
  const attachmentPath = message.attachmentPath ?? (message.attachmentLocalUri
    ? await uploadChatAttachment(userId, threadId, message.attachmentLocalUri, message.attachmentMimeType ?? undefined, message.attachmentWidth, message.attachmentHeight)
    : null);
  const { data: inserted, error } = await supabase
    .from('chat_messages')
    .insert({
      thread_id: threadId,
      sender_type: senderType,
      sender_id: userId,
      body: message.body,
      attachment_path: attachmentPath,
      reply_to_message_id: message.replyToMessageId ?? null,
    })
    .select('id')
    .single();
  if (error) throw error;

  if (kind !== 'ai') {
    void invokeFunction('dispatch-push', {
      mode: 'chat', threadId, senderType, preview: message.body || undefined, attachment: !message.body,
    });
  }

  return inserted.id;
}

/** What this build can do with an answer, sent along with the request so
 * the Edge Function only offers what the app can carry out. Omitted by every
 * caller except the AI chat screen. */
export interface AIReplyClient {
  /** Action version understood (`AI_ACTIONS_VERSION`); 0 or absent = none. */
  actions?: number;
  /** The question was spoken, so the answer will be read aloud. */
  voice?: boolean;
}

/** The function's response. The reply itself is also a `chat_messages` row
 * by now; it is repeated here so it can be read aloud without waiting for
 * the list to refetch. */
export interface AIReply {
  reply: string | null;
  /** False for the fixed "limit reached" / "connection trouble" messages. */
  answered: boolean;
  /** Unchecked — pass through `parseAiActions`. */
  actions: unknown;
}

/**
 * Asks the assistant to answer what is already in the thread.
 *
 * Separate from the send above on purpose. The user's message is written to
 * the database first and is safely there before Claude is even asked, so the
 * two have to be able to fail — and be retried — independently. Folded
 * together, a bubble read "sending…" for the whole time the model was
 * thinking, and retrying a failed answer would have posted the question
 * twice.
 */
export async function requestAIReply(threadId: string, client?: AIReplyClient): Promise<AIReply> {
  const { data, error } = await supabase.functions.invoke<{ reply?: unknown; answered?: unknown; actions?: unknown }>('chat-ai-reply', {
    body: { thread_id: threadId, ...(client ? { client } : {}) },
  });
  if (error) throw error;
  return {
    reply: typeof data?.reply === 'string' ? data.reply : null,
    answered: data?.answered === true,
    actions: data?.actions ?? null,
  };
}

/**
 * A SPOKEN turn on the AI thread: the words go to the function, which decides
 * what they were. A command ("mở cộng đồng", "ghi mức đau 4") comes back as
 * actions and leaves nothing in the chat (owner, 2026-12-04); a question is
 * stored — the customer's words and the answer — like any typed exchange.
 * `stored` says which happened, so the caller knows whether to refetch.
 *
 * Unlike a typed message this is not written to the thread first, so a
 * failure here loses nothing that was already shown: the caller hands the
 * words back to the composer.
 */
export async function requestAIVoiceTurn(threadId: string, text: string, actionsVersion: number): Promise<AIReply & { stored: boolean }> {
  const { data, error } = await supabase.functions.invoke<{ reply?: unknown; answered?: unknown; actions?: unknown; stored?: unknown }>('chat-ai-reply', {
    body: { thread_id: threadId, text, client: { actions: actionsVersion, voice: true } },
  });
  if (error) throw error;
  // A `chat-ai-reply` from before `text` (≤ v49) ignores the words and
  // answers the old history instead; it is also the only one that sends no
  // `stored`. Treated as a failure, so the screen hands the words back.
  if (typeof data?.stored !== 'boolean') throw new Error('chat-ai-reply does not take spoken turns');
  return {
    reply: typeof data?.reply === 'string' ? data.reply : null,
    answered: data?.answered === true,
    actions: data?.actions ?? null,
    stored: data.stored,
  };
}

/** `senderType` defaults to 'user' for the existing AI/patient-side callers;
 * the admin conversations thread passes 'specialist' so CSKH staff replies
 * post as the specialist instead of impersonating the patient. */
export function useSendChatMessage(threadId: string | undefined, userId: string | undefined, kind: ChatKind, senderType: 'user' | 'specialist' = 'user') {
  const queryClient = useQueryClient();
  const key = ['chat_messages', threadId] as const;
  return useMutation({
    onMutate: async (input: string | SendChatMessageInput) => {
      const message: SendChatMessageInput = typeof input === 'string' ? { body: input } : input;
      const previous = queryClient.getQueryData<ChatMessagesData>(key);
      const attachmentPath = message.attachmentPath ?? null;
      const attachmentKind = message.attachmentKind
        ?? (attachmentPath?.match(/\.(mp4|mov|m4v|webm)(?:$|\?)/i) ? 'video' : attachmentPath || message.attachmentLocalUri ? 'image' : null);
      const optimistic: ChatMessageRow = {
        id: `pending-${Date.now()}`,
        senderType,
        body: message.body,
        createdAt: new Date().toISOString(),
        attachmentPath,
        imageUrl: message.attachmentLocalUri ?? null,
        attachmentKind,
        readAt: null,
        editedAt: null,
        deletedAt: null,
        replyToMessageId: message.replyToMessageId ?? null,
        reactions: [],
      };

      queryClient.setQueryData<ChatMessagesData>(key, (current) => {
        if (!current) return current;
        return {
          ...current,
          pages: current.pages.map((page, index) => index === 0
            ? { ...page, messages: [optimistic, ...page.messages] }
            : page),
        };
      });
      return { previous };
    },
    mutationFn: async (input: string | SendChatMessageInput) => {
      await sendChatMessageRequest({ threadId: threadId!, userId: userId!, kind, senderType, input });
      if (kind === 'ai') await requestAIReply(threadId!);
    },
    onError: (_error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: key });
    },
  });
}

export async function editChatMessage(messageId: string, body: string): Promise<void> {
  const { error } = await supabase.from('chat_messages').update({ body, edited_at: new Date().toISOString() }).eq('id', messageId);
  if (error) throw error;
}

export async function deleteChatMessage(messageId: string): Promise<void> {
  const { error } = await supabase.from('chat_messages').update({ deleted_at: new Date().toISOString() }).eq('id', messageId);
  if (error) throw error;
}

export async function toggleChatReaction(messageId: string, userId: string, emoji: string, currentReaction?: { id: string; emoji: string }): Promise<void> {
  if (currentReaction?.emoji === emoji) {
    const { error } = await supabase.from('chat_message_reactions').delete().eq('id', currentReaction.id);
    if (error) throw error;
    return;
  }

  // The live RLS policy deliberately permits a user to insert/delete their
  // own reaction. Replacing an existing one with `upsert` follows the UPDATE
  // path and is rejected by that policy, so replace it through the permitted
  // delete + insert operations instead.
  if (currentReaction) {
    const { error: deleteError } = await supabase
      .from('chat_message_reactions')
      .delete()
      .eq('id', currentReaction.id);
    if (deleteError) throw deleteError;
  }
  const { error: insertError } = await supabase
    .from('chat_message_reactions')
    .insert({ message_id: messageId, user_id: userId, emoji });
  if (insertError) throw insertError;
}

export async function uploadChatAttachment(userId: string, threadId: string, uri: string, mimeType?: string | null, width?: number, height?: number): Promise<string> {
  const isVideo = mimeType?.startsWith('video/') ?? false;
  let uploadUri = uri;
  let uploadMimeType = mimeType;
  if (!isVideo && width && height && Math.max(width, height) > 1280) {
    const resize = width >= height ? { width: 1280 } : { height: 1280 };
    const optimized = await manipulateAsync(uri, [{ resize }], { compress: 0.8, format: SaveFormat.JPEG });
    uploadUri = optimized.uri;
    uploadMimeType = 'image/jpeg';
  }
  const extension = uploadMimeType === 'image/jpeg'
    ? 'jpg'
    : uploadUri.split('.').pop()?.split('?')[0]?.toLowerCase() || (isVideo ? 'mp4' : 'jpg');
  const path = `${userId}/${threadId}/${Date.now()}.${extension}`;
  const response = await fetch(uploadUri);
  const bytes = await response.arrayBuffer();
  const contentType = uploadMimeType ?? (extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : extension === 'mov' ? 'video/quicktime' : extension === 'mp4' || extension === 'm4v' ? 'video/mp4' : 'image/jpeg');
  const { error } = await supabase.storage.from('chat-attachments').upload(path, bytes, { contentType, cacheControl: '31536000' });
  if (error) throw error;
  return path;
}

/** Kept for existing callers outside the human specialist chat. */
export const uploadChatImage = uploadChatAttachment;

export async function markSpecialistMessagesRead(threadId: string): Promise<void> {
  const { error } = await supabase
    .from('chat_messages')
    .update({ read_at: new Date().toISOString() })
    .eq('thread_id', threadId)
    .eq('sender_type', 'specialist')
    .is('read_at', null);
  if (error) throw error;
}

/** Admin/cskh-side counterpart — marks the patient's messages as read once
 * staff opens the thread (RLS's "staff mark user messages read" policy). */
export async function markUserMessagesRead(threadId: string): Promise<void> {
  const { error } = await supabase
    .from('chat_messages')
    .update({ read_at: new Date().toISOString() })
    .eq('thread_id', threadId)
    .eq('sender_type', 'user')
    .is('read_at', null);
  if (error) throw error;
}

/** The patient a given `kind: 'human'` thread belongs to — used by the
 * admin thread screen's header, which (unlike the patient's own screen)
 * doesn't already know who it's talking to. */
export function useChatThreadPatient(threadId: string | undefined) {
  return useQuery({
    queryKey: ['chat_thread_patient', threadId],
    queryFn: async (): Promise<{ userId: string; fullName: string; avatarUrl: string | null }> => {
      const { data: thread, error } = await supabase.from('chat_threads').select('user_id').eq('id', threadId!).single();
      if (error) throw error;
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('full_name, avatar_url')
        .eq('id', thread.user_id)
        .maybeSingle();
      if (profileError) throw profileError;
      return { userId: thread.user_id, fullName: profile?.full_name ?? 'Người dùng', avatarUrl: profile?.avatar_url ?? null };
    },
    enabled: !!threadId,
  });
}

export interface AdminChatThreadRow {
  threadId: string;
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
}

/** All active patient↔specialist threads, for the admin/cskh "Chat" list —
 * `chat_threads`/`chat_messages`/`profiles` RLS already grants staff
 * (`current_web_roles()` returning 'admin'/'cskh') read access to every
 * row, not just their own, so this is a plain unfiltered query. Threads
 * with no messages yet (a patient opened the screen but never sent
 * anything — `useChatThread` creates the row eagerly) are left out; there's
 * nothing useful to show for them yet. */
export function useAdminChatThreads() {
  const queryClient = useQueryClient();
  const key = ['admin_chat_threads'] as const;

  useRealtimeSync({
    channelName: 'admin_chat_threads',
    bind: (channel) =>
      channel.on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages' }, () =>
        queryClient.invalidateQueries({ queryKey: key }),
      ),
    onSync: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  return useQuery({
    queryKey: key,
    queryFn: async (): Promise<AdminChatThreadRow[]> => {
      const { data: threads, error } = await supabase.from('chat_threads').select('id, user_id').eq('kind', 'human');
      if (error) throw error;
      if (!threads.length) return [];
      const threadIds = threads.map((t) => t.id);
      const { data: messages, error: messagesError } = await supabase
        .from('chat_messages')
        .select('thread_id, sender_type, body, attachment_path, created_at, read_at')
        .in('thread_id', threadIds)
        .order('created_at', { ascending: false });
      if (messagesError) throw messagesError;
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url')
        .in('id', threads.map((t) => t.user_id));
      if (profilesError) throw profilesError;
      const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));

      const lastMessageByThread = new Map<string, (typeof messages)[number]>();
      const unreadByThread = new Map<string, number>();
      for (const message of messages ?? []) {
        if (!lastMessageByThread.has(message.thread_id)) lastMessageByThread.set(message.thread_id, message);
        if (message.sender_type === 'user' && !message.read_at) {
          unreadByThread.set(message.thread_id, (unreadByThread.get(message.thread_id) ?? 0) + 1);
        }
      }

      return threads
        .filter((thread) => lastMessageByThread.has(thread.id))
        .map((thread) => {
          const last = lastMessageByThread.get(thread.id)!;
          const profile = profileById.get(thread.user_id);
          return {
            threadId: thread.id,
            userId: thread.user_id,
            fullName: profile?.full_name ?? 'Người dùng',
            avatarUrl: profile?.avatar_url ?? null,
            lastMessage: last.body || (last.attachment_path ? 'Đã gửi tệp đính kèm' : ''),
            lastMessageAt: last.created_at,
            unreadCount: unreadByThread.get(thread.id) ?? 0,
          };
        })
        .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
    },
    // A backstop, not the mechanism: the channel above delivers new messages
    // live, and useRealtimeSync refetches on every rejoin, so this only has
    // to cover a socket that died without ever reporting it. At 30s it was
    // the last periodic request left outside a call — 2.880 a day per open
    // staff screen, for a list that Realtime had already kept current.
    // Three minutes still notices a dead socket well inside a CSKH shift
    // (2026-11-04).
    refetchInterval: 180000,
  });
}

/**
 * Product rule: the TheraHOME specialist is always shown as available.
 *
 * No shared Realtime Presence channel is needed here.  A fixed channel name
 * can be reused while Fast Refresh is active, causing Supabase to reject
 * callbacks registered after the channel has subscribed.
 */
export function useSpecialistPresence(): boolean {
  return true;
}

export interface AISuggestedReply {
  id: string;
  text: string;
}

const FALLBACK_AI_SUGGESTIONS: Record<AppLanguage, AISuggestedReply[]> = {
  vi: [
    { id: 'fallback-1', text: 'Tôi thấy khó chịu khi tập' },
    { id: 'fallback-2', text: 'Đổi lịch nhắc tập' },
    { id: 'fallback-3', text: 'Lộ trình của tôi thế nào?' },
  ],
  en: [
    { id: 'fallback-1', text: 'I feel discomfort while exercising' },
    { id: 'fallback-2', text: 'Change my workout reminder' },
    { id: 'fallback-3', text: 'How is my roadmap going?' },
  ],
  ms: [
    { id: 'fallback-1', text: 'Saya rasa tidak selesa semasa bersenam' },
    { id: 'fallback-2', text: 'Tukar peringatan senaman saya' },
    { id: 'fallback-3', text: 'Bagaimana pelan saya setakat ini?' },
  ],
};

/** Admin-curated suggestion chips shown in the empty AI chat state, in the
 * viewer's app language (EN/MS column, VN fallback — the chips are what
 * the user SENDS, and the assistant replies in the language they write,
 * so a Vietnamese chip under an English UI would flip the whole thread).
 * Falls back to a small bundled list so the UI never shows nothing. */
export function useAISuggestedReplies() {
  const language = useAppStore((state) => state.language);
  return useQuery({
    queryKey: ['ai_suggested_replies', language],
    queryFn: async (): Promise<AISuggestedReply[]> => {
      const { data, error } = await supabase
        .from('ai_suggested_replies')
        .select('id, text, text_en, text_ms')
        .eq('active', true)
        .order('sort_order', { ascending: true });
      if (error) throw error;
      if (!data.length) return FALLBACK_AI_SUGGESTIONS[language];
      return data.map((row) => ({
        id: row.id,
        text: (language === 'en' ? row.text_en : language === 'ms' ? row.text_ms : null)?.trim() || row.text,
      }));
    },
    placeholderData: FALLBACK_AI_SUGGESTIONS[language],
    staleTime: 5 * 60 * 1000,
  });
}
