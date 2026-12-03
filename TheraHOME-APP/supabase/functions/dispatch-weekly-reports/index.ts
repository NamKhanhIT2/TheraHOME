import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { askClaude, chunk, mapLimit, parseJson } from "../_shared/claude.ts";

// "Báo cáo tiến độ gửi hàng tuần". Once a week it writes one notification per
// customer with the week they just had, and pushes it.
//
// Since 2026-12-03 the text is written by Claude from the same numbers, a
// few customers per request, and it reaches everyone active in the last 14
// days (`weekly_report_candidates()`), not only Premium subscribers. When
// the model is unavailable the fixed template below is used instead, so a
// customer always gets a report.
//
// The numbers come from `weekly_progress_for()` so the window is
// Asia/Ho_Chi_Minh and the client does no arithmetic of its own. The one
// figure worth the trouble is the discomfort trend: days done and streak are
// already on the Home screen, but whether the score is moving WEEK over WEEK
// is not visible anywhere in the app.
//
// Called by pg_cron, never by the app — same shared-secret pattern as the
// refund sweeps, reusing the same Vault value so nothing new has to be set
// up by hand.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET_NAME = "voided_cron_secret";

type Lang = "vi" | "en" | "ms";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-weekly-cron-secret",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function asLang(value: unknown): Lang {
  return value === "en" || value === "ms" ? value : "vi";
}

const TITLE: Record<Lang, string> = {
  vi: "Báo cáo tuần của bạn",
  en: "Your week in review",
  ms: "Laporan minggu anda",
};

/** A week with nothing in it still gets a report — that IS the report, and
 * the nudge is the point of sending one. */
const NOTHING: Record<Lang, string> = {
  vi: "Tuần qua bạn chưa tập buổi nào. Mở lộ trình và bắt đầu lại từ hôm nay nhé — một buổi cũng tính.",
  en: "You did not train at all last week. Open your plan and start again today — one session counts.",
  ms: "Anda tidak berlatih minggu lepas. Buka pelan anda dan mulakan semula hari ini — satu sesi pun dikira.",
};

interface Progress {
  days_done?: number;
  current_day?: number;
  streak?: number;
  adherence_pct?: number;
  pain_avg?: number | null;
  pain_avg_prev?: number | null;
}

/** The discomfort sentence, or '' when there is nothing honest to say.
 *
 * Only claims a direction when BOTH weeks have data and the gap is at least
 * 0.5 — below that it is noise on a 0–10 self-report, and telling somebody
 * their pain improved by 0.1 is the kind of number that destroys trust in
 * every other number beside it. */
function painSentence(lang: Lang, progress: Progress): string {
  const now = progress.pain_avg;
  const before = progress.pain_avg_prev;
  if (now == null) return "";
  const score = Number(now).toFixed(1);
  if (before == null) {
    return { vi: ` Mức khó chịu trung bình ${score}/10.`, en: ` Average discomfort ${score}/10.`, ms: ` Ketidakselesaan purata ${score}/10.` }[lang];
  }
  const delta = Number(before) - Number(now);
  if (Math.abs(delta) < 0.5) {
    return { vi: ` Mức khó chịu giữ ở ${score}/10.`, en: ` Discomfort steady at ${score}/10.`, ms: ` Ketidakselesaan kekal pada ${score}/10.` }[lang];
  }
  const size = Math.abs(delta).toFixed(1);
  if (delta > 0) {
    return { vi: ` Mức khó chịu giảm ${size} điểm, còn ${score}/10.`, en: ` Discomfort down ${size} points to ${score}/10.`, ms: ` Ketidakselesaan turun ${size} mata ke ${score}/10.` }[lang];
  }
  return { vi: ` Mức khó chịu tăng ${size} điểm, lên ${score}/10. Nếu còn tăng, nhắn cho chuyên viên nhé.`, en: ` Discomfort up ${size} points to ${score}/10. If it keeps rising, message a specialist.`, ms: ` Ketidakselesaan naik ${size} mata ke ${score}/10. Jika terus naik, hantar mesej kepada pakar.` }[lang];
}

