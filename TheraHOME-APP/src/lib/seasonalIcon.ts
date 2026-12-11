// Swaps the home-screen icon to the Noel one while the seasonal skin is on,
// and back when it ends (src/lib/season.ts decides). The icons themselves
// are registered by the `expo-alternate-app-icons` plugin in app.json, so a
// binary built before that plugin has no such module: the guard below then
// makes this a no-op, which is what lets this file ride an OTA to 1.0.6/1.0.7.
//
// Guarded on 'ExpoAlternateAppIcons', the exact string the library's own JS
// passes to requireNativeModule (CLAUDE.md: guard on the key the library
// reads, never the package name).
//
// When it switches:
// - iOS: only while the app is in front. iOS refuses the change from the
//   background, and it always shows its own "You have changed the icon"
//   alert, which nothing can suppress.
// - Android: only once the app goes to the background. The swap disables
//   the launcher alias the running task came from, and on several launchers
//   doing that in the foreground closes the app under the user's finger.
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { useSeasonStatus, type Season } from '@/lib/season';

interface IconModule {
  supportsAlternateIcons: boolean;
  getAppIconName(): string | null;
  setAlternateAppIcon(name: string | null): Promise<string | null>;
}

const iconModule = requireOptionalNativeModule<IconModule>('ExpoAlternateAppIcons');

/** The icon name app.json registers ("Noel"), or null for the default. */
function wantedIcon(season: Season): string | null {
  return season === 'noel' ? 'Noel' : null;
}

async function applyIcon(target: string | null): Promise<void> {
  if (!iconModule?.supportsAlternateIcons) return;
  try {
    if ((iconModule.getAppIconName() ?? null) === target) return;
    await iconModule.setAlternateAppIcon(target);
  } catch (error) {
    if (__DEV__) console.warn('seasonal icon switch failed:', error);
  }
}

/** Mount once, on a screen every signed-in customer reaches (Home). */
export function useSeasonalIcon(): void {
  const { season, ready } = useSeasonStatus();
  const target = wantedIcon(season);
  const targetRef = useRef(target);
  targetRef.current = target;

  useEffect(() => {
    // Not until app_config has arrived: see useSeasonStatus.
    if (!iconModule || !ready) return;
    if (Platform.OS === 'ios') {
      if (AppState.currentState === 'active') void applyIcon(target);
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') void applyIcon(targetRef.current);
      });
      return () => sub.remove();
    }
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') void applyIcon(targetRef.current);
    });
    return () => sub.remove();
  }, [target, ready]);
}
