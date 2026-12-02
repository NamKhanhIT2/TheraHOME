// The one-time introduction to "Mời bạn bè" (owner, 2026-12-02).
//
// Shown ONCE per install, the first time the app is opened at least a day
// after it was installed (or a day after the account was created, so people
// who have had the app for months see it on their first open after the
// update). Never shown again after that, whatever the customer taps: a
// promotion that keeps coming back is the kind that gets the app deleted.
//
// Words come from WEB Admin → Nội dung ứng dụng (`referral_popup_*`), with
// the bundled translations as the fallback. `referral_popup_enabled = off`
// switches it off for everybody without a build.
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { homeGlassColors, useTheme } from '@/theme';
import { useI18n } from '@/lib/i18n';
import { useAppConfig } from '@/hooks/useAppConfig';
import { useAppStore } from '@/store/useAppStore';
import { Icon } from '@/components/icons/Icon';
import { Button } from '@/components/ui/Button';

const ONE_DAY_MS = 24 * 3600_000;

/** Whether the introduction is due on this launch. */
export function useReferralIntroDue(accountCreatedAt: string | null, blocked: boolean): boolean {
  const seen = useAppStore((s) => s.referralIntroSeen);
  const firstOpenedAt = useAppStore((s) => s.firstOpenedAt);
  const config = useAppConfig();
  if (blocked || seen || config.isLoading) return false;
  if (config.get('referral_popup_enabled').trim().toLowerCase() === 'off') return false;
  const starts = [firstOpenedAt, accountCreatedAt].filter(Boolean).map((iso) => new Date(iso as string).getTime());
  if (!starts.length) return false;
  return Date.now() - Math.min(...starts) >= ONE_DAY_MS;
}

export function ReferralIntroPopup({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  const config = useAppConfig();
  const markSeen = useAppStore((s) => s.markReferralIntroSeen);

  function close(openReferral: boolean) {
    markSeen();
    onClose();
    if (openReferral) router.push('/profile/referral');
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => close(false)}>
      <View style={styles.root}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.overlayScrim }]} onPress={() => close(false)} />
        <View style={[styles.card, { backgroundColor: homeGlassColors.surfaceNav, borderColor: homeGlassColors.hairlineNav, borderRadius: theme.radius.lg }]}>
          <View style={[styles.badge, { backgroundColor: homeGlassColors.surfaceRaised }]}>
            <Icon name="users" size={26} color={homeGlassColors.tick} />
          </View>
          <Text style={[theme.type.h2, styles.center, { color: homeGlassColors.text, marginTop: 12 }]}>
            {config.get('referral_popup_title', t('referralPopupTitle'))}
          </Text>
          <Text style={[theme.type.body, styles.center, { color: homeGlassColors.textMuted, marginTop: 8, lineHeight: 22 }]}>
            {config.get('referral_popup_body', t('referralPopupBody'))}
          </Text>
          <Button tone="glass" style={styles.button} onPress={() => close(true)}>
            {config.get('referral_popup_cta', t('referralPopupCta'))}
          </Button>
          <Pressable onPress={() => close(false)} hitSlop={10} style={styles.later}>
            <Text style={[theme.type.bodyStrong, { color: homeGlassColors.textMuted }]}>{t('referralPopupLater')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', padding: 24 },
  card: { borderWidth: 1, padding: 22, alignItems: 'center', maxWidth: 420, width: '100%', alignSelf: 'center' },
  badge: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  button: { width: '100%', marginTop: 20 },
  later: { marginTop: 14, paddingVertical: 4 },
});
