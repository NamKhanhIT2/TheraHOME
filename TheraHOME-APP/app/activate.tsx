import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTheme } from '@/theme';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/hooks/useSession';
import { useMarket } from '@/hooks/useMarket';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { BackBar } from '@/components/ui/BackBar';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/icons/Icon';
import { useI18n } from '@/lib/i18n';
import { errorMessage } from '@/lib/errorMessage';
import { useProfile } from '@/hooks/useProfile';
import { OrderFormModal } from '@/components/store/OrderFormModal';
import { useTrialDevice } from '@/components/trial/TrialOffer';
import type { StoreItemRow } from '@/hooks/useStore';
import { logEvent } from '@/lib/appEvents';

const BENEFIT_KEYS = ['benefitFullRoadmap', 'benefitDailySync'] as const;

// Reached from the Roadmap tab's own gate (see roadmap.tsx) once the user is
// already fully signed in and onboarded — activation is opt-in, not part of
// the sign-up flow anymore, so this screen no longer needs to sign anyone
// out on cancel or worry about `router.back()` having nowhere to go.
//
// Two modes (per-product activation model, 2026-09-01):
//  * no params — first-time claim: binds the contact to this account and
//    unlocks every product CSKH listed that contact for
//    (claim_user_access_contact).
//  * productId/productName params (from a locked device card on the
//    Roadmap) — unlocks ONLY that product, matching the contact against
//    that product's own CSKH activation list (activate_product_by_contact),
//    so a second device registered under a different phone/email can be
//    redeemed without touching the account's main contact.
/** Send what was typed, untouched. `activation_contact_candidates()` in the
 * database decides whether it is an email, a phone or a Shopee/TikTok order
 * code, and it is now the only place that decision is made.
 *
 * This used to strip every non-digit and glue a dialling code on the front,
 * which turned the Shopee order code "251231EXAMPLE1" into the phone number
 * "+84251231" before it ever left the phone. Shopee hides the buyer's real
 * number (POS returns "0***"), so the order code is the ONLY thing a Shopee
 * customer can activate with — mangling it blocked them entirely.
 *
 * The dialling-code picker went with it: one box now takes all three kinds
 * (owner, 2026-12-13). Nothing is lost for customers abroad — the server reads
 * a bare "0900000000" as +84 and keeps an explicit "+1 555…"/"+60 12…" exactly
 * as typed (verified against normalize_phone_vn on production 2026-12-13). */
function toSubmittedContact(typed: string): string {
  return typed.trim();
}

