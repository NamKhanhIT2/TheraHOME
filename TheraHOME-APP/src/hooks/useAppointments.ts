// Đặt lịch gặp chuyên viên — the app side.
//
// The customer books a time a specialist has opened. At that time they "Gọi
// video" from the app (LiveKit, src/hooks/useVisitCall.ts) and the specialist
// answers on their phone. That has been the primary way in since 2026-12-06
// (owner: "gọi video trong app là chính, link gg meet chỉ dự phòng"); the
// specialist's Google Meet room, which is how visits ran from 2026-11-12,
// is kept as the fallback for when the call will not connect.
//
// Both ways in open in the same window — ten minutes before the visit until
// five after — and both close for good once a call for the visit has been
// answered and lasted a minute: the server marks the visit 'completed', so
// it moves to "Lịch sử" on its own. See
// supabase/migrations/202612061000_video_call_is_the_appointment_room.sql.
//
// Everything goes through RPCs (see
// supabase/migrations/202611121400_appointments_with_a_specialist.sql):
// the Meet link is not a column the app can read, only `appointment_join_url`
// hands it out, and only around the visit's own time.
//
// Cost discipline (see the egress notes in docs/feature-notes.md): no
// realtime channel and no polling. Lists load when a screen that shows them
// mounts or regains focus, and that is all.
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { ANDROID_CHANNEL_ID, ensureAndroidChannel } from '@/lib/pushNotifications';
import { translate, type TranslationKey } from '@/lib/i18n';
import { useAppStore, type AppLanguage } from '@/store/useAppStore';

export type AppointmentTopic = 'pain' | 'form' | 'program' | 'other';
export type AppointmentStatus = 'booked' | 'cancelled' | 'completed' | 'no_show';

export interface OpenSlot {
  /** null only for the generated times App Review is offered when nobody has
   * opened a real slot; `startsAt` then says which one was picked. */
  slotId: string | null;
  startsAt: string;
  endsAt: string;
  specialistName: string;
  specialistTitle: string | null;
}

export interface Appointment {
  id: string;
  startsAt: string;
  endsAt: string;
  topic: AppointmentTopic;
  note: string | null;
  status: AppointmentStatus;
  cancelledBy: 'customer' | 'staff' | null;
  cancelReason: string | null;
  specialistName: string;
  specialistTitle: string | null;
  hasRoom: boolean;
  isReview: boolean;
}

export const TOPICS: { id: AppointmentTopic; labelKey: TranslationKey; icon: string }[] = [
  { id: 'pain', labelKey: 'apptTopicPain', icon: 'activity' },
  { id: 'form', labelKey: 'apptTopicForm', icon: 'video' },
  { id: 'program', labelKey: 'apptTopicProgram', icon: 'calendar' },
  { id: 'other', labelKey: 'apptTopicOther', icon: 'message-circle' },
];

/** The room — the in-app video call and the Meet fallback alike — opens ten
 * minutes before and stays open until five after the visit ends. Mirrored
 * from `appointment_join_url` and `live_appointment_for`, the real gates.
 * Short on purpose: every customer shares one Meet room, so a longer tail let
 * the previous customer knock in the middle of the next visit. */
export const ROOM_OPENS_BEFORE_MS = 10 * 60_000;
const ROOM_CLOSES_AFTER_MS = 5 * 60_000;

export function roomIsOpen(appointment: Appointment, now: number): boolean {
  if (appointment.status !== 'booked') return false;
  if (appointment.isReview) return true;
  const start = new Date(appointment.startsAt).getTime();
  const end = new Date(appointment.endsAt).getTime();
  return now >= start - ROOM_OPENS_BEFORE_MS && now <= end + ROOM_CLOSES_AFTER_MS;
}

/**
 * The customer's next visit, for the chat header's video button.
 *
 * The button shows from the moment a visit is booked (owner, 2026-12-06:
 * "ngay khi đặt lịch thì icon nút gọi video phải hiện rồi") until the visit
 * is over or its call has happened — `isUpcoming` covers both, since a call
 * that happened marks the visit 'completed'. It only CALLS while the room is
 * open; before that a tap says when it opens (`opensAt`).
 *
 * Reads the same cached `my_appointments` list as the visits screen (no
 * extra request while it is fresh) and re-reads the clock every 30 s, only
 * while a visit is still ahead, so the button opens and goes on time without
 * asking the server anything.
 *
 * App Review bypasses every gate, so a review account always has a working
 * button; `start_call` lets it through without a visit.
 */
