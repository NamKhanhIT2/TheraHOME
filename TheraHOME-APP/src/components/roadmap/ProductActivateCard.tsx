import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useTheme, homeGlassColors } from '@/theme';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/hooks/useSession';
import { useMarket } from '@/hooks/useMarket';
import { Icon } from '@/components/icons/Icon';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/lib/i18n';
import { errorMessage } from '@/lib/errorMessage';
import { logEvent } from '@/lib/appEvents';
import { TRIAL_PRODUCT_ID, useStartTrial } from '@/hooks/useTrial';

/** Locked-device card on the Roadmap with the activation input INLINE (per
 * explicit request — no detour through /activate): enter the phone/email
 * CSKH registered for THIS device and it unlocks in place via
 * activate_product_by_contact. The screen-level KeyboardAvoidingView in
 * roadmap.tsx keeps the input above the keyboard. The /activate screen
 * still handles the account's FIRST activation (global gate). */
/** The dialling code each market's phone numbers belong to — the same table
 * `app/activate.tsx` builds its picker from. This card has no picker (it is a
 * single inline field by design), so the user's own market decides. */
const DIALLING_CODE_BY_MARKET: Record<string, string> = { US: '1', VN: '84', MALAY: '60' };

/** Same composition as `app/activate.tsx`'s `toE164`: strip separators, drop
 * the domestic trunk zero, prefix the dialling code. Without it this card sent
 * the raw digits and the server assumed Vietnam for everyone, so a US or
 * Malaysian number silently became a +84 number and matched no order. */
function toE164(diallingCode: string, typed: string): string {
  const digits = typed.replace(/[^0-9]/g, '').replace(/^0+/, '');
  return digits ? `+${diallingCode}${digits}` : '';
}

/** `compact`: the card as it sits UNDER the trial exercises (roadmap.tsx),
 * for the day the device arrives. Same field and RPC, a smaller heading,
 * and no "Dùng thử" since the trial is already running above it. */
export function ProductActivateCard({ productId, compact }: { productId: string; compact?: boolean }) {
  const theme = useTheme();
  const { t } = useI18n();
  const market = useMarket();
  const queryClient = useQueryClient();
  const { session } = useSession();
  const userId = session?.user.id;
  const [contact, setContact] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const isEmail = contact.includes('@');
  const startTrial = useStartTrial(userId);

  async function submit() {
    if (!contact.trim() || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const typed = contact.trim();
      const submittedContact = typed.includes('@')
        ? typed
        : toE164(DIALLING_CODE_BY_MARKET[market] ?? '84', typed) || typed;
      const { error: rpcError } = await supabase.rpc('activate_product_by_contact', {
        p_product_id: productId,
        p_contact: submittedContact,
      });
      if (rpcError) throw rpcError;
      // The refetched user_programs row makes roadmap.tsx swap this card
      // out for the day list — no navigation needed.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['user_programs', userId] }),
        queryClient.invalidateQueries({ queryKey: ['default_product_for_contact', userId] }),
        // First activation also binds the contact to the account (see the
        // RPC) — refresh anything keyed on it.
        queryClient.invalidateQueries({ queryKey: ['user_access_contact', userId] }),
      ]);
    } catch (e) {
      const message = errorMessage(e);
      if (message.includes('contact_already_claimed')) {
        setError(t('errContactClaimed'));
      } else if (message.includes('activation_contact_not_found')) {
        setError(t('errContactNotRegisteredProduct'));
      } else if (message.includes('invalid_contact')) {
        setError(t('errContactFormat'));
      } else {
        setError(t('errGeneric'));
      }
      if (__DEV__) console.warn('activate_product_by_contact failed:', e);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={[styles.card, { borderWidth: 1, borderColor: homeGlassColors.hairline, backgroundColor: homeGlassColors.surface, borderRadius: theme.radius.lg, padding: theme.cardPadding }]}>
      {compact ? null : (
        <View style={[styles.lockedIcon, { backgroundColor: homeGlassColors.surfaceRaised }]}>
          <Icon name="lock" size={22} color={homeGlassColors.accentStrong} />
        </View>
      )}
      <Text style={[compact ? theme.type.bodyStrong : theme.type.h2, { color: homeGlassColors.text, textAlign: 'center', marginTop: 4 }]}>
        {compact ? t('trialActivateTitle') : t('productLockedTitle')}
      </Text>
      <Text style={[theme.type.caption, { color: homeGlassColors.textMuted, textAlign: 'center', marginTop: 4, lineHeight: 19 }]}>
        {compact ? t('trialActivateHint') : t('productLockedHint')}
      </Text>
      <View
        style={[
          styles.inputWrap,
          {
            borderColor: error ? homeGlassColors.dotMissed : homeGlassColors.hairline,
            borderRadius: theme.radius.md,
            backgroundColor: homeGlassColors.surfaceRaised,
          },
        ]}
      >
        <Icon name={isEmail ? 'mail' : 'smartphone'} size={19} color={homeGlassColors.textFaint} />
        <TextInput
          value={contact}
          onChangeText={(value) => {
            setContact(value);
            if (error) setError('');
          }}
          placeholder={t('contactInputPlaceholder')}
          placeholderTextColor={homeGlassColors.textFaint}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType={isEmail ? 'email-address' : 'default'}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
          style={[styles.input, { color: homeGlassColors.text }]}
        />
      </View>
      {error ? (
        <Text style={[theme.type.caption, { color: homeGlassColors.dotMissed, marginTop: 8, alignSelf: 'stretch' }]}>{error}</Text>
      ) : null}
      <Button
        style={{ width: '100%', marginTop: 14 }}
        disabled={!contact.trim()}
        loading={submitting}
        onPress={() => void submit()}
      >
        {t('confirmAndUnlock')}
      </Button>
      {/* The way in for people who have not bought the device yet (owner,
          2026-11-30). Directly under the unlock button, one step quieter so
          unlocking stays the obvious action for anyone who has the device.
          It switches this tab to the trial exercises in place (roadmap.tsx
          reads the same row) rather than opening another screen. */}
      {productId === TRIAL_PRODUCT_ID && !compact ? (
        <Button
          variant="ghost"
          tone="glass"
          style={{ width: '100%', marginTop: 10 }}
          icon={<Icon name="play" size={17} color={homeGlassColors.text} />}
          loading={startTrial.isPending}
          onPress={() => {
            logEvent('trial_tapped', { from: 'roadmap' });
            startTrial.mutate();
          }}
        >
          {t('tryForFree')}
        </Button>
      ) : null}
      {startTrial.isError ? (
        <Text style={[theme.type.caption, { color: homeGlassColors.dotMissed, marginTop: 8 }]}>{t('errGeneric')}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
  },
  lockedIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputWrap: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    // Vertical padding lives on the row, not the TextInput: an iOS TextInput
    // with its own paddingVertical renders the placeholder low/off-centre.
    // With zero field padding the text is a bare line the row centres,
    // aligned with the icon.
    paddingVertical: 14,
    marginTop: 16,
  },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 0,
    fontSize: 15.5,
  },
});
