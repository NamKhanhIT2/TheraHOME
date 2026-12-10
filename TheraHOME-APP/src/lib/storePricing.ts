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
   * item. */
  campaignLabel: string | null;
  /** Which of the two prices this is. 'guest' only when the item HAS a
   * price for customers who have not activated a device and the viewer is
   * one of them; everyone else, and every item without one, is 'member'. */
  tier: 'member' | 'guest';
  /** The member price of the same item, when this is a guest price that is
   * higher than it — what activating would have cost them. Null otherwise. */
  memberPrice: number | null;
}

/** A positive whole price no higher than `ceiling` (strictly below it when
 * `strict`), or null. Anything else in a price field is a typo, and a typo
 * must never be what a customer is shown or charged. */
function validPrice(value: number | null | undefined, ceiling: number, strict: boolean): number | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null;
  if (strict ? value >= ceiling : value > ceiling) return null;
  return value;
}

/**
 * The price of one store item for this viewer. Two tiers (owner,
 * 2026-12-10): a customer who has activated a device in the app (a
 * "thành viên") pays the member price; one who has not pays the item's
 * `nonMemberPrice`, which the console sets a little higher. An item with no
 * non-member price costs the same for both.
 *
 * A catalog item costs its list price less the member discount. A campaign's
 * own item (see `withCampaign` in useStore) costs the campaign's price — its
 * OWN price, not a further reduction on the member price: the two are
 * different products at two different prices (owner, 2026-12-08) — and a
 * campaign entry has a non-member price of its own too.
 *
 * A campaign price that is missing, zero, or not below the list price is
 * ignored rather than shown, and the server refuses such an order. The
 * server repeats all of this from its own rows (place-app-order); this is
 * display only.
 */
export function itemPrice(
  item: {
    priceText: string;
    discountPercent: number;
    salePrice?: number | null;
    saleLabel?: string | null;
    nonMemberPrice?: number | null;
  },
  market: StoreMarket,
  member: boolean,
): ItemPrice | null {
  const memberPrice = storePrice(item.priceText, market, item.discountPercent);
  if (!memberPrice) return null;
  const list = memberPrice.original;
  const priced = (amount: number, campaignLabel: string | null, tier: 'member' | 'guest', memberAmount: number): ItemPrice => {
    const saving = list - amount;
    return {
      ...memberPrice,
      discounted: amount,
      saving,
      percent: Math.round((saving / list) * 100),
      campaignLabel,
      tier,
      memberPrice: tier === 'guest' && memberAmount < amount ? memberAmount : null,
    };
  };

  const sale = validPrice(item.salePrice, list, true);
  if (sale != null) {
    const guestSale = member ? null : validPrice(item.nonMemberPrice, list, true);
    return guestSale != null
      ? priced(guestSale, item.saleLabel ?? '', 'guest', sale)
      : priced(sale, item.saleLabel ?? '', 'member', sale);
  }

  const guest = member ? null : validPrice(item.nonMemberPrice, list, false);
  if (guest != null) return priced(guest, null, 'guest', memberPrice.discounted);
  return {
    ...memberPrice,
    percent: Math.min(100, Math.max(0, Math.round(item.discountPercent))),
    campaignLabel: null,
    tier: 'member',
    memberPrice: null,
  };
}

export function formatStorePrice(amount: number, market: StoreMarket): string {
  if (market === 'VN') return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
  if (market === 'MALAY') return `RM ${amount.toLocaleString('ms-MY', { maximumFractionDigits: 2 })}`;
  return `$${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}
