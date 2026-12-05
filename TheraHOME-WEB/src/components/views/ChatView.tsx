"use client";

// Real data: chat_threads / chat_messages (kind='human'), replying as
// sender_type='specialist' — the missing piece the mobile app's own
// CLAUDE.md flagged ("no specialist client exists yet"). Also tracks
// Presence on the specialist-presence channel while this screen is
// mounted, so the mobile app's useSpecialistPresence() indicator lights up
// for real. chat_messages is already in the supabase_realtime publication.
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import { deleteSpecialistMessage, editSpecialistMessage, fetchAIChatThreads, fetchChatThreads, fetchThreadMessages, markThreadMessagesRead, searchChatThreadIds, sendSpecialistMessage, toggleSpecialistReaction, uploadSpecialistChatImage } from "@/lib/db";
import type { ChatMessage, ChatThread } from "@/lib/adminMockData";
import { Avatar, inputStyle } from "@/components/ui/primitives";

/** Customer's app language + market at a glance, so the specialist answers
 * in the language the customer actually reads (the AI assistant follows the
 * same profiles.language; CSKH is a human, so it needs to be visible). */
const LANG_LABEL: Record<string, string> = { vi: "Tiếng Việt", en: "English", ms: "Bahasa Melayu" };
const MARKET_LABEL: Record<string, string> = { VN: "VN", US: "UK", MALAY: "ML" };
// "US" is the DB code for the UK/EU market; the label shown is "UK".
type ChatMarketFilter = "ALL" | "VN" | "US" | "MALAY";
const CHAT_MARKET_TABS: Array<[ChatMarketFilter, string]> = [
  ["ALL", "Mọi thị trường"],
  ["VN", "VN"],
  ["US", "UK"],
  ["MALAY", "ML"],
];
/** The customer's paid tier, or nothing.
 *
 * "Chuyên viên trả lời ưu tiên trong 2 giờ làm việc" and "Hỗ trợ ưu tiên
 * 24/7" are sold on the paywall, and until now the chat list gave no sign of
 * who had paid for them — so they were promises nobody could keep even
 * wanting to. This is the whole mechanism: see the badge, answer that one
 * first.
 */
function PlanBadge({ thread, compact = false }: { thread: ChatThread; compact?: boolean }) {
  if (!thread.planName) return null;
  return (
    <span
      title={`Khách đang dùng gói ${thread.planName} — ưu tiên trả lời`}
      style={{
        fontSize: compact ? 10.5 : 11.5,
        fontWeight: 700,
        padding: compact ? "1px 6px" : "2px 8px",
        borderRadius: 999,
        color: "#fff",
        background: "var(--color-primary)",
        whiteSpace: "nowrap",
      }}
    >
      {thread.planName}
    </span>
  );
}

/** The number this customer activated with, beside their name.
 *
 * The owner hands out a phone number as the activation code, so for most
 * customers this is the only way to reach them outside the app — Zalo, or a
 * call. It used to live two tabs away, which meant leaving the conversation
 * mid-sentence to find it. 168 of the 189 people with a thread have one;
 * the rest activated with an email and this renders nothing for them.
 *
 * A tel: link rather than plain text: it dials on a phone, prompts on a
 * desktop, and the digits stay selectable either way for pasting into Zalo. */
function PhoneBadge({ thread }: { thread: ChatThread }) {
  const intl = thread.activationPhone?.trim();
  if (!intl) return null;
  // Shown in the local 0... form, dialled in the international one. The view
  // hands over normalized_value, which is +84... for all 509 numbers in the
  // table (none is foreign), but +84900000000 is not what the owner types
  // into Zalo or reads down a phone — 0900000000 is. The owner's standing
  // note says the same thing: the local number is the correct one.
  // (Example number above is deliberately fake: this repo is public and the
  // real values here are customers' personal phone numbers.)
  const local = intl.startsWith("+84") ? "0" + intl.slice(3) : intl;
  return (
    <a
      href={`tel:${intl.replace(/[^+0-9]/g, "")}`}
      title={`${local} — số khách dùng để kích hoạt. Bấm để gọi, hoặc bôi đen để chép sang Zalo.`}
      onClick={(e) => e.stopPropagation()}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        fontSize: 12.5,
        fontWeight: 600,
        letterSpacing: "0.01em",
        padding: "2px 8px",
        borderRadius: 999,
        color: "var(--text-secondary)",
        background: "rgba(138,147,163,0.12)",
        textDecoration: "none",
        whiteSpace: "nowrap",
      }}
    >
      <Icon name="phone" size={12} color="var(--text-muted)" />
      {local}
    </a>
  );
}

function LangBadge({ thread, compact = false }: { thread: ChatThread; compact?: boolean }) {
  const lang = thread.language ?? "vi";
  const highlight = lang !== "vi";
  return (
    <span
      title={`Khách đọc app bằng ${LANG_LABEL[lang] ?? lang}${thread.country ? ` · thị trường ${MARKET_LABEL[thread.country] ?? thread.country}` : ""}`}
      style={{
        fontSize: compact ? 10.5 : 11.5,
        fontWeight: 700,
        padding: compact ? "1px 6px" : "2px 8px",
        borderRadius: 999,
        color: highlight ? "#B9860B" : "var(--text-muted)",
        background: highlight ? "rgba(185,134,11,0.12)" : "rgba(138,147,163,0.12)",
        whiteSpace: "nowrap",
      }}
    >
      {LANG_LABEL[lang] ?? lang}{thread.country && !compact ? ` · ${MARKET_LABEL[thread.country] ?? thread.country}` : ""}
    </span>
  );
}
import { Icon } from "@/components/ui/Icon";
import { FormReviewBanner } from "@/components/views/FormReviewBanner";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { pushToast } from "@/components/ui/Toast";

