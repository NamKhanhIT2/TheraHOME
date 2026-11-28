// Đặt lịch gặp chuyên viên — one screen, three short questions: what about,
// when, and anything the specialist should read first.
//
// Times are the specialists' open slots for the next two weeks: a strip of
// days, then the times of the day picked. All of them at once ran to ~300
// chips once slots were generated from weekly hours, and pushed the note and
// the confirm button out of reach. Confirming calls `book_appointment`; if
// somebody took the time in between, the server says so and the list reloads.
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { homeGlassColors, useTheme } from '@/theme';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { BackBar } from '@/components/ui/BackBar';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/icons/Icon';
import { useSession } from '@/hooks/useSession';
import { useI18n } from '@/lib/i18n';
import { hapticConfirm } from '@/lib/haptics';
import {
  TOPICS,
  appointmentErrorKey,
  daysFromToday,
  formatClock,
  formatDay,
  useBookAppointment,
  useOpenSlots,
  type AppointmentTopic,
  type OpenSlot,
} from '@/hooks/useAppointments';

const NOTE_LIMIT = 1000;

function slotKey(slot: OpenSlot): string {
  return slot.slotId ?? `gen-${slot.startsAt}`;
}

type Period = 'morning' | 'apptAfternoon' | 'evening';

/** Sáng before noon, Chiều until 18:00, Tối after. */
function periodOf(iso: string): Period {
  const hour = new Date(iso).getHours();
  return hour < 12 ? 'morning' : hour < 18 ? 'apptAfternoon' : 'evening';
}

