// Carries out what the AI assistant was asked to do in the app — see
// `src/lib/aiActions.ts` for the list and `_shared/appActions.ts` (Edge
// Function side) for how the model asks.
//
// At once, with no confirmation step (owner 2026-12-04). Each action runs
// under the customer's own login through the same tables and helpers a tap
// would use, so RLS is the limit and nothing here can do more than the
// customer could by hand.
//
// It reads what it needs from the react-query cache rather than mounting the
// hooks: Home is always underneath the chat and has already loaded the
// customer's programmes, and a hook here would refetch them every time the
// chat opens — Supabase's request count is the plan's ceiling.
//
// The assistant has already SAID it did the thing by the time this runs, so
// an action that cannot be carried out is never silent: the customer gets an
// alert saying what did not happen.
import { useCallback } from 'react';
import { Alert, Linking } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { AI_SCREEN_ROUTES, nextWaterCups, type AiAction } from '@/lib/aiActions';
import { localDateString } from '@/lib/localDate';
import { claimTodayReminderBackfill, registerForPushNotifications, scheduleDailyReminder, scheduleEveningReminder } from '@/lib/pushNotifications';
import { translate, type TranslationKey } from '@/lib/i18n';
import { useAppStore, type AppLanguage } from '@/store/useAppStore';
import type { ActivatedProgram, DayRow } from '@/hooks/usePrograms';
import type { ProfileRow } from '@/hooks/useProfile';

/** Tabs live under the chat in the stack: go back to them rather than
 * stacking a second copy on top. */
const TAB_SCREENS = new Set(['home', 'roadmap', 'store', 'community']);

/** Long enough for the reply to appear (and start being read) before the
 * screen changes under it. */
const NAVIGATION_DELAY_MS = 700;

interface Context {
  userId: string;
  language: AppLanguage;
  queryClient: QueryClient;
}

/** A failure the customer should be told about. */
class ActionProblem extends Error {
  constructor(public key: TranslationKey) {
    super(key);
  }
}

/** The programme the customer is looking at, from Home's cache. */
function currentProgram({ userId, queryClient }: Context): ActivatedProgram | null {
  const cached = queryClient.getQueriesData<ActivatedProgram[]>({ queryKey: ['user_programs', userId] });
  const programs = cached.map(([, data]) => data).find((data) => data && data.length > 0);
  if (!programs) return null;
  const selected = useAppStore.getState().selectedProductId;
  return programs.find((program) => program.productId === selected) ?? programs[0];
}

function openDay(context: Context, day: number) {
  const program = currentProgram(context);
  if (!program) throw new ActionProblem('aiActionNeedsProgram');
  if (day > program.product.totalDays) throw new ActionProblem('aiActionNoSuchDay');
  // The day screen applies its own rules — calendar, paid phases, the
  // discomfort check-in — exactly as it does when opened from a link.
  router.push({ pathname: '/day/[dayId]', params: { dayId: String(day), productId: program.productId } });
}

/** program_days.id for a day number: from a list a screen already loaded,
 * else one small query. */
async function programDayId({ queryClient }: Context, program: ActivatedProgram, day: number): Promise<string> {
  const lists = [
    ...queryClient.getQueriesData<DayRow[]>({ queryKey: ['user_program_days', program.userProgramId] }),
    ...queryClient.getQueriesData<DayRow[]>({ queryKey: ['catalog_program_days', program.productId] }),
  ];
  for (const [, days] of lists) {
    const found = days?.find((row) => row.id === day);
    if (found) return found.programDayId;
  }
  const { data, error } = await supabase
    .from('program_days')
    .select('id')
    .eq('product_id', program.productId)
    .eq('day_number', day)
    .limit(1)
    .maybeSingle();
  if (error || !data) throw new ActionProblem('aiActionFailed');
  return data.id;
}

/** Today's discomfort score. One row per day: the chart draws a point per
 * row, so a second answer for the same day replaces the first. */
async function logDiscomfort(context: Context, score: number) {
  const program = currentProgram(context);
  if (!program) throw new ActionProblem('aiActionNeedsProgram');
  const dayId = await programDayId(context, program, program.currentDay);
  const { data: existing, error: readError } = await supabase
    .from('pain_logs')
    .select('id')
    .eq('user_program_id', program.userProgramId)
    .eq('program_day_id', dayId)
    .limit(1)
    .maybeSingle();
  if (readError) throw new ActionProblem('aiActionFailed');
  const { error } = existing
    ? await supabase.from('pain_logs').update({ score }).eq('id', existing.id)
    : await supabase.from('pain_logs').insert({ user_id: context.userId, user_program_id: program.userProgramId, program_day_id: dayId, score });
  if (error) throw new ActionProblem('aiActionFailed');
  await context.queryClient.invalidateQueries({ queryKey: ['pain_logs', program.userProgramId] });
}

