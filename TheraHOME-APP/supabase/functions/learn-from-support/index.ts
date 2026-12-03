import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { askClaude, chunk, mapLimit, parseJson } from "../_shared/claude.ts";

// Weekly: turns what the support team answered customers into DRAFT entries
// for the assistant's knowledge base (owner decision 2026-12-03).
//
// Reads the support chats (`chat_threads.kind = 'human'`) written since the
// last run, masks phone numbers, emails and long digit runs before anything
// leaves the database, and asks Claude for general questions-and-answers
// that the team's replies actually establish. Each suggestion is inserted as
// `ai_knowledge` with status 'draft' and source 'support'; nothing reaches
// customers until a staff member reads it and publishes it in Admin → AI.
//
// Sending support chats to the AI provider is listed in the privacy policy
// (section 5.1). Called by pg_cron with the shared Vault secret, never by
// the app.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET_NAME = "voided_cron_secret";

/** Chats younger than this are left for next week: the answer may still be
 * coming. */
const SETTLE_HOURS = 24;
/** Characters of conversation per Claude request. */
const PER_REQUEST_CHARS = 14_000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** Strips what identifies a person before the text is sent anywhere. Names
 * typed inside a message cannot be found reliably; the prompt tells the
 * model to drop them, and a human reviews every draft. */
function mask(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/(\+?84|0)[\s.-]?\d{2,3}[\s.-]?\d{3}[\s.-]?\d{3,4}/g, "[số điện thoại]")
    .replace(/\d{6,}/g, "[số]");
}

const PROMPT = `Bạn giúp đội ngũ TheraHOME xây kho kiến thức cho Trợ lý AI trong ứng dụng. TheraHOME bán máy hỗ trợ tập cổ vai gáy TheraNECK+ và có ứng dụng đồng hành (lộ trình tập, video, dùng thử, đặt lịch chuyên viên, cửa hàng, cộng đồng).

Bạn nhận các cuộc trò chuyện giữa khách ("Khách") và nhân viên hỗ trợ ("CSKH"), cùng danh sách tiêu đề các mục kiến thức đã có. Hãy đề xuất các mục kiến thức MỚI dạng hỏi–đáp, chỉ khi:
- Câu trả lời của CSKH là thông tin chung, áp dụng cho nhiều khách (cách dùng máy, lỗi thường gặp, chính sách giao hàng, đổi trả, bảo hành, cách làm trong app…).
- Thông tin do CSKH nói rõ ràng. Không suy đoán, không tự thêm điều CSKH không nói.
- Chưa có trong danh sách tiêu đề đã có (nếu đã có, bỏ qua).

KHÔNG đề xuất: việc riêng của một đơn hàng hay một khách, lời chào hỏi, thông tin cá nhân (tên, số điện thoại, địa chỉ, email, mã đơn), lời khuyên y tế cá nhân, hoặc điều CSKH nói chưa chắc chắn.

Mỗi mục: "title" là câu hỏi ngắn khách hay hỏi (dưới 120 ký tự); "body" là câu trả lời đầy đủ, rõ ràng, viết lại cho mọi khách (dưới 900 ký tự), không chứa thông tin cá nhân; "evidence" là một câu ngắn nói CSKH đã trả lời điều này ra sao (để người duyệt kiểm tra). Văn bản thuần, tiếng Việt. Nếu không có gì đáng thêm, trả về danh sách rỗng.`;

const SCHEMA = {
  type: "object",
  properties: {
    entries: {
      type: "array",
      items: {
        type: "object",
        properties: { title: { type: "string" }, body: { type: "string" }, evidence: { type: "string" } },
        required: ["title", "body", "evidence"],
        additionalProperties: false,
      },
    },
  },
  required: ["entries"],
  additionalProperties: false,
};

