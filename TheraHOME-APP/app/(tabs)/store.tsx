import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions, type FlatList, type StyleProp, type ViewStyle } from 'react-native';
import Reanimated, { runOnJS, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { noelColors, storeColors, useTheme } from '@/theme';
import { useSeason } from '@/lib/season';
import { useTabletLayout } from '@/lib/tablet';
import { HomeGlassNav, NAV_BODY_HEIGHT, navBottomOffset } from '@/components/home/HomeGlassNav';
import { HomeMascot } from '@/components/home/HomeMascot';
import { VerticalGradient } from '@/components/home/VerticalGradient';
import { heroFont } from '@/components/home/glass';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/icons/Icon';
import { ExpandableText } from '@/components/community/ExpandableText';
import { OrderFormModal } from '@/components/store/OrderFormModal';
import { StoreCartModal } from '@/components/store/StoreCartModal';
import { StoreCampaignPopup } from '@/components/store/StoreCampaignPopup';
import { StoreVoucherSheet } from '@/components/store/StoreVoucherSheet';
import { ScalePressable } from '@/components/motion/ScalePressable';
import { RemoteImage } from '@/components/ui/RemoteImage';
import { SkeletonPulse } from '@/components/ui/Skeleton';
import { useI18n } from '@/lib/i18n';
import { useTabFocusFade } from '@/hooks/useTabFocusFade';
import { useStoreCampaign, useStoreCategories, useStoreMember, type StoreItemRow } from '@/hooks/useStore';
import { useMarket } from '@/hooks/useMarket';
import { useSession } from '@/hooks/useSession';
import { useProfile } from '@/hooks/useProfile';
import { formatStorePrice, itemPrice } from '@/lib/storePricing';
import { useStoreCart } from '@/store/useStoreCart';
import { useMyVouchers } from '@/hooks/useVouchers';
import type { GiftVoucher } from '@/lib/vouchers';

const COMBO_IMAGE = require('../../assets/store/combo-theraneck.jpg');
const THERANECK_IMAGE = require('../../assets/store/theraneck-plus.png');
const PILLOW_IMAGE = require('../../assets/store/ergonomic-pillow.png');
const HEAT_PATCH_IMAGE = require('../../assets/store/vinh-gia-heat-patch.png');

/** How fast the copy gives way as the pager moves. At 2.6 it has gone by the
 * time the swipe is halfway, which is the moment the text underneath is
 * swapped — so the old words are never seen turning into the new ones. */
const COPY_FADE = 2.6;

function bundledImage(item: StoreItemRow): number | null {
  const name = item.name.toLocaleLowerCase('vi');
  if (item.id === 'item-1789442043284-vn' || name.includes('combo')) return COMBO_IMAGE;
  if (item.id === 'neck-plus') return THERANECK_IMAGE;
  if (item.id === 'item-1789440963558-vn') return PILLOW_IMAGE;
  if (item.id === 'vinh-gia-heat-patch-vn') return HEAT_PATCH_IMAGE;
  if (name.includes('gối') || name.includes('pillow')) return PILLOW_IMAGE;
  if (name.includes('miếng dán') || name.includes('heat patch')) return HEAT_PATCH_IMAGE;
  if (name.includes('theraneck')) return THERANECK_IMAGE;
  return null;
}

/** One product, flattened out of its category — the category title becomes
 * the line under the name, where the reference carries a tagline. */
interface PageProduct {
  item: StoreItemRow;
  categoryTitle: string;
}

function ProductImage({ item, size }: { item: StoreItemRow; size: number }) {
  const local = bundledImage(item);
  const style = { width: size, height: size };
  if (item.imageUrl) return <RemoteImage uri={item.imageUrl} priority="high" contentFit="contain" style={style} />;
  if (local) return <Image source={local} contentFit="contain" transition={160} style={style} />;
  return (
    <View style={[style, styles.imageFallback]}>
      <Icon name="shopping-bag" size={34} color={storeColors.textFaint} />
    </View>
  );
}

function Dots({ count, active }: { count: number; active: number }) {
  return (
    <View style={styles.dots}>
      {Array.from({ length: count }, (_, index) => (
        <View
          key={index}
          style={[
            styles.dot,
            index === active && styles.dotActive,
            { backgroundColor: index === active ? storeColors.dotActive : storeColors.dot },
          ]}
        />
      ))}
    </View>
  );
}

function StoreMessage({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.messageBox}>
      <Text style={[theme.type.h2, { color: storeColors.panelText, textAlign: 'center' }]}>{title}</Text>
      <Text style={[theme.type.caption, { color: storeColors.panelMuted, textAlign: 'center', marginTop: 8 }]}>{body}</Text>
      {action}
    </View>
  );
}

