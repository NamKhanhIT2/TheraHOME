// Lịch hẹn với chuyên viên — the console side.
//
// The customer books in the app; the visit itself happens in the
// specialist's Google Meet room. This file is everything the "Lịch hẹn" tab
// reads and writes. Schema, RLS and the RPCs are in
// TheraHOME-APP/supabase/migrations/202611121400_appointments_with_a_specialist.sql.
//
// Kept out of db.ts on purpose: that file is shared by every tab and already
// 3.700 lines, and nothing else needs these.

import { supabase } from "./supabase";
import { sendSpecialistMessage } from "./db";

export type AppointmentStatus = "booked" | "cancelled" | "completed" | "no_show";
export type AppointmentTopic = "pain" | "form" | "program" | "other";

export type Specialist = {
  userId: string;
  displayName: string;
  title: string | null;
  meetUrl: string | null;
  active: boolean;
};

export type Appointment = {
  id: string;
  slotId: string | null;
  userId: string;
  specialistId: string;
  startsAt: string;
  endsAt: string;
  topic: AppointmentTopic;
  note: string | null;
  status: AppointmentStatus;
  cancelledBy: "customer" | "staff" | null;
  cancelReason: string | null;
  staffNote: string | null;
  threadId: string | null;
  isReview: boolean;
  customerName: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
};

export type Slot = {
  id: string;
  specialistId: string;
  startsAt: string;
  endsAt: string;
};

export const TOPIC_LABEL: Record<AppointmentTopic, string> = {
  pain: "Đau cổ, vai, lưng",
  form: "Xem lại động tác",
  program: "Hỏi về lộ trình",
  other: "Việc khác",
};

/** A Meet link as people paste it — with `?authuser=1`, `?pli=1`, a missing
 * scheme, capitals — reduced to the one form the database accepts. Returns
 * null when it is not a Meet room at all. */
export function normalizeMeetUrl(raw: string): string | null {
  const match = raw.trim().toLowerCase().match(/(?:https?:\/\/)?meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})(?:[/?#].*)?$/);
  return match ? `https://meet.google.com/${match[1]}` : null;
}

function mapSpecialist(row: Record<string, unknown>): Specialist {
  return {
    userId: row.user_id as string,
    displayName: row.display_name as string,
    title: (row.title as string | null) ?? null,
    meetUrl: (row.meet_url as string | null) ?? null,
    active: Boolean(row.active),
  };
}

export async function fetchSpecialists(): Promise<Specialist[]> {
  const { data, error } = await supabase
    .from("specialists")
    .select("user_id, display_name, title, meet_url, active")
    .order("created_at");
  if (error) throw error;
  return ((data ?? []) as Record<string, unknown>[]).map(mapSpecialist);
}

export async function currentStaffId(): Promise<string> {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) throw error ?? new Error("not_signed_in");
  return user.id;
}

/** Creates or updates the signed-in staff member's own specialist card. */
export async function saveMySpecialist(input: { displayName: string; title: string | null; meetUrl: string | null; active: boolean }): Promise<Specialist> {
  const userId = await currentStaffId();
  const { data, error } = await supabase
    .from("specialists")
    .upsert(
      { user_id: userId, display_name: input.displayName, title: input.title, meet_url: input.meetUrl, active: input.active },
      { onConflict: "user_id" },
    )
    .select("user_id, display_name, title, meet_url, active");
  if (error) throw error;
  if (!data || data.length === 0) throw new Error("blocked_or_already_deleted");
  return mapSpecialist(data[0] as Record<string, unknown>);
}

/** Slots and visits from a week back to a month ahead — enough to mark last
 * week's visits and see what is coming. */
