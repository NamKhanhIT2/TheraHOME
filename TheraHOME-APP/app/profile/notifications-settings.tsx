import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { homeGlassColors, useTheme } from '@/theme';
import { useSession } from '@/hooks/useSession';
import { useProfile, useUpdateProfile, useSuggestedReminderHour } from '@/hooks/useProfile';
import { useActivatedPrograms } from '@/hooks/usePrograms';
import { useAccessibleProgress } from '@/hooks/useAccessibleProgress';
import { WATER_TIMES, claimTodayReminderBackfill, registerForPushNotifications, scheduleDailyReminder, scheduleEveningReminder, scheduleWaterReminders } from '@/lib/pushNotifications';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { BackBar } from '@/components/ui/BackBar';
import { Icon } from '@/components/icons/Icon';
import { useI18n } from '@/lib/i18n';
import { useAppStore } from '@/store/useAppStore';

const TIME_OPTIONS = Array.from({ length: 48 }, (_, index) => {
  const hour = Math.floor(index / 2);
  const minute = index % 2 === 0 ? '00' : '30';
  return `${String(hour).padStart(2, '0')}:${minute}`;
});

function ToggleRow({
  icon,
  title,
  sub,
  value,
  onChange,
  isLast,
}: {
  icon: string;
  title: string;
  sub?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  isLast?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.row, !isLast ? { borderBottomWidth: 1, borderBottomColor: homeGlassColors.hairline } : null]}>
      <Icon name={icon} size={20} color={homeGlassColors.tick} />
      <View style={{ flex: 1 }}>
        <Text style={[theme.type.bodyStrong, { color: homeGlassColors.text }]}>{title}</Text>
        {sub ? <Text style={[theme.type.caption, { color: homeGlassColors.textMuted, marginTop: 2 }]}>{sub}</Text> : null}
      </View>
      <Pressable onPress={() => onChange(!value)} style={[styles.toggleTrack, { backgroundColor: value ? homeGlassColors.tick : homeGlassColors.hairline }]}>
        <View style={[styles.toggleThumb, { left: value ? 21 : 3 }]} />
      </Pressable>
    </View>
  );
}

