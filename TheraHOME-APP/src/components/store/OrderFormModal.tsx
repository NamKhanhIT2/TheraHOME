import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { darkColors, homeGlassColors, storeColors, useTheme } from '@/theme';
import { Icon } from '@/components/icons/Icon';
import { ScalePressable } from '@/components/motion/ScalePressable';
import { useI18n } from '@/lib/i18n';
import { formatStorePrice, itemPrice } from '@/lib/storePricing';
import { usePlaceStoreOrder, useStoreMember, VoucherRejectedError, type StoreItemRow } from '@/hooks/useStore';
import { checkVoucherCode, myVouchersKey, useMyVouchers } from '@/hooks/useVouchers';
import { normaliseVoucherCode, voucherAppliesTo, voucherDiscount, type GiftVoucher, type VoucherRejection } from '@/lib/vouchers';
import type { TranslationKey } from '@/lib/i18n';
import type { StoreMarket } from '@/hooks/useMarket';
import { modalSheet } from '@/lib/tablet';
import { useSession } from '@/hooks/useSession';
import { useQueryClient } from '@tanstack/react-query';
import { nextOrderVoucher, referralKey, useMyReferral } from '@/hooks/useReferral';
import { useStoreCategories } from '@/hooks/useStore';

const VOUCHER_REASON: Record<VoucherRejection, TranslationKey> = {
  not_found: 'storeVoucherNotFound',
  not_eligible: 'storeVoucherNotEligible',
  used: 'storeVoucherUsed',
  expired: 'storeVoucherExpired',
  not_started: 'storeVoucherNotStarted',
  wrong_market: 'storeVoucherWrongMarket',
  wrong_item: 'storeVoucherWrongItemGeneric',
  failed: 'storeVoucherCheckFailed',
};

/** The last day a voucher works: its end is exclusive, so 31/12 23:59:59
 * for one that ends at 01/01 00:00. */
function voucherLastDay(expiresAt: string): string {
  const day = new Date(new Date(expiresAt).getTime() - 1000);
  return `${day.getDate()}/${day.getMonth() + 1}/${day.getFullYear()}`;
}

interface OrderFormModalProps {
  product: StoreItemRow | null;
  market: StoreMarket;
  initialName?: string | null;
  initialPhone?: string | null;
  /** A gift voucher the form opens with already applied — the one the
   * customer chose "Đặt ngay"/"Dùng ngay" on in the Store's voucher card —
   * if it works on this product. The server checks it again when the order
   * is placed. */
  initialVoucher?: GiftVoucher | null;
  onClose: () => void;
  onOrderPlaced?: (productId: string) => void;
}

function FieldLabel({ children, trailing }: { children: React.ReactNode; trailing?: React.ReactNode }) {
  return (
    <View style={styles.fieldLabelRow}>
      <Text style={styles.fieldLabel}>{children}</Text>
      {trailing}
    </View>
  );
}

