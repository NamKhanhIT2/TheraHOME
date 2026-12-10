// Popups shown when a customer opens the app — the "in-app message" that
// shopping and wallet apps greet you with (owner, 2026-12-10). Staff write
// them in the console's Popup tab (`app_popups`, migration
// 202612102100_app_popups.sql); src/components/AppPopup.tsx draws them.
//
// This file is the part with no React in it: which popup, if any, this
// customer is due on this launch. Kept pure so the rules can be read in one
// place and tested without a phone.
import type { StoreMarket } from '@/hooks/useMarket';

export type AppPopupLayout = 'image' | 'card';
export type AppPopupFrequency = 'once' | 'daily' | 'every_open';
export type AppPopupAudience = 'all' | 'activated' | 'not_activated';
export type AppPopupLinkKind = 'none' | 'screen' | 'url';

export interface AppPopup {
  id: string;
  market: StoreMarket | 'ALL';
  audience: AppPopupAudience;
  layout: AppPopupLayout;
  imageUrl: string | null;
  /** width / height of the picture; null = not measured. */
  imageAspect: number | null;
  title: string | null;
  body: string | null;
  ctaLabel: string | null;
  linkKind: AppPopupLinkKind;
  linkTarget: string | null;
  frequency: AppPopupFrequency;
  priority: number;
  startsAt: string;
  endsAt: string;
}

/** Where a `link_kind = 'screen'` popup can send the customer. The console
 * offers exactly these keys and the database refuses any other
 * (staff_save_app_popup); a key this build does not know — one added after
 * it shipped — opens nothing rather than a wrong screen. */
export const SCREEN_ROUTES = {
  home: '/home',
  roadmap: '/roadmap',
  store: '/store',
  community: '/community',
  chat_ai: '/chat/ai',
  chat_human: '/chat/human',
  appointments: '/appointments',
  referral: '/profile/referral',
  activate: '/activate',
  notifications: '/notifications',
} as const;

export type AppPopupScreen = keyof typeof SCREEN_ROUTES;

export function screenRoute(target: string | null): (typeof SCREEN_ROUTES)[AppPopupScreen] | null {
  return target && target in SCREEN_ROUTES ? SCREEN_ROUTES[target as AppPopupScreen] : null;
}

/** Remembered per phone, per account: `<user id>:<popup id>` → the moment it
 * was last shown, or MUTED once the customer chose "Không hiện lại". */
export const MUTED = 'muted';

export function seenKey(userId: string, popupId: string): string {
  return `${userId}:${popupId}`;
}

function sameLocalDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** Whether this customer may be shown `popup` now, by how often it repeats
 * and what this phone remembers of it. */
export function isDue(popup: AppPopup, seen: string | undefined, now: Date): boolean {
  if (seen === MUTED) return false;
  if (!seen) return true;
  if (popup.frequency === 'once') return false;
  if (popup.frequency === 'daily') {
    const last = new Date(seen);
    return Number.isNaN(last.getTime()) || !sameLocalDay(last, now);
  }
  return true;
}

/**
 * The one popup to show on this launch, or null.
 *
 * `activated` is null while the customer's roadmaps are still loading: a
 * popup aimed at one side of that line waits rather than guessing, and one
 * aimed at everybody does not. Several due → the highest priority, then the
 * one that started last (the newer message wins a tie).
 */
export function pickAppPopup(
  popups: AppPopup[],
  context: {
    userId: string;
    market: StoreMarket;
    activated: boolean | null;
    seen: Record<string, string>;
    now: Date;
  },
): AppPopup | null {
  const now = context.now.getTime();
  const due = popups.filter((popup) => {
    if (popup.market !== 'ALL' && popup.market !== context.market) return false;
    if (popup.audience === 'activated' && context.activated !== true) return false;
    if (popup.audience === 'not_activated' && context.activated !== false) return false;
    // The table only returns live rows, but the list is cached for a while:
    // one that ended since it was fetched must not appear.
    if (now < new Date(popup.startsAt).getTime() || now >= new Date(popup.endsAt).getTime()) return false;
    if (popup.layout === 'image' && !popup.imageUrl) return false;
    if (popup.layout === 'card' && !popup.title) return false;
    return isDue(popup, context.seen[seenKey(context.userId, popup.id)], context.now);
  });
  due.sort((a, b) => b.priority - a.priority || new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());
  return due[0] ?? null;
}
