import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { askClaude, chunk, mapLimit, parseJson } from "../_shared/claude.ts";

// Triggered daily by pg_cron (see migration 20260820120000_winback_notifications.sql)
// via pg_net -> this function's URL. Not user-invoked, so auth is a shared
// secret header instead of a Supabase JWT (verify_jwt is disabled for this
// function). Unlike some other functions in this project that fall back to a
// harmless no-op when a secret isn't configured yet, this one fails CLOSED
// (401) when CRON_SECRET is unset — this endpoint can trigger a mass push
// send to every inactive user, so "not yet configured" must mean "nobody can
// call it", not "anyone can call it".
//
// Since 2026-12-03 each push is written by Claude for that customer: where
// they stopped in their programme or trial, how many days they did, their
// language. MILESTONES below is the fallback when the model is unavailable,
// and the only copy for a milestone the model left out. Only customers with
// a push token are written for; the rest are just logged as before.
//
// This file was not in the repository until 2026-12-03; version 29 lived
// only in Supabase. It is checked in now with the change.
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET = Deno.env.get("CRON_SECRET");
const EXPO_ACCESS_TOKEN = Deno.env.get("EXPO_ACCESS_TOKEN");

interface MilestoneContent {
  title: string;
  body: string;
}

// Fixed copy per re-engagement milestone, in Vietnamese. Used when Claude is
// unavailable.
const MILESTONES: Record<number, MilestoneContent> = {
  2: { title: "Bạn đã nghỉ 2 ngày rồi", body: "Lộ trình của bạn vẫn đang chờ. Hôm nay chỉ cần vài phút để tiếp tục." },
  3: { title: "Hôm nay mình quay lại nhé?", body: "Chúng tôi đã giữ nguyên tiến độ và chuẩn bị phần tiếp theo dành cho bạn." },
  4: { title: "Chỉ cần 3 phút hôm nay", body: "Không cần bắt đầu lại từ đầu. Hãy tiếp tục từ chính nơi bạn đã dừng lại." },
  5: { title: "Lộ trình của bạn đang tạm dừng", body: "Bạn đã đi được một đoạn rồi. Cùng tiếp tục thêm một bước nhỏ hôm nay nhé." },
  7: { title: "Một tuần rồi, cơ thể bạn hôm nay thế nào?", body: "Check-in nhanh để chúng tôi điều chỉnh nội dung phù hợp với bạn hiện tại." },
  10: { title: "Có thể cơ thể bạn đã thay đổi", body: "Hãy cập nhật tình trạng hôm nay để nhận lại bài tập phù hợp với nhịp sống hiện tại của bạn." },
  14: { title: "Lộ trình của bạn vẫn ở đây", body: "Không cần bắt đầu lại. Khi bạn sẵn sàng, chúng tôi sẽ tiếp tục đồng hành từ bước gần nhất." },
};

interface Candidate {
  user_id: string;
  last_active_at: string;
  milestone_days: number;
}

interface Facts {
  id: string;
  lang: string;
  days_since_last_open: number;
  /** "programme" (activated a device), "trial" (free trial started), or
   * "none" (signed up, did neither). */
  stage: "programme" | "trial" | "none";
  programme: string | null;
  programme_days: number | null;
  programme_days_done: number | null;
  trial_exercises_done: number | null;
  last_discomfort: number | null;
}

const WINBACK_PROMPT = `Bạn viết thông báo đẩy (push) ngắn để mời khách quay lại ứng dụng TheraHOME, ứng dụng đồng hành với máy hỗ trợ tập cổ vai gáy TheraNECK+. Khách đã không mở ứng dụng vài ngày.

Bạn nhận một danh sách khách dạng JSON. Với mỗi khách viết một "title" (tối đa 45 ký tự) và một "body" (tối đa 120 ký tự), bằng ngôn ngữ ở trường "lang" (vi = tiếng Việt, en = English, ms = Bahasa Melayu).

Dựa vào "stage":
- "programme": khách đã kích hoạt lộ trình với máy. Nhắc đúng chỗ họ dừng (ví dụ đã xong 5/14 ngày, ngày tiếp theo là ngày 6). Một buổi chỉ mất vài phút.
- "trial": khách đang dùng thử 7 bài tập cổ vai gáy không cần máy. Nhắc số bài đã tập và bài tiếp theo.
- "none": khách đã cài ứng dụng nhưng chưa bắt đầu gì. Mời nhẹ nhàng thử bài kiểm tra cổ 2 phút hoặc bài tập dùng thử ở tab Lộ trình. Không nói "miễn phí", không mời mua máy.

Cách viết:
- Xưng "bạn". Không gọi tên (bạn không được biết tên khách).
- "days_since_last_open" càng lớn, giọng càng nhẹ nhàng, không trách, không tạo cảm giác tội lỗi. Từ 7 ngày trở lên có thể hỏi thăm cổ vai gáy của khách dạo này thế nào.
- Chỉ dùng số liệu được đưa, không bịa.
- Không chẩn đoán, không hứa khỏi, không dùng "chữa", "điều trị". Không nhắc giá, không giảm giá, không mời mua hàng.
- Tự nhiên như tin nhắn của người đồng hành, không giật tít, không viết hoa cả câu. Tối đa một emoji cho cả title và body.
- Văn bản thuần, không Markdown.

Trả về JSON đúng schema, mỗi khách một mục với "id" giữ nguyên.`;

