// Phase 6: real expo-notifications wiring. Two independent things live here:
// 1) remote push token registration (`push_tokens` table) — only actually
//    works from an EAS dev/production client, not plain Expo Go (Expo Go
//    dropped remote push support in recent SDKs), so failures here are
//    caught and swallowed rather than surfaced as errors. See CLAUDE.md.
// 2) a local, device-scheduled daily reminder — works everywhere, no
//    server/credentials needed, driven by profiles.daily_reminder_enabled/
//    daily_reminder_time.
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { supabase } from '@/lib/supabase';
import { translate } from '@/lib/i18n';
import { useAppStore, type AppLanguage } from '@/store/useAppStore';
import { localDateString } from '@/lib/localDate';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const DAILY_REMINDER_ID = 'daily-reminder';
const EVENING_REMINDER_ID = 'daily-reminder-evening';
// Category identifiers must not contain `:` or `-` for reliable iOS/Android
// interactive notification handling.
export const UPSALE_NOTIFICATION_CATEGORY = 'upsaleoffer';
export const UPSALE_OPEN_ACTION = 'upsaleopen';

/** Registers the native action shown for marketing pushes. On iOS this is
 * revealed by expanding/long-pressing a notification; Android shows it in
 * the expanded notification UI. */
export async function registerUpsaleNotificationActions(): Promise<void> {
  await Notifications.setNotificationCategoryAsync(
    UPSALE_NOTIFICATION_CATEGORY,
    [{ identifier: UPSALE_OPEN_ACTION, buttonTitle: translate(useAppStore.getState().language, 'openApp'), options: { opensAppToForeground: true } }],
  );
}

/** Requests notification permission and, if granted, registers this
 * device's Expo push token in `push_tokens`. Returns whether permission was
 * granted (independent of whether the token round-trip itself succeeded). */
// The single Android channel every TheraHOME notification lands on — push
// (dispatch-push sends this id) AND the two local reminders. 'default-v2',
// not 'default': Android channel settings are immutable once created, so
// switching the sound to ting.wav required a fresh channel id (devices that
// already created 'default' would otherwise keep the old default sound
// forever).
export const ANDROID_CHANNEL_ID = 'default-v2';

// Incoming voice calls get their own channel (dispatch-push sends this id for
// mode 'call'). Not a cosmetic split: an Android channel is where the user's
// own sound, vibration and Do-Not-Disturb-override choices live, so CSKH can
// give a customer call a ringtone loud enough to notice without changing what
// every other TheraHOME notification sounds like. The insistent vibration
// pattern is the closest a plain notification gets to a ring — a real one
// needs a full-screen intent, which costs a native build and a paid signaling
// plan (see src/components/call/IncomingCallSheet.tsx).
export const ANDROID_CALL_CHANNEL_ID = 'calls-v1';

export async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: translate(useAppStore.getState().language, 'notificationChannelName'),
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 180, 250],
    sound: 'ting.wav',
  }).catch(() => undefined);
  await Notifications.setNotificationChannelAsync(ANDROID_CALL_CHANNEL_ID, {
    name: 'Cuộc gọi đến',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 600, 400, 600, 400, 600],
    sound: 'ting.wav',
    bypassDnd: true,
  }).catch(() => undefined);
}

export async function registerForPushNotifications(userId: string): Promise<boolean> {
  // Channel first, before the permission prompt: on Android 13+ the system
  // permission dialog only appears once the app has at least one channel.
  await ensureAndroidChannel();
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') return false;

  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    // Through an RPC, not a direct upsert. The table's only policy is
    // `user_id = auth.uid()` for every command, and an upsert that lands on
    // an existing row is an UPDATE checked against the row ALREADY THERE —
    // so a handset that registered under one account could never register
    // under the next one. The RPC reassigns the token to whoever is signed
    // in now. See 202610112200_push_tokens_follow_the_handset.sql.
    const { error } = await supabase.rpc('register_push_token', {
      p_token: token,
      p_device: `${Platform.OS} ${Platform.Version}`,
    });
    // Logged unconditionally, not behind __DEV__. The previous version threw
    // this result away entirely, and a release build says nothing — which is
    // exactly how zero staff push tokens went unnoticed through two rounds
    // of "fixing" it. `userId` is passed in for the caller's benefit; the
    // row is written from auth.uid() server-side, so a mismatch here is
    // worth seeing too.
    if (error) {
      console.warn('register_push_token failed:', error.message, { userId });
      return true;
    }
  } catch (err) {
    console.warn('Push token registration failed:', err);
  }

  return true;
}

