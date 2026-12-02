// "Mời bạn bè" — referral links (supabase/migrations/202612021000 and
// 202612021400). The person who SHARES the link is rewarded:
//   * a friend makes a real account from it → a "join" voucher
//     (100 000đ off a combo/device, or 50 000đ off a pillow/heat patch);
//   * the friend buys → a choice: a voucher worth double, or a free heat
//     patch + gel.
// Everything is decided in the database; the app shows `my_referral()` and
// calls the RPCs. One request per screen visit, nothing polls.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export type ReferralVoucherState = 'choice' | 'waiting' | 'available' | 'used' | 'gift' | 'expired' | 'void';

export interface ReferralVoucher {
  id: string;
  kind: 'join' | 'order';
  amountDevice: number;
  amountAccessory: number;
  availableFrom: string;
  expiresAt: string;
  state: ReferralVoucherState;
}

export type RedeemBlock = 'already_redeemed' | 'not_new_account' | 'already_customer';

export interface MyReferral {
  code: string;
  link: string;
  joinDevice: number;
  joinAccessory: number;
  orderDevice: number;
  orderAccessory: number;
  giftLabel: string;
  invited: number;
  purchased: number;
  vouchers: ReferralVoucher[];
  usedCode: string | null;
  canRedeem: boolean;
  redeemBlock: RedeemBlock | null;
}

const key = (userId: string | undefined) => ['my_referral', userId] as const;

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function useMyReferral(userId: string | undefined) {
  return useQuery({
    queryKey: key(userId),
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: async (): Promise<MyReferral> => {
      const { data, error } = await supabase.rpc('my_referral');
      if (error) throw error;
      const raw = (data ?? {}) as Record<string, unknown>;
      const vouchers = Array.isArray(raw.vouchers) ? (raw.vouchers as Record<string, unknown>[]) : [];
      return {
        code: String(raw.code ?? ''),
        link: String(raw.link ?? ''),
        joinDevice: num(raw.join_device),
        joinAccessory: num(raw.join_accessory),
        orderDevice: num(raw.order_device),
        orderAccessory: num(raw.order_accessory),
        giftLabel: String(raw.gift_label ?? ''),
        invited: num(raw.invited),
        purchased: num(raw.purchased),
        vouchers: vouchers.map((v) => ({
          id: String(v.id),
          kind: v.kind === 'join' ? 'join' : 'order',
          amountDevice: num(v.amount_device),
          amountAccessory: num(v.amount_accessory),
          availableFrom: String(v.available_from),
          expiresAt: String(v.expires_at),
          state: (v.state as ReferralVoucherState) ?? 'waiting',
        })),
        usedCode: typeof raw.used_code === 'string' ? raw.used_code : null,
        canRedeem: raw.can_redeem === true,
        redeemBlock: (raw.redeem_block as RedeemBlock | null) ?? null,
      };
    },
  });
}

/** The voucher the next in-app order will use, mirroring
 * `apply_referral_to_order`: the most valuable usable one for this kind of
 * product. The server decides; this is only for showing the total. */
export function nextOrderVoucher(referral: MyReferral | undefined, isDevice: boolean): number {
  if (!referral) return 0;
  const amounts = referral.vouchers
    .filter((v) => v.state === 'available')
    .map((v) => (isDevice ? v.amountDevice : v.amountAccessory));
  return amounts.length ? Math.max(...amounts) : 0;
}

export type ClaimStatus =
  | 'joined'
  | 'none'
  | 'invalid_code'
  | 'own_code'
  | 'mutual_referral'
  | 'device_used'
  | RedeemBlock;

/** Entering a friend's code by hand. Same server path as the link, so the
 * same new-account and new-phone rules apply. */
export function useClaimReferralCode(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ code, deviceId, platform }: { code: string; deviceId: string | null; platform: string }): Promise<ClaimStatus> => {
      const { data, error } = await supabase.rpc('referral_on_signin', {
        p_device_id: deviceId ?? '',
        p_platform: platform,
        p_code: code,
      });
      if (error) throw error;
      return ((data as Record<string, unknown> | null)?.status as ClaimStatus) ?? 'none';
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(userId) }),
  });
}

export function useChooseReferralReward(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { voucherId: string; choice: 'voucher' | 'gift'; name?: string; phone?: string; address?: string }) => {
      const { data, error } = await supabase.rpc('choose_referral_reward', {
        p_voucher: input.voucherId,
        p_choice: input.choice,
        p_name: input.name ?? undefined,
        p_phone: input.phone ?? undefined,
        p_address: input.address ?? undefined,
      });
      if (error) throw error;
      return data as { reference?: string } | null;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(userId) }),
  });
}

export function referralKey(userId: string | undefined) {
  return key(userId);
}
