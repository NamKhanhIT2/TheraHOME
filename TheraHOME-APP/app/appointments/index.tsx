// Lịch hẹn với chuyên viên — the customer's visits, upcoming first.
//
// An upcoming visit carries what matters on the day: "Gọi video với chuyên
// viên", live from ten minutes before (a video call inside the app), a small
// "Vào bằng Google Meet" fallback under it for when the call will not
// connect, and "Huỷ lịch" until two hours before. Once the visit's call has
// happened the server marks it 'completed' and it drops into history, so
// both ways in disappear together. See src/hooks/useAppointments.ts.
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { homeGlassColors, useTheme } from '@/theme';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { BackBar } from '@/components/ui/BackBar';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/icons/Icon';
import { useSession } from '@/hooks/useSession';
import { useI18n, type TranslationKey } from '@/lib/i18n';
import {
  ROOM_OPENS_BEFORE_MS,
  TOPICS,
  appointmentErrorKey,
  fetchJoinUrl,
  formatClock,
  formatDay,
  isUpcoming,
  roomIsOpen,
  useAppointmentReminders,
  useCancelAppointment,
  useMyAppointments,
  type Appointment,
} from '@/hooks/useAppointments';
import { useVisitCall } from '@/hooks/useVisitCall';

const STATUS_KEY: Record<Appointment['status'], TranslationKey> = {
  booked: 'apptStatusBooked',
  cancelled: 'apptStatusCancelled',
  completed: 'apptStatusCompleted',
  no_show: 'apptStatusNoShow',
};