export default function StoreScreen() {
  const { t } = useI18n();
  const market = useMarket();
  const { session } = useSession();
  const profile = useProfile(session?.user.id);
  const [orderProduct, setOrderProduct] = useState<StoreItemRow | null>(null);
  const [cartVisible, setCartVisible] = useState(false);
  const [index, setIndex] = useState(0);
  const listRef = useRef<FlatList<PageProduct>>(null);
  // The copy scroller. It only scrolls when a product's words outgrow the
  // panel, and when it does it has come up already scrolled — the title's
  // top line cut off by the panel's edge (Android 16 emulator, 2026-11-05).
  // Whatever decides that offset, the top of the name is the one thing this
  // panel must open on, so it is pinned there whenever the tab is entered or
  // the product changes.
  const copyRef = useRef<ScrollView>(null);

  const cartProductIds = useStoreCart((state) => state.productIds);
  const addCartProduct = useStoreCart((state) => state.addProduct);
  const removeCartProduct = useStoreCart((state) => state.removeProduct);
  const clearCart = useStoreCart((state) => state.clearCart);

  const storeQuery = useStoreCategories();
  // Which price this customer sees (member or not) is part of loading: a
  // page that showed the member price and then jumped to the guest one
  // would be showing a price it was never going to charge.
  const member = useStoreMember();
  const isPending = storeQuery.isPending || member == null;
  const { data: categories } = storeQuery;
  const campaign = useStoreCampaign();
  // The campaign popup opens on EVERY entry to this tab while a campaign is
  // live, and whenever a product's "Quà Tết" tag is tapped (owner,
  // 2026-12-08). `visit` counts entries; the effect below opens the popup
  // once per entry, including an entry that happened before the catalog —
  // and with it the campaign — had arrived. `campaignFocus` is the catalog
  // item whose tag opened it, so its gift is the one selected.
  const [visit, setVisit] = useState(0);
  const [campaignOpen, setCampaignOpen] = useState(false);
  const [campaignFocus, setCampaignFocus] = useState<string | null>(null);
  const shownOnVisit = useRef(0);

  // A gift-voucher notification opens this tab with `?voucher=<round id>`
  // (app/(tabs)/_layout.tsx, app/notifications.tsx). That entry shows the
  // voucher, not the campaign popup: the customer came for the voucher.
  // A voucher for one product says "Đặt ngay" and opens that product's order
  // form with the code applied (owner, 2026-12-11). Any other says "Dùng
  // ngay" and keeps it as `pendingVoucher` for the rest of the visit, so
  // whichever order form opens next — pager, cart or popup — starts with the
  // code applied if it works there. Leaving the tab forgets it; the form
  // still lists it.
  const params = useLocalSearchParams<{ voucher?: string; item?: string }>();
  const voucherParam = typeof params.voucher === 'string' && params.voucher ? params.voucher : null;
  // `?item=<catalog id>` — a notification that points at one product
  // (owner, 2026-12-11: "bấm vào sẽ bay đến … sản phẩm Miếng dán nóng thay
  // vì thấy popup quà tết"). The pager turns to it, and like a voucher entry
  // this entry shows no campaign popup. A voucher for one product turns the
  // pager to that product too, so closing its card leaves the customer on it.
  const itemParam = typeof params.item === 'string' && params.item ? params.item : null;
  // The product to turn to, until the pager has turned. Read by the focus
  // effect below, which otherwise resets the pager to the first product —
  // and which runs AFTER the effect that sets this when the tab is entered
  // with the param (the navigator's focus event is a parent effect).
  const pendingJump = useRef<string | null>(null);
  const [jumpTick, setJumpTick] = useState(0);
  // This entry came from a notification: no campaign popup until the
  // customer leaves the tab.
  const quietVisit = useRef(false);
  const [voucherRequest, setVoucherRequest] = useState<string | null>(null);
  const [pendingVoucher, setPendingVoucher] = useState<GiftVoucher | null>(null);
  const myVouchers = useMyVouchers(voucherRequest ? session?.user.id : undefined, market);
  useEffect(() => {
    if (!voucherParam) return;
    quietVisit.current = true;
    setVoucherRequest(voucherParam);
    setCampaignOpen(false);
    // Consumed: tapping the same notification again sets it afresh.
    router.setParams({ voucher: undefined });
  }, [voucherParam]);
  useEffect(() => {
    if (!itemParam) return;
    quietVisit.current = true;
    pendingJump.current = itemParam;
    setJumpTick((tick) => tick + 1);
    setCampaignOpen(false);
    router.setParams({ item: undefined });
  }, [itemParam]);
  useEffect(() => {
    // A failed read is not "this voucher is gone": say nothing, and the
    // order form still offers whatever the customer has.
    if (voucherRequest && myVouchers.isError) setVoucherRequest(null);
  }, [voucherRequest, myVouchers.isError]);
  const requestedVoucher = voucherRequest
    ? (myVouchers.data ?? []).find((voucher) => voucher.campaignId === voucherRequest) ?? null
    : null;

  const products = useMemo<PageProduct[]>(
    () => (categories ?? []).flatMap((category) => category.items.map((item) => ({ item, categoryTitle: category.title }))),
    [categories],
  );
  // The catalog item a one-product voucher is for — the pager's own row, so
  // the order is at the member price (not a Quà Tết entry of the same item).
  const voucherOrderItem = useMemo(() => {
    if (!requestedVoucher || requestedVoucher.itemIds.length !== 1) return null;
    return products.find((product) => product.item.id === requestedVoucher.itemIds[0])?.item ?? null;
  }, [products, requestedVoucher]);
  useEffect(() => {
    if (!voucherOrderItem) return;
    pendingJump.current = voucherOrderItem.id;
    setJumpTick((tick) => tick + 1);
  }, [voucherOrderItem]);
  const cartItems = useMemo(() => {
    const itemsById = new Map(products.map((product) => [product.item.id, product.item]));
    return cartProductIds.flatMap((id) => {
      const item = itemsById.get(id);
      return item ? [item] : [];
    });
  }, [cartProductIds, products]);

  const focusFadeStyle = useTabFocusFade();
  const insets = useSafeAreaInsets();
  // Noel skin (src/lib/season.ts): only the sky changes here — the owner
  // asked for no snow or drift on the Store (2026-12-11). Off = as before.
  const noel = useSeason() === 'noel';
  const { width, height } = useWindowDimensions();
  // The pager and its photograph stay full-bleed — only the words below
  // them are held to the column, or a product name runs the width of an iPad.
  const { gutter } = useTabletLayout();
  const available = height - insets.top;
  // A third of the screen for the photo left the longest product — two-line
  // name, description, member card — scrolling its own panel. The photo
  // loses less by being smaller than the copy does by being cut.
  const heroHeight = Math.round(Math.max(180, available * 0.28));
  // The bar's own height, not the staff tab bar's: `TAB_BAR_BODY_HEIGHT` is
  // 64 on Android and 84 on iOS, and minus the 10pt fudge that left 54 here,
  // the buy button lost its bottom 6pt under the bar on every Android phone
  // (Android 16 emulator, 2026-11-05) while iOS had 14pt to spare. 14 is that
  // iOS gap kept as the deliberate one, now on both.
  const navClearance = navBottomOffset(insets.bottom) + NAV_BODY_HEIGHT + 14;

  // The pager's offset drives both the fade and the swap, so the copy is
  // always at its faintest exactly when it changes.
  const scrollX = useSharedValue(0);
  const settledPage = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollX.value = event.contentOffset.x;
    const next = Math.round(event.contentOffset.x / width);
    if (next !== settledPage.value) {
      settledPage.value = next;
      runOnJS(setIndex)(next);
    }
  });
  const copyStyle = useAnimatedStyle(() => {
    const page = scrollX.value / width;
    const distance = Math.abs(page - Math.round(page));
    return { opacity: Math.max(0, 1 - distance * COPY_FADE) };
  });

  useFocusEffect(useCallback(() => {
    setVisit((value) => value + 1);
    // Entered for one product: the jump below places the pager instead.
    if (pendingJump.current) {
      return () => {
        quietVisit.current = false;
        setPendingVoucher(null);
      };
    }
    const frame = requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
      copyRef.current?.scrollTo({ y: 0, animated: false });
    });
    setIndex(0);
    settledPage.value = 0;
    scrollX.value = 0;
    return () => {
      cancelAnimationFrame(frame);
      quietVisit.current = false;
      setPendingVoucher(null);
    };
  }, [scrollX, settledPage]));

  // Turns the pager to `pendingJump` once the catalog is there. An id the
  // catalog does not have (another market, a product since removed) leaves
  // the pager where it is.
  useEffect(() => {
    const target = pendingJump.current;
    if (!target || products.length === 0) return;
    pendingJump.current = null;
    const page = products.findIndex((product) => product.item.id === target);
    if (page < 0) return;
    // Not cancelled on a re-run: the target has been taken, and a frame
    // dropped by a re-render would leave the pager on the first product.
    requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset: page * width, animated: false });
      copyRef.current?.scrollTo({ y: 0, animated: false });
    });
    setIndex(page);
    settledPage.value = page;
    scrollX.value = page * width;
  }, [jumpTick, products, width, scrollX, settledPage]);

  useEffect(() => {
    // The console can turn the on-entry popup off and keep the tag (and the
    // Roadmap one) — "Cửa hàng – mỗi lần vào tab" in "Popup quà tặng".
    if (!campaign?.placement.storePopup || visit === 0 || shownOnVisit.current === visit) return;
    shownOnVisit.current = visit;
    // Arrived from a notification — for a voucher (this entry's popup is the
    // voucher card) or for one product.
    if (voucherParam || voucherRequest || itemParam || quietVisit.current) return;
    setCampaignFocus(null);
    setCampaignOpen(true);
  }, [campaign, visit, voucherParam, voucherRequest, itemParam]);

  // "Đặt hàng" in the popup: the ONLY way to order at the campaign's price.
  // The order form gets the campaign's own product, which the cart never
  // holds — it lists the pager's products, all at the member price.
  const orderFromPopup = useCallback((gift: StoreItemRow) => {
    setCampaignOpen(false);
    setOrderProduct(gift);
  }, []);

  // Swiping to another product swaps the words inside the same scroller, so
  // a long product left scrolled would hand the next one its offset.
  useEffect(() => {
    copyRef.current?.scrollTo({ y: 0, animated: false });
  }, [index]);

  const current = products[index] ?? null;
  const activeItem = current?.item ?? null;
  const price = activeItem ? itemPrice(activeItem, market, member === true) : null;
  const shownPrice = price ? formatStorePrice(price.discounted, market) : activeItem?.priceText ?? '';
  const saving = price && price.saving > 0 ? formatStorePrice(price.saving, market) : '';

  return (
    <View style={[styles.root, { backgroundColor: storeColors.panel }]}>
      <StatusBar style="dark" />
      <VerticalGradient stops={noel ? NOEL_STORE_STOPS : STORE_STOPS} style={{ height: heroHeight + insets.top + 130 }} />
      <SafeAreaView edges={['top']} style={styles.root}>
        <Reanimated.View style={[styles.root, focusFadeStyle]}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              {/* No "SẢN PHẨM" title: the tab bar already says which tab this
                  is, and stacking a title above the tag made the corner
                  crowded. The discount changes with the copy, not with the
                  product photo. */}
              <Reanimated.View style={copyStyle}>
                {/* The member percentage as always — the price this page
                    sells at, and what "Mua ngay" orders — and beside it, on a
                    product the campaign covers, its "Quà Tết" tag. The tag is
                    a button: it opens the campaign popup on this product's
                    gift, and that popup's "Đặt hàng" is the only way to the
                    Quà Tết price (owner, 2026-12-08). */}
                <View style={styles.tagRow}>
                  {/* The percent this customer actually gets: a guest's price
                      is a smaller cut of the list price than a member's. */}
                  {price && price.percent > 0 ? (
                    <View style={[styles.discountTag, { backgroundColor: storeColors.panel }]}>
                      <Text style={[styles.discountTagText, { color: storeColors.actionText }]}>−{price.percent}%</Text>
                    </View>
                  ) : null}
                  {campaign?.placement.storeTag && activeItem && campaign.items.some((entry) => entry.itemId === activeItem.id) ? (
                    <ScalePressable
                      accessibilityRole="button"
                      accessibilityLabel={campaign.title}
                      hitSlop={8}
                      onPress={() => {
                        setCampaignFocus(activeItem.id);
                        setCampaignOpen(true);
                      }}
                      style={[styles.discountTag, styles.campaignTag, { backgroundColor: storeColors.campaignRed }]}
                    >
                      <Icon name="gift" size={13} color={storeColors.actionText} strokeWidth={2.4} />
                      <Text style={[styles.discountTagText, { color: storeColors.actionText }]}>{campaign.priceLabel}</Text>
                      <Icon name="chevron-right" size={13} color={storeColors.actionText} strokeWidth={2.6} />
                    </ScalePressable>
                  ) : null}
                </View>
              </Reanimated.View>
            </View>
            <ScalePressable
              accessibilityRole="button"
              accessibilityLabel={t('storeCartTitle')}
              onPress={() => setCartVisible(true)}
              style={[styles.chipButton, { backgroundColor: storeColors.chip }]}
            >
              <Icon name="shopping-cart" size={20} color={storeColors.text} strokeWidth={2} />
              {cartItems.length > 0 ? (
                <View style={[styles.cartBadge, { backgroundColor: storeColors.action }]}>
                  <Text style={styles.cartBadgeText}>{Math.min(cartItems.length, 99)}</Text>
                </View>
              ) : null}
            </ScalePressable>
          </View>

          {isPending ? (
            <StoreSkeleton heroHeight={heroHeight} navClearance={navClearance} />
          ) : storeQuery.isError ? (
            <StoreMessage
              title={t('homeLoadErrorTitle')}
              body={t('checkNetworkRetry')}
              action={<Button style={styles.retryButton} loading={storeQuery.isFetching} onPress={() => { void storeQuery.refetch(); }}>{t('retry')}</Button>}
            />
          ) : products.length === 0 ? (
            <StoreMessage title={t('homeNoProductsTitle')} body={t('homeNoCatalog')} />
          ) : (
            <>
              {/* Only the product travels. */}
              <Reanimated.FlatList
                ref={listRef as never}
                data={products}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onScroll={onScroll}
                scrollEventThrottle={16}
                keyExtractor={(product) => (product as PageProduct).item.id}
                getItemLayout={(_, itemIndex) => ({ length: width, offset: width * itemIndex, index: itemIndex })}
                style={styles.pager}
                renderItem={({ item: product }) => (
                  <View style={[styles.hero, { width, height: heroHeight }]}>
                    <ProductImage item={(product as PageProduct).item} size={Math.min(width * 0.72, heroHeight * 0.92)} />
                  </View>
                )}
              />

              <Dots count={products.length} active={index} />

              <View style={[styles.panel, { backgroundColor: storeColors.panel, paddingBottom: navClearance, paddingHorizontal: 24 + gutter }]}>
                {/* Fixed furniture; only the words inside cross-fade.
                    The copy scrolls rather than pushing: a product with a
                    two-line name AND a description AND a member card is
                    taller than the panel on a short screen, and with the
                    button laid out after it, every pixel of overflow came
                    off the button (owner, 2026-11-01 — twice: first it was
                    pushed under the nav bar, then it was touching the
                    card). Now the button owns its row and the copy gets
                    whatever is left. */}
                <ScrollView
                  ref={copyRef}
                  style={styles.copyScroll}
                  contentContainerStyle={styles.copyScrollContent}
                  showsVerticalScrollIndicator={false}
                  bounces={false}
                >
                <Reanimated.View style={copyStyle}>
                  {/* Name and price used to share one row, and they fought
                      over it: "Combo Phục hồi toàn diện" broke across two
                      lines while the struck-through original price landed
                      level with the second one, so the middle of the panel
                      read as a crowd (owner, 2026-11-02). The name now owns
                      the full width — most names then fit on one line — and
                      the two prices sit together on their own row, where
                      being on one baseline is what makes the discount
                      legible at a glance. */}
                  <Text style={[styles.productName, heroFont('700'), { color: storeColors.panelText }]} numberOfLines={2}>
                    {activeItem?.name ?? ''}
                  </Text>
                  <Text style={[styles.tagline, { color: storeColors.panelMuted }]} numberOfLines={1}>
                    {current?.categoryTitle ?? ''}
                  </Text>
                  <View style={styles.priceRow}>
                    <Text style={[styles.price, heroFont('700'), { color: storeColors.panelText }]}>{shownPrice}</Text>
                    {saving ? (
                      <Text style={[styles.strike, { color: storeColors.panelFaint }]}>{activeItem?.priceText}</Text>
                    ) : null}
                  </View>

                  {activeItem?.description ? (
                    <ExpandableText
                      key={activeItem.id}
                      text={activeItem.description}
                      collapsedLines={2}
                      toggleColor={storeColors.panelAccent}
                      style={[styles.description, { color: storeColors.panelMuted }]}
                    />
                  ) : null}

                  {saving ? (
                    <View style={styles.savingRow}>
                      <Icon name="sparkles" size={14} color={storeColors.panelAccent} />
                      <Text style={[styles.savingText, { color: storeColors.panelAccent }]}>{t('storeSaving', { amount: saving })}</Text>
                    </View>
                  ) : null}

                  {activeItem && activeItem.discountPercent > 0 ? (
                    <View style={[styles.memberCard, { backgroundColor: storeColors.panelTrack }]}>
                      <View style={[styles.memberIcon, { backgroundColor: storeColors.panelAction }]}>
                        <Icon name="crown" size={15} color={storeColors.actionText} />
                      </View>
                      <View style={styles.memberCopy}>
                        <Text style={[styles.memberEyebrow, { color: storeColors.panelAccent }]}>{t('storeDiscountBadge')}</Text>
                        {/* A guest is shown the price they would have as a
                            member — the card is the one place that says
                            activating is what makes it cheaper. */}
                        <Text style={[styles.memberTitle, { color: storeColors.panelText }]}>
                          {price?.memberPrice != null
                            ? t('storeMemberPriceOffer', { price: formatStorePrice(price.memberPrice, market) })
                            : t('storeDiscountOffer', { percent: activeItem.discountPercent })}
                        </Text>
                        <Text style={[styles.memberBody, { color: storeColors.panelMuted }]}>
                          {price?.memberPrice != null ? t('storeMemberPriceBody') : t('storeDiscountBody')}
                        </Text>
                      </View>
                    </View>
                  ) : null}

                </Reanimated.View>
                </ScrollView>

                <ScalePressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (!activeItem) return;
                    addCartProduct(activeItem.id);
                    setOrderProduct(activeItem);
                  }}
                  style={[styles.buyButton, { backgroundColor: storeColors.panelAction }]}
                >
                  <Text style={[styles.buyButtonText, { color: storeColors.actionText }]}>{t('buyNow')}</Text>
                </ScalePressable>
              </View>
            </>
          )}
        </Reanimated.View>
      </SafeAreaView>

      <HomeGlassNav active="store" onNavigate={(route) => router.navigate(route as '/store')} trailing={<HomeMascot cue={null} mood="default" isStaff={false} />} />

      <StoreCartModal
        visible={cartVisible}
        items={cartItems}
        market={market}
        onClose={() => setCartVisible(false)}
        onRemove={removeCartProduct}
        onClear={clearCart}
        onOrder={(item) => {
          setCartVisible(false);
          setOrderProduct(item);
        }}
      />

      {campaign ? (
        <StoreCampaignPopup
          campaign={campaign}
          market={market}
          visible={campaignOpen && !orderProduct && !cartVisible}
          focusItemId={campaignFocus}
          onClose={() => setCampaignOpen(false)}
          onOrder={orderFromPopup}
        />
      ) : null}

      <StoreVoucherSheet
        visible={!!voucherRequest && myVouchers.isSuccess && !orderProduct && !cartVisible}
        voucher={requestedVoucher}
        market={market}
        opensOrder={!!voucherOrderItem}
        onUse={(voucher) => {
          setPendingVoucher(voucher);
          setVoucherRequest(null);
          if (voucherOrderItem) setOrderProduct(voucherOrderItem);
        }}
        onClose={() => setVoucherRequest(null)}
      />

      <OrderFormModal
        product={orderProduct}
        market={market}
        initialName={profile.data?.fullName}
        initialPhone={profile.data?.phone}
        initialVoucher={pendingVoucher}
        onClose={() => setOrderProduct(null)}
        onOrderPlaced={(productId) => {
          removeCartProduct(productId);
          setPendingVoucher(null);
        }}
      />
    </View>
  );
}