export function useLiveVisit(userId: string | undefined, isReviewAccount: boolean): {
  visible: boolean;
  open: boolean;
  /** When the call opens, for a visit not open yet; null otherwise. */
  opensAt: string | null;
} {
  const { data } = useMyAppointments(userId);
  const [now, setNow] = useState(() => Date.now());
  const next = (data ?? [])
    .filter((a) => isUpcoming(a, now))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const nextId = next?.id;
  useEffect(() => {
    if (!nextId) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [nextId]);
  if (isReviewAccount) return { visible: true, open: true, opensAt: null };
  if (!next) return { visible: false, open: false, opensAt: null };
  const open = roomIsOpen(next, now);
  return { visible: true, open, opensAt: open ? null : callOpensAt(next) };
}

/** The moment the visit's call (and Meet room) opens. */
export function callOpensAt(appointment: Appointment): string {
  return new Date(new Date(appointment.startsAt).getTime() - ROOM_OPENS_BEFORE_MS).toISOString();
}

/** Booked and not yet over — what "Sắp tới" lists. */
export function isUpcoming(appointment: Appointment, now: number): boolean {
  return appointment.status === 'booked' && new Date(appointment.endsAt).getTime() + ROOM_CLOSES_AFTER_MS > now;
}

// Called through an untyped handle on purpose. The generated types say every
// column these functions return is non-null and that `p_slot_id` is required,
// and neither is true: App Review is offered slots with no id yet, and a
// specialist may have no title. The mappers below are the real contract.
type UntypedRpc = (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
const rpc = supabase.rpc.bind(supabase) as unknown as UntypedRpc;

/** The server's error codes, turned into a sentence the customer can act on. */
export function appointmentErrorKey(error: unknown): TranslationKey {
  const message = error instanceof Error ? error.message : String((error as { message?: unknown })?.message ?? error);
  if (message.includes('already_booked')) return 'apptErrAlreadyBooked';
  if (message.includes('slot_taken') || message.includes('slot_past') || message.includes('slot_not_found')) return 'apptErrSlotTaken';
  if (message.includes('too_late_to_cancel')) return 'apptErrTooLate';
  if (message.includes('room_not_open_yet')) return 'apptErrRoomNotOpen';
  if (message.includes('room_closed')) return 'apptErrRoomClosed';
  if (message.includes('no_room')) return 'apptErrNoRoom';
  return 'errGeneric';
}

function mapAppointment(row: Record<string, unknown>): Appointment {
  return {
    id: row.id as string,
    startsAt: row.starts_at as string,
    endsAt: row.ends_at as string,
    topic: row.topic as AppointmentTopic,
    note: (row.note as string | null) ?? null,
    status: row.status as AppointmentStatus,
    cancelledBy: (row.cancelled_by as 'customer' | 'staff' | null) ?? null,
    cancelReason: (row.cancel_reason as string | null) ?? null,
    specialistName: row.specialist_name as string,
    specialistTitle: (row.specialist_title as string | null) ?? null,
    hasRoom: Boolean(row.has_room),
    isReview: Boolean(row.is_review),
  };
}

export function useMyAppointments(userId: string | undefined) {
  return useQuery({
    queryKey: ['appointments', userId],
    queryFn: async (): Promise<Appointment[]> => {
      const { data, error } = await rpc('my_appointments');
      if (error) throw error;
      return ((data ?? []) as Record<string, unknown>[]).map(mapAppointment);
    },
    enabled: !!userId,
    staleTime: 60_000,
  });
}

export function useOpenSlots(userId: string | undefined) {
  return useQuery({
    queryKey: ['appointment_slots', userId],
    queryFn: async (): Promise<OpenSlot[]> => {
      const { data, error } = await rpc('open_appointment_slots', { p_days: 7 });
      if (error) throw error;
      return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
        slotId: (row.slot_id as string | null) ?? null,
        startsAt: row.starts_at as string,
        endsAt: row.ends_at as string,
        specialistName: row.specialist_name as string,
        specialistTitle: (row.specialist_title as string | null) ?? null,
      }));
    },
    enabled: !!userId,
    // A slot somebody else just took fails at booking with a clear message,
    // so a list a little out of date costs one retry, not a wrong booking.
    staleTime: 30_000,
  });
}

export function useBookAppointment(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { slot: OpenSlot; topic: AppointmentTopic; note: string }) => {
      const { data, error } = await rpc('book_appointment', {
        p_slot_id: input.slot.slotId,
        p_topic: input.topic,
        p_note: input.note.trim() || null,
        p_starts_at: input.slot.slotId ? null : input.slot.startsAt,
      });
      if (error) throw error;
      const row = data as { id: string; thread_id: string | null };
      // No push from here: a trigger on `appointments` tells the staff listed
      // in `appointment_notify_recipients`, for bookings and cancellations
      // alike, without depending on this build.
      await askForNotificationPermission();
      return row;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['appointments', userId] });
      void queryClient.invalidateQueries({ queryKey: ['appointment_slots', userId] });
      void queryClient.invalidateQueries({ queryKey: ['chat_messages'] });
    },
  });
}

export function useCancelAppointment(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (appointmentId: string) => {
      const { error } = await rpc('cancel_appointment', { p_id: appointmentId });
      if (error) throw error;
      await cancelReminders(appointmentId);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['appointments', userId] });
      void queryClient.invalidateQueries({ queryKey: ['appointment_slots', userId] });
      void queryClient.invalidateQueries({ queryKey: ['chat_messages'] });
    },
  });
}

/** The Meet link for one visit — asked for at the moment of joining, never
 * cached, because the server only hands it out around the visit's time. */