/** Refreshes an existing granted device token without showing a permission prompt. */
export async function syncPushTokenIfGranted(userId: string): Promise<void> {
  const { status } = await Notifications.getPermissionsAsync();
  if (status === 'granted') await registerForPushNotifications(userId);
}

function interpolateTemplate(value: string, values: Record<string, string | number>) {
  return value.replace(/{{\s*(\w+)\s*}}/g, (_match, key: string) => String(values[key] ?? ''));
}

type SystemTemplateRow = { template_key: string; title: string; body: string; language: string };

/** Every admin-authored template for one language, read once per process.
 *
 * FOUR of these used to go out on every cold start — one from
 * `scheduleDailyReminder`, one from `scheduleEveningReminder`, two more from
 * `backfillTodaysReminders` — each a filtered request for a SINGLE key, and
 * the last two asked for rows the first two had just read. The whole table is
 * 27 rows / 3 KB across 9 keys and 3 languages, so one unfiltered read costs
 * less than any single one of those four and answers all of them (measured
 * 2026-11-07: 490 requests a day for text an admin edits maybe once a month).
 *
 * Process lifetime rather than a TTL: the cache dies with the app, and the
 * reminders are rescheduled on every launch anyway, so an admin's edit reaches
 * a phone on its next cold start — which is exactly when it reached it before.
 *
 * The in-flight map matters as much as the cache: the daily and evening
 * schedulers are fired together with `void`, so without it both would miss an
 * empty cache and both would fetch.
 *
 * A failure is deliberately NOT cached. Every caller has its own hardcoded
 * copy to fall back on, and the next launch should try again rather than be
 * stuck with English-less text because one request failed on a bad connection.
 */
const systemTemplateCache = new Map<AppLanguage, SystemTemplateRow[]>();
const systemTemplateFetches = new Map<AppLanguage, Promise<SystemTemplateRow[]>>();

async function loadSystemTemplates(language: AppLanguage): Promise<SystemTemplateRow[]> {
  const cached = systemTemplateCache.get(language);
  if (cached) return cached;
  const inFlight = systemTemplateFetches.get(language);
  if (inFlight) return inFlight;
  const fetching = (async () => {
    const { data, error } = await supabase
      .from('system_notification_templates')
      .select('template_key, title, body, language')
      .in('language', [language, 'vi']);
    if (error || !data) throw error ?? new Error('system_templates_unavailable');
    const rows = data as SystemTemplateRow[];
    systemTemplateCache.set(language, rows);
    return rows;
  })().finally(() => {
    systemTemplateFetches.delete(language);
  });
  systemTemplateFetches.set(language, fetching);
  return fetching;
}

/** Reads the admin-authored template matching both the key and the
 * caller's own language, falling back to the 'vi' row (mirrors
 * `translate()`'s vi-fallback) if that language hasn't been translated
 * yet, and finally to the hardcoded `fallback` if the row is missing
 * entirely (e.g. before any admin edit) or the query fails. */
async function resolveSystemTemplate(templateKey: string, language: AppLanguage, fallback: { title: string; body: string }, values: Record<string, string | number>) {
  try {
    const forKey = (await loadSystemTemplates(language)).filter((r) => r.template_key === templateKey);
    if (!forKey.length) return fallback;
    const row = forKey.find((r) => r.language === language) ?? forKey.find((r) => r.language === 'vi');
    if (!row) return fallback;
    return { title: interpolateTemplate(row.title, values), body: interpolateTemplate(row.body, values) };
  } catch {
    return fallback;
  }
}