function TimeRow({ icon, title, sub, value, onChange, isLast }: { icon: string; title: string; sub?: string; value: string; onChange: (v: string) => void; isLast?: boolean }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  // 48 half-hours in a list 360pt tall: opened at the top, someone set to
  // 07:00 saw midnight and had to scroll fourteen rows to find their own
  // setting. Modal mounts its children only while visible, so the selected
  // row's onLayout is the one moment we know where it sits.
  const listRef = useRef<ScrollView>(null);
  return (
    <View style={[styles.row, !isLast ? { borderBottomWidth: 1, borderBottomColor: homeGlassColors.hairline } : null]}>
      <Icon name={icon} size={20} color={homeGlassColors.tick} />
      <View style={{ flex: 1 }}>
        <Text style={[theme.type.bodyStrong, { color: homeGlassColors.text }]}>{title}</Text>
        {sub ? <Text style={[theme.type.caption, { color: homeGlassColors.textMuted, marginTop: 2 }]}>{sub}</Text> : null}
      </View>
      <Pressable
        onPress={() => setOpen(true)}
        style={[styles.timePill, { backgroundColor: homeGlassColors.hairline, borderRadius: theme.radius.md }]}
      >
        <Text style={[theme.type.bodyStrong, { color: homeGlassColors.tick, fontFamily: theme.fontFamily.bold }]}>{value}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={[styles.backdrop, { backgroundColor: homeGlassColors.toast }]} onPress={() => setOpen(false)}>
          <View style={[styles.timeSheet, { backgroundColor: homeGlassColors.sky[3], borderRadius: theme.radius.lg, borderWidth: 1, borderColor: homeGlassColors.hairline }]}>
            <ScrollView ref={listRef} showsVerticalScrollIndicator contentContainerStyle={styles.timeOptions}>
              {TIME_OPTIONS.map((t) => (
                <Pressable
                  key={t}
                  onLayout={
                    t === value
                      ? (e) => {
                          const y = e.nativeEvent.layout.y;
                          listRef.current?.scrollTo({ y: Math.max(y - 120, 0), animated: false });
                        }
                      : undefined
                  }
                  onPress={() => {
                    onChange(t);
                    setOpen(false);
                  }}
                  style={[styles.timeOption, { backgroundColor: t === value ? homeGlassColors.surfaceRaised : 'transparent' }]}
                >
                  <Text style={[theme.type.body, { color: homeGlassColors.text }]}>{t}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

export default function NotificationsSettingsScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const language = useAppStore((state) => state.language);
  const waterRemindersOn = useAppStore((state) => state.waterRemindersOn);
  const setWaterRemindersOn = useAppStore((state) => state.setWaterRemindersOn);
  const { session } = useSession();
  const userId = session?.user.id;
  const profileQuery = useProfile(userId);
  const updateProfile = useUpdateProfile(userId);
  // Null unless the customer holds a paid tier AND has finished enough
  // sessions for an hour to be a habit — both decided server-side.
  const suggestedHour = useSuggestedReminderHour(userId).data ?? null;
  const suggestedTime = suggestedHour === null ? '' : `${String(suggestedHour).padStart(2, '0')}:00`;
  // Accessible day (IAP-locked phases excluded) of the SELECTED program,
  // matching app/_layout.tsx's reminder scheduling — never advertises a
  // locked day, and with several programs follows the one the user views.
  const programs = useActivatedPrograms(userId).data;
  const selectedProductId = useAppStore((s) => s.selectedProductId);
  const reminderProgram = programs?.find((p) => p.productId === selectedProductId) ?? programs?.[0];
  const accessibleProgress = useAccessibleProgress(userId, reminderProgram);
  const currentDay = accessibleProgress.day > 0 ? accessibleProgress.day : reminderProgram?.currentDay;

  const [remind, setRemindState] = useState(false);
  const [remindTime, setRemindTimeState] = useState('08:00');
  const [remindEvening, setRemindEveningState] = useState(false);
  const [remindEveningTime, setRemindEveningTimeState] = useState('20:30');

  useEffect(() => {
    if (!profileQuery.data) return;
    setRemindState(profileQuery.data.dailyReminderEnabled);
    setRemindTimeState(profileQuery.data.dailyReminderTime);
    setRemindEveningState(profileQuery.data.eveningReminderEnabled);
    setRemindEveningTimeState(profileQuery.data.eveningReminderTime);
    // Seeds the four switches from the four fields, and only when one of
    // them actually changes — depending on `profileQuery.data` itself
    // would overwrite what the user is in the middle of picking every
    // time the profile refetched in the background.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileQuery.data?.dailyReminderEnabled, profileQuery.data?.dailyReminderTime, profileQuery.data?.eveningReminderEnabled, profileQuery.data?.eveningReminderTime]);

  async function setRemind(v: boolean) {
    if (v) {
      if (!userId) return;
      const granted = await registerForPushNotifications(userId);
      if (!granted) {
        Alert.alert(t('permissionRequired'), t('permissionSettingsMessage'), [
          { text: t('cancel'), style: 'cancel' },
          { text: t('openSettings'), onPress: () => void Linking.openSettings() },
        ]);
        return;
      }
    }
    setRemindState(v);
    // Switching on after today's hour has passed must not look like this
    // morning's reminder came and went — see claimTodayReminderBackfill.
    if (v) await claimTodayReminderBackfill(userId, 'daily');
    updateProfile.mutate(
      { daily_reminder_enabled: v },
      { onError: () => setRemindState(!v) },
    );
    await scheduleDailyReminder(v, remindTime, language, currentDay).catch(() => Alert.alert(t('notificationError')));
  }

  function setRemindTime(v: string) {
    const previous = remindTime;
    setRemindTimeState(v);
    updateProfile.mutate({ daily_reminder_time: v }, { onError: () => setRemindTimeState(previous) });
    if (remind) {
      void claimTodayReminderBackfill(userId, 'daily');
      void scheduleDailyReminder(true, v, language, currentDay).catch(() => Alert.alert(t('notificationError')));
    }
  }

  async function setRemindEvening(v: boolean) {
    if (v) {
      if (!userId) return;
      const granted = await registerForPushNotifications(userId);
      if (!granted) {
        Alert.alert(t('permissionRequired'), t('permissionSettingsMessage'), [
          { text: t('cancel'), style: 'cancel' },
          { text: t('openSettings'), onPress: () => void Linking.openSettings() },
        ]);
        return;
      }
    }
    setRemindEveningState(v);
    if (v) await claimTodayReminderBackfill(userId, 'evening');
    updateProfile.mutate(
      { evening_reminder_enabled: v },
      { onError: () => setRemindEveningState(!v) },
    );
    await scheduleEveningReminder(v, remindEveningTime, language).catch(() => Alert.alert(t('notificationError')));
  }

  /** The water reminders used to be reachable ONLY from the water card on
   * Home, so anyone who came looking for them in this screen — the one
   * actually called "notification settings" — found Sáng, Tối and Cộng đồng
   * and concluded the app had none (Android QA, 2026-11-06). Same switch,
   * same device-local schedule, just also here. Nothing about it is stored
   * on the server: the flag lives in the persisted zustand store, which is
   * why this one does not call `updateProfile`. */
  async function setWaterReminders(v: boolean) {
    setWaterRemindersOn(v);
    const on = await scheduleWaterReminders(v, language).catch(() => false);
    setWaterRemindersOn(on);
    if (v && !on) {
      Alert.alert(t('permissionRequired'), t('permissionSettingsMessage'), [
        { text: t('cancel'), style: 'cancel' },
        { text: t('openSettings'), onPress: () => void Linking.openSettings() },
      ]);
    }
  }

  function setRemindEveningTime(v: string) {
    const previous = remindEveningTime;
    setRemindEveningTimeState(v);
    updateProfile.mutate({ evening_reminder_time: v }, { onError: () => setRemindEveningTimeState(previous) });
    if (remindEvening) {
      void claimTodayReminderBackfill(userId, 'evening');
      void scheduleEveningReminder(true, v, language).catch(() => Alert.alert(t('notificationError')));
    }
  }

  if (profileQuery.isPending) {
    return (
      <ScreenContainer tone="glass">
        <BackBar tone="glass" onBack={() => router.back()} title={t('notificationSettingsTitle')} />
        <View style={styles.loadingBox}>
          <ActivityIndicator color={homeGlassColors.tick} />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer tone="glass">
      <BackBar tone="glass" onBack={() => router.back()} title={t('notificationSettingsTitle')} />
      <ScrollView contentContainerStyle={styles.body}>
        <Text
          style={[
            theme.type.captionSm,
            { color: homeGlassColors.tick, textTransform: 'uppercase', letterSpacing: 0.4, marginVertical: 8, marginTop: 10 },
          ]}
        >
          {t('notifications')}
        </Text>
        <View style={[styles.card, { borderWidth: 1, borderColor: homeGlassColors.hairline, backgroundColor: homeGlassColors.surface, borderRadius: theme.radius.lg }]}>
          <ToggleRow icon="sun" title={t('morning')} sub={t('reminderSubtitle')} value={remind} onChange={setRemind} isLast={!remind} />
          {remind ? <TimeRow icon="clock" title={t('reminderTime')} value={remindTime} onChange={setRemindTime} isLast={false} /> : null}
          {/* "Nhắc tập theo thói quen của riêng bạn" — the server returns a
              suggestion only for a paid tier, and only once there are enough
              finished sessions for the word "habit" to mean anything. Hidden
              when it already matches, so it is an offer and never a nag. */}
          {remind && suggestedHour !== null && suggestedTime !== remindTime ? (
            <Pressable onPress={() => setRemindTime(suggestedTime)} style={[styles.suggestRow, { borderTopColor: homeGlassColors.hairline }]}>
              <Icon name="sparkles" size={16} color={homeGlassColors.tick} />
              <Text style={[theme.type.captionSm, { color: homeGlassColors.textMuted, flex: 1 }]}>
                {t('reminderHabitSuggest', { time: suggestedTime })}
              </Text>
              <Text style={[theme.type.captionSm, { color: homeGlassColors.tick, fontFamily: theme.fontFamily.semiBold }]}>
                {t('reminderHabitApply', { time: suggestedTime })}
              </Text>
            </Pressable>
          ) : null}
          <ToggleRow icon="moon" title={t('evening')} sub={t('reminderSubtitle')} value={remindEvening} onChange={(v) => void setRemindEvening(v)} isLast={false} />
          {remindEvening ? <TimeRow icon="clock" title={t('reminderTime')} value={remindEveningTime} onChange={setRemindEveningTime} isLast={false} /> : null}
          {/* Fixed times, so there is no TimeRow under it — the subtitle
              names them straight from WATER_TIMES rather than repeating
              them in a string that could drift. */}
          <ToggleRow
            icon="droplet"
            title={t('waterRemind')}
            sub={t('waterRemindSub', { times: WATER_TIMES.join(' · ') })}
            value={waterRemindersOn}
            onChange={(v) => void setWaterReminders(v)}
            isLast
          />
        </View>

        <Text
          style={[
            theme.type.captionSm,
            { color: homeGlassColors.tick, textTransform: 'uppercase', letterSpacing: 0.4, marginVertical: 8, marginTop: 22 },
          ]}
        >
          {t('notifCommunitySection')}
        </Text>
        <View style={[styles.card, { borderWidth: 1, borderColor: homeGlassColors.hairline, backgroundColor: homeGlassColors.surface, borderRadius: theme.radius.lg }]}>
          <ToggleRow
            icon="bell"
            title={t('notifCommunitySection')}
            sub={t('notifCommunityAllSub')}
            value={profileQuery.data?.notifyCommunity ?? true}
            onChange={(v) => updateProfile.mutate({ notify_community: v }, { onError: () => Alert.alert(t('sendFailTitle'), t('tryAgainBody')) })}
          />
          <ToggleRow
            icon="message-circle"
            title={t('notifComments')}
            sub={t('notifCommentsSub')}
            value={profileQuery.data?.notifyComments ?? true}
            onChange={(v) => updateProfile.mutate({ notify_comments: v }, { onError: () => Alert.alert(t('sendFailTitle'), t('tryAgainBody')) })}
          />
          <ToggleRow
            icon="message-circle"
            title={t('notifReplies')}
            sub={t('notifRepliesSub')}
            value={profileQuery.data?.notifyReplies ?? true}
            onChange={(v) => updateProfile.mutate({ notify_replies: v }, { onError: () => Alert.alert(t('sendFailTitle'), t('tryAgainBody')) })}
          />
          <ToggleRow
            icon="heart"
            title={t('notifReactions')}
            sub={t('notifReactionsSub')}
            value={profileQuery.data?.notifyReactions ?? true}
            onChange={(v) => updateProfile.mutate({ notify_reactions: v }, { onError: () => Alert.alert(t('sendFailTitle'), t('tryAgainBody')) })}
            isLast
          />
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  suggestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  loadingBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 40,
  },
  card: {
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  toggleTrack: {
    width: 44,
    height: 26,
    borderRadius: 13,
  },
  toggleThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: homeGlassColors.text,
    position: 'absolute',
    top: 3,
  },
  timePill: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  timeSheet: {
    width: '100%',
    maxWidth: 260,
    maxHeight: 360,
    overflow: 'hidden',
  },
  timeOptions: {
    paddingVertical: 8,
  },
  timeOption: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
});