export default function ActivationScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { session } = useSession();
  const { productId, productName } = useLocalSearchParams<{ productId?: string; productName?: string }>();
  const userId = session?.user.id;
  const [contact, setContact] = useState('');
  const [contactError, setContactError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const isEmail = contact.includes('@');
  const market = useMarket();
  const profile = useProfile(userId);
  const trialDevice = useTrialDevice();
  const [ordering, setOrdering] = useState<StoreItemRow | null>(null);
  const submittedContact = useMemo(() => toSubmittedContact(contact), [contact]);

  function handleClose() {
    if (submitting) return;
    router.back();
  }

  async function confirmContact() {
    if (!contact.trim() || submitting) return;
    setSubmitting(true);
    setContactError('');
    try {
      if (productId) {
        const { error } = await supabase.rpc('activate_product_by_contact', {
          p_product_id: productId,
          p_contact: submittedContact,
        });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.rpc('claim_user_access_contact', {
          p_contact: submittedContact,
        });
        if (error) throw error;
        if (!data || data.length === 0) {
          setContactError(t('errContactVerify'));
          return;
        }
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['user_access_contact', userId] }),
        queryClient.invalidateQueries({ queryKey: ['user_programs', userId] }),
        queryClient.invalidateQueries({ queryKey: ['default_product_for_contact', userId] }),
      ]);
      router.back();
    } catch (e) {
      const message = errorMessage(e);
      if (message.includes('contact_already_claimed')) {
        setContactError(t('errContactClaimed'));
      } else if (message.includes('account_already_has_contact')) {
        setContactError(t('errAccountHasContact'));
      } else if (message.includes('activation_contact_not_found')) {
        setContactError(t('errContactNotRegisteredProduct'));
      } else if (message.includes('order_contact_not_found')) {
        setContactError(t('errContactNotRegistered'));
      } else if (message.includes('invalid_contact')) {
        setContactError(t('errContactFormat'));
      } else {
        setContactError(t('errGeneric'));
      }
      if (__DEV__) console.warn('confirmContact failed:', e);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer>
      <BackBar onBack={handleClose} />
      {/* The form is vertically centred (`body` is flexGrow + center), so
          without this the keyboard simply covered the contact field and the
          "Xác nhận" button — the content had no reason to move. Shrinking the
          scroll viewport re-centres it in what is left and makes the rest
          reachable by scrolling. Same behavior="padding" the chat composers
          and the post composer use. */}
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={[styles.heroIcon, { backgroundColor: theme.colors.primaryTint10 }]}>
          <Icon name="shield-check" size={30} color={theme.colors.primary} />
        </View>
        <Text style={[theme.type.display, { color: theme.colors.textPrimary, textAlign: 'center' }]}>
          {t('confirmOrderInfo')}
        </Text>
        {productName ? (
          <Text style={[theme.type.bodyStrong, { color: theme.colors.primary, textAlign: 'center', marginTop: 8 }]}>
            {t('activateForProduct')} {productName}
          </Text>
        ) : null}
        <Text style={[theme.type.body, { color: theme.colors.textSecondary, textAlign: 'center', marginTop: 8, lineHeight: 22 }]}>
          {productId ? t('productLockedHint') : t('confirmOrderInfoHint')}
        </Text>

        <View style={styles.benefitList}>
          {BENEFIT_KEYS.map((key) => (
            <View key={key} style={styles.benefitRow}>
              <View style={[styles.benefitIcon, { backgroundColor: theme.colors.successTint }]}>
                <Icon name="check" size={13} color={theme.colors.success} strokeWidth={3} />
              </View>
              <Text style={[theme.type.caption, { color: theme.colors.textSecondary, flex: 1 }]}>{t(key)}</Text>
            </View>
          ))}
        </View>

        <Card style={{ width: '100%', marginTop: 24 }}>
          <View
            style={[
              styles.inputWrap,
              {
                borderColor: contactError ? theme.colors.error : theme.colors.borderInput,
                borderRadius: theme.radius.md,
                backgroundColor: theme.colors.bgCardAlt,
              },
            ]}
          >
            <Icon name={isEmail ? 'mail' : 'smartphone'} size={19} color={theme.colors.textMuted} />
            <TextInput
              value={contact}
              onChangeText={(v) => {
                setContact(v);
                if (contactError) setContactError('');
              }}
              placeholder={t('contactInputPlaceholder')}
              placeholderTextColor={theme.colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType={isEmail ? 'email-address' : 'default'}
              style={[styles.input, { color: theme.colors.textPrimary }]}
            />
          </View>
          {contactError ? (
            <Text style={[theme.type.caption, { color: theme.colors.error, marginTop: 8 }]}>{contactError}</Text>
          ) : null}
          <Button
            style={{ width: '100%', marginTop: 16 }}
            disabled={!submittedContact}
            loading={submitting}
            onPress={confirmContact}
          >
            {t('confirmAndUnlock')}
          </Button>
        </Card>

        {/* Somebody who reached this screen without a device has nothing to
            type into the field above. Give them the way to get one. */}
        {trialDevice ? (
          <Pressable
            hitSlop={8}
            style={styles.noDevice}
            onPress={() => {
              logEvent('buy_tapped', { from: 'activate' }, false);
              setOrdering(trialDevice);
            }}
          >
            <Icon name="shopping-bag" size={16} color={theme.colors.primary} />
            <Text style={[theme.type.bodyStrong, { color: theme.colors.primary }]}>{t('activateNoDevice')}</Text>
          </Pressable>
        ) : null}
        <OrderFormModal
          product={ordering}
          market={market}
          initialName={profile.data?.fullName}
          initialPhone={profile.data?.phone}
          onClose={() => setOrdering(null)}
          onOrderPlaced={(item) => logEvent('order_placed', { from: 'activate', item }, false)}
        />

        <View style={styles.footerNote}>
          <Icon name="lock" size={13} color={theme.colors.textMuted} />
          <Text style={[theme.type.captionSm, { color: theme.colors.textMuted }]}>
            {t('noDeviceCodeNeeded')} · {t('contactSecureNote')}
          </Text>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  benefitList: {
    width: '100%',
    marginTop: 20,
    gap: 10,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  benefitIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 14,
    fontSize: 16,
  },
  noDevice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 18,
  },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 16,
  },
});
