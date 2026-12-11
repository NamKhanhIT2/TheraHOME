import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import type Anthropic from "npm:@anthropic-ai/sdk@1.16.0";
import { askClaudeWithTools } from "../_shared/claude.ts";
import { knowledgeTools } from "../_shared/knowledge.ts";
import { APP_ACTIONS_RULE, APP_ACTIONS_VERSION, VOICE_RULE, appActionTools, isConfirmationOnly, type AppAction } from "../_shared/appActions.ts";

// Auto-injected by Supabase into every Edge Function — no manual setup needed.
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Replies come from Claude since 2026-12-03 (Groq's Llama before that).
// The key lives in `_shared/claude.ts`; without it the customer gets
// FALLBACK_MESSAGE instead of an error.
//
// RAG (2026-12-03): the system prompt (`ai_prompts`) holds only how to
// answer, safety and the app's map. The how-to detail lives in
// `ai_knowledge`, which the model searches with the `search_knowledge` tool
// (`_shared/knowledge.ts`) before answering, and unanswerable questions are
// logged with `report_gap` for staff to fill in.

/** Whether the assistant is told the customer's progress (programme day,
 * trial exercises, recent discomfort scores). On since the privacy policy
 * section 5.1 published 2026-12-03 says so (owner decision); it was off for
 * the few hours before that. Names, emails and phone numbers are never sent. */
const SEND_PROGRESS_CONTEXT = true;

/** The customer chat runs on Haiku; the other Claude callers stay on
 * CLAUDE_MODEL (Sonnet). */
const CHAT_MODEL = "claude-haiku-5-5";

/** Pictures older than this many image messages back are left out: each one
 * costs as much as a page of text, and a question is about the latest. */
const MAX_IMAGES = 3;
const IMAGE_EXTENSIONS: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

/** Appended to every prompt. Kept in one language on purpose: LANGUAGE_RULE
 * decides the reply language, and one text means one cache entry. */
const IMAGE_AND_PACE_RULE =
  "ẢNH: khách có thể gửi ảnh (máy, màn hình ứng dụng, vị trí dán miếng, hộp sản phẩm). Hãy nói ngắn gọn bạn thấy gì liên quan tới câu hỏi rồi hướng dẫn tiếp. Không chẩn đoán bệnh qua ảnh cơ thể; nếu ảnh cho thấy sưng, đỏ, vết thương hay điều gì bất thường, khuyên khách hỏi bác sĩ và chat với đội ngũ TheraHOME. Nếu ảnh mờ hoặc không liên quan, nói thẳng và hỏi lại.\n\nTRẢ LỜI NGAY: khách đang chờ trên điện thoại, viết câu trả lời luôn, ngắn gọn như một tin nhắn (thường 1–3 câu).";

type Lang = "vi" | "en" | "ms";

// Used only if the ai_prompts row is somehow missing (it's seeded by
// migration 202608192000_ai_assistant_admin.sql) — keeps the function
// working even in that edge case rather than erroring. Language-neutral on
// purpose: the LANGUAGE_RULE below is what decides the reply language.
const DEFAULT_SYSTEM_PROMPT =
  'Bạn là TheraAI, trợ lý của TheraHOME, một ứng dụng đồng hành cho các thiết bị hỗ trợ tập luyện TheraNECK/TheraBACK. Xưng "em", gọi khách là "anh" hoặc "chị". Trả lời ngắn gọn, thân thiện. KHÔNG chẩn đoán bệnh lý hay thay thế tư vấn y tế chuyên môn — khuyên người dùng nhấn "Chat với Chuyên gia TheraHOME" nếu triệu chứng nghiêm trọng.';

// Reply language follows the customer's APP language (profiles.language),
// which itself defaults to the device language until the user picks one —
// so a phone set to English gets English replies with no extra plumbing.
// Appended AFTER the admin-curated prompt so it wins over any stale
// "trả lời bằng tiếng Việt" wording left in that prompt. Owner rule
// 2026-09-05: language is a wording decision (UI + AI), the market /
// country decides prices and content — never the other way round.
const LANGUAGE_RULE: Record<Lang, string> = {
  vi: "QUY TẮC NGÔN NGỮ (ưu tiên hơn mọi hướng dẫn về ngôn ngữ ở trên): người dùng đang dùng ứng dụng bằng tiếng Việt — luôn trả lời bằng tiếng Việt. Nếu người dùng viết bằng ngôn ngữ khác, trả lời bằng đúng ngôn ngữ họ viết.",
  en: "LANGUAGE RULE (overrides any language instruction above): the user runs the app in English — always reply in English. If the user writes in another language, reply in the language they wrote in.",
  ms: "PERATURAN BAHASA (mengatasi sebarang arahan bahasa di atas): pengguna menggunakan aplikasi dalam Bahasa Melayu — sentiasa balas dalam Bahasa Melayu. Jika pengguna menulis dalam bahasa lain, balas dalam bahasa yang mereka gunakan.",
};

// The chat bubble is a plain <Text> — it draws whatever comes back
// literally. The model answers in Markdown unless told otherwise, so a reply
// about the roadmap reached the customer as "mở tab **Lộ trình**", asterisks
// and all (seen on device 2026-11-02). The bubble now renders **bold**, but
// the rest of Markdown has no business in a chat message, and the cheapest
// place to stop it is here. Appended after the admin-curated prompt for the
// same reason LANGUAGE_RULE is.
const PLAIN_TEXT_RULE: Record<Lang, string> = {
  vi: "ĐỊNH DẠNG: viết văn xuôi thuần như tin nhắn điện thoại, mỗi tin 1–3 câu ngắn. Có hai ý tách biệt thì cách nhau MỘT dòng trống — ứng dụng gửi mỗi đoạn thành một tin riêng (tối đa 3 tin), nên đừng chia nhỏ khi không cần. Không dùng Markdown — không ##, không ```, không gạch đầu dòng bằng * hoặc -. Nếu cần nhấn mạnh, dùng **chữ** (dạng duy nhất ứng dụng hiển thị được). XƯNG HÔ (ưu tiên hơn mọi chỗ khác): xưng \"em\"; gọi khách là \"anh\" hoặc \"chị\" khi đã biết rõ, còn chưa biết thì \"anh/chị\"; không xưng \"mình\"/\"tôi\", không gọi \"bạn\", không hỏi khách nên gọi là anh hay chị.",
  en: "FORMATTING: write plain prose, like a chat message. No Markdown — no ##, no ```, no * or - bullets. If you must emphasise something, use **bold**, the only form the app can render.",
  ms: "FORMAT: tulis prosa biasa seperti mesej sembang. Jangan guna Markdown — tiada ##, tiada ```, tiada senarai * atau -. Jika perlu penegasan, guna **tebal**, satu-satunya bentuk yang boleh dipaparkan aplikasi.",
};

// Sent INSTEAD of a model reply once the day's allowance is spent. It is
// inserted as a normal assistant message rather than returned as an error on
// purpose: the user's own message is already in the thread by the time this
// function runs, so an error would leave it sitting there unanswered and the
// app would say "Chưa nhận được câu trả lời" — which blames the connection
// for a limit. A message in the conversation explains itself, and does so
// even on a build that knows nothing about quotas.
const LIMIT_MESSAGE: Record<Lang, string> = {
  vi: 'Dạ hôm nay đã hết {n} lượt hỏi TheraAI rồi ạ, từ 0h em trả lời tiếp được. Nếu cần gấp, bấm "Cần hỗ trợ trực tiếp? Chat với đội ngũ TheraHOME" ở cuối khung chat để đội ngũ hỗ trợ ngay nhé.',
  en: 'You have used all {n} AI assistant messages for today. More become available at midnight. If you need help right away, tap "Need direct support? Chat with the TheraHOME team" at the bottom of this chat.',
  ms: 'Anda telah menggunakan kesemua {n} mesej pembantu AI untuk hari ini. Mesej baharu tersedia pada tengah malam. Jika perlukan bantuan segera, tekan "Perlukan sokongan terus? Sembang dengan pasukan TheraHOME" di bawah sembang ini.',
};

const FALLBACK_MESSAGE: Record<Lang, string> = {
  vi: 'Dạ em đang bị lỗi kết nối nên chưa trả lời được ạ. Thử lại sau ít phút giúp em, hoặc bấm "Cần hỗ trợ trực tiếp? Chat với đội ngũ TheraHOME" ở cuối khung chat nhé.',
  en: 'Sorry, the AI assistant is having connection trouble. Please try again in a few minutes, or tap "Need direct support? Chat with the TheraHOME team" at the bottom of this chat.',
  ms: 'Maaf, pembantu AI menghadapi masalah sambungan. Sila cuba lagi dalam beberapa minit, atau tekan "Perlukan sokongan terus? Sembang dengan pasukan TheraHOME" di bawah sembang ini.',
};

interface HistoryRow {
  sender_type: string;
  body: string | null;
  attachment_path: string | null;
}

function asLang(value: unknown): Lang {
  return value === "en" || value === "ms" ? value : "vi";
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405 });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Missing Authorization header" }), { status: 401 });
  }

  let threadId: string | undefined;
  // What the calling app can do with the answer (2026-12-04). A build from
  // before voice and in-app actions sends neither field and is answered
  // exactly as it always was: no action tools, no spoken-reply wording.
  //   client.actions  the action version the app can carry out (see
  //                   `_shared/appActions.ts`); 0 = none
  //   client.voice    the question was spoken and the reply is read aloud
  //
  // `text` (2026-12-04, later the same day): what the customer just SAID,
  // sent here instead of being written to the thread first. A spoken command
  // ("mở cộng đồng") is carried out and leaves nothing in the chat (owner),
  // and only the model can tell a command from a question — so this function
  // decides what is stored: an answer that queued actions stores nothing, any
  // other answer stores the customer's words and the reply as usual. Without
  // `text` nothing changes: the app has already stored the message.
  let canRunActions = false;
  let spoken = false;
  let spokenText = "";
  try {
    const body = await req.json();
    threadId = body?.thread_id;
    canRunActions = Number(body?.client?.actions ?? 0) >= APP_ACTIONS_VERSION;
    spoken = body?.client?.voice === true;
    // Same ceiling as the composer's input.
    if (typeof body?.text === "string") spokenText = body.text.trim().slice(0, 2000);
  } catch {
    // fall through to the missing-thread_id response below
  }
  if (!threadId) {
    return new Response(JSON.stringify({ error: "thread_id is required" }), { status: 400 });
  }

  // Bound to the caller's own JWT so this respects RLS — only lets the
  // function read a thread/messages the requesting user actually owns.
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: thread, error: threadError } = await userClient
    .from("chat_threads")
    .select("id, kind, user_id")
    .eq("id", threadId)
    .maybeSingle();

  if (threadError) {
    return new Response(JSON.stringify({ error: threadError.message }), { status: 500 });
  }
  if (!thread) {
    return new Response(JSON.stringify({ error: "Thread not found" }), { status: 404 });
  }
  if (thread.kind !== "ai") {
    return new Response(JSON.stringify({ error: "Not an AI thread" }), { status: 400 });
  }

  // Order DESCENDING first so `limit(20)` keeps the 20 MOST RECENT messages
  // (not the 20 oldest) — then reverse back to chronological order below.
  const { data: recentHistory, error: historyError } = await userClient
    .from("chat_messages")
    .select("sender_type, body, attachment_path")
    .eq("thread_id", threadId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(20);

  if (historyError) {
    return new Response(JSON.stringify({ error: historyError.message }), { status: 500 });
  }

  const history = (recentHistory ?? []).slice().reverse();
  const unstored = spokenText.length > 0;
  /** Writes what the customer said into the thread, as the app would have. */
  const storeSpokenText = () =>
    userClient.from("chat_messages").insert({ thread_id: thread.id, sender_type: "user", sender_id: thread.user_id, body: spokenText });

  // Service-role client: reads the admin-curated system prompt (RLS on
  // ai_prompts only lets admin/cskh web roles read it directly), the
  // thread owner's language, and inserts the AI's own reply (RLS only lets
  // `sender_type='user'` rows through for the `authenticated` role).
  const adminClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const lang = await getUserLanguage(adminClient, thread.user_id);

  // The day's allowance, decided by the caller's tier. Both numbers come from
  // the database through the CALLER's own client, so `auth.uid()` inside them
  // is the person who sent the message and nothing here can be told
  // otherwise.
  //
  // `>` and not `>=`: the user's message was inserted by the app before this
  // function was invoked, so by now it is already counted. Spending the
  // twentieth of twenty should still be answered; the twenty-first is the one
  // that is over.
  const [allowanceResult, usedResult] = await Promise.all([
    userClient.rpc("ai_chat_daily_allowance"),
    userClient.rpc("ai_chat_used_today"),
  ]);
  if (allowanceResult.error || usedResult.error) {
    // Do NOT fail the reply over a broken quota read — answering for free is
    // the cheaper mistake, and an outage here would silence the assistant for
    // everybody.
    console.error("quota check failed (answering anyway):", allowanceResult.error ?? usedResult.error);
  } else {
    const allowance = allowanceResult.data as number | null;
    const used = Number(usedResult.data ?? 0);
    // null = unlimited (review and staff accounts).
    // Words that came in `text` are not in the thread yet, so they are not
    // in `used` either: for them the allowance is spent AT the limit.
    if (allowance !== null && (unstored ? used >= allowance : used > allowance)) {
      const notice = LIMIT_MESSAGE[lang].replace("{n}", String(allowance));
      // The notice answers something, so that something goes in first.
      if (unstored) {
        const { error: storeError } = await storeSpokenText();
        if (storeError) return new Response(JSON.stringify({ error: storeError.message }), { status: 500 });
      }
      const { error: noticeError } = await adminClient
        .from("chat_messages")
        .insert({ thread_id: threadId, sender_type: "ai", body: notice });
      if (noticeError) {
        console.error("could not post the limit notice:", noticeError);
        return new Response(JSON.stringify({ error: noticeError.message }), { status: 500 });
      }
      return new Response(JSON.stringify({ ok: true, limited: true, allowance, used, lang, reply: notice, answered: false, actions: [], stored: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  const [systemPrompt, userContext] = await Promise.all([
    getSystemPrompt(adminClient),
    SEND_PROGRESS_CONTEXT ? getUserContext(adminClient, thread.user_id) : Promise.resolve(""),
  ]);
  // The admin-curated prompt and the rules are the same for every customer
  // of a language, so they go first and are cached; the per-customer facts
  // come after the cache breakpoint.
  // APP_ACTIONS_RULE sits in the cached part: it is the same for every app
  // that can run actions, so there are two cached prompts per language (with
  // and without it) rather than one per customer.
  const stablePrompt = [systemPrompt.trim(), LANGUAGE_RULE[lang], PLAIN_TEXT_RULE[lang], IMAGE_AND_PACE_RULE, ...(canRunActions ? [APP_ACTIONS_RULE] : [])].join("\n\n");
  const actions: AppAction[] = [];
  const turnHistory = unstored
    ? [...(history as HistoryRow[]), { sender_type: "user", body: spokenText, attachment_path: null }]
    : (history as HistoryRow[]);
  // How to address this customer, read from the conversation so far. Haiku
  // follows the prompt's xưng hô rules loosely — on 2026-12-05 it answered a
  // customer who wrote "tôi" with "Bạn đừng dùng máy nữa" — so the form is
  // spelled out on every turn, and a stray "bạn" is corrected when the form
  // is known.
  const address = lang === "vi" ? addressForm(turnHistory) : null;
  const rawReply = await getClaudeReply(adminClient, threadId, stablePrompt, userContext, turnHistory, {
    actions: canRunActions ? actions : null,
    spoken,
    addressRule: lang === "vi" ? addressRule(address) : null,
  });
  const reply = rawReply !== null && lang === "vi" ? fixAddress(rawReply, address) : rawReply;
  // No answer means the model never confirmed anything to the customer, so
  // nothing it queued on the way is carried out either.
  const replyText = reply ?? FALLBACK_MESSAGE[lang];
  if (reply === null) actions.length = 0;

  if (unstored) {
    // A command: the app carries it out, silently, and nothing goes into the
    // thread — but it is counted, or commands would be a way round the day's
    // allowance (see the 202612042100 migration). Only a bare confirmation
    // counts as a command: a reply that also explains or advises ("làm sao
    // đặt nhắc nhở?" answered AND the settings opened; a discomfort score
    // logged with a word about seeing a doctor) is kept, or nobody would
    // ever read it.
    if (actions.length > 0 && reply !== null && isConfirmationOnly(reply)) {
      const { error: countError } = await adminClient.rpc("record_ai_voice_command", { p_user_id: thread.user_id });
      if (countError) console.error("could not count the voice command (carrying it out anyway):", countError);
      return new Response(JSON.stringify({ ok: true, lang, reply: replyText, answered: true, actions, stored: false }), {
        headers: { "Content-Type": "application/json" },
      });
    }
    // A question after all: it becomes an ordinary exchange in the thread.
    const { error: storeError } = await storeSpokenText();
    if (storeError) return new Response(JSON.stringify({ error: storeError.message }), { status: 500 });
  }

  // A person texting sends two thoughts as two messages, not one block with
  // a blank line in it (owner, 2026-12-05: "trả lời cứ từng khối … nhìn là
  // biết ai"). So each paragraph of the reply is its own bubble, at most
  // three; a numbered list stays whole because its lines are single-spaced.
  // Explicit, increasing timestamps keep the bubbles in order — rows written
  // in one statement would share `now()`.
  const bubbles = splitIntoBubbles(replyText);
  const base = Date.now();
  const { error: insertError } = await adminClient
    .from("chat_messages")
    .insert(bubbles.map((body, index) => ({ thread_id: threadId, sender_type: "ai", body, created_at: new Date(base + index * 5).toISOString() })));

  if (insertError) {
    return new Response(JSON.stringify({ error: insertError.message }), { status: 500 });
  }

  // `reply` lets the app read the answer aloud without waiting for the
  // message list to refetch; `actions` is what it should now do. Both are
  // extra fields an older build never looks at.
  // `stored` says whether the exchange is in the thread (always, unless it
  // was a spoken command — see `text` above).
  return new Response(JSON.stringify({ ok: true, lang, reply: replyText, answered: reply !== null, actions, stored: true }), {
    headers: { "Content-Type": "application/json" },
  });
});

// deno-lint-ignore no-explicit-any
async function getSystemPrompt(adminClient: any): Promise<string> {
  const { data } = await adminClient.from("ai_prompts").select("system_prompt").eq("id", true).maybeSingle();
  return data?.system_prompt ?? DEFAULT_SYSTEM_PROMPT;
}

// What the assistant knows about THIS customer, so "how do I start?" gets
// a different answer for somebody who has not activated yet than for
// somebody on day 9. Facts only, read with the service role for the thread's
// owner; nothing here is shown to anyone else. A failed read just leaves the
// block out — the assistant still answers, only less personally.
// deno-lint-ignore no-explicit-any
async function getUserContext(adminClient: any, userId: string): Promise<string> {
  try {
    // No name, email or phone: none of them helps answer a question, and the
    // privacy policy promises the AI provider never gets them.
    const [programsRes, painRes, trialRes] = await Promise.all([
      adminClient
        .from("user_programs")
        .select("id, product_id, activated_at, products(name, total_days)")
        .eq("user_id", userId),
      adminClient.from("pain_logs").select("score, logged_at").eq("user_id", userId).order("logged_at", { ascending: false }).limit(5),
      adminClient.from("trial_progress").select("started_at, baseline_score, final_score, day_log").eq("user_id", userId).maybeSingle(),
    ]);
    const lines: string[] = [];
    const programs = (programsRes.data ?? []) as Array<{ id: string; activated_at: string | null; products: { name: string; total_days: number } | null }>;
    if (programs.length === 0) {
      lines.push("Khách CHƯA kích hoạt lộ trình nào (chưa nhập số điện thoại/email đặt hàng, hoặc chưa mua máy).");
    }
    for (const program of programs) {
      const { count } = await adminClient
        .from("user_program_days")
        .select("id", { count: "exact", head: true })
        .eq("user_program_id", program.id)
        .eq("status", "done");
      const started = program.activated_at ? new Date(program.activated_at) : null;
      const today = started ? Math.floor((Date.now() - started.getTime()) / 86_400_000) + 1 : null;
      const total = program.products?.total_days ?? null;
      const when = !today
        ? ""
        : total && today > total
          ? `, kích hoạt ${today - 1} ngày trước (đã qua thời gian ${total} ngày của lộ trình, vẫn có thể tập lại các ngày)`
          : `, hôm nay là ngày ${today}${total ? `/${total}` : ""} của lộ trình`;
      lines.push(`Đã kích hoạt ${program.products?.name ?? "lộ trình"}${when}, đã tập ${count ?? 0} ngày.`);
    }
    const trial = trialRes.data as { started_at: string | null; baseline_score: number | null; final_score: number | null; day_log: Record<string, unknown> | null } | null;
    if (trial?.started_at) {
      const done = Object.keys(trial.day_log ?? {}).length;
      const scores = [
        trial.baseline_score != null ? `chỉ số căng cổ lúc đầu ${trial.baseline_score}/100` : "",
        trial.final_score != null ? `lần kiểm tra lại ${trial.final_score}/100` : "",
      ].filter(Boolean).join(", ");
      // The scale's direction is spelled out: on 2026-12-03 the assistant
      // read "51 then 75" back to a customer without saying 75 is worse.
      lines.push(`Khách đang DÙNG THỬ 7 bài tập cổ vai gáy (không cần máy), đã tập ${done}/7 ngày${scores ? `; ${scores} (thang 0–100, càng THẤP cổ càng thoải mái: điểm tăng nghĩa là cổ căng hơn, điểm giảm là đỡ hơn)` : ""}.`);
    }
    const pains = (painRes.data ?? []) as Array<{ score: number }>;
    if (pains.length) {
      lines.push(`Mức khó chịu khách tự ghi gần đây (mới nhất trước): ${pains.map((p) => `${p.score}/10`).join(", ")}.`);
    }
    if (lines.length === 0) return "";
    return `THÔNG TIN NGƯỜI DÙNG (chỉ để bạn hiểu tình trạng của khách, không đọc lại nguyên văn):\n${lines.join("\n")}`;
  } catch (error) {
    console.error("user context unavailable:", error);
    return "";
  }
}

// deno-lint-ignore no-explicit-any
async function getUserLanguage(adminClient: any, userId: string): Promise<Lang> {
  const { data } = await adminClient.from("profiles").select("language").eq("id", userId).maybeSingle();
  return asLang(data?.language);
}

/** The answer, or null when there is none to give (no usable history, no API
 * key, a failed or declined request) — the caller posts FALLBACK_MESSAGE. */
async function getClaudeReply(
  // deno-lint-ignore no-explicit-any
  adminClient: any,
  threadId: string,
  stablePrompt: string,
  userContext: string,
  history: HistoryRow[],
  mode: { actions: AppAction[] | null; spoken: boolean; addressRule: string | null },
): Promise<string | null> {
  const usable = history.filter((m) => (m.sender_type === "user" || m.sender_type === "ai") && (m.body?.trim() || m.attachment_path));

  // Signed links for the newest few pictures the customer sent. The bucket
  // is private; a ten-minute link is enough for the API to fetch it once.
  const imagePaths = usable
    .filter((m) => m.sender_type === "user" && m.attachment_path && IMAGE_EXTENSIONS[extensionOf(m.attachment_path)])
    .map((m) => m.attachment_path as string)
    .slice(-MAX_IMAGES);
  const signed = new Map<string, string>();
  if (imagePaths.length) {
    const { data, error } = await adminClient.storage.from("chat-attachments").createSignedUrls(imagePaths, 600);
    if (error) console.error("could not sign chat images:", error);
    for (const row of data ?? []) if (row.signedUrl && row.path) signed.set(row.path, row.signedUrl);
  }

  const messages: Anthropic.Beta.BetaMessageParam[] = [];
  for (const m of usable) {
    const role = m.sender_type === "user" ? "user" : "assistant";
    const content: Anthropic.Beta.BetaContentBlockParam[] = [];
    const url = m.attachment_path ? signed.get(m.attachment_path) : undefined;
    if (role === "user" && url) content.push({ type: "image", source: { type: "url", url } });
    const text = m.body?.trim();
    if (text) content.push({ type: "text", text });
    else if (role === "user" && url) content.push({ type: "text", text: "(Khách gửi ảnh này)" });
    // A video, or a picture too far back to send: say so, so the customer's
    // turn is not silently missing and the reply can ask them to describe it.
    if (role === "user" && m.attachment_path && !url) {
      content.push({ type: "text", text: "(Khách gửi một tệp đính kèm mà trợ lý không xem được, ví dụ video. Nếu cần, nhờ khách mô tả bằng lời hoặc gửi ảnh chụp.)" });
    }
    if (content.length === 0) continue;
    messages.push({ role, content });
  }
  // The conversation must open with the customer; an AI greeting stored
  // before their first message is dropped.
  while (messages.length && messages[0].role !== "user") messages.shift();

  if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
    console.error("No usable history for the Claude call");
    return null;
  }

  const system: Anthropic.Beta.BetaTextBlockParam[] = [
    { type: "text", text: stablePrompt, cache_control: { type: "ephemeral" } },
  ];
  if (userContext) system.push({ type: "text", text: userContext });
  // After the cache breakpoint: it changes from one message to the next.
  if (mode.spoken) system.push({ type: "text", text: VOICE_RULE });
  // Last, so it is the freshest instruction the model reads.
  if (mode.addressRule) system.push({ type: "text", text: mode.addressRule });

  return await askClaudeWithTools({
    label: "chat",
    // Haiku for the customer chat (owner, 2026-12-05: "dùng model haiku cho
    // rẻ") — about a twentieth of Sonnet 5.5 per token. Haiku has no
    // server-side refusal fallback, so none is asked for; a declined reply
    // gets FALLBACK_MESSAGE, as before.
    model: CHAT_MODEL,
    system,
    messages,
    maxTokens: 4096,
    effort: "low",
    tools: [...knowledgeTools(adminClient, { threadId, record: true }), ...(mode.actions ? appActionTools(mode.actions) : [])],
  });
}

type Address = "anh" | "chị";

// "chị"/"anh" as whole words. \b does not work next to Vietnamese letters,
// so the edges are spelled out with \p{L}.
const ADDRESS_WORD = /(?<![\p{L}\p{M}])(chị|anh)(?![\p{L}\p{M}])/giu;

/** "anh" or "chị", from the newest messages that use either word — the
 * customer calling themself so, or an earlier reply that already settled
 * it. null when nothing says. */
export function addressForm(history: Array<{ sender_type: string; body: string | null }>): Address | null {
  for (let index = history.length - 1; index >= 0; index--) {
    const body = (history[index].body ?? "").normalize("NFC");
    const found = [...body.matchAll(ADDRESS_WORD)].map((match) => match[1].toLowerCase());
    if (found.length === 0) continue;
    const chi = found.filter((word) => word === "chị").length;
    const anh = found.length - chi;
    if (chi !== anh) return chi > anh ? "chị" : "anh";
  }
  return null;
}

function addressRule(address: Address | null): string {
  return address
    ? `XƯNG HÔ LƯỢT NÀY: khách là "${address}". Gọi khách là "${address}", xưng "em". Không dùng "bạn", "mình", "anh/chị".`
    : `XƯNG HÔ LƯỢT NÀY: chưa biết khách là anh hay chị, nên gọi khách là "anh/chị", xưng "em". Không dùng "bạn", "mình". Không hỏi khách nên gọi là anh hay chị.`;
}

/** Puts the right form back where the model wrote "bạn" to the customer —
 * the known one, or "anh/chị" when it is not known — never in "bạn bè"
 * (friends). And drops any "should I call you anh or chị?" question: the
 * owner found it odd (2026-12-11: "cứ xưng anh/chị thôi, ko cần hỏi"). */
export function fixAddress(text: string, address: Address | null): string {
  const clean = text
    .normalize("NFC")
    .replace(/\s*(Cho em hỏi|Em có thể hỏi|Em xin phép hỏi)[^.?!\n]*(anh hay chị|chị hay anh)[^.?!\n]*[?.!]?/giu, "")
    .trim();
  if (!address) {
    return clean
      .replace(/(?<![\p{L}\p{M}])Bạn(?![\p{L}\p{M}])(?!\s+bè)/gu, "Anh/chị")
      .replace(/(?<![\p{L}\p{M}])bạn(?![\p{L}\p{M}])(?!\s+bè)/gu, "anh/chị");
  }
  const capital = address === "chị" ? "Chị" : "Anh";
  return clean
    .replace(/(?<![\p{L}\p{M}])Bạn(?![\p{L}\p{M}])(?!\s+bè)/gu, capital)
    .replace(/(?<![\p{L}\p{M}])bạn(?![\p{L}\p{M}])(?!\s+bè)/gu, address)
    .replace(/anh\/chị/gi, (match) => (match[0] === "A" ? capital : address));
}

/** A reply cut at its blank lines into at most three chat bubbles. */
function splitIntoBubbles(text: string): string[] {
  const parts = text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
  if (parts.length <= 3) return parts.length ? parts : [text];
  return [...parts.slice(0, 2), parts.slice(2).join("\n")];
}

function extensionOf(path: string): string {
  return path.split("?")[0].split(".").pop()?.toLowerCase() ?? "";
}
