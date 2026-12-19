import type { Query } from '@tanstack/react-query';
import { localDateString } from '@/lib/localDate';

/**
 * How long a customer's OWN rows (programme, days, pain, water, profile…)
 * may be reused before the app asks the server again.
 *
 * With TanStack's default of 0, every return to the app re-read all of them.
 * Measured 16–19/12/2026 (pg_stat_statements): `user_programs`, read with no
 * staleTime, 1,762 times; `products`, read by the same screens with five
 * minutes, 496. Each request is one line of Supabase Log Ingestion, whose
 * Free quota is 1 GB a month.
 *
 * This is safe only because everything the customer does to these rows
 * invalidates its query, and `invalidateQueries` ignores staleTime. A new
 * mutation on one of them MUST invalidate too, or its result stays hidden for
 * up to five minutes.
 *
 * Never use it for a query fed by `useRealtimeSync` (chat, calls,
 * notifications, community): that hook skips its own refetch on return to
 * the app because it counts on the default of 0.
 */
export const OWN_DATA_FRESH_MS = 5 * 60_000;

/** Anything older than this launch came from the disk copy
 * (queryPersistence.ts), not from the server. */
const LAUNCHED_AT = Date.now();

type AnyQuery = Pick<Query<any, any, any, any>, 'state'>;

function freshMs(updatedAt: number, now: number, launchedAt: number): number {
  // Force-quitting and reopening always asks the server: it is what support
  // tells a customer to do after changing something on their account.
  if (updatedAt < launchedAt) return 0;
  // "Today's day" is worked out when the rows are read, so yesterday's answer
  // is wrong one second after midnight however recent it is.
  if (localDateString(new Date(updatedAt)) !== localDateString(new Date(now))) return 0;
  return OWN_DATA_FRESH_MS;
}

/** `staleTime` for a customer's own rows. */
export function ownDataStaleTime(query: AnyQuery): number {
  return freshMs(query.state.dataUpdatedAt, Date.now(), LAUNCHED_AT);
}

/** Same, but an EMPTY list is never fresh: somebody whose device support has
 * just activated must see it the moment they come back to the app. */
export function ownListStaleTime(query: AnyQuery): number {
  const data = query.state.data as unknown;
  return Array.isArray(data) && data.length > 0 ? ownDataStaleTime(query) : 0;
}

export const __test = { freshMs };
