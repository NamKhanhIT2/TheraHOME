import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { askClaudeWithTools } from "../_shared/claude.ts";
import { knowledgeTools, type SearchLog } from "../_shared/knowledge.ts";

// The console's "Hỏi thử" box (Admin → AI): asks the assistant a question
// the way a customer would, and shows the answer together with what it
// searched for and found. Nothing is saved: no chat row, no gap, no search
// log. Staff only (admin/cskh).
//
// `prompt` lets staff try an edited system prompt before saving it; without
// it the live one from `ai_prompts` is used.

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

// Same tail the real chat appends (chat-ai-reply), Vietnamese only.
const TAIL = [
  "QUY TẮC NGÔN NGỮ (ưu tiên hơn mọi hướng dẫn về ngôn ngữ ở trên): người dùng đang dùng ứng dụng bằng tiếng Việt — luôn trả lời bằng tiếng Việt. Nếu người dùng viết bằng ngôn ngữ khác, trả lời bằng đúng ngôn ngữ họ viết.",
  "ĐỊNH DẠNG: viết văn xuôi thuần như một tin nhắn. Không dùng Markdown — không ##, không ```, không gạch đầu dòng bằng * hoặc -. Nếu cần nhấn mạnh, dùng **chữ** (dạng duy nhất ứng dụng hiển thị được).",
].join("\n\n");

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const authorization = req.headers.get("Authorization") ?? "";
  const caller = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: authorization } } });
  const { data: { user } } = await caller.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
  if (!user) return json({ error: "unauthorized" }, 401);
  const { data: roles } = await caller.rpc("current_web_roles");
  const isStaff = Array.isArray(roles) && (roles.includes("admin") || roles.includes("cskh"));
  if (!isStaff) return json({ error: "staff_required" }, 403);

  let question = "";
  let promptOverride: string | null = null;
  try {
    const body = await req.json();
    question = String(body?.question ?? "").trim().slice(0, 2000);
    if (typeof body?.prompt === "string" && body.prompt.trim()) promptOverride = body.prompt.trim();
  } catch {
    // handled below
  }
  if (!question) return json({ error: "question_required" }, 400);

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  let prompt = promptOverride;
  if (!prompt) {
    const { data } = await admin.from("ai_prompts").select("system_prompt").eq("id", true).maybeSingle();
    prompt = (data?.system_prompt as string | undefined)?.trim() ?? "";
  }

  const searches: SearchLog[] = [];
  const gaps: string[] = [];
  const answer = await askClaudeWithTools({
    label: "knowledge-test",
    system: [{ type: "text", text: `${prompt}\n\n${TAIL}`, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: question }],
    maxTokens: 4096,
    effort: "low",
    fallback: true,
    tools: knowledgeTools(admin, { threadId: null, record: false, searches, gaps }),
  });

  return json({ answer, searches, gaps });
});