/** A text-line bone on the dark panel: a pill, so it reads as a line. */
function PanelBone({ width, height, style }: { width: `${number}%` | number; height: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ width, height, borderRadius: height / 2, backgroundColor: storeColors.panelTrack }, style]} />;
}

/**
 * The product page while the catalogue loads, in the product page's shape.
 * The photograph's place is a frosted plate over the pager dots — the
 * products are cut-outs standing on the sky, never framed, so the grey card
 * this used to draw there was the one shape on the screen that the real page
 * does not have (owner: "1 khối, 1 cục", 2026-12-10).
 */
function StoreSkeleton({ heroHeight, navClearance }: { heroHeight: number; navClearance: number }) {
  return (
    <>
      <SkeletonPulse style={[styles.hero, { height: heroHeight }]}>
        <View style={[styles.skeletonPlate, { backgroundColor: storeColors.chip }]}>
          <Icon name="box" size={44} color={storeColors.strike} strokeWidth={1.3} />
        </View>
      </SkeletonPulse>
      <View style={styles.dots}>
        {[0, 1, 2, 3].map((dot) => (
          <View key={dot} style={[styles.dot, { backgroundColor: storeColors.dot }]} />
        ))}
      </View>
      <View style={[styles.panel, { backgroundColor: storeColors.panel, paddingBottom: navClearance }]}>
        <SkeletonPulse phase={0.12}>
          <PanelBone width="70%" height={24} />
          <PanelBone width="42%" height={13} style={{ marginTop: 10 }} />
          <View style={styles.skeletonPriceRow}>
            <PanelBone width="44%" height={28} />
            <PanelBone width="24%" height={13} />
          </View>
          <PanelBone width="100%" height={12} style={{ marginTop: 18 }} />
          <PanelBone width="84%" height={12} style={{ marginTop: 10 }} />
          <PanelBone width="38%" height={12} style={{ marginTop: 14 }} />
        </SkeletonPulse>
        {/* The member card is drawn in panelTrack, the bones' own colour,
            so here it is its outline with the bones inside. */}
        <SkeletonPulse phase={0.18} style={[styles.skeletonMember, { borderColor: storeColors.panelTrack }]}>
          <View style={[styles.memberIcon, { backgroundColor: storeColors.panelTrack }]} />
          <View style={[styles.memberCopy, styles.skeletonMemberLines]}>
            <PanelBone width="34%" height={10} />
            <PanelBone width="72%" height={13} />
            <PanelBone width="90%" height={11} />
          </View>
        </SkeletonPulse>
        <SkeletonPulse phase={0.22} style={styles.skeletonButton}>
          <PanelBone width="100%" height={56} />
        </SkeletonPulse>
      </View>
    </>
  );
}

