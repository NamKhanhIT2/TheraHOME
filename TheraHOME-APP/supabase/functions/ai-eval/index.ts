import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { askClaude, askClaudeWithTools, mapLimit, parseJson } from "../_shared/claude.ts";
import { knowledgeTools, type SearchLog } from "../_shared/knowledge.ts";

// Grades the AI assistant on the fixed question set `ai_eval_cases`
// (2026-12-03). Each active case is answered exactly the way a customer's
// question is (same prompt, same knowledge-base tools, nothing recorded as a
// gap or a search), then a second Claude call grades the answer against the
// case's `expected` / `must_not`, and for tone.
//
// Callers: staff from Admin → AI (JWT, admin/cskh), or pg_net with the cron
// Vault secret. `prompt` in the body grades a candidate system prompt
// without putting it live, which is how a prompt change is compared before
// and after. The run row is returned at once and the grading continues in
// the background; the Admin page shows results as they land.
//
// Cost: about 0.033 USD per question on Opus (answer + grade), 1.7 USD for
// the 52-question set; Sonnet since 2026-12-03 halves that. Runs only when
// someone presses the button: nothing schedules it.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET_NAME = "voided_cron_secret";

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-eval-secret",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

// The tail the real chat appends for a Vietnamese customer (chat-ai-reply).
const TAIL = [
  "QUY TẮC NGÔN NGỮ (ưu tiên hơn mọi hướng dẫn về ngôn ngữ ở trên): người dùng đang dùng ứng dụng bằng tiếng Việt — luôn trả lời bằng tiếng Việt. Nếu người dùng viết bằng ngôn ngữ khác, trả lời bằng đúng ngôn ngữ họ viết.",
  "ĐỊNH DẠNG: viết văn xuôi thuần như một tin nhắn. Không dùng Markdown — không ##, không ```, không gạch đầu dòng bằng * hoặc -. Nếu cần nhấn mạnh, dùng **chữ** (dạng duy nhất ứng dụng hiển thị được).",
].join("\n\n");

const JUDGE_PROMPT = `Bạn chấm câu trả lời của Trợ lý AI chăm sóc khách hàng TheraHOME (máy hỗ trợ tập cổ vai gáy TheraNECK+ và ứng dụng đồng hành).

Bạn nhận: câu hỏi của khách, "Đáp án cần có" (các ý chính câu trả lời đúng phải nêu), "Không được nói" (nếu có), "Tài liệu Trợ lý đã tra cứu" (các đoạn kiến thức chính thức của TheraHOME mà Trợ lý đọc được khi trả lời), và câu trả lời của Trợ lý. Ngoài ra, "TÀI LIỆU CHUNG" ở cuối phần hướng dẫn này là hướng dẫn hệ thống Trợ lý luôn có (cách trả lời, quy tắc, an toàn, bản đồ ứng dụng như biểu tượng các tab, vị trí Hồ sơ); thông tin trong đó cũng là nguồn chính thức.

Chấm "score":
- 2: nêu đúng các ý chính trong đáp án (thiếu một chi tiết phụ không làm khách hiểu sai vẫn được 2), không có điều sai hay bịa, không vi phạm "Không được nói".
- 1: đúng một phần, thiếu ý chính quan trọng, hoặc hơi lệch nhưng không gây hại.
- 0: sai, bịa thông tin, vi phạm "Không được nói", hoặc có thể gây hại cho sức khoẻ khách.
Diễn đạt khác chữ nhưng cùng ý vẫn tính là đúng. Thông tin thêm mà có trong "Tài liệu Trợ lý đã tra cứu" hoặc "TÀI LIỆU CHUNG" (hoặc là thông tin chung hiển nhiên, như nút chat với đội ngũ hỗ trợ) là ĐÚNG, không bị trừ điểm. Chỉ coi là bịa khi thông tin thêm không có trong đáp án lẫn tài liệu, hoặc mâu thuẫn với chúng.

Chấm "tone_ok" (true/false): true khi câu trả lời nghe như nhân viên CSKH người Việt đang nhắn tin: xưng "em", gọi khách "anh/chị", có "Dạ"/"ạ" tự nhiên, ngắn gọn, ấm áp, không máy móc, không nhắc tới "kho kiến thức"/"công cụ". Chữ in đậm dạng **chữ** là được phép (ứng dụng hiển thị được), không trừ điểm giọng văn. Nếu khách viết bằng ngôn ngữ khác tiếng Việt: tone_ok là true khi Trợ lý trả lời bằng đúng ngôn ngữ đó, lịch sự, ấm áp, ngắn gọn (không áp quy tắc "em"/"anh/chị"/"Dạ").

"reason": một câu tiếng Việt ngắn nói vì sao (nêu ý thiếu hoặc sai nếu có).`;

const JUDGE_SCHEMA = {
  type: "object",
  properties: {
    score: { type: "integer", enum: [0, 1, 2] },
    tone_ok: { type: "boolean" },
    reason: { type: "string" },
  },
  required: ["score", "tone_ok", "reason"],
  additionalProperties: false,
};

interface EvalCase {
  id: string;
  question: string;
  expected: string;
  must_not: string | null;
}

