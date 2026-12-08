import type { StoreMarket } from '@/hooks/useMarket';

export interface StorePrice {
  original: number;
  discounted: number;
  saving: number;
  currency: 'VND' | 'USD' | 'MYR';
}

/**
 * The admin catalog currently stores a display string rather than a numeric
 * amount. All three markets use whole-unit prices, so extracting the digits
 * is deterministic for the current formats (1.490.000đ, 120$, 240 RM).
 * The server repeats this calculation from its own catalog row when an order
 * is placed; this helper is display-only and is never trusted as order data.
 */
export function storePrice(priceText: string, market: StoreMarket, discountPercent: number): StorePrice | null {
  const digits = priceText.replace(/\D/g, '');
  if (!digits) return null;
  const original = Number(digits);
  if (!Number.isFinite(original) || original <= 0) return null;

  const safeDiscount = Math.min(100, Math.max(0, discountPercent));
  const discounted = Math.round(original * (1 - safeDiscount / 100) * 100) / 100;
  return {
    original,
    discounted,
    saving: original - discounted,
    currency: market === 'VN' ? 'VND' : market === 'MALAY' ? 'MYR' : 'USD',
  };
}

/** What one store item costs. */
export interface ItemPrice extends StorePrice {
  /** Whole percent off the list price. */
  percent: number;
  /** The campaign that prices this item ("Quà Tết"), or null for a catalog
   * item at its member price. */
  campaignLabel: string | null;
}

/**
 * The price of one store item. A catalog item costs its list price less the
 * member discount. A campaign's own item (see `withCampaign` in useStore)
 * costs the campaign's price — its OWN price, not a further reduction on the
 * member price: the two are different products at two different prices
 * (owner, 2026-12-08).
 *
 * A campaign price that is missing, zero, or not below the list price is
 * ignored rather than shown, and the server refuses such an order — a typo
 * in the campaign row must never be what a customer is charged.
 */
export function itemPrice(
  item: { priceText: string; discountPercent: number; salePrice?: number | null; saleLabel?: string | null },
  market: StoreMarket,
): ItemPrice | null {
  const member = storePrice(item.priceText, market, item.discountPercent);
  if (!member) return null;
  const sale = item.salePrice;
  if (sale != null && Number.isFinite(sale) && sale > 0 && sale < member.original) {
    const saving = member.original - sale;
    return {
      ...member,
      discounted: sale,
      saving,
      percent: Math.round((saving / member.original) * 100),
      campaignLabel: item.saleLabel ?? '',
    };
  }
  return { ...member, percent: Math.min(100, Math.max(0, Math.round(item.discountPercent))), campaignLabel: null };
}

export function formatStorePrice(amount: number, market: StoreMarket): string {
  if (market === 'VN') return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
  if (market === 'MALAY') return `RM ${amount.toLocaleString('ms-MY', { maximumFractionDigits: 2 })}`;
  return `$${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}