/** The line under the name in the list. Messenger, Zalo and Telegram all show
 * the same three things here, and the old version showed only the first: the
 * last message's text, marked as yours when you sent it, and described in
 * words when it has no text of its own — a photo-only reply used to leave the
 * row blank, which reads as "nothing happened" when something did. */
/** A placeholder id for a bubble drawn before the server has the message. */
function sendingId(): string {
  return `sending-${Date.now()}`;
}

function threadPreview(t: ChatThread): string {
  const body = t.lastDeleted
    ? "Tin nhắn đã được xoá"
    : t.lastBody || (t.lastAttachmentKind === "video" ? "[Video]" : t.lastAttachmentKind === "image" ? "[Hình ảnh]" : "");
  if (t.lastFrom !== "admin") return body;
  return t.aiQuestionCount !== undefined ? `TheraAI: ${body}` : `Bạn: ${body}`;
}

const menuItemStyle: CSSProperties = {
  display: "block",
  width: "100%",
  textAlign: "left",
  border: 0,
  background: "none",
  padding: "8px 6px",
  cursor: "pointer",
  fontFamily: "var(--font-family)",
  fontSize: 13,
  color: "var(--text-primary)",
};

/** "Hôm nay" / "Hôm qua" / "T2, 6/10" — the divider every chat app puts
 * between days, so a conversation spanning weeks does not read as one
 * unbroken afternoon. */
function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(today) - startOf(d)) / 86400000);
  if (days === 0) return "Hôm nay";
  if (days === 1) return "Hôm qua";
  if (days < 7) return d.toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "numeric" });
  return d.toLocaleDateString("vi-VN", { day: "numeric", month: "numeric", year: "numeric" });
}
function sameDay(a?: string, b?: string): boolean {
  if (!a || !b) return false;
  return new Date(a).toDateString() === new Date(b).toDateString();
}

/** Messages from one person inside this window are drawn as one cluster with
 * a single time under it, the way Messenger, Zalo and Telegram all do it. The
 * old screen stamped every single message with "09:11:40 10/10/2026" — the
 * seconds nobody reads, and the date already written on the day separator
 * three lines above. */
const GROUP_WINDOW_MS = 5 * 60 * 1000;

function sameGroup(a: ChatMessage | undefined, b: ChatMessage | undefined): boolean {
  if (!a || !b || a.from !== b.from) return false;
  if (!a.createdAt || !b.createdAt) return false;
  if (!sameDay(a.createdAt, b.createdAt)) return false;
  return Math.abs(new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) < GROUP_WINDOW_MS;
}

/** 09:11 — the clock only. The date is the day separator's job. */
function clock(iso?: string): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

/** Tallest the composer grows before it scrolls instead — about six lines. */
const COMPOSER_MAX_H = 132;

