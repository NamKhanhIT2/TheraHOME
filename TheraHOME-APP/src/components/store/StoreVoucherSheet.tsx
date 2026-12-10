// What a gift-voucher notification opens (owner, 2026-12-10: landing on the
// Quà Tết popup from a voucher notification "chưa hợp lý"). The Store tab
// shows this card INSTEAD of its campaign popup on that entry: the voucher
// the customer was told about — how much it takes off, its code, until when —
// and "Dùng ngay", which closes the card and has the next order form open
// with the code already applied (app/(tabs)/store.tsx keeps it for the visit).
//
// A voucher that has since been used, expired or been switched off is not in
// my_vouchers() any more; the card then says so instead of offering it.
// Same dark material, scrim and motion as StoreCampaignPopup, so the two read
// as one family. Colours from storeColors only.
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Reanimated from 'react-native-reanimated';
import { storeColors } from '@/theme';
import { useI18n } from '@/lib/i18n';
import { fadeUpEntering } from '@/lib/motion';
import { formatStorePrice } from '@/lib/storePricing';
import type { GiftVoucher } from '@/lib/vouchers';
import type { StoreMarket } from '@/hooks/useMarket';
import { Icon } from '@/components/icons/Icon';
import { ScalePressable } from '@/components/motion/ScalePressable';
import { heroFont } from '@/components/home/glass';

/** The last day a voucher works: its end is exclusive. */
function lastDay(expiresAt: string): string {
  const day = new Date(new Date(expiresAt).getTime() - 1000);
  return `${day.getDate()}/${day.getMonth() + 1}/${day.getFullYear()}`;
}

export function StoreVoucherSheet({
  visible,
  voucher,
  market,
  onUse,
  onClose,
}: {
  visible: boolean;
  /** The voucher to show, or null when it can no longer be used. */
  voucher: GiftVoucher | null;
  market: StoreMarket;
  onUse: (voucher: GiftVoucher) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const window = useWindowDimensions();
  const cardWidth = Math.min(window.width - 40, 380);

  const value = voucher
    ? voucher.discountType === 'amount'
      ? `−${formatStorePrice(voucher.discountValue, market)}`
      : `−${voucher.discountValue}%`
    : '';
  const cap = voucher?.discountType === 'percent' && voucher.maxDiscount != null
    ? t('storeVoucherPercentCap', { percent: voucher.discountValue, amount: formatStorePrice(voucher.maxDiscount, market) })
    : null;

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('close')}
          style={[StyleSheet.absoluteFill, { backgroundColor: storeColors.campaignScrim }]}
          onPress={onClose}
        />
        <Reanimated.View
          entering={fadeUpEntering(60, 18, 300)}
          style={[styles.card, { width: cardWidth, backgroundColor: storeColors.panel }]}
        >
          <ScalePressable
            accessibilityRole="button"
            accessibilityLabel={t('close')}
            hitSlop={10}
            onPress={onClose}
            style={[styles.close, { backgroundColor: storeColors.panelTrack }]}
          >
            <Icon name="x" size={18} color={storeColors.panelText} strokeWidth={2.4} />
          </ScalePressable>

          <View style={[styles.badge, { backgroundColor: storeColors.panelTrack }]}>
            <Icon name="gift" size={28} color={voucher ? storeColors.campaignGold : storeColors.panelFaint} />
          </View>

          {voucher ? (
            <>
              <Text style={[styles.eyebrow, { color: storeColors.campaignGold }]}>{t('storeVoucherSheetEyebrow')}</Text>
              <Text style={[styles.value, heroFont('700'), { color: storeColors.panelText }]} numberOfLines={1} adjustsFontSizeToFit>
                {value}
              </Text>
              {cap ? <Text style={[styles.cap, { color: storeColors.panelMuted }]}>{cap}</Text> : null}

              {/* The code, as a ticket: dashed, so it reads as something to
                  keep rather than a button. */}
              <View style={[styles.code, { borderColor: storeColors.campaignGold }]}>
                <Text style={[styles.codeText, { color: storeColors.campaignGold }]} selectable>
                  {voucher.code}
                </Text>
              </View>

              <Text style={[styles.line, { color: storeColors.panelMuted }]}>
                {t('storeVoucherSheetScope')}
              </Text>
              <Text style={[styles.line, { color: storeColors.panelMuted }]}>
                {t('storeVoucherUntil', { date: lastDay(voucher.expiresAt) })}
              </Text>

              <ScalePressable
                accessibilityRole="button"
                onPress={() => onUse(voucher)}
                style={[styles.cta, { backgroundColor: storeColors.panelAction }]}
              >
                <Text style={[styles.ctaText, { color: storeColors.actionText }]} numberOfLines={1}>
                  {t('storeVoucherSheetUse')}
                </Text>
              </ScalePressable>
              <Text style={[styles.hint, { color: storeColors.panelFaint }]}>{t('storeVoucherSheetHint')}</Text>
            </>
          ) : (
            <>
              <Text style={[styles.goneTitle, heroFont('700'), { color: storeColors.panelText }]}>
                {t('storeVoucherSheetGoneTitle')}
              </Text>
              <Text style={[styles.line, { color: storeColors.panelMuted }]}>{t('storeVoucherSheetGoneBody')}</Text>
              <ScalePressable
                accessibilityRole="button"
                onPress={onClose}
                style={[styles.cta, { backgroundColor: storeColors.panelTrack }]}
              >
                <Text style={[styles.ctaText, { color: storeColors.panelText }]} numberOfLines={1}>
                  {t('storeVoucherSheetBrowse')}
                </Text>
              </ScalePressable>
            </>
          )}
        </Reanimated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { borderRadius: 28, paddingHorizontal: 22, paddingTop: 28, paddingBottom: 20, alignItems: 'center' },
  close: { position: 'absolute', right: 12, top: 12, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },

  badge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { fontSize: 12, fontWeight: '700', letterSpacing: 1.2, marginTop: 16 },
  value: { fontSize: 40, lineHeight: 48, marginTop: 4, fontVariant: ['tabular-nums'] },
  cap: { fontSize: 13, lineHeight: 18 },

  code: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 14, paddingHorizontal: 18, paddingVertical: 9, marginTop: 14, marginBottom: 14 },
  codeText: { fontSize: 20, lineHeight: 25, fontWeight: '700', letterSpacing: 2 },

  line: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  goneTitle: { fontSize: 22, lineHeight: 28, textAlign: 'center', marginTop: 16, marginBottom: 6 },

  cta: { alignSelf: 'stretch', height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  ctaText: { fontSize: 17, fontWeight: '700' },
  hint: { fontSize: 12.5, lineHeight: 17, marginTop: 10, textAlign: 'center' },
});