export function OrderFormModal({ product, market, initialName, initialPhone, initialVoucher, onClose, onOrderPlaced }: OrderFormModalProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const placeOrder = usePlaceStoreOrder();
  // What the sheet SHOWS: the product, and after it goes null, the last one
  // it was — for the fade-out. Reading `product` there made a closing sheet
  // flash "Ưu đãi 0% đã được áp dụng" and an empty name for the length of
  // the fade (seen on the iPhone, 2026-12-08). `product` itself still decides
  // whether the sheet is open and what an order is placed for.
  const lastShown = useRef<StoreItemRow | null>(null);
  if (product) lastShown.current = product;
  const shown = product ?? lastShown.current;
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  // A gift voucher (202612102330): typed, or one tap on the customer's own.
  const [voucherInput, setVoucherInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState<GiftVoucher | null>(null);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [checkingVoucher, setCheckingVoucher] = useState(false);
  // A referral voucher (src/hooks/useReferral.ts) comes off this order
  // automatically: its combo/device price for the main category, its
  // pillow/patch price for anything else. Read only while the form is open;
  // the server applies the same rule when the order is placed.
  const { session } = useSession();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  const referral = useMyReferral(product && market === 'VN' ? userId : undefined);
  const categories = useStoreCategories();
  // By the catalog item it is sold as: a Quà Tết product lives in a category
  // of its own, but the server's voucher rule reads the catalog item.
  const isDevice = !!product && (categories.data ?? []).some((c) => c.isPrimary && c.items.some((i) => i.id === product.baseItemId));
  const voucherAmount = market === 'VN' ? nextOrderVoucher(referral.data, isDevice) : 0;
  const myVouchers = useMyVouchers(product ? userId : undefined, market);
  // Only the vouchers this product can take: one made for the patches is
  // not offered on the device (202612110100).
  const usableVouchers = useMemo(
    () => (product ? (myVouchers.data ?? []).filter((voucher) => voucherAppliesTo(voucher, product.baseItemId)) : []),
    [myVouchers.data, product],
  );

  useEffect(() => {
    if (!product) return;
    setName(initialName?.trim() ?? '');
    setPhone(initialPhone?.trim() ?? '');
    setAddress('');
    setNote('');
    setQuantity(1);
    setValidationError(null);
    setReference(null);
    setVoucherInput('');
    setAppliedVoucher(
      initialVoucher && initialVoucher.market === market && voucherAppliesTo(initialVoucher, product.baseItemId) ? initialVoucher : null,
    );
    setVoucherError(null);
    placeOrder.reset();
    // `reset` is stable in TanStack Query. Depending on the whole mutation
    // object would re-run this effect on every mutation state transition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialName, initialPhone, product?.id]);

  // Unknown shows the higher price: the server can then only charge that or
  // less. By the time this form opens the Store has waited for the answer.
  const member = useStoreMember() === true;
  const price = useMemo(
    () => shown ? itemPrice(shown, market, member) : null,
    [market, member, shown],
  );
  const discountedText = price ? formatStorePrice(price.discounted, market) : shown?.priceText ?? '';
  const subtotal = price ? price.discounted * quantity : 0;
  // One offer per order: a gift voucher replaces the referral discount,
  // which stays for the next order — place-app-order does the same.
  const giftDiscount = appliedVoucher ? voucherDiscount(appliedVoucher, subtotal, market) : 0;
  const referralAmount = appliedVoucher ? 0 : voucherAmount;
  const totalText = price
    ? formatStorePrice(Math.max(0, subtotal - (appliedVoucher ? giftDiscount : referralAmount)), market)
    : shown?.priceText ?? '';

  const voucherValue = (voucher: GiftVoucher) => {
    if (voucher.discountType === 'amount') return `−${formatStorePrice(voucher.discountValue, market)}`;
    return voucher.maxDiscount != null
      ? `−${t('storeVoucherPercentCap', { percent: voucher.discountValue, amount: formatStorePrice(voucher.maxDiscount, market) })}`
      : `−${voucher.discountValue}%`;
  };

  /** The words for a refusal: a voucher for other products names them. */
  const rejectionText = (reason: VoucherRejection, itemNames: string[]) =>
    reason === 'wrong_item' && itemNames.length > 0
      ? t('storeVoucherWrongItem', { items: itemNames.join(', ') })
      : t(VOUCHER_REASON[reason]);

  const applyVoucher = async (rawCode: string) => {
    const code = normaliseVoucherCode(rawCode);
    if (!code || checkingVoucher || !product) return;
    setCheckingVoucher(true);
    setVoucherError(null);
    const result = await checkVoucherCode(code, market, product.baseItemId);
    setCheckingVoucher(false);
    if (result.ok) {
      setAppliedVoucher(result.voucher);
      setVoucherInput('');
    } else {
      setVoucherError(rejectionText(result.reason, result.itemNames));
    }
  };

  const submit = async () => {
    if (!product || placeOrder.isPending) return;
    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    const cleanAddress = address.trim();
    if (cleanName.length < 2 || cleanAddress.length < 8) {
      setValidationError(t('storeRequiredFields'));
      return;
    }
    const phoneDigits = cleanPhone.replace(/\D/g, '');
    if (phoneDigits.length < 7 || phoneDigits.length > 15) {
      setValidationError(t('storeInvalidPhone'));
      return;
    }
    setValidationError(null);
    try {
      const result = await placeOrder.mutateAsync({
        storeItemId: product.baseItemId,
        campaignId: product.campaignId ?? undefined,
        customerName: cleanName,
        phone: cleanPhone,
        address: cleanAddress,
        quantity,
        note: note.trim() || undefined,
        voucherCode: appliedVoucher?.code,
      });
      setReference(result.reference);
      onOrderPlaced?.(product.id);
      // A friend discount or voucher may just have been spent.
      void queryClient.invalidateQueries({ queryKey: referralKey(userId) });
      void queryClient.invalidateQueries({ queryKey: myVouchersKey(userId) });
    } catch (error) {
      // Refused before anything was written: the voucher expired, was used
      // on another order or was switched off. Say why; the customer can
      // order again without it.
      if (error instanceof VoucherRejectedError) {
        setVoucherError(rejectionText(error.reason, appliedVoucher?.itemNames ?? []));
        setAppliedVoucher(null);
        void queryClient.invalidateQueries({ queryKey: myVouchersKey(userId) });
        return;
      }
      setValidationError(t('storeOrderFailed'));
      // The likeliest reason a Quà Tết order is refused is that the campaign
      // has just ended: fetch the store again so the product disappears.
      if (product.campaignId) void queryClient.invalidateQueries({ queryKey: ['store_catalog'] });
    }
  };

  return (
    <Modal visible={!!product} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root}>
        {/* The scrim is a sibling BEHIND the sheet, not its parent. As a
         * parent Pressable it kept the touch responder on drag, so the form's
         * ScrollView never scrolled and "Đặt hàng" stayed off screen. */}
        <Pressable
          accessibilityLabel={t('close')}
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.overlayScrim }]}
        />
        <KeyboardAvoidingView
          pointerEvents="box-none"
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboard}
        >
          <View
            accessibilityViewIsModal
            style={[
              styles.sheet,
              {
                paddingBottom: Math.max(insets.bottom, 18),
                backgroundColor: homeGlassColors.surfaceNav,
                borderColor: homeGlassColors.hairlineNav,
              },
            ]}
          >
            {reference ? (
              <View style={styles.successWrap}>
                <View style={[styles.successIcon, { backgroundColor: theme.colors.successTint }]}>
                  <Icon name="check" size={34} color={theme.colors.success} strokeWidth={2.4} />
                </View>
                <Text style={[styles.successTitle, { color: homeGlassColors.text }]}>{t('storeOrderSuccessTitle')}</Text>
                <Text style={[styles.successBody, { color: homeGlassColors.textMuted }]}>{t('storeOrderSuccessBody')}</Text>
                <View style={[styles.referencePill, { backgroundColor: homeGlassColors.surfaceNavActive }]}>
                  <Text style={[styles.referenceText, { color: homeGlassColors.accent }]}>
                    {t('storeOrderReference', { code: reference })}
                  </Text>
                </View>
                <ScalePressable onPress={onClose} style={[styles.primaryButton, { backgroundColor: homeGlassColors.tick }]}>
                  <Text style={styles.primaryButtonText}>{t('storeContinueShopping')}</Text>
                </ScalePressable>
              </View>
            ) : (
              <>
                <View style={styles.sheetHandle} />
                <View style={styles.sheetHeader}>
                  <View style={styles.sheetHeaderCopy}>
                    <Text style={[styles.sheetTitle, { color: homeGlassColors.text }]}>{t('storeOrderTitle')}</Text>
                    <Text style={[styles.sheetSubtitle, { color: homeGlassColors.textMuted }]}>
                      {price?.campaignLabel
                        ? t('storeOrderSubtitleSale', { label: price.campaignLabel })
                        : price?.tier === 'guest'
                          ? t('storeOrderSubtitleGuest')
                          : t('storeOrderSubtitle', { percent: price?.percent ?? shown?.discountPercent ?? 0 })}
                    </Text>
                  </View>
                  <ScalePressable accessibilityLabel={t('close')} onPress={onClose} style={styles.closeButton}>
                    <Icon name="x" size={20} color={homeGlassColors.textSoft} />
                  </ScalePressable>
                </View>

                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  style={styles.formScroll}
                  contentContainerStyle={styles.formContent}
                >
                  <View style={[styles.productSummary, { backgroundColor: homeGlassColors.surfaceNavActive }]}>
                    <View style={styles.summaryIcon}>
                      <Icon name="shopping-bag" size={21} color={homeGlassColors.accent} />
                    </View>
                    <View style={styles.summaryCopy}>
                      <Text numberOfLines={2} style={[styles.summaryName, { color: homeGlassColors.text }]}>{shown?.name}</Text>
                      <View style={styles.summaryPriceRow}>
                        <Text style={[styles.summaryOldPrice, { color: homeGlassColors.textFaint }]}>{shown?.priceText}</Text>
                        <Text style={[styles.summaryNewPrice, { color: homeGlassColors.accent }]}>{discountedText}</Text>
                      </View>
                    </View>
                    {/* The campaign's tag on a Quà Tết product, the member
                        percentage on a catalog item — one or the other. */}
                    {price?.campaignLabel ? (
                      <View style={[styles.discountPill, styles.campaignPill, { backgroundColor: storeColors.campaignRed }]}>
                        <Icon name="gift" size={12} color={storeColors.actionText} strokeWidth={2.4} />
                        <Text style={[styles.discountPillText, { color: storeColors.actionText }]} numberOfLines={1}>
                          {price.campaignLabel}
                        </Text>
                      </View>
                    ) : (
                      <View style={[styles.discountPill, { backgroundColor: theme.colors.successTint }]}>
                        <Text style={[styles.discountPillText, { color: theme.colors.success }]}>-{price?.percent ?? shown?.discountPercent}%</Text>
                      </View>
                    )}
                  </View>

                  {/* Said up front, not only in the totals at the bottom: a
                      customer with a referral voucher should know before
                      filling anything in that this order costs less. */}
                  {referralAmount > 0 && price ? (
                    <View style={[styles.voucherBanner, { backgroundColor: theme.colors.successTint, borderColor: theme.colors.success }]}>
                      <Icon name="star" size={18} color={theme.colors.success} />
                      <Text style={[styles.voucherBannerText, { color: theme.colors.success }]}>
                        {t('storeVoucherBanner', { amount: formatStorePrice(Math.min(referralAmount, price.discounted * quantity), market) })}
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.fieldGroup}>
                    <FieldLabel>{t('storeFullName')}</FieldLabel>
                    <TextInput
                      value={name}
                      onChangeText={setName}
                      autoCapitalize="words"
                      autoComplete="name"
                      textContentType="name"
                      returnKeyType="next"
                      placeholder={t('storeFullName')}
                      placeholderTextColor={homeGlassColors.textFaint}
                      style={styles.input}
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <FieldLabel>{t('storePhone')}</FieldLabel>
                    <TextInput
                      value={phone}
                      onChangeText={setPhone}
                      keyboardType="phone-pad"
                      autoComplete="tel"
                      textContentType="telephoneNumber"
                      placeholder={t('storePhone')}
                      placeholderTextColor={homeGlassColors.textFaint}
                      style={styles.input}
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <FieldLabel>{t('storeAddress')}</FieldLabel>
                    <TextInput
                      value={address}
                      onChangeText={setAddress}
                      autoCapitalize="sentences"
                      autoComplete="street-address"
                      textContentType="fullStreetAddress"
                      multiline
                      maxLength={500}
                      placeholder={t('storeAddress')}
                      placeholderTextColor={homeGlassColors.textFaint}
                      style={[styles.input, styles.multilineInput]}
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <FieldLabel trailing={<Text style={[styles.optional, { color: homeGlassColors.textFaint }]}>{t('storeNoteOptional')}</Text>}>
                      {t('storeNote')}
                    </FieldLabel>
                    <TextInput
                      value={note}
                      onChangeText={setNote}
                      multiline
                      maxLength={500}
                      placeholder={t('storeNote')}
                      placeholderTextColor={homeGlassColors.textFaint}
                      style={[styles.input, styles.multilineInput]}
                    />
                  </View>

                  <View style={styles.quantityRow}>
                    <Text style={styles.fieldLabel}>{t('storeQuantity')}</Text>
                    <View style={[styles.stepper, { backgroundColor: homeGlassColors.surfaceNavActive }]}>
                      <ScalePressable
                        accessibilityLabel={t('quantityDown')}
                        disabled={quantity <= 1}
                        onPress={() => setQuantity((value) => Math.max(1, value - 1))}
                        style={[styles.stepperButton, quantity <= 1 && styles.disabled]}
                      >
                        <Icon name="minus" size={18} color={homeGlassColors.textSoft} />
                      </ScalePressable>
                      <Text style={[styles.quantityText, { color: homeGlassColors.text }]}>{quantity}</Text>
                      <ScalePressable
                        accessibilityLabel={t('quantityUp')}
                        disabled={quantity >= 10}
                        onPress={() => setQuantity((value) => Math.min(10, value + 1))}
                        style={[styles.stepperButton, quantity >= 10 && styles.disabled]}
                      >
                        <Icon name="plus" size={18} color={homeGlassColors.textSoft} />
                      </ScalePressable>
                    </View>
                  </View>

                  {/* Gift voucher (202612102330): typed, or one tap on the
                      customer's own. Checked on "Áp dụng"; the server checks
                      it again and spends it when the order is placed. */}
                  {price ? (
                    <View style={styles.fieldGroup}>
                      <FieldLabel>{t('storeVoucherCode')}</FieldLabel>
                      {appliedVoucher ? (
                        <View style={[styles.voucherApplied, { backgroundColor: darkColors.successTint, borderColor: theme.colors.success }]}>
                          <Icon name="gift" size={18} color={theme.colors.success} />
                          <Text style={[styles.voucherAppliedText, { color: theme.colors.success }]}>
                            {appliedVoucher.code} · −{formatStorePrice(giftDiscount, market)}
                          </Text>
                          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setAppliedVoucher(null)}>
                            <Text style={[styles.voucherRemove, { color: theme.colors.success }]}>{t('storeVoucherRemove')}</Text>
                          </Pressable>
                        </View>
                      ) : (
                        <View style={styles.voucherRow}>
                          <TextInput
                            value={voucherInput}
                            onChangeText={(value) => {
                              setVoucherInput(value);
                              setVoucherError(null);
                            }}
                            autoCapitalize="characters"
                            autoCorrect={false}
                            returnKeyType="done"
                            onSubmitEditing={() => void applyVoucher(voucherInput)}
                            placeholder={t('storeVoucherPlaceholder')}
                            placeholderTextColor={homeGlassColors.textFaint}
                            style={[styles.input, styles.voucherInput]}
                          />
                          <ScalePressable
                            disabled={!voucherInput.trim() || checkingVoucher}
                            onPress={() => void applyVoucher(voucherInput)}
                            style={[
                              styles.voucherApply,
                              { backgroundColor: homeGlassColors.surfaceNavActive, borderColor: homeGlassColors.hairlineNav },
                              (!voucherInput.trim() || checkingVoucher) && styles.disabled,
                            ]}
                          >
                            <Text style={[styles.voucherApplyText, { color: homeGlassColors.text }]}>{checkingVoucher ? '…' : t('storeVoucherApply')}</Text>
                          </ScalePressable>
                        </View>
                      )}
                      {voucherError ? <Text style={[styles.voucherHint, { color: theme.colors.error }]}>{voucherError}</Text> : null}
                      {appliedVoucher && voucherAmount > 0 ? (
                        <Text style={[styles.voucherHint, { color: homeGlassColors.textMuted }]}>{t('storeVoucherOneOnly')}</Text>
                      ) : null}
                      {!appliedVoucher && usableVouchers.length > 0 ? (
                        <View style={styles.voucherChips}>
                          <Text style={[styles.voucherHint, { color: homeGlassColors.textMuted }]}>{t('storeVoucherYours')}</Text>
                          {usableVouchers.map((voucher) => (
                            <ScalePressable
                              key={voucher.code}
                              disabled={checkingVoucher}
                              onPress={() => void applyVoucher(voucher.code)}
                              style={[styles.voucherChip, { borderColor: homeGlassColors.hairlineNav, backgroundColor: homeGlassColors.surfaceNavActive }]}
                            >
                              <Icon name="gift" size={16} color={homeGlassColors.accent} />
                              <Text style={[styles.voucherChipText, { color: homeGlassColors.text }]}>
                                {voucher.code} · {voucherValue(voucher)}
                              </Text>
                              <Text style={[styles.voucherChipMeta, { color: homeGlassColors.textMuted }]}>
                                {t('storeVoucherUntil', { date: voucherLastDay(voucher.expiresAt) })}
                              </Text>
                            </ScalePressable>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  <View style={[styles.totals, { borderTopColor: homeGlassColors.hairline }]}>
                    <Text style={[styles.totalsTitle, { color: homeGlassColors.text }]}>{t('storeOrderSummary')}</Text>
                    <View style={styles.totalRow}>
                      <Text style={[styles.totalLabel, { color: homeGlassColors.textMuted }]}>{t('storeListPrice')}</Text>
                      <Text style={[styles.totalValue, { color: homeGlassColors.textSoft }]}>{shown?.priceText}</Text>
                    </View>
                    {/* A Quà Tết product has a price of its own, said as a
                        price; a catalog item has the member percentage. */}
                    {price?.campaignLabel ? (
                      <View style={styles.totalRow}>
                        <Text style={[styles.totalLabel, { color: theme.colors.success }]}>{price.campaignLabel}</Text>
                        <Text style={[styles.totalValue, { color: theme.colors.success }]}>{discountedText}</Text>
                      </View>
                    ) : (
                      <View style={styles.totalRow}>
                        <Text style={[styles.totalLabel, { color: theme.colors.success }]}>{t('storeAppDiscount')}</Text>
                        <Text style={[styles.totalValue, { color: theme.colors.success }]}>-{price?.percent ?? shown?.discountPercent}%</Text>
                      </View>
                    )}
                    {referralAmount > 0 && price ? (
                      <View style={styles.totalRow}>
                        <Text style={[styles.totalLabel, { color: theme.colors.success }]}>{t('storeReferralVoucher')}</Text>
                        <Text style={[styles.totalValue, { color: theme.colors.success }]}>
                          -{formatStorePrice(Math.min(referralAmount, price.discounted * quantity), market)}
                        </Text>
                      </View>
                    ) : null}
                    {appliedVoucher && giftDiscount > 0 ? (
                      <View style={styles.totalRow}>
                        <Text style={[styles.totalLabel, { color: theme.colors.success }]}>{t('storeVoucherLine', { code: appliedVoucher.code })}</Text>
                        <Text style={[styles.totalValue, { color: theme.colors.success }]}>-{formatStorePrice(giftDiscount, market)}</Text>
                      </View>
                    ) : null}
                    <View style={[styles.totalRow, styles.grandTotalRow]}>
                      <Text style={[styles.grandTotalLabel, { color: homeGlassColors.text }]}>{t('storeTotal')}</Text>
                      <Text style={[styles.grandTotalValue, { color: homeGlassColors.accent }]}>{totalText}</Text>
                    </View>
                  </View>

                  {validationError ? <Text style={[styles.errorText, { color: theme.colors.error }]}>{validationError}</Text> : null}

                  <ScalePressable
                    disabled={placeOrder.isPending}
                    onPress={() => void submit()}
                    style={[styles.primaryButton, { backgroundColor: homeGlassColors.tick }, placeOrder.isPending && styles.disabled]}
                  >
                    <Icon name="shopping-bag" size={19} color={homeGlassColors.text} />
                    <Text style={styles.primaryButtonText}>{placeOrder.isPending ? '…' : t('storePlaceOrder')}</Text>
                  </ScalePressable>
                  <View style={styles.secureNote}>
                    <Icon name="shield-check" size={15} color={homeGlassColors.textFaint} />
                    <Text style={[styles.secureText, { color: homeGlassColors.textFaint }]}>{t('storeSecureDetails')}</Text>
                  </View>
                </ScrollView>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  keyboard: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    ...modalSheet,
    maxHeight: '92%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: homeGlassColors.shadow,
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.42,
    shadowRadius: 24,
    elevation: 20,
  },
  voucherBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, marginTop: 14 },
  voucherBannerText: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  voucherRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  voucherInput: { flex: 1, letterSpacing: 0.5 },
  voucherApply: { minHeight: 48, borderRadius: 15, borderWidth: 1, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  voucherApplyText: { fontSize: 15, fontWeight: '700' },
  voucherApplied: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 15, paddingHorizontal: 14, paddingVertical: 13 },
  voucherAppliedText: { flex: 1, fontSize: 15, lineHeight: 21, fontWeight: '700' },
  voucherRemove: { fontSize: 14, fontWeight: '700' },
  voucherHint: { fontSize: 13, lineHeight: 18, marginTop: 7 },
  voucherChips: { gap: 8 },
  voucherChip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 11 },
  voucherChipText: { flex: 1, fontSize: 14, lineHeight: 19, fontWeight: '600' },
  voucherChipMeta: { fontSize: 12, lineHeight: 16 },
  sheetHandle: { width: 42, height: 4, borderRadius: 2, backgroundColor: homeGlassColors.hairlineNav, alignSelf: 'center', marginTop: 10 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 14 },
  sheetHeaderCopy: { flex: 1, paddingRight: 12 },
  sheetTitle: { fontSize: 23, lineHeight: 29, fontWeight: '700', letterSpacing: -0.35 },
  sheetSubtitle: { marginTop: 3, fontSize: 14, lineHeight: 20 },
  closeButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: homeGlassColors.surfaceNavActive },
  /** Without flexShrink the ScrollView keeps its full content height, the
   * sheet's maxHeight simply clips it, and "Đặt hàng" sits below the screen
   * with nothing to scroll (iPhone 17 Pro, 2026-11-01). */
  formScroll: { flexShrink: 1 },
  formContent: { paddingHorizontal: 20, paddingBottom: 8 },
  productSummary: { flexDirection: 'row', alignItems: 'center', borderRadius: 18, padding: 12, marginBottom: 18 },
  summaryIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: homeGlassColors.surfaceActionNeumorphic },
  summaryCopy: { flex: 1, paddingHorizontal: 11 },
  summaryName: { fontSize: 15, lineHeight: 20, fontWeight: '700' },
  summaryPriceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 },
  summaryOldPrice: { fontSize: 12, textDecorationLine: 'line-through' },
  summaryNewPrice: { fontSize: 15, fontWeight: '700' },
  discountPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 5 },
  campaignPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  discountPillText: { fontSize: 12, fontWeight: '800' },
  fieldGroup: { marginBottom: 14 },
  fieldLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 },
  fieldLabel: { color: homeGlassColors.textSoft, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  optional: { fontSize: 12, lineHeight: 17 },
  input: {
    minHeight: 48,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: homeGlassColors.hairlineNav,
    backgroundColor: homeGlassColors.surfaceNavActive,
    color: homeGlassColors.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    lineHeight: 21,
  },
  multilineInput: { minHeight: 74, textAlignVertical: 'top' },
  quantityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 1, marginBottom: 18 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, overflow: 'hidden' },
  stepperButton: { width: 42, height: 40, alignItems: 'center', justifyContent: 'center' },
  quantityText: { minWidth: 32, textAlign: 'center', fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  totals: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 17 },
  totalsTitle: { fontSize: 16, lineHeight: 22, fontWeight: '700', marginBottom: 10 },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 7 },
  totalLabel: { fontSize: 14, lineHeight: 20 },
  totalValue: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  grandTotalRow: { marginTop: 13 },
  grandTotalLabel: { fontSize: 16, lineHeight: 22, fontWeight: '700' },
  grandTotalValue: { fontSize: 22, lineHeight: 27, fontWeight: '800', fontVariant: ['tabular-nums'] },
  errorText: { fontSize: 13, lineHeight: 18, textAlign: 'center', marginTop: 13 },
  primaryButton: { minHeight: 52, borderRadius: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, marginTop: 18, paddingHorizontal: 18 },
  primaryButtonText: { color: homeGlassColors.text, fontSize: 16, lineHeight: 22, fontWeight: '700' },
  secureNote: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 11 },
  secureText: { flexShrink: 1, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  disabled: { opacity: 0.48 },
  successWrap: { paddingHorizontal: 28, paddingTop: 42, paddingBottom: 22, alignItems: 'center' },
  successIcon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  successTitle: { fontSize: 25, lineHeight: 31, fontWeight: '800', letterSpacing: -0.4, textAlign: 'center', marginTop: 19 },
  successBody: { fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 8 },
  referencePill: { borderRadius: 999, paddingHorizontal: 15, paddingVertical: 8, marginTop: 18 },
  referenceText: { fontSize: 13, lineHeight: 18, fontWeight: '700', letterSpacing: 0.3 },
});