function reportBody(lang: Lang, progress: Progress): string {
  const days = Number(progress.days_done ?? 0);
  if (days === 0) return NOTHING[lang];
  const streak = Number(progress.streak ?? 0);
  const adherence = Number(progress.adherence_pct ?? 0);
  const head = {
    vi: `Tuần qua bạn hoàn thành ${days} buổi, chuỗi ${streak} ngày, tuân thủ ${adherence}%.`,
    en: `Last week: ${days} sessions, a ${streak}-day streak, ${adherence}% adherence.`,
    ms: `Minggu lepas: ${days} sesi, rentetan ${streak} hari, kepatuhan ${adherence}%.`,
  }[lang];
  return head + painSentence(lang, progress);
}

/** Expo accepts 100 messages a request. Copied in shape from
 * dispatch-system-notifications so both crons push identically — same sound,
 * same Android channel, same priority. */
async function sendExpo(messages: Array<{ to: string; title: string; body: string }>) {
  if (messages.length === 0) return;
  const accessToken = Deno.env.get("EXPO_ACCESS_TOKEN");
  for (let index = 0; index < messages.length; index += 100) {
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: JSON.stringify(
        messages.slice(index, index + 100).map((message) => ({
          ...message,
          sound: "ting.wav",
          channelId: "default-v2",
          priority: "high",
        })),
      ),
    });
    if (!response.ok) throw new Error(`Expo push failed: ${await response.text()}`);
  }
}

/** How many customers one run handles. The cron fires every 10 minutes on
 * Monday morning, so a run must finish well inside the function's time
 * limit; the rest are picked up by the next run. */
const PER_RUN = 60;
/** Customers per Claude request. */
const PER_REQUEST = 15;

/** ISO week in Vietnam time, e.g. "2026-W49". One report per customer per
 * week is enforced by the unique (user_id, system_key) index. */
function weekKey(now = new Date()): string {
  const local = new Date(now.getTime() + 7 * 3_600_000);
  const date = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

interface Facts {
  id: string;
  lang: Lang;
  programme: string | null;
  programme_days: number | null;
  current_day: number | null;
  days_done_this_week: number;
  streak: number;
  adherence_pct: number;
  discomfort_avg_this_week: number | null;
  discomfort_avg_last_week: number | null;
  trial_exercises_done: number | null;
}

const REPORT_PROMPT = `Bạn viết "Báo cáo tuần" ngắn cho khách hàng của TheraHOME, ứng dụng đồng hành với máy hỗ trợ tập cổ vai gáy TheraNECK+. Mỗi khách nhận báo cáo qua thông báo trên điện thoại.

Bạn nhận một danh sách khách dạng JSON. Với mỗi khách, viết MỘT đoạn 2–3 câu, tối đa 260 ký tự, bằng ngôn ngữ ghi ở trường "lang" (vi = tiếng Việt, en = English, ms = Bahasa Melayu).

Cách viết:
- Xưng "bạn" (tiếng Việt). Không gọi tên (bạn không được biết tên khách).
- Câu đầu nói tuần qua của khách bằng đúng số liệu được đưa: số buổi đã tập, chuỗi ngày, ngày thứ mấy của lộ trình, hoặc số bài dùng thử đã tập. Không bịa số, không làm tròn khác đi.
- Mức khó chịu (thang 0–10, khách tự chấm): chỉ nói tăng/giảm khi có cả tuần này và tuần trước và chênh từ 0,5 điểm trở lên. Nếu tăng, khuyên khách nhắn chuyên viên TheraHOME trong ứng dụng.
- Câu cuối là MỘT gợi ý cụ thể, làm được trong tuần tới (ví dụ chọn một giờ cố định để tập, tiếp tục ngày tiếp theo của lộ trình, tập bù một buổi). Nếu tuần qua chưa tập buổi nào, động viên nhẹ nhàng bắt đầu lại, không trách.
- Giọng ấm áp, tự nhiên như một người đồng hành, không sến, không hô khẩu hiệu. Tối đa một emoji.
- KHÔNG chẩn đoán, KHÔNG hứa khỏi bệnh, không dùng các từ "chữa", "điều trị", "khỏi hẳn". KHÔNG mời mua hàng, không nhắc giá.
- Văn bản thuần, không Markdown, không xuống dòng.

Trả về JSON đúng schema, mỗi khách một mục với "id" giữ nguyên.`;

const REPORT_SCHEMA = {
  type: "object",
  properties: {
    reports: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string" }, body: { type: "string" } },
        required: ["id", "body"],
        additionalProperties: false,
      },
    },
  },
  required: ["reports"],
  additionalProperties: false,
};