export async function fetchJoinUrl(appointmentId: string): Promise<string> {
  const { data, error } = await rpc('appointment_join_url', { p_id: appointmentId });
  if (error) throw error;
  if (typeof data !== 'string' || !data.startsWith('https://meet.google.com/')) throw new Error('no_room');
  return data;
}

// ── Reminders ──────────────────────────────────────────────────────────
//
// One local notification per booked visit, fifteen minutes before (the owner
// dropped the day-before one on 2026-11-13). Device-scheduled, so it costs no
// request. Reconciled against the server's list:
//   - whenever the visits list loads, and
//   - whenever the app comes to the foreground while a reminder is pending,
//     so a visit staff cancelled in the console does not still ring the
//     customer fifteen minutes before a time that no longer exists. That
//     second check only asks the server when this phone actually has a
//     reminder waiting, so a customer with no booking costs nothing.

const REMINDER_PREFIX = 'appointment-';
const SOON_BEFORE_MS = 15 * 60_000;

function reminderId(appointmentId: string): string {
  return `${REMINDER_PREFIX}${appointmentId}-soon`;
}

async function askForNotificationPermission(): Promise<void> {
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.status === 'undetermined') await Notifications.requestPermissionsAsync();
  } catch {
    // A reminder is a nicety; the booking stands without one.
  }
}

async function cancelReminders(appointmentId: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(reminderId(appointmentId)).catch(() => undefined);
}

export function formatClock(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Days from today, on the phone's calendar: 0 today, 1 tomorrow. */
export function daysFromToday(iso: string): number {
  const d = new Date(iso);
  const now = new Date();
  const a = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const b = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((a - b) / 86_400_000);
}

const WEEKDAY_KEYS: TranslationKey[] = ['weekdaySun', 'weekdayMon', 'weekdayTue', 'weekdayWed', 'weekdayThu', 'weekdayFri', 'weekdaySat'];

/** "T5, 14/11" — the app's own weekday abbreviations, so it reads the same in
 * all three languages without depending on the device's Intl data. */
export function formatDay(iso: string, language: AppLanguage): string {
  const d = new Date(iso);
  return `${translate(language, WEEKDAY_KEYS[d.getDay()])}, ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** "Hôm nay", "Ngày mai", otherwise "T5, 14/11". */
export function formatDayNear(iso: string, language: AppLanguage): string {
  const offset = daysFromToday(iso);
  if (offset === 0) return translate(language, 'today');
  if (offset === 1) return translate(language, 'apptTomorrow');
  return formatDay(iso, language);
}

async function pendingReminderIds(): Promise<Set<string>> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  return new Set(scheduled.map((n) => n.identifier).filter((id) => id.startsWith(REMINDER_PREFIX)));
}

/** Makes the scheduled reminders match the visits: one per upcoming booking,
 * none for anything else — including the day-before ones an earlier build of
 * this branch scheduled. */
async function reconcileReminders(appointments: Appointment[], language: AppLanguage): Promise<void> {
  await ensureAndroidChannel();
  const pending = await pendingReminderIds();
  const now = Date.now();
  const live = appointments.filter((a) => a.status === 'booked' && new Date(a.startsAt).getTime() - SOON_BEFORE_MS > now + 5_000);
  const wanted = new Set(live.map((a) => reminderId(a.id)));
  for (const id of pending) {
    if (!wanted.has(id)) await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
  }
  for (const appointment of live) {
    const id = reminderId(appointment.id);
    if (pending.has(id)) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: {
        title: translate(language, 'apptReminderSoonTitle'),
        body: translate(language, 'apptReminderSoonBody', { time: formatClock(appointment.startsAt) }),
        sound: 'ting.wav',
        data: { type: 'appointment', appointmentId: appointment.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(new Date(appointment.startsAt).getTime() - SOON_BEFORE_MS),
        ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
      },
    });
  }
}

/** Reconciles every time the visits list loads. */
export function useAppointmentReminders(appointments: Appointment[] | undefined): void {
  const language = useAppStore((s) => s.language);
  useEffect(() => {
    if (!appointments) return;
    reconcileReminders(appointments, language).catch((error) => {
      if (__DEV__) console.warn('Appointment reminders not synced:', error);
    });
  }, [appointments, language]);
}

/** Mounted once in the signed-in shell: on launch and on every return to the
 * foreground, if this phone has a visit reminder waiting, checks it is still
 * for a live visit. No reminder waiting, no request. */
export function useAppointmentRemindersOnResume(userId: string | undefined): void {
  const language = useAppStore((s) => s.language);
  useEffect(() => {
    if (!userId) return;
    let running = false;
    const check = async () => {
      if (running) return;
      running = true;
      try {
        if ((await pendingReminderIds()).size === 0) return;
        const { data, error } = await rpc('my_appointments');
        if (error) return;
        await reconcileReminders(((data ?? []) as Record<string, unknown>[]).map(mapAppointment), language);
      } catch (error) {
        if (__DEV__) console.warn('Appointment reminders not rechecked:', error);
      } finally {
        running = false;
      }
    };
    void check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => subscription.remove();
  }, [userId, language]);
}
