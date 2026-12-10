// The free 7-day challenge: one row per person in `trial_progress`.
//
// Read once per screen visit through react-query and written with plain
// upserts. There is no realtime and no polling (egress discipline), so the
// only requests are the ones the customer causes.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { Json } from '@/types/database';
import type { NeckAnswers } from '@/lib/neckCheck';

/** The device the trial leads to, and whose specialist clips it borrows. */
export const TRIAL_PRODUCT_ID = 'neck-plus';

/**
 * Challenge day → TheraNECK+ catalog day whose specialist clip is used.
 * These are the program's first seven movements. Change this table if the
 * owner picks different ones: the train screen loads the clip by catalog day
 * number, so nothing else needs to change.
 */
export const TRIAL_DAYS: readonly { day: number; catalogDay: number }[] = [
  { day: 1, catalogDay: 1 },
  { day: 2, catalogDay: 2 },
  { day: 3, catalogDay: 3 },
  { day: 4, catalogDay: 4 },
  { day: 5, catalogDay: 5 },
  { day: 6, catalogDay: 6 },
  { day: 7, catalogDay: 7 },
];

export const TRIAL_LENGTH = TRIAL_DAYS.length;

export interface TrialDayEntry {
  at: string;
  score: number | null;
}

export interface TrialProgress {
  startedAt: string;
  baselineScore: number | null;
  finalScore: number | null;
  dayLog: Record<string, TrialDayEntry>;
  completedAt: string | null;
}

const key = (userId: string | undefined) => ['trial_progress', userId] as const;

function parseDayLog(value: Json): Record<string, TrialDayEntry> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, TrialDayEntry> = {};
  for (const [day, raw] of Object.entries(value)) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const entry = raw as Record<string, Json>;
    if (typeof entry.at !== 'string') continue;
    out[day] = { at: entry.at, score: typeof entry.score === 'number' ? entry.score : null };
  }
  return out;
}

export function useTrialProgress(userId: string | undefined) {
  return useQuery({
    queryKey: key(userId),
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: async (): Promise<TrialProgress | null> => {
      const { data, error } = await supabase
        .from('trial_progress')
        .select('started_at, baseline_score, final_score, day_log, completed_at')
        .eq('user_id', userId!)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        startedAt: data.started_at,
        baselineScore: data.baseline_score,
        finalScore: data.final_score,
        dayLog: parseDayLog(data.day_log),
        completedAt: data.completed_at,
      };
    },
  });
}

export type TrialDayState = 'done' | 'open';

/** Every exercise is open from the start, in any order (owner, 2026-11-30):
 * this is a trial, not a programme to earn. */
export function trialDayState(progress: TrialProgress | null | undefined, day: number): TrialDayState {
  return progress?.dayLog[String(day)] ? 'done' : 'open';
}

export function trialDaysDone(progress: TrialProgress | null | undefined): number {
  return TRIAL_DAYS.filter((d) => progress?.dayLog[String(d.day)]).length;
}

/** "Dùng thử": creates the row, which is what switches the Roadmap tab from
 * the activation card to the trial exercises. Pressing it again is harmless. */
export function useStartTrial(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error('not_signed_in');
      const { error } = await supabase
        .from('trial_progress')
        .upsert({ user_id: userId, product_id: TRIAL_PRODUCT_ID }, { onConflict: 'user_id', ignoreDuplicates: true });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(userId) }),
  });
}

/** Saves a neck check. The first one is the baseline; every later one
 * overwrites the "latest" (final_*) so the customer can re-check any time. */
export function useSaveNeckCheck(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ kind, score, answers }: { kind: 'baseline' | 'final'; score: number; answers: NeckAnswers }) => {
      if (!userId) throw new Error('not_signed_in');
      const now = new Date().toISOString();
      const fields =
        kind === 'baseline'
          ? { baseline_score: score, baseline_answers: answers as Json }
          : { final_score: score, final_answers: answers as Json, completed_at: now };
      const { error } = await supabase
        .from('trial_progress')
        .upsert({ user_id: userId, product_id: TRIAL_PRODUCT_ID, updated_at: now, ...fields }, { onConflict: 'user_id' });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(userId) }),
  });
}

/** Marks a challenge day done. A day already done keeps its first date. */
export async function recordTrialDay(userId: string, day: number, score: number | null): Promise<void> {
  const { data, error } = await supabase.from('trial_progress').select('day_log').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  const log = parseDayLog(data?.day_log ?? {});
  if (log[String(day)]) return;
  log[String(day)] = { at: new Date().toISOString(), score };
  const { error: writeError } = await supabase
    .from('trial_progress')
    .upsert(
      { user_id: userId, product_id: TRIAL_PRODUCT_ID, day_log: log as unknown as NonNullable<Json>, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    );
  if (writeError) throw writeError;
}

export function trialProgressKey(userId: string | undefined) {
  return key(userId);
}

/**
 * A few sentences about this customer's answers, written by Claude
 * (`neck-check-insight`). Asked for only after the check is saved, because
 * the function reads the answers back from `trial_progress` rather than
 * trusting the request. The function caches the text against the answers,
 * so asking again for the same check costs nothing. `null` means "show the
 * fixed tips": no key, a failure, or an older server.
 */
export function useNeckInsight(kind: 'baseline' | 'final', enabled: boolean) {
  return useQuery({
    queryKey: ['neck_insight', kind],
    enabled,
    staleTime: Infinity,
    retry: false,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase.functions.invoke('neck-check-insight', { body: { kind } });
      if (error) return null;
      const insight = (data as { insight?: unknown } | null)?.insight;
      return typeof insight === 'string' && insight.trim() ? insight.trim() : null;
    },
  });
}
