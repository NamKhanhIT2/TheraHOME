// When an over-the-air update that has finished downloading is put into use
// by restarting the JS, instead of waiting for the next cold start.
//
// Owner, 2026-12-11: customers do not know that an update needs the app
// closed and opened again, and iOS keeps an app in memory for days. Left to
// expo-updates alone (`checkAutomatically: ON_LOAD`, `fallbackToCacheTimeout:
// 0`), a fix reached a phone only after two cold starts.
//
// Two moments are safe to restart in, and only two:
//   boot   — the update finished downloading while the launch splash is
//            still up. Nothing has been shown yet, so nothing is lost; the
//            splash simply plays again.
//   resume — the app comes back after AWAY_BEFORE_RELOAD_MS in the
//            background. Whatever screen it was on is stale by then anyway.
// Never in the middle of use, never during a call or a training session,
// and never when the launch or the return was a notification tap or a deep
// link: a restart throws that destination away (expo-notifications hands a
// tap to the JS context that is running, and the next one does not get it).
//
// Pure: no React Native import, so tests/ota-reload.test.cjs runs it in node.

/** How long the app has to have been away before a return restarts it. */
export const AWAY_BEFORE_RELOAD_MS = 15 * 60_000;

/** The native launch check covers cold starts; an app that is only ever
 * resumed asks the server again at most this often. */
export const CHECK_INTERVAL_MS = 60 * 60_000;

/** A notification tap or deep link this recent means the return had
 * somewhere to go. */
export const INTENT_GRACE_MS = 5_000;

/** Screens a restart would cost something real on: a call, a training
 * session, a half-written post or chat message. */
const BUSY_PATHS = ['/call', '/train', '/trial', '/community/create', '/chat'];

export function isBusyPath(path: string | null | undefined): boolean {
  if (!path) return false;
  return BUSY_PATHS.some((busy) => path === busy || path.startsWith(`${busy}/`));
}

export interface ReloadInput {
  moment: 'boot' | 'resume';
  /** The update that is downloaded and waiting, or null. */
  pendingUpdateId: string | null;
  /** The update this JS came from. */
  runningUpdateId: string | null;
  /** The update a previous restart was made for (kept on disk). Restarting
   * for it again would mean the last restart did not take: stop rather than
   * loop. */
  lastTriedUpdateId: string | null;
  appActive: boolean;
  /** Resume only: how long the app was in the background. */
  awayMs: number;
  path: string | null;
  callRinging: boolean;
  /** Launched (boot) or brought back (resume) by a notification tap or a
   * deep link. */
  intent: boolean;
}

export function shouldReload(input: ReloadInput): boolean {
  const { pendingUpdateId } = input;
  if (!pendingUpdateId || pendingUpdateId === input.runningUpdateId) return false;
  if (pendingUpdateId === input.lastTriedUpdateId) return false;
  if (!input.appActive || input.callRinging || input.intent) return false;
  if (isBusyPath(input.path)) return false;
  if (input.moment === 'resume' && input.awayMs < AWAY_BEFORE_RELOAD_MS) return false;
  return true;
}
