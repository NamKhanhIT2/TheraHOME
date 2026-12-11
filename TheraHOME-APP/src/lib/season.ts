// Seasonal skin (Noel 2026). A layer on top of the normal screens, never a
// replacement: with no season active, every screen draws exactly what it drew
// before this file existed, so "going back" is switching it off.
//
// Switched from WEB Admin → Nội dung ứng dụng (app_config), no build needed:
//   seasonal_theme        'noel' = on; empty or anything else = off
//   seasonal_theme_from   YYYY-MM-DD, first day shown (empty = at once)
//   seasonal_theme_until  YYYY-MM-DD, last day shown (empty = until switched off)
// Days are Vietnam days (UTC+7), so "until 2027-01-02" ends at midnight in
// Hà Nội, not in London. An unreadable date counts as off: a typo must not
// leave snow on every phone until someone notices.
//
// Preview: a bundle built with `EXPO_PUBLIC_SEASON=noel` (.env.local, then
// Metro --clear) is always on, whatever Admin says. Never ship one.
import { useEffect, useState } from 'react';
import { useAppConfig } from '@/hooks/useAppConfig';

export type Season = 'noel' | null;

const PREVIEW_SEASON: Season = process.env.EXPO_PUBLIC_SEASON === 'noel' ? 'noel' : null;

/** Today's date in Vietnam as YYYY-MM-DD. */
function vietnamToday(now: number): string {
  return new Date(now + 7 * 3600_000).toISOString().slice(0, 10);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Pure, so the window logic can be reasoned about without a phone. */
export function resolveSeason(theme: string, from: string, until: string, now: number): Season {
  if (theme.trim().toLowerCase() !== 'noel') return null;
  const f = from.trim();
  const u = until.trim();
  if ((f && !DATE.test(f)) || (u && !DATE.test(u))) return null;
  const today = vietnamToday(now);
  if (f && today < f) return null;
  if (u && today > u) return null;
  return 'noel';
}

/** The season plus whether it was read from the server yet (`ready`). Until
 * then it reads as off, which is right for drawing but must not drive a side
 * effect: the icon switch waits for `ready`, or a cold start with Noel on
 * would flip the icon to default and back, one iOS alert each way. */
export function useSeasonStatus(): { season: Season; ready: boolean } {
  const { get, isReady } = useAppConfig();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 10 * 60_000);
    return () => clearInterval(id);
  }, []);
  if (PREVIEW_SEASON) return { season: PREVIEW_SEASON, ready: true };
  return {
    season: resolveSeason(get('seasonal_theme'), get('seasonal_theme_from'), get('seasonal_theme_until'), now),
    ready: isReady,
  };
}

export function useSeason(): Season {
  return useSeasonStatus().season;
}
