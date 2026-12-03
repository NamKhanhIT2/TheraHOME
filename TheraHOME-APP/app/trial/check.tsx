// The 2-minute neck check: six questions, one per screen, then a score.
//
// Opened from the trial exercises on the Roadmap tab. The first run sets
// the starting score; `?kind=final` is any later re-check, shown as a
// before/after comparison against that first score.
// Scoring lives in src/lib/neckCheck.ts, which has its own tests.
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { homeGlassColors, useTheme } from '@/theme';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/hooks/useSession';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { BackBar } from '@/components/ui/BackBar';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/icons/Icon';
import { NECK_QUESTIONS, isComplete, neckChange, scoreNeck, type NeckAnswers, type NeckBand } from '@/lib/neckCheck';
import { useNeckInsight, useSaveNeckCheck, useTrialProgress } from '@/hooks/useTrial';
import { logEvent } from '@/lib/appEvents';
import { TrialOffer } from '@/components/trial/TrialOffer';

const BAND_KEY: Record<NeckBand, 'neckBandLow' | 'neckBandModerate' | 'neckBandHigh'> = {
  low: 'neckBandLow',
  moderate: 'neckBandModerate',
  high: 'neckBandHigh',
};

export default function NeckCheckScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const { kind: kindParam } = useLocalSearchParams<{ kind?: string }>();
  const kind = kindParam === 'final' ? 'final' : 'baseline';
  const { session } = useSession();
  const userId = session?.user.id;
  const progress = useTrialProgress(userId);
  const save = useSaveNeckCheck(userId);

  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<NeckAnswers>({});
  const [finished, setFinished] = useState(false);
  const result = useMemo(() => (finished ? scoreNeck(answers) : null), [finished, answers]);
  // Written from the saved answers, so it waits for the save.
  const insight = useNeckInsight(kind, finished && save.isSuccess);

  const question = NECK_QUESTIONS[index];
  const chosen = answers[question.id];
  const last = index === NECK_QUESTIONS.length - 1;

  function next() {
    if (typeof chosen !== 'number') return;
    if (!last) {
      setIndex((i) => i + 1);
      return;
    }
    if (!isComplete(answers)) return;
    const scored = scoreNeck(answers);
    setFinished(true);
    // Saved in the background: the result is on screen either way, and a
    // failed save is retried by simply doing the check again.
    save.mutate({ kind, score: scored.score, answers });
    logEvent('neck_check_done', { kind, score: scored.score }, `neck_check_${kind}`);
    if (kind === 'final') logEvent('trial_completed', { score: scored.score });
  }

  if (result) {
    const before = progress.data?.baselineScore ?? null;
    const change = kind === 'final' && before !== null ? neckChange(before, result.score) : null;
    return (
      <ScreenContainer tone="glass">
        <BackBar tone="glass" onBack={() => router.back()} title={t(kind === 'final' ? 'neckCheckFinalTitle' : 'neckCheckTitle')} />
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={[theme.type.caption, styles.center, { color: homeGlassColors.textMuted }]}>{t('neckResultTitle')}</Text>

          {change && before !== null ? (
            <View style={styles.compare}>
              <ScoreBubble label={t('neckResultBefore')} score={before} dim />
              <Icon name="chevron-right" size={22} color={homeGlassColors.textFaint} />
              <ScoreBubble label={t('neckResultAfter')} score={result.score} />
            </View>
          ) : (
            <View style={styles.single}>
              <Text style={[theme.type.display, styles.bigScore, { color: bandColour(result.band) }]}>{result.score}</Text>
              <Text style={[theme.type.caption, { color: homeGlassColors.textFaint }]}>/100 · {t('trialScoreHint')}</Text>
            </View>
          )}

          <Text style={[theme.type.h2, styles.center, { color: homeGlassColors.text, marginTop: 6 }]}>
            {change
              ? change.better
                ? t('neckResultBetter', { n: Math.abs(change.delta) })
                : t('neckResultSame')
              : t(BAND_KEY[result.band])}
          </Text>

          {result.seeDoctor ? (
            <View style={[styles.warning, { borderColor: homeGlassColors.dotMissed, borderRadius: theme.radius.md }]}>
              <Icon name="shield" size={18} color={homeGlassColors.dotMissed} />
              <Text style={[theme.type.body, styles.flex, { color: homeGlassColors.text }]}>{t('neckSeeDoctor')}</Text>
            </View>
          ) : null}

          {/* The personal note replaces the fixed tips once it arrives; until
              then, and whenever it cannot be written, the tips stay. */}
          {insight.data ? (
            <View style={[styles.aiNote, { backgroundColor: homeGlassColors.surfaceRaised, borderRadius: theme.radius.md }]}>
              <View style={styles.aiNoteHead}>
                <Icon name="sparkles" size={16} color={homeGlassColors.tick} />
                <Text style={[theme.type.caption, { color: homeGlassColors.textMuted, fontFamily: theme.fontFamily.semiBold }]}>{t('neckAiTitle')}</Text>
              </View>
              <Text style={[theme.type.body, { color: homeGlassColors.text, lineHeight: 22 }]}>{insight.data}</Text>
            </View>
          ) : (
            <View style={styles.insights}>
              {result.insights.map((tip) => (
                <View key={tip} style={[styles.insight, { backgroundColor: homeGlassColors.surfaceRaised, borderRadius: theme.radius.md }]}>
                  <Icon name="check" size={16} color={homeGlassColors.tick} />
                  <Text style={[theme.type.body, styles.flex, { color: homeGlassColors.text }]}>{t(tip)}</Text>
                </View>
              ))}
              {insight.isFetching ? (
                <View style={styles.aiLoading}>
                  <ActivityIndicator size="small" color={homeGlassColors.textFaint} />
                  <Text style={[theme.type.caption, { color: homeGlassColors.textFaint }]}>{t('neckAiLoading')}</Text>
                </View>
              ) : null}
            </View>
          )}

          {/* Waits for the save, so the Roadmap tab it returns to already
              shows the new score. */}
          <Button
            tone="glass"
            style={styles.cta}
            loading={save.isPending}
            onPress={() => {
              if (save.isSuccess) router.back();
              else save.mutate({ kind, score: result.score, answers });
            }}
          >
            {t('neckResultStart')}
          </Button>
          {save.isError ? (
            <Text style={[theme.type.caption, styles.center, { color: homeGlassColors.dotMissed, marginTop: 8 }]}>{t('errGeneric')}</Text>
          ) : null}

          <Text style={[theme.type.caption, styles.center, { color: homeGlassColors.textFaint, marginTop: 14 }]}>
            {t('neckCheckDisclaimer')}
          </Text>

          {/* A re-check is the moment the customer has a before and after
              in front of them, so the device is mentioned here, after
              everything else on the screen. */}
          {kind === 'final' ? <TrialOffer from="final_check" compact /> : null}
        </ScrollView>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer tone="glass">
      <BackBar
        tone="glass"
        onBack={() => (index > 0 ? setIndex((i) => i - 1) : router.back())}
        title={t(kind === 'final' ? 'neckCheckFinalTitle' : 'neckCheckTitle')}
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.progressRow}>
          {NECK_QUESTIONS.map((q, i) => (
            <View
              key={q.id}
              style={[
                styles.progressDot,
                { backgroundColor: i <= index ? homeGlassColors.tick : homeGlassColors.surfaceRaised },
              ]}
            />
          ))}
        </View>
        <Text style={[theme.type.caption, { color: homeGlassColors.textMuted }]}>
          {t('neckCheckStep', { n: index + 1, total: NECK_QUESTIONS.length })}
        </Text>
        <Text style={[theme.type.h2, { color: homeGlassColors.text, marginTop: 6, marginBottom: 16 }]}>{t(question.title)}</Text>

        {question.options.map((option, value) => {
          const selected = chosen === value;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => setAnswers((prev) => ({ ...prev, [question.id]: value }))}
              style={[
                styles.option,
                {
                  borderRadius: theme.radius.md,
                  borderColor: selected ? homeGlassColors.tick : homeGlassColors.hairline,
                  backgroundColor: selected ? homeGlassColors.surfaceRaised : homeGlassColors.surface,
                },
              ]}
            >
              <View style={[styles.radio, { borderColor: selected ? homeGlassColors.tick : homeGlassColors.textFaint }]}>
                {selected ? <View style={[styles.radioDot, { backgroundColor: homeGlassColors.tick }]} /> : null}
              </View>
              <Text style={[theme.type.body, styles.flex, { color: homeGlassColors.text }]}>{t(option)}</Text>
            </Pressable>
          );
        })}

        <Button tone="glass" style={styles.cta} disabled={typeof chosen !== 'number'} onPress={next}>
          {last ? t('neckCheckSeeResult') : t('neckCheckNext')}
        </Button>
        <Text style={[theme.type.caption, styles.center, { color: homeGlassColors.textFaint, marginTop: 14 }]}>
          {t('neckCheckDisclaimer')}
        </Text>
      </ScrollView>
    </ScreenContainer>
  );
}