const STORE_STOPS = [
  { offset: storeColors.skyStops[0], color: storeColors.sky[0] },
  { offset: storeColors.skyStops[1], color: storeColors.sky[1] },
  { offset: storeColors.skyStops[2], color: storeColors.sky[2] },
];

const NOEL_STORE_STOPS = [
  { offset: storeColors.skyStops[0], color: noelColors.storeSky[0] },
  { offset: storeColors.skyStops[1], color: noelColors.storeSky[1] },
  { offset: storeColors.skyStops[2], color: noelColors.storeSky[2] },
];

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 2,
    zIndex: 2,
  },
  headerLeft: { minHeight: 49, justifyContent: 'center', alignItems: 'flex-start', gap: 4 },
  chipButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: storeColors.shadow,
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  cartBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBadgeText: { color: storeColors.actionText, fontSize: 10, fontWeight: '700' },

  pager: { flexGrow: 0 },
  hero: { alignItems: 'center', justifyContent: 'center' },
  imageFallback: { alignItems: 'center', justifyContent: 'center' },

  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, height: 34 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dotActive: { width: 9, height: 9, borderRadius: 5 },

  panel: {
    flex: 1,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 24,
    paddingTop: 22,
  },
  productName: { fontSize: 25, lineHeight: 30 },
  tagline: { fontSize: 15, marginTop: 2 },
  // One baseline, so the eye reads "now" and "was" as a single statement
  // instead of two stacked numbers.
  priceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  price: { fontSize: 26, lineHeight: 31 },
  strike: { fontSize: 15, textDecorationLine: 'line-through' },

  description: { fontSize: 15, lineHeight: 22, marginTop: 14 },
  savingRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  savingText: { fontSize: 13, fontWeight: '600' },

  discountTag: { paddingHorizontal: 10, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  discountTagText: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  campaignTag: { flexDirection: 'row', gap: 4 },

  copyScroll: { flexShrink: 1 },
  // The buy button's `marginTop: 'auto'` collapses to nothing on a product
  // whose copy fills the panel, which left the member card touching the
  // button. This is the gap that cannot collapse.
  copyScrollContent: { paddingBottom: 20 },
  memberCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 14, marginTop: 18 },
  memberIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  memberCopy: { flex: 1 },
  memberEyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  memberTitle: { fontSize: 15, fontWeight: '700', marginTop: 2 },
  memberBody: { fontSize: 13, lineHeight: 18, marginTop: 2 },

  buyButton: { marginTop: 'auto', height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  buyButtonText: { fontSize: 17, fontWeight: '700' },

  messageBox: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  retryButton: { marginTop: 18, minWidth: 180 },

  // A white film at half strength: on the lavender sky it reads as frosted
  // glass, where a solid grey read as a box.
  skeletonPlate: { height: '62%', aspectRatio: 1, borderRadius: 999, opacity: 0.5, alignItems: 'center', justifyContent: 'center' },
  skeletonMember: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, borderWidth: 1, padding: 14, marginTop: 18 },
  skeletonMemberLines: { gap: 7 },
  skeletonPriceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: 18 },
  // Pinned to the panel's foot like the real "Mua ngay" (`marginTop: 'auto'`).
  skeletonButton: { marginTop: 'auto', paddingTop: 20 },
});