export default function BookAppointmentScreen() {
  const theme = useTheme();
  const { t, language } = useI18n();
  const userId = useSession().session?.user.id;
  const slots = useOpenSlots(userId);
  const book = useBookAppointment(userId);
  const [topic, setTopic] = useState<AppointmentTopic | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [dayPicked, setDayPicked] = useState<string | null>(null);
  const [note, setNote] = useState('');

  // Grouped by day for the strip, then by part of the day under it, so a
  // day of 21 times reads as three short rows rather than one long block.
  const days = useMemo(() => {
    const groups: { day: string; lead: string; date: string; slots: OpenSlot[] }[] = [];
    for (const slot of slots.data ?? []) {
      const day = formatDay(slot.startsAt, language);
      const last = groups[groups.length - 1];
      if (last && last.day === day) {
        last.slots.push(slot);
        continue;
      }
      const offset = daysFromToday(slot.startsAt);
      const [weekday, date] = day.split(', ');
      const lead = offset === 0 ? t('today') : offset === 1 ? t('apptTomorrow') : weekday;
      groups.push({ day, lead, date: date ?? day, slots: [slot] });
    }
    return groups;
  }, [slots.data, language, t]);

  // The day shown: the one tapped, or the first with an open time.
  const shownDay = days.find((group) => group.day === dayPicked) ?? days[0] ?? null;
  const chosen = (slots.data ?? []).find((s) => slotKey(s) === picked) ?? null;
  const ready = topic !== null && chosen !== null && !book.isPending;

  function submit() {
    if (!topic || !chosen) return;
    book.mutate(
      { slot: chosen, topic, note },
      {
        onSuccess: () => {
          hapticConfirm();
          Alert.alert(t('apptBookedTitle'), t('apptBookedBody'), [{ text: t('continue'), onPress: () => router.dismissTo('/appointments') }]);
        },
        onError: (error) => {
          const key = appointmentErrorKey(error);
          Alert.alert(t('apptBookNew'), t(key));
          if (key === 'apptErrSlotTaken') {
            setPicked(null);
            void slots.refetch();
          }
        },
      },
    );
  }

  return (
    <ScreenContainer tone="glass">
      <BackBar tone="glass" onBack={() => router.back()} title={t('apptBookNew')} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={[theme.type.h2, styles.sectionTitle, { color: homeGlassColors.text }]}>{t('apptTopicTitle')}</Text>
          <View style={styles.topics}>
            {TOPICS.map((item) => {
              const on = topic === item.id;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => setTopic(item.id)}
                  style={[
                    styles.topic,
                    {
                      borderRadius: theme.radius.md,
                      backgroundColor: on ? homeGlassColors.surfaceInset : homeGlassColors.surface,
                      borderColor: on ? homeGlassColors.accent : homeGlassColors.hairline,
                    },
                  ]}
                >
                  <Icon name={item.icon} size={18} color={on ? homeGlassColors.accent : homeGlassColors.textMuted} />
                  <Text style={[theme.type.bodyStrong, { color: homeGlassColors.text, flex: 1 }]}>{t(item.labelKey)}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[theme.type.h2, styles.sectionTitle, { color: homeGlassColors.text, marginTop: 22 }]}>{t('apptTimeTitle')}</Text>
          {slots.isPending ? (
            <ActivityIndicator color={homeGlassColors.textMuted} style={{ marginVertical: 18 }} />
          ) : slots.isError ? (
            <View style={styles.center}>
              <Text style={[theme.type.body, { color: homeGlassColors.textMuted, textAlign: 'center' }]}>{t('checkNetworkRetry')}</Text>
              <Button tone="glass" variant="secondary" style={{ marginTop: 12 }} onPress={() => void slots.refetch()}>{t('retry')}</Button>
            </View>
          ) : days.length === 0 ? (
            <View style={[styles.empty, { backgroundColor: homeGlassColors.surface, borderColor: homeGlassColors.hairline, borderRadius: theme.radius.lg }]}>
              <Text style={[theme.type.body, { color: homeGlassColors.textMuted, textAlign: 'center' }]}>{t('apptNoSlots')}</Text>
              <Button tone="glass" variant="secondary" style={{ marginTop: 14 }} onPress={() => router.replace('/chat/human')}>{t('apptMessageSpecialist')}</Button>
            </View>
          ) : (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayStrip} style={styles.dayStripOuter}>
                {days.map((group) => {
                  const on = group.day === shownDay?.day;
                  return (
                    <Pressable
                      key={group.day}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      onPress={() => setDayPicked(group.day)}
                      style={[
                        styles.day,
                        {
                          borderRadius: theme.radius.md,
                          backgroundColor: on ? homeGlassColors.surfaceInset : homeGlassColors.surface,
                          borderColor: on ? homeGlassColors.accent : homeGlassColors.hairline,
                        },
                      ]}
                    >
                      <Text style={[theme.type.bodyStrong, { color: on ? homeGlassColors.text : homeGlassColors.textMuted }]}>
                        {group.lead}
                      </Text>
                      <Text style={[theme.type.caption, { color: on ? homeGlassColors.textMuted : homeGlassColors.textFaint, marginTop: 2 }]}>
                        {group.date}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              {shownDay ? (
                <View key={shownDay.day} style={{ marginBottom: 14 }}>
                  {(['morning', 'apptAfternoon', 'evening'] as const).map((period) => {
                    const inPeriod = shownDay.slots.filter((slot) => periodOf(slot.startsAt) === period);
                    if (inPeriod.length === 0) return null;
                    return (
                      <View key={period} style={{ marginBottom: 12 }}>
                        <Text style={[theme.type.caption, styles.period, { color: homeGlassColors.textMuted, fontFamily: theme.fontFamily.semiBold }]}>{t(period)}</Text>
                        <View style={styles.times}>
                          {inPeriod.map((slot) => {
                            const key = slotKey(slot);
                            const on = key === picked;
                            return (
                              <Pressable
                                key={key}
                                accessibilityRole="radio"
                                accessibilityState={{ selected: on }}
                                accessibilityLabel={`${shownDay.day} ${formatClock(slot.startsAt)}, ${slot.specialistName}`}
                                onPress={() => setPicked(key)}
                                style={[
                                  styles.time,
                                  {
                                    borderRadius: theme.radius.md,
                                    backgroundColor: on ? homeGlassColors.tick : homeGlassColors.surface,
                                    borderColor: on ? homeGlassColors.tick : homeGlassColors.hairline,
                                  },
                                ]}
                              >
                                <Text style={[theme.type.bodyStrong, { color: homeGlassColors.text }]}>{formatClock(slot.startsAt)}</Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </>
          )}
          {chosen ? (
            <Text style={[theme.type.caption, { color: homeGlassColors.textMuted }]}>
              {formatDay(chosen.startsAt, language)} · {formatClock(chosen.startsAt)}–{formatClock(chosen.endsAt)} · {t('apptWith', { name: chosen.specialistName })}
            </Text>
          ) : null}

          <Text style={[theme.type.h2, styles.sectionTitle, { color: homeGlassColors.text, marginTop: 22 }]}>{t('apptNoteTitle')}</Text>
          <TextInput
            value={note}
            onChangeText={(text) => setNote(text.slice(0, NOTE_LIMIT))}
            placeholder={t('apptNotePlaceholder')}
            placeholderTextColor={homeGlassColors.textFaint}
            multiline
            textAlignVertical="top"
            style={[
              theme.type.body,
              styles.note,
              { color: homeGlassColors.text, backgroundColor: homeGlassColors.surface, borderColor: homeGlassColors.hairline, borderRadius: theme.radius.md },
            ]}
          />

          <Button tone="glass" style={{ marginTop: 22 }} disabled={!ready} loading={book.isPending} onPress={submit}>
            {t('apptConfirm')}
          </Button>
          {!ready && !book.isPending ? (
            <Text style={[theme.type.caption, { color: homeGlassColors.textMuted, textAlign: 'center', marginTop: 10 }]}>{t('apptPickHint')}</Text>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 48 },
  sectionTitle: { marginBottom: 10 },
  topics: { gap: 8 },
  topic: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13, borderWidth: 1 },
  center: { alignItems: 'center', marginVertical: 12 },
  empty: { padding: 18, borderWidth: 1, alignItems: 'center' },
  dayStripOuter: { marginHorizontal: -20, marginBottom: 12 },
  dayStrip: { paddingHorizontal: 20, gap: 8 },
  day: { minWidth: 72, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1, alignItems: 'center' },
  period: { marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.6 },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  time: { minWidth: 76, paddingHorizontal: 14, paddingVertical: 11, borderWidth: 1, alignItems: 'center' },
  note: { minHeight: 96, padding: 12, borderWidth: 1 },
});
