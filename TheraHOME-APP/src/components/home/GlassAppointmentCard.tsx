import React, { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { homeGlassColors, useTheme } from '@/theme';
import { useI18n } from '@/lib/i18n';
import { Icon } from '@/components/icons/Icon';
import {
  TOPICS,
  appointmentErrorKey,
  fetchJoinUrl,
  formatClock,
  formatDayNear,
  isUpcoming,
  roomIsOpen,
  useMyAppointments,
} from '@/hooks/useAppointments';
import { GlassCard } from './GlassCard';
import { FadeGroup, Reveal } from './ScrollFade';
import { NeumorphicSurface } from './NeumorphicSurface';
import { heroFont } from './glass';

/**
 * Home's way in to a specialist visit (owner, 2026-11-13: "ở trang chủ ko
 * thấy cái gì liên quan đến đặt lịch").
 *
 * Two states and nothing in between. With a visit booked it shows when, and
 * once the room is open the button joins straight from here. Without one it
 * offers the booking screen. While the list is still loading it renders
 * nothing (rule 10 in docs/home-ui-rules.md); it sits below the fold, so the
 * moment it appears is never seen.
 *
 * One `my_appointments` call per Home mount, cached for a minute. No polling:
 * the 30s tick below only re-reads the clock, so "Vào phòng" lights up on time.
 */
export function GlassAppointmentCard({ userId }: { userId: string | undefined }) {
  const theme = useTheme();
  const { t, language } = useI18n();
  const { data: appointments } = useMyAppointments(userId);
  const [now, setNow] = useState(() => Date.now());
  const [joining, setJoining] = useState(false);

  const next = appointments
    ?.filter((a) => isUpcoming(a, now))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];

  useEffect(() => {
    if (!next) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [next?.id]);

  if (!appointments) return null;

  const open = next ? roomIsOpen(next, now) : false;

  async function join() {
    if (!next) return;
    setJoining(true);
    try {
      await Linking.openURL(await fetchJoinUrl(next.id));
    } catch (error) {
      Alert.alert(t('apptJoin'), t(appointmentErrorKey(error)));
    } finally {
      setJoining(false);
    }
  }

  const topic = next ? TOPICS.find((x) => x.id === next.topic) : undefined;
  const title = next ? t('homeApptNext') : t('homeApptTitle');

  return (
    <FadeGroup>
      <Reveal style={styles.header}>
        <Text style={[styles.headerTitle, { color: homeGlassColors.text, ...heroFont('600') }]}>{title}</Text>
        {next ? (
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.push('/appointments')}>
            <Text style={[theme.type.caption, { color: homeGlassColors.link, ...heroFont('600') }]}>{t('homeApptSee')}</Text>
          </Pressable>
        ) : null}
      </Reveal>
      <GlassCard
        onPress={() => router.push(next ? '/appointments' : '/appointments/book')}
        accessibilityLabel={next ? `${title}, ${formatDayNear(next.startsAt, language)} ${formatClock(next.startsAt)}` : t('apptBookA11y')}
      >
        <Reveal style={styles.row}>
          <View style={[styles.badge, { backgroundColor: homeGlassColors.surfaceInset }]}>
            <Icon name={next ? 'calendar' : 'video'} size={20} color={homeGlassColors.accent} />
          </View>
          <View style={styles.body}>
            {next ? (
              <>
                <Text numberOfLines={1} style={[styles.when, { color: homeGlassColors.text, ...heroFont('600') }]}>
                  {formatDayNear(next.startsAt, language)} · {formatClock(next.startsAt)}
                </Text>
                <Text numberOfLines={2} style={[theme.type.caption, heroFont('400'), { color: homeGlassColors.textMuted, marginTop: 2, lineHeight: 19 }]}>
                  {topic ? t(topic.labelKey) : ''} · {t('apptWith', { name: next.specialistName })}
                </Text>
              </>
            ) : (
              <Text style={[theme.type.caption, heroFont('400'), { color: homeGlassColors.textMuted, lineHeight: 19 }]}>
                {t('homeApptBody')}
              </Text>
            )}
          </View>
          {!next || open ? (
            <Pressable
              accessibilityRole="button"
              disabled={joining}
              onPress={next ? join : () => router.push('/appointments/book')}
              style={({ pressed }) => [styles.action, { backgroundColor: homeGlassColors.surfaceAction }, (pressed || joining) && { opacity: 0.7 }]}
            >
              <NeumorphicSurface radius={999} />
              <Text style={[theme.type.caption, { color: homeGlassColors.text, ...heroFont('600') }]}>
                {next ? t('apptJoin') : t('apptBookNew')}
              </Text>
            </Pressable>
          ) : null}
        </Reveal>
      </GlassCard>
    </FadeGroup>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 8,
    paddingTop: 4,
    marginBottom: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.3,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  badge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    minWidth: 0,
  },
  when: {
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  action: {
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
});
