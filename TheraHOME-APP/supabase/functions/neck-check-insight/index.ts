import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { askClaude } from "../_shared/claude.ts";

// A few personal sentences under the 2-minute neck check result, written by
// Claude (2026-12-03). Called by the app after the check is saved, with only
// `{ kind: 'baseline' | 'final' }`: the answers and score are read back from
// `trial_progress` for the signed-in customer, so nothing the client sends
// can put words in the model's mouth for somebody else.
//
// The text is stored next to the answers it was written for. Opening the
// result again returns the stored text; redoing the check with different
// answers writes new text. With no API key, or on any failure, the response
// is `{ insight: null }` and the app keeps showing its fixed tips.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

/** The six questions and their answers, in the wording the customer saw
 * (src/lib/i18n.ts, Vietnamese). Index = the stored answer value. */
const QUESTIONS: Record<string, { q: string; a: string[] }> = {
  pain: { q: "Lúc này cổ vai gáy khó chịu ở mức nào?", a: ["Không khó chịu", "Hơi mỏi", "Khá khó chịu", "Rất khó chịu"] },
  stiffness: { q: "Khi quay đầu sang hai bên, cổ thấy thế nào?", a: ["Quay thoải mái", "Hơi cứng", "Cứng, quay không hết", "Rất cứng, phải xoay cả người"] },
  frequency: { q: "Mỏi cổ thường xuyên đến đâu?", a: ["Hiếm khi", "Vài lần mỗi tuần", "Gần như mỗi ngày", "Gần như cả ngày"] },
  screen: { q: "Mỗi ngày cúi nhìn máy tính/điện thoại bao lâu?", a: ["Dưới 2 tiếng", "2–5 tiếng", "5–8 tiếng", "Trên 8 tiếng"] },
  sleep: { q: "Cổ vai gáy có làm khó ngủ hoặc tỉnh dậy vẫn mỏi?", a: ["Không", "Thỉnh thoảng", "Thường xuyên"] },
  arm: { q: "Có tê, buốt lan xuống cánh tay hoặc bàn tay?", a: ["Không", "Thỉnh thoảng", "Thường xuyên"] },
};

const LANGUAGE: Record<string, string> = { vi: "tiếng Việt", en: "English", ms: "Bahasa Melayu" };

const PROMPT = `Bạn là người đồng hành của TheraHOME, viết vài câu nhận xét riêng cho khách ngay dưới kết quả "Kiểm tra cổ 2 phút" trong ứng dụng. Đây là bài TỰ ĐÁNH GIÁ cảm nhận, không phải khám bệnh. "Chỉ số căng cổ" là thang 0–100 do ứng dụng tính từ các câu trả lời, càng thấp cổ càng thoải mái.

Viết 3–4 câu, tối đa 450 ký tự, văn bản thuần (không Markdown, không gạch đầu dòng), bằng ngôn ngữ được yêu cầu, xưng "bạn".
- Nối các câu trả lời lại thành một bức tranh dễ hiểu (ví dụ ngồi màn hình lâu + cứng khi quay đầu), đừng đọc lại từng câu.
- Đưa 1–2 thói quen nhỏ, cụ thể, làm được ngay hôm nay, phù hợp đúng câu trả lời của khách.
- Nếu khách có tê hoặc buốt lan xuống tay (câu "arm" khác "Không"): nói rõ nên hỏi ý kiến bác sĩ trước khi tập và dừng nếu tê tăng. Câu này quan trọng hơn mọi gợi ý khác.
- Lần kiểm tra lại (kind = final): so sánh với lần đầu bằng đúng số liệu, ghi nhận cố gắng (số bài đã tập). Nếu chỉ số không giảm, động viên nhẹ nhàng, nói cổ cần thời gian. Có thể thêm MỘT câu nhẹ nhàng rằng nếu muốn tập tiếp, lộ trình 14 ngày đầy đủ đi cùng máy TheraNECK+ có thêm xung điện và nhiệt ấm; không nêu giá, không hứa hiệu quả, không thúc giục.
- Lần đầu (kind = baseline): KHÔNG nhắc tới máy hay mua hàng; khuyến khích bắt đầu bài tập dùng thử.
- KHÔNG chẩn đoán bệnh, không gọi tên bệnh (thoái hoá, thoát vị…), không hứa khỏi, không dùng "chữa", "điều trị".
- Ấm áp, tự nhiên, không sến, không emoji.`;

function describe(answers: Record<string, unknown> | null): string {
  if (!answers) return "(không có)";
  return Object.entries(QUESTIONS)
    .map(([id, { q, a }]) => {
      const value = answers[id];
      return `- [${id}] ${q} → ${typeof value === "number" && a[value] ? a[value] : "(chưa trả lời)"}`;
    })
    .join("\n");
}

function sameAnswers(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const authorization = req.headers.get("Authorization") ?? "";
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: authorization } } });
  const { data: { user } } = await userClient.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
  if (!user) return json({ error: "unauthorized" }, 401);

  let kind: "baseline" | "final" = "baseline";
  try {
    const body = await req.json();
    if (body?.kind === "final") kind = "final";
  } catch {
    // default: baseline
  }

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { data: row, error } = await admin
    .from("trial_progress")
    .select("baseline_score, baseline_answers, final_score, final_answers, day_log, baseline_insight, baseline_insight_for, final_insight, final_insight_for")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) {
    console.error("trial_progress read failed:", error);
    return json({ insight: null });
  }
  const answers = kind === "final" ? row?.final_answers : row?.baseline_answers;
  const score = kind === "final" ? row?.final_score : row?.baseline_score;
  if (!row || !answers || score == null) return json({ insight: null });

  const stored = kind === "final" ? row.final_insight : row.baseline_insight;
  const storedFor = kind === "final" ? row.final_insight_for : row.baseline_insight_for;
  if (stored && sameAnswers(storedFor, answers)) return json({ insight: stored, cached: true });

  const { data: profile } = await admin.from("profiles").select("language").eq("id", user.id).maybeSingle();
  const lang = LANGUAGE[profile?.language as string] ? (profile?.language as string) : "vi";
  const exercisesDone = Object.keys((row.day_log ?? {}) as Record<string, unknown>).length;

  const facts = [
    `Ngôn ngữ trả lời: ${LANGUAGE[lang]}.`,
    `kind = ${kind}`,
    `Chỉ số căng cổ lần này: ${score}/100.`,
    kind === "final" && row.baseline_score != null ? `Chỉ số lần đầu: ${row.baseline_score}/100.` : "",
    kind === "final" ? `Số bài dùng thử đã tập: ${exercisesDone}/7.` : "",
    `Câu trả lời lần này:\n${describe(answers as Record<string, unknown>)}`,
    kind === "final" ? `Câu trả lời lần đầu:\n${describe(row.baseline_answers as Record<string, unknown> | null)}` : "",
  ].filter(Boolean).join("\n");

  const insight = await askClaude({
    label: `neck-${kind}`,
    system: [{ type: "text", text: PROMPT, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: facts }],
    maxTokens: 3000,
    effort: "low",
  });
  const text = insight?.replace(/\s*\n+\s*/g, " ").trim() ?? null;
  if (!text || text.length > 700) return json({ insight: null });

  const update = kind === "final"
    ? { final_insight: text, final_insight_for: answers }
    : { baseline_insight: text, baseline_insight_for: answers };
  const { error: saveError } = await admin.from("trial_progress").update(update).eq("user_id", user.id);
  if (saveError) console.error("could not store the insight:", saveError);

  return json({ insight: text });
});
