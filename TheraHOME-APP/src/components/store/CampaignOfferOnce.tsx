// The store campaign's popup, shown ONCE on a screen other than the Store —
// the Roadmap tab, from roadmap Day 3 (owner, 2026-12-08: "khi tập đến ngày
// thứ 3 vào tab lộ trình cũng sẽ hiện popup quà Tết, tuy nhiên ở đây chỉ hiện
// 1 lần chứ không lặp lại mỗi khi vào lại tab").
//
// Once per campaign per ACCOUNT ("mỗi người ... duy nhất 1 lần"): the account
// and campaign are remembered the moment the popup opens
// (useAppStore.campaignPopupsSeen, keyed `<user id>:<campaign id>`), so a
// customer who kills the app with it on screen is not shown it a second
// time, and a second account signed in on the same phone still gets its
// own. Remembered on the phone, not the server: a customer who reinstalls
// the app or moves to a new phone can be shown it once more. The next
// campaign has a new id and is shown once in its turn.
//
// "Đặt hàng" opens the order form right here, over the roadmap — the same
// form the Store tab uses, for the same Quà Tết product — rather than sending
// the customer to another tab, where the Store's own copy of this popup
// would greet them on arrival.
import React, { useEffect, useState } from 'react';
import { useIsFocused } from 'expo-router';
import { useMarket } from '@/hooks/useMarket';
import { useSession } from '@/hooks/useSession';
import { useProfile } from '@/hooks/useProfile';
import { useStoreCampaign, type StoreItemRow } from '@/hooks/useStore';
import { useAppStore } from '@/store/useAppStore';
import { StoreCampaignPopup } from '@/components/store/StoreCampaignPopup';
import { OrderFormModal } from '@/components/store/OrderFormModal';

/** The roadmap day from which the Roadmap tab offers the campaign when the
 * row does not say: by then the customer has used the device for a couple of
 * days and knows what it is they would be giving. The console sets it per
 * campaign (`roadmap_from_day`, "Popup quà tặng"), and can switch this
 * placement off altogether (`show_roadmap`). */
export const CAMPAIGN_ROADMAP_DAY = 3;

export function CampaignOfferOnce({ day, blocked }: {
  /** The furthest day the customer's roadmap has reached. */
  day: number;
  /** Another popup on this screen is up; wait for it to go. */
  blocked: boolean;
}) {
  const isFocused = useIsFocused();
  const market = useMarket();
  const campaign = useStoreCampaign();
  const seen = useAppStore((s) => s.campaignPopupsSeen);
  const markSeen = useAppStore((s) => s.markCampaignPopupSeen);
  const { session } = useSession();
  const userId = session?.user.id;
  const profile = useProfile(userId);
  const [open, setOpen] = useState(false);
  const [ordering, setOrdering] = useState<StoreItemRow | null>(null);

  useEffect(() => {
    if (!isFocused || blocked || !campaign?.placement.roadmap || !userId) return;
    const key = `${userId}:${campaign.id}`;
    if (day < (campaign.placement.roadmapFromDay || CAMPAIGN_ROADMAP_DAY) || seen.includes(key)) return;
    markSeen(key);
    setOpen(true);
  }, [isFocused, blocked, campaign, userId, day, seen, markSeen]);

  if (!campaign) return null;
  return (
    <>
      <StoreCampaignPopup
        campaign={campaign}
        market={market}
        visible={open && isFocused}
        onClose={() => setOpen(false)}
        onOrder={(gift) => {
          setOpen(false);
          setOrdering(gift);
        }}
      />
      <OrderFormModal
        product={ordering}
        market={market}
        initialName={profile.data?.fullName}
        initialPhone={profile.data?.phone}
        onClose={() => setOrdering(null)}
      />
    </>
  );
}