export async function fetchSchedule(): Promise<{ slots: Slot[]; appointments: Appointment[] }> {
  const from = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const to = new Date(Date.now() + 31 * 86_400_000).toISOString();

  const [slotsRes, apptRes] = await Promise.all([
    supabase
      .from("appointment_slots")
      .select("id, specialist_id, starts_at, ends_at")
      .gte("starts_at", from)
      .lt("starts_at", to)
      .order("starts_at"),
    supabase
      .from("appointments")
      .select("id, slot_id, user_id, specialist_id, starts_at, ends_at, topic, note, status, cancelled_by, cancel_reason, staff_note, thread_id, is_review")
      .gte("starts_at", from)
      .lt("starts_at", to)
      .order("starts_at"),
  ]);
  if (slotsRes.error) throw slotsRes.error;
  if (apptRes.error) throw apptRes.error;

  const rows = (apptRes.data ?? []) as Record<string, unknown>[];
  const userIds = [...new Set(rows.map((r) => r.user_id as string))];
  const people = new Map<string, Record<string, unknown>>();
  if (userIds.length > 0) {
    const { data: profiles } = await supabase.from("profiles").select("id, full_name, phone, email").in("id", userIds);
    for (const p of (profiles ?? []) as Record<string, unknown>[]) people.set(p.id as string, p);
  }

  return {
    slots: ((slotsRes.data ?? []) as Record<string, unknown>[]).map((r) => ({
      id: r.id as string,
      specialistId: r.specialist_id as string,
      startsAt: r.starts_at as string,
      endsAt: r.ends_at as string,
    })),
    appointments: rows.map((r) => {
      const p = people.get(r.user_id as string);
      return {
        id: r.id as string,
        slotId: (r.slot_id as string | null) ?? null,
        userId: r.user_id as string,
        specialistId: r.specialist_id as string,
        startsAt: r.starts_at as string,
        endsAt: r.ends_at as string,
        topic: r.topic as AppointmentTopic,
        note: (r.note as string | null) ?? null,
        status: r.status as AppointmentStatus,
        cancelledBy: (r.cancelled_by as "customer" | "staff" | null) ?? null,
        cancelReason: (r.cancel_reason as string | null) ?? null,
        staffNote: (r.staff_note as string | null) ?? null,
        threadId: (r.thread_id as string | null) ?? null,
        isReview: Boolean(r.is_review),
        customerName: (p?.full_name as string | null) ?? null,
        customerPhone: (p?.phone as string | null) ?? null,
        customerEmail: (p?.email as string | null) ?? null,
      };
    }),
  };
}

/** Cuts a stretch of one day into visits. Times are local to the browser,
 * which for CSKH is Vietnam time. Returns how many slots were created
 * (overlaps with existing slots are skipped, not errors). */
export async function openSlots(input: { specialistId: string; from: Date; to: Date; minutes: number; gapMinutes: number }): Promise<number> {
  const { data, error } = await supabase.rpc("open_appointment_slots_for", {
    p_specialist: input.specialistId,
    p_from: input.from.toISOString(),
    p_to: input.to.toISOString(),
    p_minutes: input.minutes,
    p_gap_minutes: input.gapMinutes,
  });
  if (error) throw error;
  return Number(data ?? 0);
}

/** Withdraws an open slot. RLS refuses one somebody holds, and PostgREST
 * answers that refusal with zero rows rather than an error. */
export async function withdrawSlot(id: string): Promise<void> {
  const { data, error } = await supabase.from("appointment_slots").delete().eq("id", id).select("id");
  if (error) throw error;
  if (!data || data.length === 0) throw new Error("Giờ này đã có khách đặt, không rút được.");
}

export async function markAppointment(id: string, patch: { status?: "completed" | "no_show" | "booked"; staffNote?: string | null }): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.staffNote !== undefined) payload.staff_note = patch.staffNote;
  const { data, error } = await supabase.from("appointments").update(payload).eq("id", id).select("id");
  if (error) throw error;
  if (!data || data.length === 0) throw new Error("blocked_or_already_deleted");
}

/** Cancels on the customer's behalf. The RPC writes the explanation into
 * their support thread; this sends the push that makes them see it. */
export async function cancelAppointmentAsStaff(appointment: Appointment, reason: string | null): Promise<void> {
  const { error } = await supabase.rpc("cancel_appointment", { p_id: appointment.id, p_reason: reason });
  if (error) throw error;
  if (appointment.threadId) {
    void supabase.functions.invoke("dispatch-push", {
      body: { mode: "chat", threadId: appointment.threadId, senderType: "specialist", preview: "Lịch hẹn của bạn đã được huỷ" },
    });
  }
}

/** The specialist's advice after a visit, written into the customer's
 * support thread so they can read it again later. */
export async function sendAdvice(appointment: Appointment, text: string): Promise<void> {
  if (!appointment.threadId) throw new Error("Khách này chưa có khung chat.");
  await sendSpecialistMessage(appointment.threadId, text);
}