/** The same steps as the switches in Hồ sơ → Thông báo. */
async function setReminder(context: Context, action: Extract<AiAction, { type: 'set_reminder' }>) {
  const { userId, language, queryClient } = context;
  const daily = action.kind === 'morning';
  if (action.enabled) {
    const granted = await registerForPushNotifications(userId);
    if (!granted) {
      Alert.alert(translate(language, 'permissionRequired'), translate(language, 'permissionSettingsMessage'), [
        { text: translate(language, 'cancel'), style: 'cancel' },
        { text: translate(language, 'openSettings'), onPress: () => void Linking.openSettings() },
      ]);
      return;
    }
  }
  const profile = queryClient.getQueryData<ProfileRow>(['profile', userId]);
  const time = action.time ?? (daily ? profile?.dailyReminderTime : profile?.eveningReminderTime) ?? (daily ? '08:00' : '20:30');
  const patch = daily
    ? { daily_reminder_enabled: action.enabled, ...(action.time ? { daily_reminder_time: action.time } : {}) }
    : { evening_reminder_enabled: action.enabled, ...(action.time ? { evening_reminder_time: action.time } : {}) };
  // Before the write, as in the settings screen: switching on after today's
  // hour has passed must not look like a reminder that came and went.
  if (action.enabled) await claimTodayReminderBackfill(userId, daily ? 'daily' : 'evening');
  const { error } = await supabase.from('profiles').update(patch).eq('id', userId);
  if (error) throw new ActionProblem('aiActionFailed');
  // The root layout reschedules both reminders when the profile changes;
  // scheduling here as well means it has happened by the time the customer
  // hears "đã đặt", not after the next refetch.
  await queryClient.invalidateQueries({ queryKey: ['profile', userId] });
  try {
    if (daily) await scheduleDailyReminder(action.enabled, time, language, currentProgram(context)?.currentDay);
    else await scheduleEveningReminder(action.enabled, time, language);
  } catch {
    throw new ActionProblem('notificationError');
  }
}

async function logWater({ userId, queryClient }: Context, action: Extract<AiAction, { type: 'log_water' }>) {
  const today = localDateString();
  const queryKey = ['water_logs', userId, today] as const;
  let current = queryClient.getQueryData<number>(queryKey);
  if (current === undefined) {
    const { data, error } = await supabase.from('water_logs').select('cups_logged').eq('user_id', userId).eq('log_date', today).maybeSingle();
    if (error) throw new ActionProblem('aiActionFailed');
    current = data?.cups_logged ?? 0;
  }
  const cups = nextWaterCups(current, action);
  const { error } = await supabase.from('water_logs').upsert({ user_id: userId, log_date: today, cups_logged: cups }, { onConflict: 'user_id,log_date' });
  if (error) throw new ActionProblem('aiActionFailed');
  queryClient.setQueryData(queryKey, cups);
}

function openScreen(screen: Extract<AiAction, { type: 'open_screen' }>['screen']) {
  const route = AI_SCREEN_ROUTES[screen];
  if (TAB_SCREENS.has(screen)) router.dismissTo(route);
  else router.push(route);
}

export function useAiActions(userId: string | undefined) {
  const queryClient = useQueryClient();

  /**
   * Runs the actions in order. `navigate: false` is for a reply that arrived
   * after the customer left the chat: what they asked to be written down is
   * still written, but the screen they have since moved to is left alone.
   * `immediate` skips the pause that lets a spoken reply start first.
   */
  return useCallback(
    async (actions: AiAction[], options: { navigate: boolean; immediate?: boolean } = { navigate: true }) => {
      if (!userId || actions.length === 0) return;
      const language = useAppStore.getState().language as AppLanguage;
      const context: Context = { userId, language, queryClient };
      const problems = new Set<TranslationKey>();
      for (const action of actions) {
        try {
          if (action.type === 'log_discomfort') await logDiscomfort(context, action.score);
          else if (action.type === 'set_reminder') await setReminder(context, action);
          else if (action.type === 'log_water') await logWater(context, action);
          else if (options.navigate) {
            // `immediate`: a command recognised on the phone has no reply
            // to wait for.
            if (!options.immediate) await new Promise((resolve) => setTimeout(resolve, NAVIGATION_DELAY_MS));
            if (action.type === 'open_day') openDay(context, action.day);
            else openScreen(action.screen);
          }
        } catch (error) {
          problems.add(error instanceof ActionProblem ? error.key : 'aiActionFailed');
        }
      }
      if (problems.size > 0) {
        Alert.alert(translate(language, 'aiActionProblemTitle'), [...problems].map((key) => translate(language, key)).join('\n'));
      }
    },
    [userId, queryClient],
  );
}
