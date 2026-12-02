// Who sent this person? Runs once per app session after sign-in.
//
// The referral link (ad.therahomeai.com/moi/<code>) leaves the code where
// the freshly installed app can find it:
//   * Android: Google Play hands the link's `referrer` to the app on first
//     run (`getInstallReferrerAsync`).
//   * iPhone: the link page copies "TheraHOME <code>" to the clipboard when
//     the App Store button is tapped. The app reads the clipboard ONCE, and
//     only for an account created in the last day, because iOS shows a
//     "paste from…" notice when an app reads it.
//   * Neither: the server matches the network the link was opened from
//     (see `referral_on_signin`).
// The server decides whether any of this counts. This file only gathers
// the clues and sends them in a single request.
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { supabase } from '@/lib/supabase';

// Guarded on the names the libraries themselves load (CLAUDE.md rule):
// `requireNativeModule('ExpoApplication')` and `requireNativeModule('ExpoClipboard')`.
const APPLICATION: typeof import('expo-application') | null = requireOptionalNativeModule('ExpoApplication')
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- a guarded optional native module
    require('expo-application')
  : null;
const CLIPBOARD: typeof import('expo-clipboard') | null = requireOptionalNativeModule('ExpoClipboard')
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- a guarded optional native module
    require('expo-clipboard')
  : null;

const CODE_PATTERN = /TheraHOME\s*(TH[A-HJ-NP-Z2-9]{4})\b/i;
const sentForUser = new Set<string>();

/** A stable id for this phone: Android ID, or iOS identifierForVendor. */
export async function deviceId(): Promise<string | null> {
  if (!APPLICATION) return null;
  try {
    if (Platform.OS === 'android') return APPLICATION.getAndroidId() || null;
    if (Platform.OS === 'ios') return (await APPLICATION.getIosIdForVendorAsync()) ?? null;
  } catch {
    // No id is a missing clue, not an error.
  }
  return null;
}

async function codeClue(userId: string, accountCreatedAt: string | null): Promise<string | null> {
  const checkedKey = `referral-clue-checked:${userId}`;
  if (await AsyncStorage.getItem(checkedKey)) return null;
  const isNew = accountCreatedAt ? Date.now() - new Date(accountCreatedAt).getTime() < 24 * 3600_000 : false;
  if (!isNew) {
    await AsyncStorage.setItem(checkedKey, '1');
    return null;
  }
  let found: string | null = null;
  try {
    if (Platform.OS === 'android' && APPLICATION) {
      const referrer = await APPLICATION.getInstallReferrerAsync();
      const match = /therahome_ref=([A-Za-z0-9]+)/.exec(decodeURIComponent(referrer ?? ''));
      if (match) found = `TheraHOME ${match[1]}`;
    } else if (Platform.OS === 'ios' && CLIPBOARD && (await CLIPBOARD.hasStringAsync())) {
      const text = await CLIPBOARD.getStringAsync();
      const match = CODE_PATTERN.exec(text ?? '');
      if (match) found = `TheraHOME ${match[1]}`;
    }
  } catch {
    // A refused paste or a missing referrer is fine; the network match is
    // still tried on the server.
  }
  await AsyncStorage.setItem(checkedKey, '1');
  return found;
}

/** Fire-and-forget; safe to call on every launch. */
export function reportReferralOnSignin(userId: string, accountCreatedAt: string | null): void {
  if (sentForUser.has(userId)) return;
  sentForUser.add(userId);
  void (async () => {
    const [id, code] = await Promise.all([deviceId(), codeClue(userId, accountCreatedAt)]);
    const { error } = await supabase.rpc('referral_on_signin', {
      p_device_id: id ?? '',
      p_platform: Platform.OS,
      p_code: code ?? undefined,
    });
    if (error && __DEV__) console.warn('referral_on_signin failed:', error.message);
  })().catch(() => undefined);
}
