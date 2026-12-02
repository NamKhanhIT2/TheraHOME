// The free-trial funnel log, `public.app_events`.
//
// One small insert per step a person takes: tapped "Dùng thử", tapped buy,
// placed an order. It is never read back by the app. The WEB console reads
// it through `trial_funnel_overview()` to count people per step.
//
// Egress discipline (docs/feature-notes.md, 2026-11): nothing here polls or
// retries. A failed insert is dropped, because a missing funnel row costs
// less than a stuck screen. `once` keys are remembered per app session, so
// re-renders and back-and-forth navigation do not multiply rows.
import { supabase } from '@/lib/supabase';
import type { Json } from '@/types/database';

export type AppEventName =
  | 'trial_tapped'
  | 'neck_check_done'
  | 'trial_day_done'
  | 'trial_completed'
  | 'buy_tapped'
  | 'order_placed';

const sentThisSession = new Set<string>();

/**
 * @param once a key; the event is sent at most once per app session for it.
 *   Defaults to the event name, so `logEvent('trial_tapped')` is one row per
 *   launch however many times the button is pressed. Pass `false` to log
 *   every call.
 */
export function logEvent(name: AppEventName, props: Record<string, Json> = {}, once: string | false = name): void {
  if (once !== false) {
    if (sentThisSession.has(once)) return;
    sentThisSession.add(once);
  }
  void (async () => {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) return;
    const { error } = await supabase.from('app_events').insert({ user_id: userId, name, props });
    if (error && __DEV__) console.warn(`app_events ${name} not recorded:`, error.message);
  })().catch(() => undefined);
}