function ScoreBubble({ label, score, dim }: { label: string; score: number; dim?: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.bubble}>
      <Text style={[theme.type.caption, { color: homeGlassColors.textMuted }]}>{label}</Text>
      <Text style={[theme.type.display, styles.midScore, { color: dim ? homeGlassColors.textFaint : bandColour(bandOf(score)) }]}>
        {score}
      </Text>
    </View>
  );
}

function bandOf(score: number): NeckBand {
  return score >= 60 ? 'high' : score >= 30 ? 'moderate' : 'low';
}

function bandColour(band: NeckBand): string {
  return band === 'high' ? homeGlassColors.dotMissed : band === 'moderate' ? homeGlassColors.pain : homeGlassColors.dotDone;
}

const styles = StyleSheet.create({
  scroll: { padding: 20, paddingBottom: 48 },
  center: { textAlign: 'center' },
  flex: { flex: 1 },
  progressRow: { flexDirection: 'row', gap: 6, marginBottom: 14 },
  progressDot: { flex: 1, height: 4, borderRadius: 2 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 15, marginBottom: 10 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  cta: { width: '100%', marginTop: 18 },
  single: { alignItems: 'center', marginTop: 8 },
  bigScore: { fontSize: 72, lineHeight: 80 },
  compare: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 22, marginTop: 10 },
  bubble: { alignItems: 'center' },
  midScore: { fontSize: 52, lineHeight: 60 },
  warning: { flexDirection: 'row', gap: 10, borderWidth: 1, padding: 12, marginTop: 16 },
  insights: { gap: 10, marginTop: 18 },
  insight: { flexDirection: 'row', gap: 10, padding: 12, alignItems: 'flex-start' },
  aiNote: { gap: 8, padding: 14, marginTop: 18 },
  aiNoteHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  aiLoading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 4 },
});
