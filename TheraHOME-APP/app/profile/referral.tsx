// "Mời bạn bè" — the customer's invite link, the rewards it has earned, and
// (for a new account) a place to type an inviter's code by hand. Rules and
// money live in the database (migrations 202612021000 and 202612021400);
// this screen shows what `my_referral()` returns and sends the choices back.
import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { homeGlassColors, useTheme } from '@/theme';
import { useI18n, type TranslationKey } from '@/lib/i18n';
import { useSession } from '@/hooks/useSession';
import { useProfile } from '@/hooks/useProfile';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { BackBar } from '@/components/ui/BackBar';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/icons/Icon';
import { formatStorePrice } from '@/lib/storePricing';
import { deviceId } from '@/lib/referralSignin';
import {
  useChooseReferralReward,
  useClaimReferralCode,
  useMyReferral,
  type ClaimStatus,
  type MyReferral,
  type ReferralVoucher,
} from '@/hooks/useReferral';

const CLAIM_ERROR_KEY: Partial<Record<ClaimStatus | 'generic', TranslationKey>> = {
  invalid_code: 'referralErrInvalid',
  none: 'referralErrInvalid',
  own_code: 'referralErrOwn',
  mutual_referral: 'referralErrMutual',
  already_redeemed: 'referralErrAlready',
  not_new_account: 'referralErrNotNew',
  already_customer: 'referralErrCustomer',
  device_used: 'referralErrDevice',
  generic: 'errGeneric',
};

const money = (amount: number) => formatStorePrice(amount, 'VN');