// Marks a scheduled notification as one of the two local, device-only
// reminders — used by `registerLocalReminderInboxSync` below to recognize
// them (and only them) among whatever else `addNotificationReceivedListener`
// might see, since every *other* notification type already has its
// `notifications` row written server-side before it's ever sent as a push
// (see dispatch-push/dispatch-system-notifications) and must not get a
// second, duplicate row here.
type ReminderKind = 'daily' | 'evening';

async function scheduleReminder(identifier: string, enabled: boolean, time: string, title: string, body: string, reminderKind: ReminderKind): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
  if (!enabled) return;

  const [hour, minute] = time.split(':').map(Number);
  if (Number.isNaN(hour) || Number.isNaN(minute)) return;

  // Android: without an explicit channelId expo-notifications drops the
  // reminder onto its auto-created "Miscellaneous" channel — default sound,
  // default importance — while pushes arrive on the configured one. The
  // `content.sound` below is what iOS honours; Android takes the sound from
  // the channel.
  await ensureAndroidChannel();
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: {
      title,
      body,
      sound: 'ting.wav',
      data: { type: 'schedule', destination: 'roadmap', reminderKind },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
    },
  });
}

/** Schedules (or cancels) the local morning workout reminder. `dayNumber` is
 * the user's current roadmap day at the time of scheduling — since this is a
 * device-local repeating trigger (not a server push), the OS fires the same
 * baked-in content every day until this is called again, so the day count
 * only stays accurate as long as the app gets reopened and this reschedules
 * (see the reschedule effect in `app/_layout.tsx`). Safe to call repeatedly —
 * always clears the previous schedule first. */
export async function scheduleDailyReminder(enabled: boolean, time: string, language: AppLanguage = 'vi', dayNumber?: number): Promise<void> {
  const fallback = { title: translate(language, 'dailyReminderTitle'), body: translate(language, 'dailyReminderBody', { day: dayNumber ?? '' }) };
  const copy = await resolveSystemTemplate('daily_workout', language, fallback, { day: dayNumber ?? '' });
  await scheduleReminder(DAILY_REMINDER_ID, enabled, time, copy.title, copy.body, 'daily');
}

/** Independent evening counterpart — same local-notification mechanism,
 * separate identifier so morning/evening can be toggled independently. Its
 * copy doesn't reference a day number, so no rescheduling is needed to stay
 * accurate. */
export async function scheduleEveningReminder(enabled: boolean, time: string, language: AppLanguage = 'vi'): Promise<void> {
  const fallback = { title: translate(language, 'dailyReminderTitle'), body: translate(language, 'eveningReminderBody') };
  const copy = await resolveSystemTemplate('evening_reminder', language, fallback, {});
  await scheduleReminder(EVENING_REMINDER_ID, enabled, time, copy.title, copy.body, 'evening');
}

/**
 * The water reminders: five a day, device-local, nothing server-side.
 *
 * Deliberately NOT routed through `scheduleReminder` above — that one tags
 * its notifications with a `reminderKind`, which is how the inbox listener
 * recognises the two reminders that need a `notifications` row written for
 * them. A nudge to drink a glass is not something anybody needs to find
 * again in a notification centre a week later.
 *
 * Returns whether reminders are on afterwards: asking for notification
 * permission can be refused, and a switch that stays on after a refusal is
 * a lie.
 */
/** The five fixed water-reminder times. Exported so the notification
 * settings screen can name them instead of repeating them in a string that
 * would quietly drift. */
export const WATER_TIMES = ['09:00', '11:00', '14:00', '16:30', '20:00'];
const waterReminderId = (index: number) => `water-reminder-${index}`;

