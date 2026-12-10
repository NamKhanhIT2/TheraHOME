// The device offer at the end of the free funnel: what TheraNECK+ adds, and
// a cash-on-delivery order placed right here. It reuses the Store's
// OrderFormModal and its `place-app-order` path, so CSKH receives the order
// exactly as if it came from the Cửa hàng tab.
//
// Physical goods paid on delivery are not in-app purchases, so App Store
// rule 3.1.1 does not apply. The switched-off IAP surface is not touched.
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { homeGlassColors, useTheme } from '@/theme';
import { useI18n } from '@/lib/i18n';
import { Button } from '@/components/ui/Button';
import { OrderFormModal } from '@/components/store/OrderFormModal';
import { useStoreCategories, useStoreMember, type StoreItemRow } from '@/hooks/useStore';
import { useMarket } from '@/hooks/useMarket';
import { useSession } from '@/hooks/useSession';
import { useProfile } from '@/hooks/useProfile';
import { logEvent } from '@/lib/appEvents';
import { formatStorePrice, itemPrice } from '@/lib/storePricing';

/** The device this funnel sells: the market's TheraNECK+ item, or failing
 * that the first item of the main category. */
export function useTrialDevice(): StoreItemRow | null {
  const { data } = useStoreCategories();
  return useMemo(() => {
    const categories = data ?? [];
    const all = categories.flatMap((c) => c.items);
    return (
      all.find((item) => item.id === 'neck-plus') ??
      all.find((item) => /theraneck\+/i.test(item.name)) ??
      categories.find((c) => c.isPrimary)?.items[0] ??
      null
    );
  }, [data]);
}

export function TrialOffer({ from, compact }: { from: string; compact?: boolean }) {
  const theme = useTheme();
  const { t } = useI18n();
  const market = useMarket();
  const device = useTrialDevice();
  const { session } = useSession();
  const profile = useProfile(session?.user.id);
  const [ordering, setOrdering] = useState<StoreItemRow | null>(null);
  const member = useStoreMember() === true;

  if (!device) return null;
  const price = itemPrice(device, market, member);

  return (
    <View
      style={[
        styles.card,
        {
          borderRadius: theme.radius.lg,
          borderColor: homeGlassColors.hairline,
          backgroundColor: homeGlassColors.surface,
          marginTop: compact ? 16 : 22,
        },
      ]}
    >
      <View style={styles.titleRow}>
        <Text style={[theme.type.h2, styles.flex, { color: homeGlassColors.text }]}>
          {t('trialOfferTitle')}
        </Text>
      </View>
      <Text style={[theme.type.body, { color: homeGlassColors.textMuted, marginTop: 6 }]}>{t('trialOfferBody')}</Text>

      <View style={styles.priceRow}>
        <Text style={[theme.type.bodyStrong, { color: homeGlassColors.text }]}>{device.name}</Text>
        {/* The price as the customer will pay it, without a crossed-out
            "before" next to it: this card informs, it does not push. */}
        <Text style={[theme.type.bodyStrong, { color: homeGlassColors.text }]}>
          {price ? formatStorePrice(price.discounted, market) : device.priceText}
        </Text>
      </View>

      <Button
        tone="glass"
        variant="ghost"
        style={styles.cta}
        onPress={() => {
          logEvent('buy_tapped', { from }, false);
          setOrdering(device);
        }}
      >
        {t('trialOrderCta')}
      </Button>
      {compact ? null : (
        <Text style={[theme.type.caption, { color: homeGlassColors.textFaint, marginTop: 10 }]}>{t('trialOfferOwned')}</Text>
      )}

      <OrderFormModal
        product={ordering}
        market={market}
        initialName={profile.data?.fullName}
        initialPhone={profile.data?.phone}
        onClose={() => setOrdering(null)}
        onOrderPlaced={() => logEvent('order_placed', { from, item: device.id }, false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, padding: 16 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, gap: 10 },
  cta: { width: '100%', marginTop: 14 },
});