const WINBACK_SCHEMA = {
  type: "object",
  properties: {
    messages: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string" }, title: { type: "string" }, body: { type: "string" } },
        required: ["id", "title", "body"],
        additionalProperties: false,
      },
    },
  },
  required: ["messages"],
  additionalProperties: false,
};

/** Customers per Claude request. */
const PER_REQUEST = 20;

async function writeMessages(group: Facts[]): Promise<Map<string, MilestoneContent>> {
  const byShortId = new Map(group.map((facts, index) => [`u${index + 1}`, facts.id]));
  const payload = group.map((facts, index) => ({ ...facts, id: `u${index + 1}` }));
  const answer = parseJson<{ messages: Array<{ id: string; title: string; body: string }> }>(
    await askClaude({
      label: "winback",
      system: [{ type: "text", text: WINBACK_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: JSON.stringify(payload) }],
      maxTokens: 8000,
      effort: "low",
      schema: WINBACK_SCHEMA,
    }),
  );
  const out = new Map<string, MilestoneContent>();
  for (const message of answer?.messages ?? []) {
    const userId = byShortId.get(message.id);
    const title = message.title?.replace(/\s+/g, " ").trim();
    const body = message.body?.replace(/\s+/g, " ").trim();
    if (userId && title && body && title.length <= 80 && body.length <= 200) out.set(userId, { title, body });
  }
  return out;
}

// deno-lint-ignore no-explicit-any
async function gatherFacts(admin: any, rows: Candidate[]): Promise<Facts[]> {
  const ids = rows.map((row) => row.user_id);
  const [profilesRes, programmesRes, trialsRes, painRes] = await Promise.all([
    admin.from("profiles").select("id, language").in("id", ids),
    admin.from("user_programs").select("id, user_id, activated_at, products(name, total_days)").in("user_id", ids).order("activated_at", { ascending: false }),
    admin.from("trial_progress").select("user_id, started_at, day_log").in("user_id", ids),
    admin.from("pain_logs").select("user_id, score, logged_at").in("user_id", ids).order("logged_at", { ascending: false }).limit(500),
  ]);
  // deno-lint-ignore no-explicit-any
  const profileOf = new Map<string, any>((profilesRes.data ?? []).map((row: any) => [row.id, row]));
  const programmeOf = new Map<string, { id: string; name: string | null; total: number | null }>();
  for (const row of (programmesRes.data ?? []) as Array<{ id: string; user_id: string; products: { name: string; total_days: number } | null }>) {
    if (!programmeOf.has(row.user_id)) programmeOf.set(row.user_id, { id: row.id, name: row.products?.name ?? null, total: row.products?.total_days ?? null });
  }
  const daysDoneOf = new Map<string, number>();
  const programmeIds = [...programmeOf.values()].map((programme) => programme.id);
  if (programmeIds.length) {
    const { data } = await admin.from("user_program_days").select("user_program_id").in("user_program_id", programmeIds).eq("status", "done");
    const counts = new Map<string, number>();
    for (const row of data ?? []) counts.set(row.user_program_id, (counts.get(row.user_program_id) ?? 0) + 1);
    for (const [userId, programme] of programmeOf) daysDoneOf.set(userId, counts.get(programme.id) ?? 0);
  }
  const trialOf = new Map<string, number>();
  for (const row of (trialsRes.data ?? []) as Array<{ user_id: string; started_at: string | null; day_log: Record<string, unknown> | null }>) {
    if (row.started_at) trialOf.set(row.user_id, Object.keys(row.day_log ?? {}).length);
  }
  const painOf = new Map<string, number>();
  for (const row of (painRes.data ?? []) as Array<{ user_id: string; score: number }>) {
    if (!painOf.has(row.user_id)) painOf.set(row.user_id, row.score);
  }

  return rows.map((row) => {
    const profile = profileOf.get(row.user_id);
    const programme = programmeOf.get(row.user_id);
    const trial = trialOf.get(row.user_id);
    const lang = profile?.language === "en" || profile?.language === "ms" ? profile.language : "vi";
    return {
      id: row.user_id,
      lang,
      days_since_last_open: row.milestone_days,
      stage: programme ? "programme" : trial !== undefined ? "trial" : "none",
      programme: programme?.name ?? null,
      programme_days: programme?.total ?? null,
      programme_days_done: programme ? daysDoneOf.get(row.user_id) ?? 0 : null,
      trial_exercises_done: trial ?? null,
      last_discomfort: painOf.get(row.user_id) ?? null,
    };
  });
}

