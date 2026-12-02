// The 2-minute neck self-check that opens the free trial, and the same
// check again on day 7 so the customer can see before and after.
//
// It is a self-report questionnaire and says nothing medical. The score is
// how strained the customer SAYS their neck feels, out of 100, so the two
// checks can be compared against each other. It never diagnoses anything.
// The one answer that matters for safety is numbness or tingling running
// down the arm. That turns on `seeDoctor`, and the result screen says
// plainly to see a doctor before exercising.
//
// Pure data and arithmetic, no React, so `npm run test:neck` can exercise it.

import type { TranslationKey } from '@/lib/i18n';

export interface NeckQuestion {
  id: NeckQuestionId;
  title: TranslationKey;
  /** Answer labels, from least to most strain. Index = points. */
  options: readonly TranslationKey[];
}

export type NeckQuestionId = 'pain' | 'stiffness' | 'screen' | 'frequency' | 'arm' | 'sleep';

export type NeckAnswers = Partial<Record<NeckQuestionId, number>>;

export const NECK_QUESTIONS: readonly NeckQuestion[] = [
  { id: 'pain', title: 'neckQPain', options: ['neckQPainA0', 'neckQPainA1', 'neckQPainA2', 'neckQPainA3'] },
  { id: 'stiffness', title: 'neckQStiff', options: ['neckQStiffA0', 'neckQStiffA1', 'neckQStiffA2', 'neckQStiffA3'] },
  { id: 'frequency', title: 'neckQFreq', options: ['neckQFreqA0', 'neckQFreqA1', 'neckQFreqA2', 'neckQFreqA3'] },
  { id: 'screen', title: 'neckQScreen', options: ['neckQScreenA0', 'neckQScreenA1', 'neckQScreenA2', 'neckQScreenA3'] },
  { id: 'sleep', title: 'neckQSleep', options: ['neckQSleepA0', 'neckQSleepA1', 'neckQSleepA2'] },
  { id: 'arm', title: 'neckQArm', options: ['neckQArmA0', 'neckQArmA1', 'neckQArmA2'] },
] as const;

/** How much each answer counts. Pain and stiffness are what the customer
 * feels; screen time is a cause, not a symptom, so it weighs least. */
const WEIGHT: Record<NeckQuestionId, number> = {
  pain: 3,
  stiffness: 3,
  frequency: 2,
  sleep: 1.5,
  arm: 1.5,
  screen: 1,
};

export type NeckBand = 'low' | 'moderate' | 'high';

export interface NeckResult {
  score: number;
  band: NeckBand;
  /** Numbness/tingling down the arm, sometimes or often. */
  seeDoctor: boolean;
  /** Up to three short observations, most important first. */
  insights: TranslationKey[];
}

export function isComplete(answers: NeckAnswers): boolean {
  return NECK_QUESTIONS.every((q) => typeof answers[q.id] === 'number');
}

/** 0 = no strain reported anywhere, 100 = the worst answer to everything. */
export function scoreNeck(answers: NeckAnswers): NeckResult {
  let got = 0;
  let max = 0;
  for (const q of NECK_QUESTIONS) {
    const top = q.options.length - 1;
    const raw = answers[q.id];
    const value = typeof raw === 'number' ? Math.min(Math.max(Math.round(raw), 0), top) : 0;
    got += (value / top) * WEIGHT[q.id];
    max += WEIGHT[q.id];
  }
  const score = Math.round((got / max) * 100);
  const band: NeckBand = score >= 60 ? 'high' : score >= 30 ? 'moderate' : 'low';

  const insights: TranslationKey[] = [];
  const arm = answers.arm ?? 0;
  if ((answers.pain ?? 0) >= 2 || (answers.stiffness ?? 0) >= 2) insights.push('neckInsightStiff');
  if ((answers.screen ?? 0) >= 2) insights.push('neckInsightScreen');
  if ((answers.frequency ?? 0) >= 2) insights.push('neckInsightDaily');
  if ((answers.sleep ?? 0) >= 1) insights.push('neckInsightSleep');
  if (insights.length < 3) insights.push('neckInsightRoutine');
  return { score, band, seeDoctor: arm >= 1, insights: insights.slice(0, 3) };
}

/** Before vs after, for the day-7 screen. Negative = less strain now. */
export function neckChange(before: number, after: number): { delta: number; better: boolean } {
  const delta = after - before;
  return { delta, better: delta < 0 };
}
