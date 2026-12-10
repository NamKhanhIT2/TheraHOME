// The popup that announces a store campaign — Quà Tết 2027 first (owner,
// 2026-12-08: "mỗi lần khách vào tab cửa hàng là hiện banner popup").
//
// Two screens open it, and each decides when: the Store tab on EVERY entry
// while a campaign is live and whenever its "Quà Tết" tag is tapped
// (app/(tabs)/store.tsx), the Roadmap tab ONCE per account, from roadmap Day 3
// (src/components/store/CampaignOfferOnce.tsx) — as the owner asked. One tap
// anywhere outside it, the X, or Android's back closes it.
//
// The tiles are a choice, not links: tapping one selects that gift, and the
// button under them — "Đặt hàng" — orders the one selected. This button is
// the ONLY way to order at the campaign's price: the products are the
// campaign's own ("Quà Tết · Máy TheraNECK+", `campaign.products`), which
// the store's pager does not list, so "Mua ngay" there stays the member
// price.
//
// Everything a customer reads comes from the campaign row (`store_campaigns`),
// so the words, the prices and the end date change without a build, and the
// popup stops by itself when the window closes. The photograph is bundled
// (assets/store/campaign-tet-2027.jpg) unless the row names another: this
// popup opens on every visit, and a bundled picture costs no download at all.
//
// The prices are worked out by `itemPrice` from the campaign's products —
// the same figure the order form then shows — so the popup cannot advertise
// a price the next screen contradicts. A tile the campaign does not actually
// price below the list price is left out.
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Reanimated from 'react-native-reanimated';
import { Image } from 'expo-image';
import { storeColors } from '@/theme';
import { useI18n } from '@/lib/i18n';
import { fadeUpEntering } from '@/lib/motion';
import { formatStorePrice, itemPrice } from '@/lib/storePricing';
import type { StoreMarket } from '@/hooks/useMarket';
import { campaignProductId, useStoreMember, type StoreCampaign, type StoreItemRow } from '@/hooks/useStore';
import { Icon } from '@/components/icons/Icon';
import { ScalePressable } from '@/components/motion/ScalePressable';
import { VerticalGradient } from '@/components/home/VerticalGradient';
import { heroFont } from '@/components/home/glass';

const BUNDLED_PHOTO = require('../../../assets/store/campaign-tet-2027.jpg');

