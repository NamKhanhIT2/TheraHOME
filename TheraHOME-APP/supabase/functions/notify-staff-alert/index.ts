import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// Rings the staff PHONE for a work-queue item that nothing else pushes.
//
// The CSKH console hears every `staff_alerts` row over Realtime. The phone
// is the other half, and it was already covered for two of the three kinds:
// a chat message and a form-check clip both travel as chat messages, so
// `dispatch-push` mode 'chat' already reaches staff. A subscription reaches
// nobody — which is the gap the owner named on 2026-10-13.
//
// So this handles the kinds nothing else pushes: subscriptions, refunds, and
// a xu gift claim. Pushing chat or form_review here would double up with
// dispatch-push, and two notifications for one message is worse than one.
//
// Called by a trigger through pg_net, never by the app — same shared-secret
// pattern as the cron functions, reusing the same Vault value so there is
// nothing new to set up by hand. It is NOT called from verify-subscription:
// the payment path should not grow a reason to fail, and the trigger covers
// an admin's manual grant too, which never goes near that function.
//
// It also carries the appointment pushes (2026-11-13): a trigger on
// `appointments` posts `{ appointmentId, event }` when a visit is booked or
// the customer cancels it, and a per-minute cron posts `event: "reminder"`
// fifteen minutes before each visit. Those go only to the people listed in
// `appointment_notify_recipients` — the owner wanted bookings on one phone,
// not on every staff account.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET_NAME = "voided_cron_secret";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-staff-alert-secret",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const { data: secretOk, error: secretError } = await admin.rpc("cron_secret_matches", {
    p_name: CRON_SECRET_NAME,
    p_value: req.headers.get("x-staff-alert-secret") ?? "",
  });
  if (secretError) {
    console.error("cron_secret_matches failed:", secretError);
    return jsonResponse({ error: "secret_check_failed" }, 500);
  }
  if (!secretOk) return jsonResponse({ error: "unauthorized" }, 401);

  let body: { alertId?: string; appointmentId?: string; event?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }
  if (body.appointmentId) return await pushAppointment(admin, body.appointmentId, body.event);
  if (!body.alertId) return jsonResponse({ error: "missing_alert_id" }, 400);

  // Read the alert rather than trust the trigger's payload: the row is the
  // record, and reading it means a retry can never push a stale title.
  const { data: alert, error: alertError } = await admin
    .from("staff_alerts")
    .select("id, kind, title, body, handled_at")
    .eq("id", body.alertId)
    .maybeSingle();
  if (alertError) return jsonResponse({ error: alertError.message }, 500);
  if (!alert) return jsonResponse({ ok: true, skipped: "gone" });
  // Somebody got there first in the second it took to arrive here.
  if (alert.handled_at) return jsonResponse({ ok: true, skipped: "handled" });
  // Chat and form_review are left out because `dispatch-push` already reaches
  // staff for both and two notifications for one message is worse than one.
  const PUSHED = ["subscription", "subscription_refund", "coin_gift"];
  if (!PUSHED.includes(alert.kind as string)) {
    return jsonResponse({ ok: true, skipped: "kind" });
  }

  // `staff_user_ids()` rather than a query of its own: staff on this project
  // are staff by profiles.account_type and their contact rows carry empty
  // roles, so an inline roles query misses every real one. The same mistake
  // cost dispatch-push its staff recipients once already.
  const { data: staffRows, error: staffError } = await admin.rpc("staff_user_ids");
  if (staffError) return jsonResponse({ error: staffError.message }, 500);
  const ids = (staffRows ?? [])
    .map((row: unknown) => (typeof row === "string" ? row : (row as { staff_user_ids?: string })?.staff_user_ids))
    .filter((id: unknown): id is string => typeof id === "string");
  if (ids.length === 0) return jsonResponse({ ok: true, sent: 0 });

  return await sendPush(admin, ids, alert.title as string, (alert.body as string | null) ?? "Mở TheraHOME để xem");
});