/** Claude's text for each customer in `group`, keyed by user id. Customers
 * missing from the answer simply fall back to the template. */
async function writeReports(group: Facts[]): Promise<Map<string, string>> {
  const byShortId = new Map(group.map((facts, index) => [`u${index + 1}`, facts.id]));
  const payload = group.map((facts, index) => ({ ...facts, id: `u${index + 1}` }));
  const answer = parseJson<{ reports: Array<{ id: string; body: string }> }>(
    await askClaude({
      label: "weekly-report",
      system: [{ type: "text", text: REPORT_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: JSON.stringify(payload) }],
      maxTokens: 8000,
      effort: "low",
      schema: REPORT_SCHEMA,
    }),
  );
  const out = new Map<string, string>();
  for (const report of answer?.reports ?? []) {
    const userId = byShortId.get(report.id);
    const text = report.body?.replace(/\s+/g, " ").trim();
    if (userId && text && text.length <= 400) out.set(userId, text);
  }
  return out;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const { data: secretOk, error: secretError } = await admin.rpc("cron_secret_matches", {
    p_name: CRON_SECRET_NAME,
    p_value: req.headers.get("x-weekly-cron-secret") ?? "",
  });
  if (secretError) {
    console.error("cron_secret_matches failed:", secretError);
    return jsonResponse({ error: "secret_check_failed" }, 500);
  }
  if (!secretOk) return jsonResponse({ error: "unauthorized" }, 401);

  const systemKey = `weekly_report:${weekKey()}`;

  const { data: candidateRows, error: candidatesError } = await admin.rpc("weekly_report_candidates");
  if (candidatesError) {
    console.error("weekly_report_candidates failed:", candidatesError);
    return jsonResponse({ error: candidatesError.message }, 500);
  }
  const candidates = ((candidateRows ?? []) as Array<string | { weekly_report_candidates: string }>).map((row) =>
    typeof row === "string" ? row : row.weekly_report_candidates
  );
  if (candidates.length === 0) return jsonResponse({ ok: true, sent: 0, remaining: 0 });

  // Who already has this week's report (from an earlier run of this job).
  const done = new Set<string>();
  for (const ids of chunk(candidates, 200)) {
    const { data } = await admin.from("notifications").select("user_id").eq("system_key", systemKey).in("user_id", ids);
    for (const row of data ?? []) done.add(row.user_id as string);
  }
  const pending = candidates.filter((id) => !done.has(id));
  const batch = pending.slice(0, PER_RUN);
  if (batch.length === 0) return jsonResponse({ ok: true, sent: 0, remaining: 0 });

  const { data: profiles } = await admin.from("profiles").select("id, language").in("id", batch);
  const profileOf = new Map((profiles ?? []).map((row) => [row.id as string, row]));
  const { data: programmes } = await admin
    .from("user_programs")
    .select("user_id, activated_at, products(name, total_days)")
    .in("user_id", batch)
    .order("activated_at", { ascending: false });
  const programmeOf = new Map<string, { name: string | null; total: number | null }>();
  for (const row of (programmes ?? []) as unknown as Array<{ user_id: string; products: { name: string; total_days: number } | null }>) {
    if (!programmeOf.has(row.user_id)) programmeOf.set(row.user_id, { name: row.products?.name ?? null, total: row.products?.total_days ?? null });
  }
  const { data: trials } = await admin.from("trial_progress").select("user_id, day_log").in("user_id", batch);
  const trialOf = new Map((trials ?? []).map((row) => [row.user_id as string, Object.keys((row.day_log ?? {}) as Record<string, unknown>).length]));

  const facts: Facts[] = [];
  const progressOf = new Map<string, Progress>();
  for (const userId of batch) {
    const { data: progress, error: progressError } = await admin.rpc("weekly_progress_for", { p_user: userId });
    if (progressError) {
      // One customer's report failing must not cost everyone else theirs.
      console.error(`weekly_progress_for(${userId}) failed:`, progressError);
      continue;
    }
    const p = (progress ?? {}) as Progress;
    progressOf.set(userId, p);
    const profile = profileOf.get(userId);
    const programme = programmeOf.get(userId);
    facts.push({
      id: userId,
      lang: asLang(profile?.language),
      programme: programme?.name ?? null,
      programme_days: programme?.total ?? null,
      current_day: programme ? Number(p.current_day ?? 0) || null : null,
      days_done_this_week: Number(p.days_done ?? 0),
      streak: Number(p.streak ?? 0),
      adherence_pct: Number(p.adherence_pct ?? 0),
      discomfort_avg_this_week: p.pain_avg ?? null,
      discomfort_avg_last_week: p.pain_avg_prev ?? null,
      trial_exercises_done: trialOf.get(userId) ?? null,
    });
  }

  const written = new Map<string, string>();
  for (const result of await mapLimit(chunk(facts, PER_REQUEST), 3, writeReports)) {
    for (const [userId, text] of result) written.set(userId, text);
  }

  const rows = facts.map((f) => {
    const body = written.get(f.id) ?? reportBody(f.lang, progressOf.get(f.id) ?? {});
    return {
      user_id: f.id,
      // An existing type on purpose. The app maps unknown types to nothing,
      // so a brand-new one would render as a blank row in the inbox of every
      // build already in the wild.
      type: "schedule",
      system_key: systemKey,
      title: TITLE[f.lang],
      body,
      push_title: TITLE[f.lang],
      push_body: body,
    };
  });
  if (rows.length === 0) return jsonResponse({ ok: true, sent: 0, remaining: pending.length });

  const { error: insertError } = await admin.from("notifications").insert(rows);
  if (insertError) {
    console.error("could not write the reports:", insertError);
    return jsonResponse({ error: insertError.message }, 500);
  }

  // The inbox row IS the report; the push is only how somebody finds out it
  // arrived. A failed push is therefore logged and swallowed — the report is
  // already saved either way.
  //
  // Sent from here rather than through `dispatch-push`: that function
  // authenticates its caller with `auth.getUser()` and derives staff rights
  // from the caller's own roles, so a service-role key is not a user to it
  // and the call would come back 401. Same inline pattern as
  // dispatch-system-notifications, the other cron that notifies customers.
  try {
    const { data: tokens } = await admin
      .from("push_tokens")
      .select("user_id, expo_push_token")
      .in("user_id", rows.map((row) => row.user_id));
    const contentOf = new Map(rows.map((row) => [row.user_id, { title: row.push_title, body: row.push_body }]));
    const messages = (tokens ?? [])
      .map((token) => {
        const content = contentOf.get(token.user_id as string);
        if (!content || !token.expo_push_token) return null;
        return { to: token.expo_push_token as string, title: content.title, body: content.body };
      })
      .filter((message): message is { to: string; title: string; body: string } => message !== null);
    await sendExpo(messages);
  } catch (e) {
    console.error("push delivery failed (the reports are saved):", e);
  }

  console.log(`sent ${rows.length} weekly reports (${written.size} written by Claude), ${pending.length - rows.length} left`);
  return jsonResponse({ ok: true, sent: rows.length, ai: written.size, remaining: pending.length - rows.length });
});
