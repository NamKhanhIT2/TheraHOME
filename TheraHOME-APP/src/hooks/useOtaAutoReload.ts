// Puts a downloaded OTA update into use without waiting for a cold start.
// The rules (when a restart is safe, and when it is not) are in
// src/lib/otaReload.ts; this is the glue to expo-updates, AppState and the
// router. Mounted once, in app/_layout.tsx's RootNavigator.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as Updates from 'expo-updates';
import { usePathname } from 'expo-router';
import { getSystemRingingCalls } from '@/lib/callkeep';
import { CHECK_INTERVAL_MS, INTENT_GRACE_MS, shouldReload } from '@/lib/otaReload';
import { splashColors } from '@/theme';

const TRIED_KEY = 'therahome:ota-reload-tried';
// A tap on a notification makes AppState 'active' and delivers the tap
// separately; this is how long to wait for the second before deciding.
const RESUME_SETTLE_MS = 1_500;

const ENABLED = Updates.isEnabled && !__DEV__;

function launchedFromNotification(): boolean {
  try {
    return Notifications.getLastNotificationResponse() != null;
  } catch {
    return false;
  }
}

export function useOtaAutoReload(bootSplashUp: boolean): void {
  const { isUpdatePending, downloadedUpdate } = Updates.useUpdates();
  const pendingId = isUpdatePending ? downloadedUpdate?.updateId ?? null : null;
  const pendingRef = useRef(pendingId);
  pendingRef.current = pendingId;
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  // Read once, before any decision: what the last restart was for, and
  // whether this launch came from a notification tap or a link.
  const [ready, setReady] = useState(false);
  const tried = useRef<string | null>(null);
  const launchIntent = useRef(false);
  useEffect(() => {
    if (!ENABLED) return;
    let cancelled = false;
    const fromTap = launchedFromNotification();
    void Promise.all([
      AsyncStorage.getItem(TRIED_KEY).catch(() => null),
      Linking.getInitialURL().catch(() => null),
    ]).then(([triedId, url]) => {
      if (cancelled) return;
      tried.current = triedId;
      launchIntent.current = fromTap || !!url;
      setReady(true);
    });
    return () => { cancelled = true; };
  }, []);

  const intentAt = useRef<number | null>(null);
  useEffect(() => {
    if (!ENABLED) return;
    const stamp = () => { intentAt.current = Date.now(); };
    const tap = Notifications.addNotificationResponseReceivedListener(stamp);
    const link = Linking.addEventListener('url', stamp);
    return () => { tap.remove(); link.remove(); };
  }, []);

  const reloading = useRef(false);
  const reload = useCallback(async (updateId: string) => {
    if (reloading.current) return;
    reloading.current = true;
    try {
      await AsyncStorage.setItem(TRIED_KEY, updateId);
      // The launch splash opens on this same field colour, so the restart
      // reads as the splash starting over rather than a white flash.
      await Updates.reloadAsync({
        reloadScreenOptions: { backgroundColor: splashColors.field, spinner: { enabled: false }, fade: true },
      });
    } catch {
      try {
        await Updates.reloadAsync();
      } catch {
        reloading.current = false;
      }
    }
  }, []);

  // Boot: the download finished while the splash is still up.
  useEffect(() => {
    if (!ENABLED || !ready || !bootSplashUp || !pendingId) return;
    const go = shouldReload({
      moment: 'boot',
      pendingUpdateId: pendingId,
      runningUpdateId: Updates.updateId,
      lastTriedUpdateId: tried.current,
      appActive: AppState.currentState === 'active',
      awayMs: 0,
      path: pathRef.current,
      callRinging: getSystemRingingCalls().length > 0,
      intent: launchIntent.current,
    });
    if (go) void reload(pendingId);
  }, [ready, bootSplashUp, pendingId, reload]);

  // Resume: restart if an update is waiting and the app was away long
  // enough; otherwise ask the server now and then, so an app that is only
  // ever resumed still finds out about an update.
  const lastCheck = useRef(Date.now());
  useEffect(() => {
    if (!ENABLED) return;
    let backgroundAt: number | null = null;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        backgroundAt = Date.now();
        clearTimeout(settle);
        return;
      }
      if (state !== 'active' || backgroundAt === null) return;
      const awayMs = Date.now() - backgroundAt;
      backgroundAt = null;
      clearTimeout(settle);
      settle = setTimeout(() => {
        const now = Date.now();
        const updateId = pendingRef.current;
        const go = shouldReload({
          moment: 'resume',
          pendingUpdateId: updateId,
          runningUpdateId: Updates.updateId,
          lastTriedUpdateId: tried.current,
          appActive: AppState.currentState === 'active',
          awayMs,
          path: pathRef.current,
          callRinging: getSystemRingingCalls().length > 0,
          intent: intentAt.current !== null && now - intentAt.current < INTENT_GRACE_MS + RESUME_SETTLE_MS,
        });
        if (go && updateId) {
          void reload(updateId);
          return;
        }
        if (updateId || now - lastCheck.current < CHECK_INTERVAL_MS) return;
        lastCheck.current = now;
        void Updates.checkForUpdateAsync()
          .then((result) => (result.isAvailable ? Updates.fetchUpdateAsync() : null))
          .catch(() => {});
      }, RESUME_SETTLE_MS);
    });
    return () => {
      clearTimeout(settle);
      sub.remove();
    };
  }, [reload]);
}