export function StoreCampaignPopup({
  campaign,
  market,
  visible,
  focusItemId,
  onClose,
  onOrder,
}: {
  campaign: StoreCampaign;
  market: StoreMarket;
  visible: boolean;
  /** The catalog item (`store_items.id`) whose gift is selected when the
   * popup opens — the product whose "Quà Tết" tag was tapped. Null opens on
   * the gift the campaign leads with. */
  focusItemId?: string | null;
  onClose: () => void;
  /** The main button: order the selected gift. */
  onOrder: (product: StoreItemRow) => void;
}) {
  const { t } = useI18n();
  const member = useStoreMember() === true;
  const window = useWindowDimensions();
  const cardWidth = Math.min(window.width - 40, 380);
  // A third of the screen at most, so the card still fits whole on a
  // 667-point iPhone SE with the prices and the button under the picture.
  const photoHeight = Math.round(Math.min(cardWidth * 0.75, window.height * 0.32));
  // Two tiles share the card's width; at 20pt "1.190.000đ" needs about 110
  // points, which a 320-point phone does not leave a tile.
  const narrow = cardWidth < 340;

  const byId = new Map(campaign.products.map((item) => [item.id, item]));
  const tiles = campaign.items.flatMap((entry) => {
    const item = byId.get(campaignProductId(campaign.id, entry.itemId));
    const price = item ? itemPrice(item, market, member) : null;
    return item && price?.campaignLabel ? [{ entry, item, price }] : [];
  });
  // Selected until the customer picks another: the gift for the product
  // whose tag opened the popup, otherwise the one the campaign lists first.
  // Chosen again each time the popup opens.
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    if (visible) setPicked(focusItemId ? campaignProductId(campaign.id, focusItemId) : null);
  }, [visible, focusItemId, campaign.id]);
  if (tiles.length === 0) return null;
  const selected = tiles.find((tile) => tile.item.id === picked) ?? tiles[0];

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
          <View style={{ height: photoHeight }}>
            <Image
              source={campaign.imageUrl ? { uri: campaign.imageUrl } : BUNDLED_PHOTO}
              contentFit="cover"
              transition={120}
              style={StyleSheet.absoluteFill}
            />
            {/* The photo runs into the card rather than stopping at a line,
                so the headline can start on the picture. */}
            <VerticalGradient
              stops={[
                { offset: 0.5, color: storeColors.panel, opacity: 0 },
                { offset: 1, color: storeColors.panel, opacity: 1 },
              ]}
            />
            {campaign.eyebrow ? (
              <View style={[styles.eyebrow, { backgroundColor: storeColors.campaignChip }]}>
                <Text style={[styles.eyebrowText, { color: storeColors.campaignGold }]}>{campaign.eyebrow}</Text>
              </View>
            ) : null}
            <ScalePressable
              accessibilityRole="button"
              accessibilityLabel={t('close')}
              hitSlop={10}
              onPress={onClose}
              style={[styles.close, { backgroundColor: storeColors.campaignChip }]}
            >
              <Icon name="x" size={18} color={storeColors.panelText} strokeWidth={2.4} />
            </ScalePressable>
          </View>

          <View style={styles.body}>
            <Text style={[styles.title, heroFont('700'), { color: storeColors.panelText }]} numberOfLines={2}>
              {campaign.title}
            </Text>
            {campaign.body ? (
              <Text style={[styles.copy, { color: storeColors.panelMuted }]} numberOfLines={3}>
                {campaign.body}
              </Text>
            ) : null}

            <View style={styles.tiles}>
              {tiles.map(({ entry, item, price }) => {
                const isSelected = item.id === selected.item.id;
                return (
                  <ScalePressable
                    key={item.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`${entry.label || item.name}, ${formatStorePrice(price.discounted, market)}`}
                    onPress={() => setPicked(item.id)}
                    style={[
                      styles.tile,
                      { backgroundColor: storeColors.panelTrack, borderColor: isSelected ? storeColors.panelAction : storeColors.panelTrack },
                    ]}
                  >
                    {entry.tag ? (
                      <View style={[styles.tag, { backgroundColor: storeColors.campaignRed }]}>
                        <Text style={[styles.tagText, { color: storeColors.panelText }]} numberOfLines={1}>
                          {entry.tag}
                        </Text>
                      </View>
                    ) : null}
                    <Text style={[styles.tileLabel, { color: storeColors.panelMuted }]} numberOfLines={1}>
                      {entry.label || item.name}
                    </Text>
                    <Text
                      style={[styles.tilePrice, narrow ? styles.tilePriceNarrow : null, heroFont('700'), { color: storeColors.panelText }]}
                      numberOfLines={1}
                    >
                      {formatStorePrice(price.discounted, market)}
                    </Text>
                    {/* Struck through: the list price, as on every product
                        page — never the member price, which belongs to a
                        different product (owner, 2026-12-08). */}
                    {price.saving > 0 ? (
                      <Text style={[styles.tileStrike, { color: storeColors.panelFaint }]} numberOfLines={1}>
                        {formatStorePrice(price.original, market)}
                      </Text>
                    ) : null}
                  </ScalePressable>
                );
              })}
            </View>

            {campaign.note ? (
              <View style={styles.noteRow}>
                <Icon name="gift" size={14} color={storeColors.campaignGold} />
                <Text style={[styles.note, { color: storeColors.panelMuted }]} numberOfLines={2}>
                  {campaign.note}
                </Text>
              </View>
            ) : null}

            <ScalePressable
              accessibilityRole="button"
              onPress={() => onOrder(selected.item)}
              style={[styles.cta, { backgroundColor: storeColors.panelAction }]}
            >
              <Text style={[styles.ctaText, { color: storeColors.actionText }]} numberOfLines={1}>
                {campaign.cta}
              </Text>
            </ScalePressable>
          </View>
        </Reanimated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { borderRadius: 28, overflow: 'hidden' },
  eyebrow: { position: 'absolute', left: 14, top: 14, paddingHorizontal: 11, height: 26, borderRadius: 13, justifyContent: 'center' },
  eyebrowText: { fontSize: 11, fontWeight: '700', letterSpacing: 1.1 },
  close: { position: 'absolute', right: 12, top: 12, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },

  // Pulled up over the faded bottom of the photo.
  body: { paddingHorizontal: 20, paddingBottom: 20, marginTop: -26 },
  title: { fontSize: 26, lineHeight: 31 },
  copy: { fontSize: 15, lineHeight: 21, marginTop: 6 },

  // 12 on top for the ribbon, which hangs over the featured tile's edge.
  tiles: { flexDirection: 'row', gap: 10, marginTop: 18, paddingTop: 4 },
  // The border is always there, in the tile's own colour when it is not the
  // selected one, so choosing a tile does not shift its text by a pixel.
  tile: { flex: 1, borderRadius: 18, borderWidth: 1.5, paddingHorizontal: 12, paddingTop: 14, paddingBottom: 12 },
  tag: { position: 'absolute', top: -10, left: 10, paddingHorizontal: 8, height: 20, borderRadius: 10, justifyContent: 'center', maxWidth: '90%' },
  tagText: { fontSize: 11, fontWeight: '700' },
  tileLabel: { fontSize: 13, lineHeight: 17 },
  tilePrice: { fontSize: 20, lineHeight: 25, marginTop: 4, fontVariant: ['tabular-nums'] },
  tilePriceNarrow: { fontSize: 17, lineHeight: 22 },
  tileStrike: { fontSize: 12.5, lineHeight: 16, marginTop: 1, textDecorationLine: 'line-through' },

  noteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 14 },
  note: { fontSize: 13, lineHeight: 18, flexShrink: 1 },

  cta: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  ctaText: { fontSize: 17, fontWeight: '700' },
});
