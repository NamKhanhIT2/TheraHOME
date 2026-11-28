import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { homeGlassColors, useTheme } from '@/theme';
import { questions } from '@/lib/mockData';
import { useOnboardingContent } from '@/hooks/useOnboardingContent';
import { useSession } from '@/hooks/useSession';
import { useProfile, useUpdateProfile, uploadAvatarImage } from '@/hooks/useProfile';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { BackBar } from '@/components/ui/BackBar';
import { Button } from '@/components/ui/Button';
import { OptionChip } from '@/components/ui/OptionChip';
import { AvatarImg } from '@/components/AvatarImg';
import { useI18n } from '@/lib/i18n';
import type { AppLanguage } from '@/store/useAppStore';

function localizeSavedAnswer(
  questionKey: string,
  value: string,
  language: AppLanguage,
  optionsFor: (lang: AppLanguage, key: string) => string[] | undefined,
): string {
  if (!value) return value;
  const legacyOptionIndex: Record<string, Record<string, number>> = {
    priority_zone: {
      'Lưng & cột sống': 1,
      'Back & spine': 1,
      'Belakang & tulang belakang': 1,
    },
  };
  const legacyIndex = legacyOptionIndex[questionKey]?.[value];
  const variants: AppLanguage[] = ['vi', 'en', 'ms'];
  const index = variants
    .map((variant) => optionsFor(variant, questionKey)?.indexOf(value) ?? -1)
    .find((optionIndex) => optionIndex >= 0);
  const localizedOptions = optionsFor(language, questionKey);
  const resolvedIndex = index != null && index >= 0 ? index : legacyIndex;
  return resolvedIndex != null && resolvedIndex >= 0 ? localizedOptions?.[resolvedIndex] ?? value : value;
}

/** One labelled text field.
 *
 * The keyboard props are not decoration: this row is shared by the name and
 * the phone number, and with nothing passed BOTH opened the letter keyboard,
 * so typing a phone number started with a trip through "?123" (seen on an
 * Android 16 emulator, 2026-11-06). Anything that is not free text must say
 * so here. */
function FieldRow({
  label,
  value,
  onChangeText,
  keyboardType = 'default',
  autoCapitalize = 'sentences',
  autoComplete = 'off',
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  keyboardType?: TextInputProps['keyboardType'];
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoComplete?: TextInputProps['autoComplete'];
}) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[theme.type.captionSm, { color: homeGlassColors.textMuted, marginBottom: 6 }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoComplete={autoComplete}
        style={[
          styles.input,
          { borderColor: homeGlassColors.hairline, borderRadius: theme.radius.md, color: homeGlassColors.text, backgroundColor: homeGlassColors.surface },
        ]}
      />
    </View>
  );
}

function SelectRow({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[theme.type.captionSm, { color: homeGlassColors.textMuted, marginBottom: 6 }]}>{label}</Text>
      <View style={styles.chipsWrap}>
        {options.map((opt) => (
          <OptionChip key={opt} label={opt} active={value === opt} onPress={() => onChange(opt)} />
        ))}
      </View>
    </View>
  );
}

export default function EditProfileScreen() {
  const { t, language } = useI18n();
  const { session } = useSession();
  const userId = session?.user.id;
  const profileQuery = useProfile(userId);
  const updateProfile = useUpdateProfile(userId);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [area, setArea] = useState('');
  const [goal, setGoal] = useState('');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  // Same source the onboarding screen uses, so admin wording changes show up
  // in both places instead of only one.
  const onboardingContent = useOnboardingContent();
  const optionsFor = (lang: AppLanguage, key: string) =>
    onboardingContent.getQuestions(lang).find((question) => question.key === key)?.options;
  const zoneOptions = optionsFor(language, 'priority_zone') ?? questions[1].options;
  const goalOptions = optionsFor(language, 'goal_main') ?? questions[0].options;

  useEffect(() => {
    if (!profileQuery.data) return;
    setName(profileQuery.data.fullName ?? '');
    setPhone(profileQuery.data.phone ?? '');
    setArea(profileQuery.data.treatmentArea ?? '');
    setGoal(profileQuery.data.goal ?? '');
  }, [profileQuery.data]);

  async function pickAvatar() {
    if (!userId) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true });
    if (result.canceled || !result.assets[0]) return;

    const previousAvatar = avatarUri;
    setAvatarUri(result.assets[0].uri);
    setUploadingAvatar(true);
    try {
      const url = await uploadAvatarImage(userId, result.assets[0].uri);
      await updateProfile.mutateAsync({ avatar_url: url });
    } catch {
      // There was no catch at all: an upload failure left the picked image on
      // screen, so it looked saved when nothing had been written.
      setAvatarUri(previousAvatar);
      Alert.alert(t('errGeneric'), t('tryAgainBody'));
    } finally {
      setUploadingAvatar(false);
    }
  }

  function handleSave() {
    // Without the pending check two taps ran two mutations AND two
    // router.back() calls, popping past the profile screen.
    if (updateProfile.isPending) return;
    updateProfile.mutate(
      { full_name: name.trim() || null, phone: phone.trim() || null, treatment_area: area || null, goal: goal || null },
      { onSuccess: () => router.back(), onError: () => Alert.alert(t('errGeneric'), t('tryAgainBody')) },
    );
  }

  if (profileQuery.isPending) {
    return (
      <ScreenContainer tone="glass">
        <BackBar tone="glass" onBack={() => router.back()} title={t('editProfile')} />
        <View style={styles.loadingBox}>
          <ActivityIndicator color={homeGlassColors.tick} />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer tone="glass">
      <BackBar tone="glass" onBack={() => router.back()} title={t('editProfile')} />
      {/* Both props matter more since the phone field became a `phone-pad`:
          that keyboard has no return key on iOS, so dragging the form is the
          way out of it. And with the default `keyboardShouldPersistTaps`
          ("never") the first tap on "Lưu thay đổi" while the keyboard is up
          only dismisses the keyboard — the user has to tap Save twice. */}
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={styles.avatarRow}>
          <AvatarImg tone="glass" size={84} editable uri={avatarUri ?? profileQuery.data?.avatarUrl} onPress={pickAvatar} />
          {uploadingAvatar ? <ActivityIndicator style={{ marginTop: 8 }} color={homeGlassColors.tick} /> : null}
        </View>
        <FieldRow label={t('name')} value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" />
        <FieldRow label={t('phoneNumber')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoCapitalize="none" autoComplete="tel" />
        <SelectRow label={t('trainingArea')} value={localizeSavedAnswer('priority_zone', area, language, optionsFor)} options={zoneOptions} onChange={setArea} />
        <SelectRow label={t('trainingGoal')} value={localizeSavedAnswer('goal_main', goal, language, optionsFor)} options={goalOptions} onChange={setGoal} />
        <Button tone="glass" style={{ width: '100%', marginTop: 8 }} loading={updateProfile.isPending} onPress={handleSave}>
          {t('saveChanges')}
        </Button>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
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
  avatarRow: {
    alignItems: 'center',
    marginVertical: 20,
  },
  field: {
    marginBottom: 14,
  },
  input: {
    width: '100%',
    borderWidth: 1,
    padding: 13,
    fontSize: 15,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
});