export function ChatView() {
  const [threads, setThreads] = useState<ChatThread[] | null>(null);
  /** Only the thread being read — the list no longer carries everybody's
   * messages, which is the whole point of the change. Stored WITH the id it
   * belongs to and read back through it, so a slow response for the thread
   * you just left can never paint itself into the one you just opened. */
  const [loaded, setLoaded] = useState<{ threadId: string; items: ChatMessage[] } | null>(null);
  const [searchHits, setSearchHits] = useState<Set<string> | null>(null);
  /** Messages drawn before the server has them. Keyed by thread for the same
   * reason `loaded` is: so one thread's draft can never appear in another. */
  const [sendingItems, setSendingItems] = useState<{ threadId: string; items: ChatMessage[] } | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; kind: "image" | "video" } | null>(null);
  /** A message landed while the reader was scrolled up. The view deliberately
   * does not jump to it — but something has to say it is there. */
  const [hasNewBelow, setHasNewBelow] = useState(false);
  const [canAskNotify, setCanAskNotify] = useState(false);
  /** Newest message instant already accounted for. Seeded on the first load
   * so opening the screen does not fire a notification per unread thread. */
  const seenUntilRef = useRef<string | null>(null);
  /** What the open thread held last time it loaded, so a refetch can tell an
   * arrival from a re-read of the same messages. */
  const lastLoadedRef = useRef<{ threadId: string; count: number } | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  // "AI" replaced "Chưa đọc" (owner, 2026-12-05): the customers'
  // conversations with TheraAI, read-only, so the owner can watch what the
  // assistant tells people. Unread was the least-used filter — the blue dots
  // and the tab title already show it.
  const [filter, setFilter] = useState<"all" | "ai">("all");
  const [aiThreads, setAiThreads] = useState<ChatThread[] | null>(null);
  const aiMode = filter === "ai";
  const filterRef = useRef(filter);
  useEffect(() => {
    filterRef.current = filter;
  }, [filter]);
  // Market filter (2026-09-06): `country` already rides along on every
  // thread, so a specialist who handles one market can work just that inbox
  // instead of scanning the badges. Threads whose customer never confirmed a
  // country have none, and are only shown under "Tất cả".
  const [marketFilter, setMarketFilter] = useState<ChatMarketFilter>("ALL");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ChatMessage | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [actionMessage, setActionMessage] = useState<ChatMessage | null>(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  /** Whether the reader is parked at the bottom of the conversation. Decides
   * if an arriving message should pull the view down with it. */
  const nearBottomRef = useRef(true);
  const activeIdRef = useRef<string | null>(null);
  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  function reloadMessages(threadId: string | null) {
    if (!threadId) return;
    fetchThreadMessages(threadId)
      .then((items) => {
        // An arrival is an external event, so the "new below" flag is decided
        // here rather than in a render pass: the thread grew, and the reader
        // is not at the bottom to see it.
        const prev = lastLoadedRef.current;
        const grew = prev?.threadId === threadId && items.length > prev.count;
        lastLoadedRef.current = { threadId, count: items.length };
        setLoaded({ threadId, items });
        if (grew && !nearBottomRef.current) setHasNewBelow(true);
      })
      .catch(() => pushToast("Không thể tải tin nhắn"));
  }

  function reloadAI() {
    fetchAIChatThreads()
      .then((ts) => {
        setAiThreads(ts);
        if (!activeIdRef.current && ts.length) setActiveId(ts[0].id);
      })
      .catch(() => pushToast("Không thể tải hội thoại với TheraAI"));
  }

  function reload() {
    if (filterRef.current === "ai") reloadAI();
    fetchChatThreads()
      .then((ts) => {
        setThreads(ts);
        if (!activeIdRef.current && ts.length) setActiveId(ts[0].id);
      })
      .catch(() => pushToast("Không thể tải danh sách chat"));
  }

  useEffect(() => {
    reload();
    void supabase.auth.getUser().then(({ data }) => setCurrentUserId(data.user?.id ?? null));

    const messagesChannel = supabase
      .channel("cskh-chat-messages")
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, (payload) => {
        reload();
        // Only re-read the open conversation when the change belongs to it;
        // a message in someone else's thread changes the list, not this pane.
        const row = (payload.new ?? payload.old) as { thread_id?: string } | null;
        if (!row?.thread_id || row.thread_id === activeIdRef.current) reloadMessages(activeIdRef.current);
      })
      .subscribe();
    // A reaction changes a bubble, never the list's preview or unread count.
    const reactionsChannel = supabase.channel("cskh-chat-reactions").on("postgres_changes", { event: "*", schema: "public", table: "chat_message_reactions" }, () => reloadMessages(activeIdRef.current)).subscribe();

    const presenceChannel = supabase.channel("specialist-presence");
    presenceChannel.subscribe((status) => {
      if (status === "SUBSCRIBED") presenceChannel.track({ role: "specialist" });
    });

    return () => {
      supabase.removeChannel(messagesChannel);
      supabase.removeChannel(reactionsChannel);
      supabase.removeChannel(presenceChannel);
    };
  }, []);

  // Message bodies are searched too, not just names: "ai hỏi về gối?" is the
  // question a specialist actually has, and the customer's name is the one
  // thing they do not know when they ask it.
  const needle = search.trim().toLowerCase();
  const source = aiMode ? aiThreads ?? [] : threads ?? [];
  const list = source.filter(
    (t) =>
      (marketFilter === "ALL" || t.country === marketFilter) &&
      (!needle ||
        t.user.toLowerCase().includes(needle) ||
        t.lastBody.toLowerCase().includes(needle) ||
        (searchHits?.has(t.id) ?? false)),
  );
  const active = source.find((t) => t.id === activeId);
  const settled = loaded?.threadId === activeId ? loaded.items : [];
  const inFlight = sendingItems?.threadId === activeId ? sendingItems.items : [];
  const messages = inFlight.length ? [...settled, ...inFlight] : settled;

  // Also depends on `active.unread`, which is the fix: this used to run only
  // when you SWITCHED threads, so a message arriving while you were reading
  // that very thread left its blue dot on. Marking read clears the flag, so
  // the effect settles after one pass instead of looping.
  useEffect(() => {
    if (!activeId || !active?.unread || aiMode) return;
    markThreadMessagesRead(activeId).then(reload).catch(() => pushToast("Không thể cập nhật trạng thái đã xem"));
  }, [activeId, active?.unread, aiMode]);

  // Searching message bodies has to happen in Postgres now: the browser only
  // holds the open conversation. Debounced, and every setState sits inside
  // the timer so none of it runs synchronously during the effect.
  useEffect(() => {
    const term = search.trim();
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      if (term.length < 2) {
        setSearchHits(null);
        return;
      }
      searchChatThreadIds(term)
        .then((ids) => { if (!cancelled) setSearchHits(new Set(ids)); })
        .catch(() => { if (!cancelled) setSearchHits(new Set()); });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [search]);

  // Load the conversation when the reader moves to another thread.
  useEffect(() => {
    reloadMessages(activeId);
  }, [activeId]);

  // Pin to the newest message. Opening a thread jumps straight to the bottom;
  // after that, arrivals only pull the view down while the reader is already
  // there — yanking someone who scrolled up to read history is worse than not
  // following at all. There was no scrolling of any kind before this, so a
  // 48-message thread opened on its oldest message every time.
  const lastMessageId = messages[messages.length - 1]?.id ?? "";
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    nearBottomRef.current = true;
  }, [activeId]);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (!nearBottomRef.current) return;
    // Assignment, not scrollTo({behavior:"smooth"}). Measured in Chrome on
    // this pane: the smooth form moved it zero pixels while a plain write
    // moved it the full 666 — so "follow the newest message" was quietly
    // doing nothing at all. The distances here are a line or two; nobody
    // misses the animation, and this always lands.
    el.scrollTop = el.scrollHeight;
  }, [lastMessageId, messages.length]);

  function jumpToLatest() {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    nearBottomRef.current = true;
    setHasNewBelow(false);
  }

  // ---- unread in the browser tab, and a desktop notification for arrivals.
  // The tab title is the half that needs no permission and so always works;
  // the Notification is the half that reaches someone looking elsewhere.
  const totalUnread = (threads ?? []).reduce((sum, t) => sum + (t.unreadCount ?? 0), 0);

  useEffect(() => {
    const original = document.title;
    document.title = totalUnread > 0 ? `(${totalUnread}) ${original.replace(/^\(\d+\)\s*/, "")}` : original.replace(/^\(\d+\)\s*/, "");
    return () => { document.title = original.replace(/^\(\d+\)\s*/, ""); };
  }, [totalUnread]);

  // Subscribed to, not read once: the Permissions API fires onchange when the
  // visitor grants or blocks notifications in browser settings, so the button
  // disappears the moment it stops being the right thing to offer. (Safari has
  // no permissions.query for notifications — hence the fallback read.)
  useEffect(() => {
    if (typeof Notification === "undefined") return;
    let cancelled = false;
    let status: PermissionStatus | null = null;
    const apply = () => { if (!cancelled) setCanAskNotify(Notification.permission === "default"); };
    const query = navigator.permissions?.query?.({ name: "notifications" as PermissionName });
    if (query) {
      query.then((s) => { status = s; s.onchange = apply; apply(); }).catch(apply);
    } else {
      queueMicrotask(apply);
    }
    return () => { cancelled = true; if (status) status.onchange = null; };
  }, []);

  useEffect(() => {
    if (!threads) return;
    const newest = threads.reduce<string | null>((max, t) => (t.lastMessageAt && (!max || t.lastMessageAt > max) ? t.lastMessageAt : max), null);
    const mark = seenUntilRef.current;
    seenUntilRef.current = newest;
    // First pass only records where we are: a screen that opens by firing one
    // notification per unread thread is a screen nobody leaves open.
    if (mark === null || !newest) return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;

    for (const t of threads) {
      if (!t.lastMessageAt || t.lastMessageAt <= mark) continue;
      // Only the customer's own messages, and not the thread already on
      // screen in a focused window — the reader can see that one.
      if (t.lastFrom !== "user") continue;
      if (t.id === activeIdRef.current && document.visibilityState === "visible") continue;
      const n = new Notification(t.user, { body: threadPreview(t), tag: t.id, icon: "/landing/logo.png" });
      n.onclick = () => { window.focus(); setActiveId(t.id); n.close(); };
    }
  }, [threads]);

  async function askNotifyPermission() {
    if (typeof Notification === "undefined") return;
    const result = await Notification.requestPermission();
    setCanAskNotify(result === "default");
    if (result === "denied") pushToast("Trình duyệt đã chặn thông báo cho trang này");
  }

  // A picked file used to be visible only as a tint on the paperclip and its
  // name in a tooltip — no way to see WHAT was attached, and no way to change
  // your mind short of sending it. Revoked on change so the blobs do not pile
  // up over a long shift.
  const attachmentUrl = useMemo(() => (attachment ? URL.createObjectURL(attachment) : null), [attachment]);
  useEffect(() => {
    if (!attachmentUrl) return;
    return () => URL.revokeObjectURL(attachmentUrl);
  }, [attachmentUrl]);

  function clearAttachment() {
    setAttachment(null);
    // Without this, picking the SAME file again fires no change event and the
    // attachment silently never comes back.
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  // The composer grows with the text instead of hiding it in a one-line box.
  useEffect(() => {
    const el = draftRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, COMPOSER_MAX_H)}px`;
  }, [draft]);

  // Any click outside the message menu closes it. Deferred by a tick so the
  // click that opened it is not the one that shuts it again.
  useEffect(() => {
    if (!actionMessage) return;
    const close = () => setActionMessage(null);
    const timer = setTimeout(() => document.addEventListener("click", close), 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", close);
    };
  }, [actionMessage]);

  /** Switching between the support inbox and TheraAI's conversations opens
   * the newest thread of the list being switched to. */
  function switchFilter(next: "all" | "ai") {
    if (next === filter) return;
    filterRef.current = next;
    setFilter(next);
    const target = next === "ai" ? aiThreads : threads;
    setActiveId(target?.[0]?.id ?? null);
    setReplyTo(null);
    setEditing(null);
    setActionMessage(null);
    setDraft("");
    setShowEmoji(false);
    clearAttachment();
    if (next === "ai") reloadAI();
  }

  function openThread(id: string) {
    setActiveId(id);
    setReplyTo(null);
    setEditing(null);
    setActionMessage(null);
  }
  async function send() {
    if ((!draft.trim() && !attachment) || !active || sending) return;
    const threadId = active.id;
    const text = draft.trim();
    const file = attachment;
    const replyId = replyTo?.id ?? null;
    const isEdit = !!editing?.id;

    // The composer empties NOW and, for a new message, the bubble is on
    // screen NOW — pressing Send used to leave the thread unchanged until an
    // upload, an insert and a refetch had all come back, which on a photo is
    // seconds of wondering whether the click registered. Editing keeps the
    // old behaviour: it rewrites a bubble that is already there.
    setDraft("");
    clearAttachment();
    setReplyTo(null);
    setEditing(null);
    if (!isEdit) {
      setSendingItems({
        threadId,
        items: [{
          id: sendingId(),
          from: "admin",
          text,
          time: "",
          createdAt: new Date().toISOString(),
          // The local preview stands in until the signed URL exists.
          imageUrl: file && file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
          attachmentKind: file ? (file.type.startsWith("video/") ? "video" : "image") : null,
          replyToMessageId: replyId,
          sending: true,
        }],
      });
    }

    setSending(true);
    try {
      if (isEdit) {
        await editSpecialistMessage(editing!.id!, text);
      } else {
        const attachmentPath = file ? await uploadSpecialistChatImage(active.userId, threadId, file) : null;
        await sendSpecialistMessage(threadId, text, attachmentPath, replyId);
      }
      // Swap the placeholder for the real row in ONE commit, so the bubble
      // never blinks out and back in.
      const items = await fetchThreadMessages(threadId);
      setLoaded({ threadId, items });
      setSendingItems(null);
      reload();
    } catch {
      // Hand the words back rather than losing them, and say so.
      setSendingItems(null);
      if (!isEdit) setDraft(text);
      pushToast("Không thể gửi tin nhắn");
    } finally {
      setSending(false);
    }
  }

  // Reactions and deletes had no guard at all; a double tap toggled the
  // reaction straight back off and a double delete raced two writes.
  const [msgBusy, setMsgBusy] = useState<string | null>(null);
  async function react(message: ChatMessage, emoji: string) {
    if (!message.id || msgBusy) return;
    setMsgBusy(message.id);
    try {
      await toggleSpecialistReaction(message.id, emoji, message.reactions?.find((reaction) => reaction.userId === currentUserId));
      setActionMessage(null);
      reloadMessages(activeIdRef.current);
    } catch {
      pushToast("Không thể thả cảm xúc");
    } finally {
      setMsgBusy(null);
    }
  }

  async function removeMessage(message: ChatMessage) {
    if (!message.id || msgBusy) return;
    setDeleteTarget(null);
    setMsgBusy(message.id);
    setActionMessage(null);
    try {
      await deleteSpecialistMessage(message.id);
      reload();
      reloadMessages(activeIdRef.current);
    } catch {
      pushToast("Không thể xoá tin nhắn");
    } finally {
      setMsgBusy(null);
    }
  }

  if (!threads) return <div style={{ color: "var(--text-secondary)" }}>Đang tải...</div>;
  if (!threads.length) return <div style={{ color: "var(--text-secondary)" }}>Chưa có cuộc trò chuyện nào.</div>;

  return (
    <div style={{ display: "flex", gap: 16, height: "calc(100vh - 160px)" }}>
      <div style={{ width: 300, background: "#fff", borderRadius: 16, boxShadow: "var(--shadow-card)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ display: "flex", gap: 8, padding: 14, borderBottom: "1px solid var(--divider)" }}>
          {([["all", "Tất cả"], ["ai", "AI"]] as const).map(([k, l]) => (
            <button
              key={k}
              onClick={() => switchFilter(k)}
              title={k === "ai" ? "Khách hỏi TheraAI gì, TheraAI trả lời ra sao — chỉ xem" : undefined}
              style={{
                flex: 1,
                border: filter === k ? "none" : "1px solid var(--border-input)",
                background: filter === k ? "var(--color-primary)" : "none",
                color: filter === k ? "#fff" : "var(--text-primary)",
                borderRadius: 999,
                padding: "7px 0",
                fontFamily: "var(--font-family)",
                fontWeight: 600,
                fontSize: 12.5,
                cursor: "pointer",
              }}
            >
              {l}
            </button>
          ))}
        </div>
        <div style={{ padding: "10px 14px 0" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid var(--border-input)", borderRadius: 10, padding: "7px 10px" }}>
            <Icon name="search" size={14} color="var(--text-muted)" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên khách hoặc nội dung..."
              style={{ border: "none", outline: "none", flex: 1, minWidth: 0, fontFamily: "var(--font-family)", fontSize: 12.5 }}
            />
            {search ? (
              <button onClick={() => setSearch("")} aria-label="Xoá tìm kiếm" style={{ border: 0, background: "none", cursor: "pointer", color: "var(--text-muted)", fontSize: 15, lineHeight: 1, padding: 0 }}>×</button>
            ) : null}
          </div>
        </div>
        <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--divider)" }}>
          <select
            value={marketFilter}
            onChange={(e) => setMarketFilter(e.target.value as ChatMarketFilter)}
            style={{ ...inputStyle, width: "100%", padding: "7px 10px", fontSize: 12.5, fontWeight: 600, background: "#fff", cursor: "pointer" }}
          >
            {CHAT_MARKET_TABS.map(([key, label]) => (
              <option key={key} value={key}>{key === "ALL" ? label : `Thị trường ${label}`}</option>
            ))}
          </select>
        </div>
        <div style={{ flex: 1, overflowY: "auto" }}>
          {list.length === 0 ? (
            <div style={{ padding: "28px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: 12.5 }}>
              {aiMode && !aiThreads ? "Đang tải..." : "Không có cuộc trò chuyện nào khớp bộ lọc."}
            </div>
          ) : null}
          {list.map((t) => (
            <button
              key={t.id}
              onClick={() => openThread(String(t.id))}
              style={{
                width: "100%",
                display: "flex",
                gap: 10,
                alignItems: "center",
                padding: "12px 14px",
                border: "none",
                borderBottom: "1px solid var(--divider)",
                background: t.id === activeId ? "var(--color-primary-tint-10)" : "none",
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              <Avatar name={t.user} color={t.avatarColor} src={t.avatarUrl} size={36} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 6 }}>
                    {t.user}
                    <PlanBadge thread={t} compact />
                    {t.language && t.language !== "vi" ? <LangBadge thread={t} compact /> : null}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", whiteSpace: "nowrap" }}>{t.time}</div>
                </div>
                <div style={{ fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {threadPreview(t)}
                </div>
              </div>
              {t.unread ? <div style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--color-primary)", flexShrink: 0 }} /> : null}
            </button>
          ))}
        </div>
      </div>
      {active ? (
        <div style={{ flex: 1, background: "#fff", borderRadius: 16, boxShadow: "var(--shadow-card)", display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: 16, borderBottom: "1px solid var(--divider)" }}>
            <Avatar name={active.user} color={active.avatarColor} src={active.avatarUrl} size={36} />
            <div style={{ fontWeight: 700, fontSize: 14.5, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
              {active.user}
              {aiMode ? (
                <span title="Hội thoại của khách với trợ lý AI" style={{ fontSize: 11.5, fontWeight: 700, padding: "2px 8px", borderRadius: 999, color: "var(--color-primary)", background: "var(--color-primary-tint-10)", whiteSpace: "nowrap" }}>
                  TheraAI · {active.aiQuestionCount ?? 0} câu hỏi
                </span>
              ) : null}
              <PhoneBadge thread={active} />
              <PlanBadge thread={active} />
              <LangBadge thread={active} />
            </div>
            {canAskNotify ? (
              <button
                onClick={() => void askNotifyPermission()}
                title="Hiện thông báo của trình duyệt khi khách nhắn, kể cả lúc bạn đang ở tab khác"
                style={{ display: "flex", alignItems: "center", gap: 6, border: "1px solid var(--border-input)", background: "#fff", borderRadius: 999, padding: "6px 12px", cursor: "pointer", fontFamily: "var(--font-family)", fontSize: 12.5, fontWeight: 600, color: "var(--text-secondary)", flexShrink: 0 }}
              >
                <Icon name="bell" size={14} color="var(--text-muted)" />
                Bật thông báo
              </button>
            ) : null}
          </div>
          {/* The clip this conversation is waiting on, and the only place the
              console can say it has been graded. */}
          {aiMode ? null : <FormReviewBanner threadId={active.id} messageCount={messages.length} />}
          <div
            ref={scrollRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
              if (nearBottomRef.current) setHasNewBelow(false);
            }}
            style={{ flex: 1, overflowY: "auto", overflowX: "hidden", padding: "20px 28px", display: "flex", flexDirection: "column", gap: 2 }}
          >
            {messages.map((m, i) => {
              const replied = messages.find((candidate) => candidate.id === m.replyToMessageId);
              const isLatestAdmin = m.from === "admin" && !messages.slice(i + 1).some((candidate) => candidate.from === "admin");
              const showDay = !!m.createdAt && !sameDay(m.createdAt, messages[i - 1]?.createdAt);
              // A cluster is consecutive messages from one side, close in
              // time. Only its last bubble carries a clock, and only its
              // outer corners stay round — the shape that makes a run of
              // messages read as one turn in the conversation.
              const startsGroup = showDay || !sameGroup(messages[i - 1], m);
              const endsGroup = !sameGroup(m, messages[i + 1]);
              const mine = m.from === "admin";
              return (
              <Fragment key={m.id ?? i}>
              {showDay ? (
                <div style={{ alignSelf: "center", margin: "6px 0 2px", padding: "3px 12px", borderRadius: 999, background: "var(--bg-card-alt)", color: "var(--text-muted)", fontSize: 11.5, fontWeight: 600 }}>
                  {dayLabel(m.createdAt!)}
                </div>
              ) : null}
              <div className="chat-msg" style={{ position: "relative", alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "65%", marginTop: startsGroup && !showDay ? 10 : 0, opacity: m.sending ? 0.6 : 1 }}>
                {/* pre-wrap so the line breaks Shift+Enter now produces are
                    actually shown instead of collapsing into one paragraph. */}
                <div
                  onContextMenu={(event) => { if (m.sending || aiMode) return; event.preventDefault(); setActionMessage(m); }}
                  style={{
                    position: "relative",
                    background: mine ? "var(--color-primary)" : "var(--bg-card-alt)",
                    color: mine ? "#fff" : "var(--text-primary)",
                    borderRadius: 14,
                    ...(mine
                      ? { borderTopRightRadius: startsGroup ? 14 : 5, borderBottomRightRadius: endsGroup ? 14 : 5 }
                      : { borderTopLeftRadius: startsGroup ? 14 : 5, borderBottomLeftRadius: endsGroup ? 14 : 5 }),
                    padding: "9px 14px",
                    fontSize: 13.5,
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                  }}
                >
                  {m.replyToMessageId ? <div style={{ borderLeft: "3px solid currentColor", opacity: 0.7, paddingLeft: 8, marginBottom: 7, fontSize: 12 }}>{replied?.deletedAt ? "Tin nhắn đã xoá" : replied?.text || (replied?.imageUrl ? "Ảnh" : "Tin nhắn được trả lời")}</div> : null}
                  {m.deletedAt ? <i style={{ opacity: 0.7 }}>Tin nhắn đã được xoá</i> : <>{m.imageUrl ? m.attachmentKind === "video" ? <video src={m.imageUrl} controls style={{ display: "block", width: "min(320px, 100%)", borderRadius: 8, marginBottom: m.text ? 8 : 0 }} /> : (
                    /* 320px is enough to know a photo arrived and not enough
                       to read a device screen or look at someone's neck,
                       which is what these photos are. Click opens it whole. */
                    <Image
                      src={m.imageUrl}
                      alt="Ảnh đính kèm"
                      width={320}
                      height={240}
                      unoptimized
                      onClick={() => setLightbox({ url: m.imageUrl!, kind: "image" })}
                      style={{ display: "block", width: "min(320px, 100%)", height: "auto", borderRadius: 8, marginBottom: m.text ? 8 : 0, cursor: "zoom-in" }}
                    />
                  ) : null}{m.text || null}</>}
                  {m.reactions?.length ? <span style={{ position: "absolute", right: 4, bottom: -15, background: "#fff", color: "#222", border: "1px solid var(--divider)", borderRadius: 12, padding: "1px 6px", fontSize: 12 }}>{Array.from(new Set(m.reactions.map((reaction) => reaction.emoji))).join(" ")} {m.reactions.length}</span> : null}
                </div>

                {/* Reply / edit / delete / react were reachable ONLY by
                    right-clicking the bubble, with nothing on screen saying
                    so. This is the affordance Messenger uses: a quiet ⋯ that
                    appears on hover or keyboard focus. Right-click still
                    works for anyone who already knew. */}
                {m.sending || aiMode ? null : (
                <button
                  className="chat-msg-more"
                  onClick={(event) => { event.stopPropagation(); setActionMessage(actionMessage?.id === m.id ? null : m); }}
                  aria-label="Tuỳ chọn tin nhắn"
                  style={{ position: "absolute", top: 2, ...(m.from === "admin" ? { left: -27 } : { right: -27 }), width: 24, height: 24, borderRadius: "50%", border: "1px solid var(--divider)", background: "#fff", display: "grid", placeItems: "center", cursor: "pointer", padding: 0 }}
                >
                  <Icon name="more-horizontal" size={14} color="var(--text-muted)" />
                </button>
                )}

                {/* The menu opens AT the message. It used to be pinned just
                    above the composer, so right-clicking the first message of
                    a long thread threw the menu to the far bottom of the
                    screen, nowhere near what was clicked. */}
                {actionMessage?.id === m.id ? (
                  <div
                    onClick={(event) => event.stopPropagation()}
                    style={{ position: "absolute", bottom: "100%", marginBottom: 6, ...(m.from === "admin" ? { right: 0 } : { left: 0 }), zIndex: 3, background: "#fff", boxShadow: "var(--shadow-card)", borderRadius: 14, padding: 10, minWidth: 150 }}
                  >
                    <div style={{ display: "flex", gap: 8 }}>
                      {["👍", "❤️", "😂", "😮", "😢", "🙏"].map((emoji) => (
                        <button key={emoji} onClick={() => void react(m, emoji)} style={{ border: 0, background: "none", fontSize: 20, cursor: "pointer", padding: 0 }}>{emoji}</button>
                      ))}
                    </div>
                    <button onClick={() => { setReplyTo(m); setEditing(null); setActionMessage(null); }} style={menuItemStyle}>Trả lời</button>
                    {m.from === "admin" && !m.deletedAt ? (
                      <>
                        <button onClick={() => { setEditing(m); setReplyTo(null); setDraft(m.text); setActionMessage(null); }} style={menuItemStyle}>Chỉnh sửa</button>
                        <button onClick={() => { setDeleteTarget(m); setActionMessage(null); }} style={{ ...menuItemStyle, color: "#d33" }}>Xoá</button>
                      </>
                    ) : null}
                  </div>
                ) : null}

                {endsGroup || m.reactions?.length ? (
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: m.reactions?.length ? 16 : 3, textAlign: mine ? "right" : "left" }}>
                    {m.sending ? "Đang gửi…" : clock(m.createdAt)}
                    {m.editedAt ? " · Đã chỉnh sửa" : ""}
                    {mine && aiMode && endsGroup ? " · TheraAI" : ""}
                    {isLatestAdmin && !m.sending && !aiMode ? ` · ${m.readAt ? "Đã xem" : "Đã gửi"}` : ""}
                  </div>
                ) : null}
              </div>
              </Fragment>
            );})}
          </div>
          {editing || replyTo ? <div style={{ padding: "8px 16px", borderLeft: "3px solid var(--color-primary)", background: "var(--bg-card-alt)", display: "flex", justifyContent: "space-between" }}><div><b style={{ fontSize: 12, color: "var(--color-primary)" }}>{editing ? "Chỉnh sửa tin nhắn" : "Đang trả lời"}</b><div style={{ fontSize: 12 }}>{(editing ?? replyTo)?.text || "Ảnh"}</div></div><button onClick={() => { setEditing(null); setReplyTo(null); if (editing) setDraft(""); }} style={{ border: 0, background: "none", cursor: "pointer" }}>×</button></div> : null}
          {hasNewBelow ? (
            <div style={{ position: "relative" }}>
              <button
                onClick={jumpToLatest}
                style={{ position: "absolute", bottom: 8, left: "50%", transform: "translateX(-50%)", zIndex: 4, display: "flex", alignItems: "center", gap: 6, border: "none", borderRadius: 999, padding: "7px 14px", background: "var(--color-primary)", color: "#fff", fontFamily: "var(--font-family)", fontSize: 12.5, fontWeight: 600, cursor: "pointer", boxShadow: "var(--shadow-card)" }}
              >
                Tin nhắn mới
                <Icon name="chevron-down" size={14} color="#fff" />
              </button>
            </div>
          ) : null}
          {attachment ? (
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 16px", background: "var(--bg-card-alt)" }}>
              {attachmentUrl && attachment.type.startsWith("image/") ? (
                <Image src={attachmentUrl} alt="" width={44} height={44} unoptimized style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 8 }} />
              ) : (
                <span style={{ width: 44, height: 44, borderRadius: 8, background: "var(--s1)", display: "grid", placeItems: "center", flexShrink: 0 }}>
                  <Icon name="film" size={18} color="var(--text-muted)" />
                </span>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{attachment.name}</div>
                <div style={{ fontSize: 11.5, color: "var(--text-muted)" }}>{(attachment.size / 1048576).toFixed(1)} MB</div>
              </div>
              <button onClick={clearAttachment} aria-label="Bỏ tệp đính kèm" style={{ border: 0, background: "none", cursor: "pointer", color: "var(--text-muted)", fontSize: 18, lineHeight: 1, padding: 4 }}>×</button>
            </div>
          ) : null}
          {showEmoji ? <div style={{ padding: "8px 16px", display: "flex", gap: 14 }}>{["😀", "😂", "🥰", "👍", "🙏", "❤️", "🎉", "💪"].map((emoji) => <button key={emoji} onClick={() => setDraft((value) => value + emoji)} style={{ border: 0, background: "none", fontSize: 22, cursor: "pointer" }}>{emoji}</button>)}</div> : null}
          {aiMode ? (
            <div style={{ padding: "12px 16px", borderTop: "1px solid var(--divider)", fontSize: 12.5, color: "var(--text-muted)", textAlign: "center" }}>
              Khách đang nói chuyện với TheraAI — ở đây chỉ xem. Muốn nhắn khách, mở hội thoại của khách ở mục Tất cả.
            </div>
          ) : (
          <div style={{ display: "flex", alignItems: "flex-end", gap: 10, padding: 16, borderTop: "1px solid var(--divider)", position: "relative" }}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm"
              hidden
              onChange={(event) => setAttachment(event.target.files?.[0] ?? null)}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={sending}
              title={attachment?.name ?? "Đính kèm ảnh"}
              style={{ width: 40, height: 40, borderRadius: "50%", border: "1px solid var(--border-input)", background: attachment ? "var(--color-primary-tint-10)" : "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
            >
              <Icon name="image" size={18} color="var(--color-primary)" />
            </button>
            <button onClick={() => setShowEmoji((value) => !value)} style={{ width: 40, height: 40, borderRadius: "50%", border: "1px solid var(--border-input)", background: "#fff", fontSize: 20, cursor: "pointer" }}>☺</button>
            {/* A textarea, not an input: the old one-line box made a reply with
                a second line impossible to type at all. Enter sends and
                Shift+Enter breaks the line, as in Messenger, Zalo and
                Telegram. isComposing matters here — a Telex/VNI keyboard is
                mid-composition on many keystrokes, and sending on that Enter
                would cut a Vietnamese word in half. */}
            <textarea
              ref={draftRef}
              value={draft}
              rows={1}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
                e.preventDefault();
                void send();
              }}
              placeholder="Nhắn tin hỗ trợ... (Shift+Enter để xuống dòng)"
              style={{ flex: 1, minWidth: 0, border: "1px solid var(--border-input)", borderRadius: 20, padding: "10px 16px", fontFamily: "var(--font-family)", fontSize: 13.5, lineHeight: 1.45, resize: "none", maxHeight: COMPOSER_MAX_H, overflowY: "auto" }}
            />
            <button onClick={send} disabled={sending} style={{ width: 40, height: 40, borderRadius: "50%", border: "none", background: "var(--color-primary)", display: "flex", alignItems: "center", justifyContent: "center", cursor: sending ? "default" : "pointer", flexShrink: 0, opacity: sending ? 0.6 : 1 }}>
              <Icon name="send" size={16} color="#fff" />
            </button>
          </div>
          )}
        </div>
      ) : null}

      {lightbox ? (
        <div
          onClick={() => setLightbox(null)}
          role="dialog"
          aria-label="Ảnh phóng to"
          style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(8,14,26,0.88)", display: "flex", alignItems: "center", justifyContent: "center", padding: 32, cursor: "zoom-out" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightbox.url} alt="Ảnh đính kèm" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", borderRadius: 10 }} />
          <button onClick={() => setLightbox(null)} aria-label="Đóng" style={{ position: "absolute", top: 18, right: 22, border: "none", background: "rgba(255,255,255,0.14)", color: "#fff", width: 38, height: 38, borderRadius: "50%", fontSize: 20, cursor: "pointer" }}>×</button>
        </div>
      ) : null}

      {/* window.confirm before this — the one browser dialog left in a console
          that confirms everything else in its own modal. */}
      {deleteTarget ? (
        <ConfirmModal
          title="Xoá tin nhắn"
          message="Tin nhắn sẽ hiện là “Tin nhắn đã được xoá” với cả hai bên. Không khôi phục được."
          busy={msgBusy === deleteTarget.id}
          onConfirm={() => void removeMessage(deleteTarget)}
          onCancel={() => setDeleteTarget(null)}
        />
      ) : null}
    </div>
  );
}