Deno.serve(async (req: Request) => {
  if (!CRON_SECRET || req.headers.get("x-cron-secret") !== CRON_SECRET) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const { data: candidates, error: candidatesError } = await admin.rpc("get_winback_candidates");
  if (candidatesError) {
    console.error("get_winback_candidates failed", candidatesError);
    return new Response(JSON.stringify({ error: candidatesError.message }), { status: 500 });
  }

  const rows = (candidates ?? []) as Candidate[];
  if (rows.length === 0) {
    return new Response(JSON.stringify({ sent: 0, users: 0 }), { headers: { "Content-Type": "application/json" } });
  }

  const userIds = [...new Set(rows.map((r) => r.user_id))];
  const { data: tokenRows, error: tokenError } = await admin
    .from("push_tokens")
    .select("user_id, expo_push_token")
    .in("user_id", userIds);
  if (tokenError) {
    console.error("push_tokens lookup failed", tokenError);
    return new Response(JSON.stringify({ error: tokenError.message }), { status: 500 });
  }

  const tokensByUser = new Map<string, string[]>();
  for (const row of tokenRows ?? []) {
    const list = tokensByUser.get(row.user_id) ?? [];
    list.push(row.expo_push_token);
    tokensByUser.set(row.user_id, list);
  }

  // Personal copy, only for customers a push can actually reach. Any failure
  // here leaves `written` short and those customers get the fixed copy.
  const reachable = rows.filter((row) => MILESTONES[row.milestone_days] && tokensByUser.has(row.user_id));
  const written = new Map<string, MilestoneContent>();
  try {
    const facts = await gatherFacts(admin, reachable);
    for (const result of await mapLimit(chunk(facts, PER_REQUEST), 3, writeMessages)) {
      for (const [userId, content] of result) written.set(userId, content);
    }
  } catch (error) {
    console.error("personal win-back copy failed (using fixed copy):", error);
  }

  const messages: Record<string, unknown>[] = [];
  const sentLog: { user_id: string; last_active_at: string; milestone_days: number }[] = [];

  for (const row of rows) {
    const fixed = MILESTONES[row.milestone_days];
    if (!fixed) continue;
    const content = written.get(row.user_id) ?? fixed;
    const tokens = tokensByUser.get(row.user_id) ?? [];
    for (const token of tokens) {
      messages.push({
        to: token,
        title: content.title,
        body: content.body,
        sound: "default",
        data: { type: "winback", days: row.milestone_days },
      });
    }
    // Log even for users with no push token yet, so they aren't re-queried as
    // a candidate every day this job runs for the rest of their streak.
    sentLog.push({ user_id: row.user_id, last_active_at: row.last_active_at, milestone_days: row.milestone_days });
  }

  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100);
    try {
      await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          ...(EXPO_ACCESS_TOKEN ? { authorization: `Bearer ${EXPO_ACCESS_TOKEN}` } : {}),
        },
        body: JSON.stringify(batch),
      });
    } catch (err) {
      console.error("Expo push send failed", err);
    }
  }

  if (sentLog.length > 0) {
    const { error: logError } = await admin.from("winback_notifications_sent").insert(sentLog);
    if (logError) console.error("Failed to log winback sends", logError);
  }

  console.log(`win-back: ${sentLog.length} users, ${messages.length} pushes, ${written.size} written by Claude`);
  return new Response(JSON.stringify({ sent: messages.length, users: sentLog.length, ai: written.size }), {
    headers: { "Content-Type": "application/json" },
  });
});
