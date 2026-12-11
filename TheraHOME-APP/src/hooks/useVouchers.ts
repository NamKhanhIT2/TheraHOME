// The customer's gift vouchers (202612102330): the ones they can still spend,
// offered in the order form as one tap, and the check behind the form's
// "Áp dụng" button. Read only while the order form is open — no polling.
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { StoreMarket } from '@/hooks/useMarket';
import { parseItemNames, parseVoucher, rejectionReason, type GiftVoucher, type VoucherRejection } from '@/lib/vouchers';

export function myVouchersKey(userId: string | undefined) {
  return ['my_vouchers', userId] as const;
}

export function useMyVouchers(userId: string | undefined, market: StoreMarket) {
  return useQuery({
    queryKey: myVouchersKey(userId),
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: async (): Promise<GiftVoucher[]> => {
      const { data, error } = await supabase.rpc('my_vouchers');
      if (error) throw error;
      return (Array.isArray(data) ? data : []).flatMap((row) => {
        const voucher = parseVoucher(row);
        return voucher ? [voucher] : [];
      });
    },
    select: (vouchers) => vouchers.filter((voucher) => voucher.market === market),
  });
}

export type VoucherCheck =
  | { ok: true; voucher: GiftVoucher }
  /** `itemNames`: for 'wrong_item', the products the code is for. */
  | { ok: false; reason: VoucherRejection; itemNames: string[] };

/** Checks a code for an order of `itemId` (the catalog item) — a voucher
 * made for chosen products answers 'wrong_item' for any other. */
export async function checkVoucherCode(code: string, market: StoreMarket, itemId: string): Promise<VoucherCheck> {
  const { data, error } = await supabase.rpc('check_voucher_code', { p_code: code, p_market: market, p_item_id: itemId });
  if (error) return { ok: false, reason: 'failed', itemNames: [] };
  const raw = (data ?? {}) as Record<string, unknown>;
  if (raw.ok !== true) return { ok: false, reason: rejectionReason(raw.reason), itemNames: parseItemNames(raw.items) };
  const voucher = parseVoucher(raw);
  return voucher ? { ok: true, voucher } : { ok: false, reason: 'failed', itemNames: [] };
}