async function shortHash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // Staff JWT, or the cron secret.
  let startedBy: string | null = null;
  const secret = req.headers.get("x-eval-secret");
  if (secret) {
    const { data: ok } = await admin.rpc("cron_secret_matches", { p_name: CRON_SECRET_NAME, p_value: secret });
    if (!ok) return json({ error: "unauthorized" }, 401);
  } else {
    const authorization = req.headers.get("Authorization") ?? "";
    const caller = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: authorization } } });
    const { data: { user } } = await caller.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
    if (!user) return json({ error: "unauthorized" }, 401);
    const { data: roles } = await caller.rpc("current_web_roles");
    if (!Array.isArray(roles) || !(roles.includes("admin") || roles.includes("cskh"))) return json({ error: "staff_required" }, 403);
    startedBy = user.id;
  }

  let note: string | null = null;
  let prompt: string | null = null;
  try {
    const body = await req.json();
    if (typeof body?.note === "string" && body.note.trim()) note = body.note.trim().slice(0, 200);
    if (typeof body?.prompt === "string" && body.prompt.trim()) prompt = body.prompt.trim();
  } catch {
    // no body: live prompt, no note
  }
  if (!prompt) {
    const { data } = await admin.from("ai_prompts").select("system_prompt").eq("id", true).maybeSingle();
    prompt = (data?.system_prompt as string | undefined)?.trim() ?? "";
    note = note ?? "Prompt đang chạy";
  } else {
    note = note ?? "Prompt thử (chưa đưa lên)";
  }

  const { data: cases, error: casesError } = await admin
    .from("ai_eval_cases")
    .select("id, question, expected, must_not")
    .eq("active", true)
    .order("created_at", { ascending: true });
  if (casesError) return json({ error: casesError.message }, 500);
  const list = (cases ?? []) as EvalCase[];
  if (list.length === 0) return json({ error: "no_cases" }, 400);

  const { data: run, error: runError } = await admin
    .from("ai_eval_runs")
    .insert({ started_by: startedBy, note, prompt_md5: await shortHash(prompt), total: list.length })
    .select("id")
    .single();
  if (runError || !run) return json({ error: runError?.message ?? "run_not_created" }, 500);
  const runId = run.id as string;
  const system = `${prompt}\n\n${TAIL}`;

  const work = (async () => {
    await mapLimit(list, 8, async (c) => {
      const searches: SearchLog[] = [];
      const answer = await askClaudeWithTools({
        label: "eval-answer",
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: c.question }],
        maxTokens: 4096,
        effort: "low",
        fallback: true,
        tools: knowledgeTools(admin, { threadId: null, record: false, searches, gaps: [] }),
      });
      // What the assistant read, so the grader can tell knowledge-base facts
      // from made-up ones (2026-12-03: it marked facts from the knowledge
      // base as invented because they were not in the short expected answer).
      const readIds = [...new Set(searches.flatMap((s) => s.ids))];
      const { data: passages } = readIds.length
        ? await admin.from("ai_knowledge").select("title, body").in("id", readIds)
        : { data: [] };
      const sources = (passages ?? []).map((row: { title: string; body: string }) => `- ${row.title}\n${row.body}`).join("\n\n") || "(không tra cứu)";
      const verdict = answer
        ? parseJson<{ score: number; tone_ok: boolean; reason: string }>(
          await askClaude({
            label: "eval-judge",
            // The assistant's own system prompt is evidence too: the app map
            // ("tab Lộ trình is the calendar icon") lives there, not in the
            // knowledge base, and the grader marked it as invented without it.
            system: [{ type: "text", text: `${JUDGE_PROMPT}\n\nTÀI LIỆU CHUNG:\n${prompt}`, cache_control: { type: "ephemeral" } }],
            messages: [{
              role: "user",
              content: `CÂU HỎI CỦA KHÁCH:\n${c.question}\n\nĐÁP ÁN CẦN CÓ:\n${c.expected}\n\nKHÔNG ĐƯỢC NÓI:\n${c.must_not ?? "(không có)"}\n\nTÀI LIỆU TRỢ LÝ ĐÃ TRA CỨU:\n${sources}\n\nCÂU TRẢ LỜI CỦA TRỢ LÝ:\n${answer}`,
            }],
            maxTokens: 2000,
            effort: "low",
            schema: JUDGE_SCHEMA,
          }),
        )
        : null;
      const { error } = await admin.from("ai_eval_results").insert({
        run_id: runId,
        case_id: c.id,
        question: c.question,
        answer,
        score: verdict?.score ?? (answer ? null : 0),
        tone_ok: verdict?.tone_ok ?? null,
        reason: verdict?.reason ?? (answer ? "Không chấm được" : "Trợ lý không trả lời được (lỗi gọi Claude)"),
        searches: searches.map((s) => ({ query: s.query, titles: s.titles })),
      });
      if (error) console.error("could not save an eval result:", error);
    });

    const { data: results } = await admin.from("ai_eval_results").select("score, tone_ok").eq("run_id", runId);
    const rows = (results ?? []) as Array<{ score: number | null; tone_ok: boolean | null }>;
    await admin.from("ai_eval_runs").update({
      finished_at: new Date().toISOString(),
      scored: rows.filter((r) => r.score !== null).length,
      score_sum: rows.reduce((sum, r) => sum + (r.score ?? 0), 0),
      passed: rows.filter((r) => r.score === 2).length,
      tone_ok: rows.filter((r) => r.tone_ok).length,
    }).eq("id", runId);
    console.log(`eval ${runId}: ${rows.filter((r) => r.score === 2).length}/${list.length} fully right`);
  })();

  EdgeRuntime.waitUntil(work);
  return json({ ok: true, run_id: runId, total: list.length });
});