Deno.serve(async (req: Request) => {
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const { data: secretOk, error: secretError } = await admin.rpc("cron_secret_matches", {
    p_name: CRON_SECRET_NAME,
    p_value: req.headers.get("x-learn-cron-secret") ?? "",
  });
  if (secretError) {
    console.error("cron_secret_matches failed:", secretError);
    return json({ error: "secret_check_failed" }, 500);
  }
  if (!secretOk) return json({ error: "unauthorized" }, 401);

  const { data: cursor } = await admin.from("ai_learning_cursor").select("last_message_at").eq("id", true).maybeSingle();
  const since = (cursor?.last_message_at as string | undefined) ?? new Date(Date.now() - 30 * 86_400_000).toISOString();
  const until = new Date(Date.now() - SETTLE_HOURS * 3_600_000).toISOString();

  const { data: threads } = await admin.from("chat_threads").select("id").eq("kind", "human");
  const threadIds = (threads ?? []).map((row) => row.id as string);
  const rows: Array<{ thread_id: string; sender_type: string; body: string | null; created_at: string }> = [];
  for (const ids of chunk(threadIds, 150)) {
    const { data } = await admin
      .from("chat_messages")
      .select("thread_id, sender_type, body, created_at")
      .in("thread_id", ids)
      .gt("created_at", since)
      .lte("created_at", until)
      .is("deleted_at", null)
      .order("created_at", { ascending: true });
    rows.push(...((data ?? []) as typeof rows));
  }

  const newest = rows.reduce((max, row) => (row.created_at > max ? row.created_at : max), since);
  const byThread = new Map<string, typeof rows>();
  for (const row of rows) {
    if (!row.body?.trim()) continue;
    const list = byThread.get(row.thread_id) ?? [];
    list.push(row);
    byThread.set(row.thread_id, list);
  }
  // Only conversations where the team actually answered something.
  const conversations = [...byThread.values()]
    .filter((list) => list.some((row) => row.sender_type === "specialist") && list.some((row) => row.sender_type === "user"))
    .map((list) => list.map((row) => `${row.sender_type === "specialist" ? "CSKH" : "Khách"}: ${mask(row.body!.trim())}`).join("\n"));

  // Group conversations into requests of a manageable size.
  const groups: string[][] = [];
  let current: string[] = [];
  let size = 0;
  for (const conversation of conversations) {
    const text = conversation.slice(0, 4000);
    if (size + text.length > PER_REQUEST_CHARS && current.length) {
      groups.push(current);
      current = [];
      size = 0;
    }
    current.push(text);
    size += text.length;
  }
  if (current.length) groups.push(current);

  const { data: existing } = await admin.from("ai_knowledge").select("title").neq("status", "archived");
  const titles = (existing ?? []).map((row) => `- ${row.title}`).join("\n");

  const drafts: Array<{ title: string; body: string; evidence: string }> = [];
  const results = await mapLimit(groups, 2, async (group) =>
    parseJson<{ entries: Array<{ title: string; body: string; evidence: string }> }>(
      await askClaude({
        label: "learn-from-support",
        system: [{ type: "text", text: PROMPT, cache_control: { type: "ephemeral" } }],
        messages: [{
          role: "user",
          content: `TIÊU ĐỀ ĐÃ CÓ:\n${titles || "(chưa có)"}\n\nCÁC CUỘC TRÒ CHUYỆN:\n\n${group.map((c, i) => `### Cuộc ${i + 1}\n${c}`).join("\n\n")}`,
        }],
        maxTokens: 12000,
        effort: "medium",
        schema: SCHEMA,
      }),
    )
  );
  for (const result of results) drafts.push(...(result?.entries ?? []));

  const clean = drafts
    .map((d) => ({ title: d.title?.trim().slice(0, 200), body: mask(d.body?.trim() ?? "").slice(0, 1500), evidence: d.evidence?.trim().slice(0, 300) }))
    .filter((d) => d.title && d.body);
  if (clean.length) {
    const { error } = await admin.from("ai_knowledge").insert(
      clean.map((d) => ({
        title: d.title,
        body: d.body,
        source: "support",
        status: "draft",
        // Shown to the reviewer next to the draft; never sent to the
        // assistant once published.
        review_note: d.evidence || null,
      })),
    );
    if (error) {
      console.error("could not save the drafts:", error);
      return json({ error: error.message }, 500);
    }
  }

  // Move on only when the run got this far, so a failed run is retried.
  await admin.from("ai_learning_cursor").update({ last_message_at: newest, last_run_at: new Date().toISOString() }).eq("id", true);

  console.log(`learn-from-support: ${conversations.length} conversations, ${groups.length} requests, ${clean.length} drafts`);
  return json({ ok: true, conversations: conversations.length, drafts: clean.length });
});
