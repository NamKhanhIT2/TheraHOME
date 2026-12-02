// The Roadmap tab for somebody trying the app without the device.
//
// Once "Dùng thử" is pressed (a `trial_progress` row exists), this takes the
// place of the bare activation card: seven specialist exercises, all open,
// in any order, done through the camera screen. Also here: the 2-minute neck
// check so the customer can watch their own number move, and, after they
// have actually exercised, a quiet word about the device. The activation
// field stays underneath (roadmap.tsx) for the day the device arrives.
//
// No polling: the progress row is re-read when the tab regains focus,
// because that is when the camera screen may have just recorded a day.
import React, { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { homeGlassColors, useTheme } from '@/theme';
import { useI18n } from '@/lib/i18n';
import { Icon } from '@/components/icons/Icon';
import { Button } from '@/components/ui/Button';
import { TrialOffer } from '@/components/trial/TrialOffer';
import {
  TRIAL_DAYS,
  TRIAL_LENGTH,
  TRIAL_PRODUCT_ID,
  trialDayState,
  trialDaysDone,
  trialProgressKey,
  type TrialProgress,
} from '@/hooks/useTrial';

export function TrialRoadmap({ userId, progress }: { userId: string | undefined; progress: TrialProgress }) {
  const theme = useTheme();
  const { t } = useI18n();
  const queryClient = useQueryClient();

  useFocusEffect(
    useCallback(() => {
      void queryClient.invalidateQueries({ queryKey: trialProgressKey(userId) });
    }, [queryClient, userId]),
  );

  const done = trialDaysDone(progress);
  const first = progress.baselineScore;
  const latest = progress.finalScore;

  function openDay(day: number, catalogDay: number) {
    router.push({
      pathname: '/train/[dayId]',
      params: { dayId: String(catalogDay), productId: TRIAL_PRODUCT_ID, trialDay: String(day) },
    });
  }

  const card = {
    borderRadius: theme.radius.lg,
    borderColor: homeGlassColors.hairline,
    backgroundColor: homeGlassColors.surface,
  };

  return (
    <View>
      <View style={[styles.card, card]}>
        <Text style={[theme.type.h2, { color: homeGlassColors.text }]}>{t('trialTitle')}</Text>
        <Text style={[theme.type.body, { color: homeGlassColors.textMuted, marginTop: 6 }]}>{t('trialSubtitle')}</Text>
        <View style={[styles.track, { backgroundColor: homeGlassColors.surfaceRaised }]}>
          <View style={[styles.fill, { width: `${(done / TRIAL_LENGTH) * 100}%`, backgroundColor: homeGlassColors.tick }]} />
        </View>
        <Text style={[theme.type.caption, { color: homeGlassColors.textMuted, marginTop: 6 }]}>{t('trialProgress', { done })}</Text>
      </View>

      <View style={styles.days}>
        {TRIAL_DAYS.map(({ day, catalogDay }) => {
          const state = trialDayState(progress, day);
          const score = progress.dayLog[String(day)]?.score ?? null;
          return (
            <Pressable
              key={day}
              onPress={() => openDay(day, catalogDay)}
              style={({ pressed }) => [
                styles.dayRow,
                {
                  borderRadius: theme.radius.md,
                  borderColor: homeGlassColors.hairline,
                  backgroundColor: homeGlassColors.surface,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <View style={[styles.dayIcon, { backgroundColor: homeGlassColors.surfaceRaised }]}>
                <Icon
                  name={state === 'done' ? 'check' : 'play'}
                  size={16}
                  color={state === 'done' ? homeGlassColors.dotDone : homeGlassColors.tick}
                />
              </View>
              <Text style={[theme.type.bodyStrong, styles.flex, { color: homeGlassColors.text }]}>{t('trialDayLabel', { day })}</Text>
              <Text style={[theme.type.caption, { color: state === 'done' ? homeGlassColors.dotDone : homeGlassColors.textMuted }]}>
                {state === 'done' ? (score !== null ? t('trialDayScore', { score }) : t('trialDayDone')) : t('trialDayOpen')}
              </Text>
              <Icon name="chevron-right" size={16} color={homeGlassColors.textFaint} />
            </Pressable>
          );
        })}
      </View>

      {/* The neck check: a number of the customer's own to watch. Offered,
          never required before exercising. */}
      <View style={[styles.card, card, { marginTop: 16 }]}>
        <View style={styles.row}>
          <Icon name="clipboard-check" size={18} color={homeGlassColors.accentStrong} />
          <Text style={[theme.type.bodyStrong, styles.flex, { color: homeGlassColors.text }]}>
            {first === null ? t('trialCheckTitle') : t('trialScoreLabel')}
          </Text>
          {first !== null ? (
            <Text style={[theme.type.h2, { color: homeGlassColors.text }]}>{latest ?? first}<Text style={[theme.type.caption, { color: homeGlassColors.textFaint }]}>/100</Text></Text>
          ) : null}
        </View>
        <Text style={[theme.type.caption, { color: homeGlassColors.textMuted, marginTop: 6 }]}>
          {first === null
            ? t('trialCheckBody')
            : latest !== null
              ? `${t('trialScoreHistory', { first, latest })} · ${t('trialScoreHint')}`
              : t('trialScoreHint')}
        </Text>
        <Button
          variant="ghost"
          tone="glass"
          style={styles.checkButton}
          onPress={() =>
            router.push(first === null ? '/trial/check' : { pathname: '/trial/check', params: { kind: 'final' } })
          }
        >
          {first === null ? t('trialCheckTitle') : t('trialRecheck')}
        </Button>
      </View>

      {/* The device comes up only after the customer has actually exercised.
          Before that it would be a sales pitch for something they have not
          had a reason to want yet. */}
      {done > 0 ? <TrialOffer from={`trial_${done}`} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, padding: 16 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  track: { height: 6, borderRadius: 3, marginTop: 14, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  days: { gap: 8, marginTop: 12 },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12 },
  dayIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  checkButton: { width: '100%', marginTop: 12 },
});