function shortDate(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export default function ReferralScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const { session } = useSession();
  const userId = session?.user.id;
  const query = useMyReferral(userId);
  const claim = useClaimReferralCode(userId);
  const [copied, setCopied] = useState(false);
  const [friendCode, setFriendCode] = useState('');
  const [claimError, setClaimError] = useState<TranslationKey | null>(null);
  const [claimDone, setClaimDone] = useState(false);

  const data = query.data;

  async function share() {
    if (!data) return;
    try {
      await Share.share({ message: t('referralShareMessage', { link: data.link }) });
    } catch {
      // Dismissed or unavailable; nothing to undo.
    }
  }

  async function copy() {
    if (!data) return;
    await Clipboard.setStringAsync(data.link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function submitCode() {
    const code = friendCode.trim();
    if (!code || claim.isPending) return;
    setClaimError(null);
    try {
      const status = await claim.mutateAsync({ code, deviceId: await deviceId(), platform: Platform.OS });
      if (status === 'joined') {
        setFriendCode('');
        setClaimDone(true);
      } else {
        setClaimError(CLAIM_ERROR_KEY[status] ?? 'errGeneric');
      }
    } catch {
      setClaimError('errGeneric');
    }
  }

  const card = { borderRadius: theme.radius.lg, borderColor: homeGlassColors.hairline, backgroundColor: homeGlassColors.surface };

  return (
    <ScreenContainer tone="glass">
      <BackBar tone="glass" onBack={() => router.back()} title={t('referralMenu')} />
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {query.isLoading || !data ? (
            <View style={styles.loading}>
              {query.isError ? (
                <Text style={[theme.type.body, { color: homeGlassColors.textMuted }]}>{t('errGeneric')}</Text>
              ) : (
                <ActivityIndicator color={homeGlassColors.tick} />
              )}
            </View>
          ) : (
            <>
              <Text style={[theme.type.h2, { color: homeGlassColors.text }]}>{t('referralHeadline')}</Text>
              <Text style={[theme.type.body, { color: homeGlassColors.textMuted, marginTop: 6 }]}>
                {t('referralIntro', { joinDevice: money(data.joinDevice), joinAccessory: money(data.joinAccessory) })}
              </Text>
              <Text style={[theme.type.body, { color: homeGlassColors.textMuted, marginTop: 6 }]}>
                {t('referralIntro2', { orderDevice: money(data.orderDevice), orderAccessory: money(data.orderAccessory), gift: data.giftLabel })}
              </Text>

              {data.vouchers
                .filter((v) => v.state === 'choice')
                .map((voucher) => (
                  <ChoiceCard key={voucher.id} voucher={voucher} data={data} userId={userId} />
                ))}

              <View style={[styles.card, card]}>
                <Text style={[theme.type.caption, { color: homeGlassColors.textMuted }]}>{t('referralYourLink')}</Text>
                <Text selectable numberOfLines={1} style={[theme.type.bodyStrong, styles.link, { color: homeGlassColors.text }]}>
                  {data.link.replace(/^https:\/\//, '')}
                </Text>
                <Text style={[theme.type.caption, { color: homeGlassColors.textFaint }]}>{t('referralYourCode', { code: data.code })}</Text>
                <View style={[styles.row, { marginTop: 12 }]}>
                  <Button
                    variant="ghost"
                    tone="glass"
                    style={styles.flex}
                    icon={<Icon name={copied ? 'check' : 'copy'} size={17} color={homeGlassColors.text} />}
                    onPress={() => void copy()}
                  >
                    {copied ? t('referralCopied') : t('referralCopy')}
                  </Button>
                  <Button tone="glass" style={styles.flex} icon={<Icon name="send" size={17} color={homeGlassColors.text} />} onPress={() => void share()}>
                    {t('referralShare')}
                  </Button>
                </View>
              </View>

              <View style={[styles.card, card, styles.stats]}>
                <Stat value={data.invited} label={t('referralStatInvited')} />
                <Stat value={data.purchased} label={t('referralStatPurchased')} />
              </View>

              {data.vouchers.some((v) => v.state !== 'choice') ? (
                <View style={[styles.card, card]}>
                  <Text style={[theme.type.bodyStrong, { color: homeGlassColors.text }]}>{t('referralVouchersTitle')}</Text>
                  {data.vouchers
                    .filter((v) => v.state !== 'choice')
                    .map((voucher) => (
                      <VoucherRow key={voucher.id} voucher={voucher} />
                    ))}
                  <Text style={[theme.type.caption, { color: homeGlassColors.textFaint, marginTop: 10 }]}>{t('referralVoucherHint')}</Text>
                </View>
              ) : null}

              {data.usedCode ? (
                <View style={[styles.card, card]}>
                  <Text style={[theme.type.body, { color: homeGlassColors.text }]}>
                    {claimDone ? t('referralEnterDone') : t('referralUsedCode', { code: data.usedCode })}
                  </Text>
                </View>
              ) : data.canRedeem ? (
                <View style={[styles.card, card]}>
                  <Text style={[theme.type.bodyStrong, { color: homeGlassColors.text }]}>{t('referralEnterTitle')}</Text>
                  <Text style={[theme.type.caption, { color: homeGlassColors.textMuted, marginTop: 4 }]}>{t('referralEnterBody')}</Text>
                  <View
                    style={[
                      styles.inputRow,
                      { borderColor: claimError ? homeGlassColors.dotMissed : homeGlassColors.hairline, borderRadius: theme.radius.md, backgroundColor: homeGlassColors.surfaceRaised },
                    ]}
                  >
                    <TextInput
                      value={friendCode}
                      onChangeText={(value) => {
                        setFriendCode(value.toUpperCase());
                        if (claimError) setClaimError(null);
                      }}
                      placeholder={t('referralEnterPlaceholder')}
                      placeholderTextColor={homeGlassColors.textFaint}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      maxLength={10}
                      returnKeyType="done"
                      onSubmitEditing={() => void submitCode()}
                      style={[styles.input, { color: homeGlassColors.text }]}
                    />
                  </View>
                  {claimError ? <Text style={[theme.type.caption, { color: homeGlassColors.dotMissed, marginTop: 6 }]}>{t(claimError)}</Text> : null}
                  <Button tone="glass" style={styles.fullButton} disabled={!friendCode.trim()} loading={claim.isPending} onPress={() => void submitCode()}>
                    {t('referralEnterButton')}
                  </Button>
                </View>
              ) : null}

              <RulesCard
                text={t('referralRules', {
                  joinDevice: money(data.joinDevice),
                  joinAccessory: money(data.joinAccessory),
                  gift: data.giftLabel,
                })}
              />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

/** A friend bought: voucher x2 or the physical gift. The gift needs an
 * address, so choosing it opens a small form in place. */
function ChoiceCard({ voucher, data, userId }: { voucher: ReferralVoucher; data: MyReferral; userId: string | undefined }) {
  const theme = useTheme();
  const { t } = useI18n();
  const choose = useChooseReferralReward(userId);
  const profile = useProfile(userId);
  const [giftForm, setGiftForm] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState(false);

  function openGift() {
    setName(profile.data?.fullName ?? '');
    setPhone(profile.data?.phone ?? '');
    setGiftForm(true);
  }

  function submit(choice: 'voucher' | 'gift') {
    setError(false);
    choose.mutate(
      choice === 'gift' ? { voucherId: voucher.id, choice, name: name.trim(), phone: phone.trim(), address: address.trim() } : { voucherId: voucher.id, choice },
      { onError: () => setError(true) },
    );
  }

  const field = [styles.inputRow, styles.input, { color: homeGlassColors.text, borderColor: homeGlassColors.hairline, borderRadius: theme.radius.md, backgroundColor: homeGlassColors.surfaceRaised }];

  return (
    <View style={[styles.card, { borderRadius: theme.radius.lg, borderColor: homeGlassColors.tick, backgroundColor: homeGlassColors.surface }]}>
      <View style={styles.row}>
        <Icon name="sparkles" size={18} color={homeGlassColors.tick} />
        <Text style={[theme.type.bodyStrong, styles.flex, { color: homeGlassColors.text }]}>{t('referralChoiceTitle')}</Text>
      </View>
      {giftForm ? (
        <>
          <Text style={[theme.type.caption, { color: homeGlassColors.textMuted, marginTop: 10 }]}>{t('referralGiftFormTitle')}</Text>
          <TextInput value={name} onChangeText={setName} placeholder={t('storeFullName')} placeholderTextColor={homeGlassColors.textFaint} style={field} />
          <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder={t('storePhone')} placeholderTextColor={homeGlassColors.textFaint} style={field} />
          <TextInput value={address} onChangeText={setAddress} multiline placeholder={t('storeAddress')} placeholderTextColor={homeGlassColors.textFaint} style={field} />
          {error ? <Text style={[theme.type.caption, { color: homeGlassColors.dotMissed, marginTop: 6 }]}>{t('storeRequiredFields')}</Text> : null}
          <View style={[styles.row, { marginTop: 12 }]}>
            <Button variant="ghost" tone="glass" style={styles.flex} onPress={() => setGiftForm(false)}>
              {t('cancel')}
            </Button>
            <Button tone="glass" style={styles.flex} loading={choose.isPending} disabled={!name.trim() || !phone.trim() || address.trim().length < 8} onPress={() => submit('gift')}>
              {t('referralGiftSubmit')}
            </Button>
          </View>
        </>
      ) : (
        <View style={{ gap: 10, marginTop: 12 }}>
          <Button tone="glass" loading={choose.isPending && choose.variables?.choice === 'voucher'} onPress={() => submit('voucher')}>
            {t('referralChoiceVoucher', { device: money(voucher.amountDevice), accessory: money(voucher.amountAccessory) })}
          </Button>
          <Button variant="ghost" tone="glass" onPress={openGift}>
            {t('referralChoiceGift', { gift: data.giftLabel })}
          </Button>
          {error ? <Text style={[theme.type.caption, { color: homeGlassColors.dotMissed }]}>{t('errGeneric')}</Text> : null}
        </View>
      )}
    </View>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.stat}>
      <Text style={[theme.type.h2, { color: homeGlassColors.text }]}>{value}</Text>
      <Text style={[theme.type.caption, styles.center, { color: homeGlassColors.textMuted }]}>{label}</Text>
    </View>
  );
}

function VoucherRow({ voucher }: { voucher: ReferralVoucher }) {
  const theme = useTheme();
  const { t } = useI18n();
  const label =
    voucher.state === 'available'
      ? t('referralVoucherAvailable', { date: shortDate(voucher.expiresAt) })
      : voucher.state === 'waiting'
        ? t('referralVoucherWaiting', { date: shortDate(voucher.availableFrom) })
        : voucher.state === 'used'
          ? t('referralVoucherUsed')
          : voucher.state === 'gift'
            ? t('referralVoucherGift')
            : voucher.state === 'expired'
              ? t('referralVoucherExpired')
              : t('referralVoucherVoid');
  const active = voucher.state === 'available' || voucher.state === 'waiting' || voucher.state === 'gift';
  return (
    <View style={[styles.voucher, { borderTopColor: homeGlassColors.hairline, opacity: active ? 1 : 0.55 }]}>
      <Icon name={voucher.state === 'gift' ? 'box' : 'star'} size={16} color={voucher.state === 'available' ? homeGlassColors.dotDone : homeGlassColors.textFaint} />
      <View style={styles.flex}>
        {voucher.state === 'gift' ? null : (
          <Text style={[theme.type.bodyStrong, { color: homeGlassColors.text }]}>
            {t('referralVoucherAmounts', { device: money(voucher.amountDevice), accessory: money(voucher.amountAccessory) })}
          </Text>
        )}
        <Text style={[theme.type.caption, { color: homeGlassColors.textMuted }]}>{label}</Text>
      </View>
    </View>
  );
}

function RulesCard({ text }: { text: string }) {
  const theme = useTheme();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.card, { borderRadius: theme.radius.lg, borderColor: homeGlassColors.hairline }]}>
      <Pressable style={styles.row} onPress={() => setOpen((value) => !value)} accessibilityRole="button">
        <Text style={[theme.type.bodyStrong, styles.flex, { color: homeGlassColors.text }]}>{t('referralRulesTitle')}</Text>
        <Icon name={open ? 'minus' : 'plus'} size={16} color={homeGlassColors.textMuted} />
      </Pressable>
      {open ? <Text style={[theme.type.caption, { color: homeGlassColors.textMuted, marginTop: 10, lineHeight: 20 }]}>{text}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { padding: 20, paddingBottom: 48 },
  loading: { paddingVertical: 80, alignItems: 'center' },
  card: { borderWidth: 1, padding: 16, marginTop: 14 },
  link: { marginTop: 6, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch' },
  stats: { flexDirection: 'row', justifyContent: 'space-around' },
  stat: { alignItems: 'center', flex: 1 },
  center: { textAlign: 'center' },
  voucher: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 10, marginTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  inputRow: { borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, marginTop: 10 },
  input: { fontSize: 16 },
  fullButton: { width: '100%', marginTop: 12 },
});
