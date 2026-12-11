// Gift vouchers (supabase/migrations/202612102330_gift_vouchers.sql): what
// one is worth on an order, for the order form to show. The database decides
// the money — apply_gift_voucher_to_order() — with the same rule as
// `voucherDiscount` here; keep the two identical.
import type { StoreMarket } from '@/hooks/useMarket';

export interface GiftVoucher {
  /** The round it came from — how a voucher notification finds it. Null
   * from check_voucher_code(), which answers about a code, not a round. */
  campaignId: string | null;
  code: string;
  market: StoreMarket;
  discountType: 'amount' | 'percent';
  /** Whole currency units for 'amount', 1–100 for 'percent'. */
  discountValue: number;
  /** The most a percentage voucher takes off, or null for no cap. */
  maxDiscount: number | null;
  expiresAt: string;
  /** The catalog items (store_items.id) the code works on; empty = every
   * product (202612110100). A Quà Tết product counts as its catalog item. */
  itemIds: string[];
  /** Those items' names, for "Dùng cho: …". */
  itemNames: string[];
  /** The round's notification, in the customer's language — my_vouchers()
   * only; null from check_voucher_code(). */
  title: string | null;
  body: string | null;
}

/** Why a code cannot be used — the server's reason strings. */
export type VoucherRejection =
  | 'not_found'
  | 'not_eligible'
  | 'used'
  | 'expired'
  | 'not_started'
  | 'wrong_market'
  | 'wrong_item'
  | 'failed';

const REASONS: VoucherRejection[] = ['not_found', 'not_eligible', 'used', 'expired', 'not_started', 'wrong_market', 'wrong_item'];

export function rejectionReason(raw: unknown): VoucherRejection {
  return typeof raw === 'string' && (REASONS as string[]).includes(raw) ? (raw as VoucherRejection) : 'failed';
}

/** A voucher as my_vouchers() / check_voucher_code() return it, or null. */
export function parseVoucher(raw: unknown): GiftVoucher | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const code = typeof row.code === 'string' ? row.code : '';
  const market = row.market === 'VN' || row.market === 'US' || row.market === 'MALAY' ? row.market : null;
  const discountType = row.discount_type === 'amount' || row.discount_type === 'percent' ? row.discount_type : null;
  const discountValue = Number(row.discount_value);
  const max = row.max_discount == null ? null : Number(row.max_discount);
  const expiresAt = typeof row.expires_at === 'string' ? row.expires_at : '';
  if (!code || !market || !discountType || !Number.isFinite(discountValue) || discountValue <= 0 || !expiresAt) return null;
  return {
    campaignId: typeof row.campaign_id === 'string' ? row.campaign_id : null,
    code,
    market,
    discountType,
    discountValue,
    maxDiscount: max != null && Number.isFinite(max) && max > 0 ? max : null,
    expiresAt,
    itemIds: Array.isArray(row.item_ids) ? row.item_ids.filter((id): id is string => typeof id === 'string') : [],
    itemNames: parseItemNames(row.items),
    title: typeof row.title === 'string' && row.title.trim() ? row.title : null,
    body: typeof row.body === 'string' && row.body.trim() ? row.body : null,
  };
}

/** The names in an `items` list ([{id, name}]) the server sends. */
export function parseItemNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    const name = entry && typeof entry === 'object' ? (entry as Record<string, unknown>).name : null;
    return typeof name === 'string' && name.trim() ? [name.trim()] : [];
  });
}

/** Whether the voucher can go on an order for this catalog item. */
export function voucherAppliesTo(voucher: GiftVoucher, itemId: string): boolean {
  return voucher.itemIds.length === 0 || voucher.itemIds.includes(itemId);
}

/** What the voucher takes off `subtotal`: its amount, or its percentage
 * capped at maxDiscount, never more than the subtotal. Whole đồng in VN,
 * cents elsewhere — the database's voucher_discount(). */
export function voucherDiscount(voucher: GiftVoucher, subtotal: number, market: StoreMarket): number {
  if (!(subtotal > 0)) return 0;
  const raw = voucher.discountType === 'percent'
    ? Math.min(voucher.maxDiscount ?? subtotal, (subtotal * voucher.discountValue) / 100)
    : voucher.discountValue;
  const capped = Math.max(0, Math.min(subtotal, raw));
  return market === 'VN' ? Math.round(capped) : Math.round(capped * 100) / 100;
}

/** Normalises what the customer typed into the form the server stores:
 * upper case, no spaces. */
export function normaliseVoucherCode(input: string): string {
  return input.replace(/\s+/g, '').toUpperCase();
}