// deno-lint-ignore no-explicit-any
async function sendPush(admin: any, userIds: string[], title: string, text: string, data?: Record<string, unknown>) {
  const { data: tokens, error: tokenError } = await admin
    .from("push_tokens")
    .select("expo_push_token")
    .in("user_id", userIds);
  if (tokenError) return jsonResponse({ error: tokenError.message }, 500);

  const seen = new Set<string>();
  const messages = (tokens ?? [])
    .map((row: { expo_push_token: string | null }) => row.expo_push_token)
    .filter((token: string | null): token is string => !!token && !seen.has(token) && !!seen.add(token))
    .map((to: string) => ({
      to,
      title,
      body: text,
      sound: "ting.wav",
      channelId: "default-v2",
      priority: "high",
      ...(data ? { data } : {}),
    }));
  if (messages.length === 0) return jsonResponse({ ok: true, sent: 0 });

  const accessToken = Deno.env.get("EXPO_ACCESS_TOKEN");
  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    body: JSON.stringify(messages.slice(0, 100)),
  });
  if (!response.ok) {
    const text = await response.text();
    console.error("Expo push failed:", text);
    return jsonResponse({ error: "push_failed" }, 502);
  }

  return jsonResponse({ ok: true, sent: messages.length });
}

const TOPIC_VN: Record<string, string> = {
  pain: "Đau cổ, vai, lưng",
  form: "Xem lại động tác",
  program: "Hỏi về lộ trình",
  other: "Việc khác",
};

/** "Thứ Bảy 14/11, 08:00", Vietnam time — staff read Vietnamese. */
function whenVn(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 7 * 3_600_000);
  const days = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${days[d.getUTCDay()]} ${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

// deno-lint-ignore no-explicit-any
async function pushAppointment(admin: any, appointmentId: string, event: string | undefined) {
  const { data: appt, error } = await admin
    .from("appointments")
    .select("id, user_id, starts_at, topic, note, status, cancelled_by")
    .eq("id", appointmentId)
    .maybeSingle();
  if (error) return jsonResponse({ error: error.message }, 500);
  if (!appt) return jsonResponse({ ok: true, skipped: "gone" });
  // The row is the authority: a late retry must not announce a booking that
  // has since been cancelled, nor a cancellation staff made themselves.
  if ((event === "booked" || event === "reminder") && appt.status !== "booked") {
    return jsonResponse({ ok: true, skipped: "not_booked" });
  }
  if (event === "cancelled" && !(appt.status === "cancelled" && appt.cancelled_by === "customer")) {
    return jsonResponse({ ok: true, skipped: "not_customer_cancel" });
  }

  const { data: recipients, error: recipientError } = await admin
    .from("appointment_notify_recipients")
    .select("user_id");
  if (recipientError) return jsonResponse({ error: recipientError.message }, 500);
  const ids = (recipients ?? []).map((row: { user_id: string }) => row.user_id);
  if (ids.length === 0) return jsonResponse({ ok: true, sent: 0 });

  const { data: profile } = await admin.from("profiles").select("full_name").eq("id", appt.user_id).maybeSingle();
  const name = (profile?.full_name as string | null)?.trim() || "Khách hàng";
  const when = whenVn(appt.starts_at as string);
  const topic = TOPIC_VN[appt.topic as string] ?? "Việc khác";
  const note = (appt.note as string | null)?.trim();
  const withNote = (line: string) => (note ? `${line}\nGhi chú: ${note.slice(0, 120)}` : line);
  let title: string;
  let text: string;
  if (event === "cancelled") {
    title = "📅 Khách huỷ lịch hẹn";
    text = `${name} · ${when}`;
  } else if (event === "reminder") {
    title = "⏰ 15 phút nữa có lịch hẹn";
    text = withNote(`${name} · ${when.split(", ")[1] ?? when} · ${topic}`);
  } else {
    title = "📅 Lịch hẹn mới";
    text = withNote(`${name} · ${when} · ${topic}`);
  }
  return await sendPush(admin, ids, title, text, { type: "appointment", appointmentId });
}