export default function AppointmentsScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const userId = useSession().session?.user.id;
  const query = useMyAppointments(userId);
  useAppointmentReminders(query.data);
  // The clock the "Gọi video" button is judged by. It ticks every 20 s while
  // this screen is in front, because the 15-minute reminder lands the
  // customer here before the room opens and they wait on this screen for the
  // button to light up. A local timer only — it asks the server nothing.
  const [now, setNow] = useState(() => Date.now());
  const { refetch } = query;
  useFocusEffect(useCallback(() => {
    setNow(Date.now());
    void refetch();
    const timer = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(timer);
  }, [refetch]));

  const all = query.data ?? [];
  const upcoming = all.filter((a) => isUpcoming(a, now)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const past = all.filter((a) => !isUpcoming(a, now));
  const hasLive = upcoming.some((a) => !a.isReview);

  return (
    <ScreenContainer tone="glass">
      <BackBar tone="glass" onBack={() => router.back()} title={t('apptTitle')} />
      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl tintColor={homeGlassColors.textMuted} refreshing={query.isRefetching} onRefresh={() => { setNow(Date.now()); void refetch(); }} />}
      >
        <Text style={[theme.type.body, { color: homeGlassColors.textMuted, marginBottom: 18 }]}>{t('apptIntro')}</Text>

        {query.isPending ? (
          <ActivityIndicator color={homeGlassColors.textMuted} style={{ marginTop: 24 }} />
        ) : query.isError ? (
          <View style={styles.center}>
            <Text style={[theme.type.body, { color: homeGlassColors.textMuted, textAlign: 'center' }]}>{t('checkNetworkRetry')}</Text>
            <Button tone="glass" variant="secondary" style={{ marginTop: 14 }} onPress={() => void refetch()}>{t('retry')}</Button>
          </View>
        ) : (
          <>
            {upcoming.length > 0 ? (
              <>
                <Text style={[theme.type.h2, styles.sectionTitle, { color: homeGlassColors.text }]}>{t('apptUpcoming')}</Text>
                {upcoming.map((a) => <UpcomingCard key={a.id} appointment={a} now={now} userId={userId} />)}
              </>
            ) : null}

            {/* One live booking at a time — the server refuses a second, so
                the button only appears when it can succeed. App Review is
                exempt there, and so here. */}
            {!hasLive ? (
              <Button tone="glass" style={{ marginTop: upcoming.length > 0 ? 6 : 0, marginBottom: 24 }} icon={<Icon name="calendar" size={18} color={homeGlassColors.text} />} onPress={() => router.push('/appointments/book')}>
                {t('apptBookNew')}
              </Button>
            ) : null}

            {upcoming.length === 0 && past.length === 0 ? (
              <Text style={[theme.type.caption, { color: homeGlassColors.textFaint, textAlign: 'center' }]}>{t('apptEmpty')}</Text>
            ) : null}

            {past.length > 0 ? (
              <>
                <Text style={[theme.type.h2, styles.sectionTitle, { color: homeGlassColors.text }]}>{t('apptPast')}</Text>
                <View style={[styles.card, { backgroundColor: homeGlassColors.surface, borderColor: homeGlassColors.hairline, borderRadius: theme.radius.lg }]}>
                  {past.map((a, i) => <PastRow key={a.id} appointment={a} last={i === past.length - 1} />)}
                </View>
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

function topicKey(topic: Appointment['topic']): TranslationKey {
  return TOPICS.find((x) => x.id === topic)?.labelKey ?? 'apptTopicOther';
}

function UpcomingCard({ appointment, now, userId }: { appointment: Appointment; now: number; userId: string | undefined }) {
  const theme = useTheme();
  const { t, language } = useI18n();
  const cancel = useCancelAppointment(userId);
  const visitCall = useVisitCall();
  const [joining, setJoining] = useState(false);
  const open = roomIsOpen(appointment, now);
  const opensAt = new Date(new Date(appointment.startsAt).getTime() - ROOM_OPENS_BEFORE_MS).toISOString();
  const minutes = Math.round((new Date(appointment.endsAt).getTime() - new Date(appointment.startsAt).getTime()) / 60_000);

  /** The Google Meet fallback — or the only way in, on a build without the
   * native call modules. */
  async function joinMeet() {
    setJoining(true);
    try {
      const url = await fetchJoinUrl(appointment.id);
      await Linking.openURL(url);
    } catch (error) {
      Alert.alert(t('apptMeetTitle'), t(appointmentErrorKey(error)));
    } finally {
      setJoining(false);
    }
  }

  function confirmCancel() {
    Alert.alert(t('apptCancelConfirmTitle'), t('apptCancelConfirmBody'), [
      { text: t('apptCancelKeep'), style: 'cancel' },
      {
        text: t('apptCancel'),
        style: 'destructive',
        onPress: () => cancel.mutate(appointment.id, {
          onError: (error) => Alert.alert(t('apptCancel'), t(appointmentErrorKey(error))),
        }),
      },
    ]);
  }

  return (
    <View style={[styles.card, styles.upcoming, { backgroundColor: homeGlassColors.surface, borderColor: homeGlassColors.hairline, borderRadius: theme.radius.lg }]}>
      <View style={styles.whenRow}>
        <View style={[styles.dateChip, { backgroundColor: homeGlassColors.surfaceRaised, borderRadius: theme.radius.md }]}>
          <Icon name="calendar" size={18} color={homeGlassColors.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[theme.type.bodyStrong, { color: homeGlassColors.text }]}>
            {formatDay(appointment.startsAt, language)} · {formatClock(appointment.startsAt)}
          </Text>
          <Text style={[theme.type.caption, { color: homeGlassColors.textMuted, marginTop: 2 }]}>
            {t('apptMinutes', { count: minutes })} · {t('apptWith', { name: appointment.specialistName })}
          </Text>
        </View>
      </View>
      <Text style={[theme.type.caption, { color: homeGlassColors.textSoft, marginTop: 12 }]}>{t(topicKey(appointment.topic))}</Text>
      {appointment.note ? (
        <Text numberOfLines={3} style={[theme.type.caption, { color: homeGlassColors.textMuted, marginTop: 4 }]}>{appointment.note}</Text>
      ) : null}

      <Button
        tone="glass"
        style={{ marginTop: 14 }}
        disabled={!open || joining || visitCall.pending}
        loading={visitCall.supported ? visitCall.pending : joining}
        icon={<Icon name="video" size={18} color={homeGlassColors.text} />}
        onPress={visitCall.supported ? visitCall.call : () => void joinMeet()}
      >
        {open
          ? (visitCall.supported ? t('apptCallVideo') : t('apptJoinMeet'))
          : t('apptJoinOpensAt', { time: `${formatDay(opensAt, language)} ${formatClock(opensAt)}` })}
      </Button>

      {/* The fallback, only while the room is open: before then there is
          nothing to fall back from. */}
      {open && visitCall.supported ? (
        <Pressable accessibilityRole="button" onPress={() => void joinMeet()} disabled={joining} hitSlop={8} style={({ pressed }) => [styles.meetLink, pressed || joining ? { opacity: 0.55 } : null]}>
          <Text style={[theme.type.caption, { color: homeGlassColors.link, fontFamily: theme.fontFamily.semiBold, textAlign: 'center' }]}>
            {joining ? '…' : t('apptMeetFallback')}
          </Text>
        </Pressable>
      ) : null}

      <Pressable accessibilityRole="button" onPress={confirmCancel} disabled={cancel.isPending} hitSlop={8} style={({ pressed }) => [styles.cancelLink, pressed ? { opacity: 0.55 } : null]}>
        <Text style={[theme.type.caption, { color: homeGlassColors.textMuted, fontFamily: theme.fontFamily.semiBold }]}>
          {cancel.isPending ? '…' : t('apptCancel')}
        </Text>
      </Pressable>
    </View>
  );
}

function PastRow({ appointment, last }: { appointment: Appointment; last: boolean }) {
  const theme = useTheme();
  const { t, language } = useI18n();
  // A past visit still 'booked' is one staff have not marked yet; saying
  // "Đã đặt" under a date that has gone by would read as a mistake, so it
  // says nothing until they do.
  const statusKey: TranslationKey | null = appointment.status === 'booked' ? null : STATUS_KEY[appointment.status];
  return (
    <View style={[styles.pastRow, !last ? { borderBottomWidth: 1, borderBottomColor: homeGlassColors.hairline } : null]}>
      <View style={{ flex: 1 }}>
        <Text style={[theme.type.bodyStrong, { color: homeGlassColors.text }]}>
          {formatDay(appointment.startsAt, language)} · {formatClock(appointment.startsAt)}
        </Text>
        <Text style={[theme.type.caption, { color: homeGlassColors.textMuted, marginTop: 2 }]}>
          {t(topicKey(appointment.topic))} · {appointment.specialistName}
        </Text>
        {appointment.status === 'cancelled' && appointment.cancelledBy === 'staff' ? (
          <Text style={[theme.type.caption, { color: homeGlassColors.textFaint, marginTop: 2 }]}>
            {t('apptCancelledByStaff')}{appointment.cancelReason ? `. ${t('apptCancelledReason', { reason: appointment.cancelReason })}` : ''}
          </Text>
        ) : null}
      </View>
      {statusKey ? (
        <Text style={[theme.type.caption, { color: appointment.status === 'completed' ? homeGlassColors.dotDone : homeGlassColors.textFaint }]}>{t(statusKey)}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 48 },
  center: { alignItems: 'center', marginTop: 24 },
  sectionTitle: { marginBottom: 10 },
  card: { borderWidth: 1, overflow: 'hidden' },
  upcoming: { padding: 16, marginBottom: 14 },
  whenRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dateChip: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  cancelLink: { alignSelf: 'center', marginTop: 12, paddingVertical: 4 },
  meetLink: { alignSelf: 'center', marginTop: 12, paddingVertical: 4 },
  pastRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
});