export async function scheduleWaterReminders(
  enabled: boolean,
  language: AppLanguage = 'vi',
): Promise<boolean> {
  await Promise.all(
    WATER_TIMES.map((_time, index) =>
      Notifications.cancelScheduledNotificationAsync(waterReminderId(index)).catch(() => undefined),
    ),
  );
  if (!enabled) return false;

  await ensureAndroidChannel();
  const { status: existing } = await Notifications.getPermissionsAsync();
  let status = existing;
  if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return false;

  const title = translate(language, 'waterReminderTitle');
  const body = translate(language, 'waterReminderBody');
  await Promise.all(
    WATER_TIMES.map((time, index) => {
      const [hour, minute] = time.split(':').map(Number);
      return Notifications.scheduleNotificationAsync({
        identifier: waterReminderId(index),
        content: {
          title,
          body,
          sound: 'ting.wav',
          data: { type: 'water', destination: 'home' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
          ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
        },
      }).catch(() => undefined);
    }),
  );
  return true;
}

/** Writes an inbox row (`record_local_reminder_notification` RPC) the
 * moment a local daily/evening reminder is actually delivered — these are
 * the only two notifications in the app that are purely device-scheduled
 * with no server round-trip, so unlike every other type, they had no
 * `notifications` row at all and could never be found again in the in-app
 * center once dismissed. Registered once from `app/_layout.tsx`.
 *
 * Known limitation: `addNotificationReceivedListener` only fires while
 * this listener is actually alive (foreground, or backgrounded but not
 * killed) — a reminder that fires while the app is fully closed and gets
 * swiped away unopened has no event this code can observe, so it won't be
 * backfilled into the inbox. That's an inherent limit of a purely local,
 * credential-free reminder (see CLAUDE.md's Push/local notifications
 * section) rather than something fixable client-side without turning this
 * into a server-sent push. */
export function registerLocalReminderInboxSync(getUserId: () => string | undefined): () => void {
  const subscription = Notifications.addNotificationReceivedListener((event) => {
    const data = event.request.content.data as { type?: string; reminderKind?: ReminderKind; destination?: string } | undefined;
    if (data?.type !== 'schedule' || (data.reminderKind !== 'daily' && data.reminderKind !== 'evening')) return;
    const userId = getUserId();
    if (!userId) return;
    const { title, body } = event.request.content;
    void (async () => {
      try {
        const { error } = await supabase.rpc('record_local_reminder_notification', {
          p_title: title ?? '',
          p_body: body ?? '',
          p_destination: data.destination ?? 'roadmap',
        });
        if (error && __DEV__) console.warn('Failed to record local reminder in notification center:', error);
      } catch (error) {
        if (__DEV__) console.warn('Local reminder inbox sync skipped while offline:', error);
      }
    })();
  });
  return () => subscription.remove();
}

// Keyed per USER as well as per day: the marker used to be
// "<kind>_<date>" alone, so on a device where two accounts signed in on the
// same day the first one claimed the day and every later account silently got
// no inbox row at all (found 2026-09-13 — the owner's own account claimed the
// morning marker at 09:50 and both QA accounts were skipped for the rest of
// the day). Old markers in the previous format simply never match again.
const REMINDER_BACKFILL_KEY_PREFIX = 'thera_reminder_backfilled_';

/** A local reminder's OS trigger only fires while the device is on, and
 * `registerLocalReminderInboxSync`'s listener above only observes that if
 * the app happens to be alive (foreground or backgrounded-but-not-killed)
 * at that exact moment — in practice the common case for a 7am/8:30pm
 * reminder, since most people aren't holding the app open then, which is
 * why reminders were reported as "fired, but never show up in the
 * notification center." This fills the gap the next time the app is
 * actually opened: if today's scheduled time has already passed and
 * nothing has recorded today's occurrence yet, write the inbox row now.
 * Dedupes via AsyncStorage (there's no cheap way to ask the server
 * "does today's row already exist" without an extra round trip on every
 * check) — safe to call as often as needed, it's a no-op once today's key
 * is set or before the scheduled time has actually passed. */
/** Keys currently being backfilled in THIS process. The AsyncStorage marker
 * alone was check-then-act: `_layout.tsx` calls the backfill on mount and
 * again on the AppState 'active' event, and both calls read "not written
 * yet" before either finished writing, so both inserted. Verified in
 * production — duplicate reminder rows 0.00s apart. The RPC also dedupes
 * server-side now (migration 202609061000); this stops the wasted round trip
 * and covers any caller added later. */
const backfillInFlight = new Set<string>();

/**
 * Claims today's backfill slot WITHOUT writing an inbox row.
 *
 * `backfillTodayReminderIfDue` exists for a reminder that fired while the
 * app was closed. Turning the switch on at 20:32 for a 07:00 reminder is
 * not that: nothing fired this morning, because nothing was scheduled. The
 * backfill could not tell the two apart and posted "Đã đến giờ tập luyện"
 * the moment the switch moved (QA on device, 2026-11-02) — a notification
 * for an event that never happened, with a day number the customer never
 * worked through.
 *
 * Settings calls this whenever it turns a reminder on, or moves one to an
 * hour that has already passed today, so the first real occurrence is
 * tomorrow's.
 */
export async function claimTodayReminderBackfill(userId: string | undefined, kind: ReminderKind): Promise<void> {
  if (!userId) return;
  const storageKey = `${REMINDER_BACKFILL_KEY_PREFIX}${userId}_${kind}_${localDateString(new Date())}`;
  await AsyncStorage.setItem(storageKey, '1').catch(() => {});
}

async function backfillTodayReminderIfDue(userId: string, kind: ReminderKind, enabled: boolean, time: string, title: string, body: string, destination: string): Promise<void> {
  if (!enabled) return;
  const [hour, minute] = time.split(':').map(Number);
  if (Number.isNaN(hour) || Number.isNaN(minute)) return;

  const now = new Date();
  if (now.getHours() < hour || (now.getHours() === hour && now.getMinutes() < minute)) return;

  const dateKey = localDateString(now);
  const storageKey = `${REMINDER_BACKFILL_KEY_PREFIX}${userId}_${kind}_${dateKey}`;
  if (backfillInFlight.has(storageKey)) return;
  const already = await AsyncStorage.getItem(storageKey).catch(() => null);
  if (already) return;

  backfillInFlight.add(storageKey);
  try {
    const { error } = await supabase.rpc('record_local_reminder_notification', { p_title: title, p_body: body, p_destination: destination });
    if (!error) {
      await AsyncStorage.setItem(storageKey, '1').catch(() => {});
    } else if (__DEV__) {
      console.warn('Failed to backfill local reminder in notification center:', error);
    }
  } finally {
    backfillInFlight.delete(storageKey);
  }
}

/** Call on mount and on every app foreground (see `app/_layout.tsx`) —
 * resolves the same copy `scheduleDailyReminder`/`scheduleEveningReminder`
 * would have scheduled, then backfills each into the inbox if due. */
export async function backfillTodaysReminders(
  userId: string | undefined,
  dailyEnabled: boolean,
  dailyTime: string,
  eveningEnabled: boolean,
  eveningTime: string,
  language: AppLanguage = 'vi',
  dayNumber?: number,
): Promise<void> {
  // No signed-in user means there is no inbox to write to, and writing under
  // a device-wide key is exactly the bug this parameter exists to prevent.
  if (!userId) return;
  const dailyFallback = { title: translate(language, 'dailyReminderTitle'), body: translate(language, 'dailyReminderBody', { day: dayNumber ?? '' }) };
  const dailyCopy = await resolveSystemTemplate('daily_workout', language, dailyFallback, { day: dayNumber ?? '' });
  await backfillTodayReminderIfDue(userId, 'daily', dailyEnabled, dailyTime, dailyCopy.title, dailyCopy.body, 'roadmap');

  const eveningFallback = { title: translate(language, 'dailyReminderTitle'), body: translate(language, 'eveningReminderBody') };
  const eveningCopy = await resolveSystemTemplate('evening_reminder', language, eveningFallback, {});
  await backfillTodayReminderIfDue(userId, 'evening', eveningEnabled, eveningTime, eveningCopy.title, eveningCopy.body, 'roadmap');
}

