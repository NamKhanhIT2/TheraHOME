import React, { useEffect, useRef, useState } from 'react';
import { AppState, LogBox, Platform, Text, View } from 'react-native';
import { NavigationBar } from 'expo-navigation-bar';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';
import {
  useFonts,
  Inter_200ExtraLight,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { PatrickHand_400Regular } from '@expo-google-fonts/patrick-hand';
import { ThemeProvider, homeGlassColors, useTheme } from '@/theme';
import { useSession } from '@/hooks/useSession';
import { useIsCallAnswerer } from '@/hooks/useWebRoles';
import { IncomingCallSheet } from '@/components/call/IncomingCallSheet';
import { OngoingCallBar } from '@/components/call/OngoingCallBar';
import { UpdateGate } from '@/components/UpdateGate';
import { useCallKeepBridge } from '@/hooks/useCallKeepBridge';
import '@/lib/callBackgroundTask';
import { useActivatedPrograms } from '@/hooks/usePrograms';
import { useAccessibleProgress } from '@/hooks/useAccessibleProgress';
import { useProfile, useUpdateProfile } from '@/hooks/useProfile';
import { useAppStore, type AppLanguage } from '@/store/useAppStore';
import { translate } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { scheduleDailyReminder, scheduleEveningReminder, registerLocalReminderInboxSync, backfillTodaysReminders } from '@/lib/pushNotifications';
import { Button } from '@/components/ui/Button';
import { AppSplashScreen, SPLASH_HOLDS_BOOT } from '@/components/onboarding/AppSplashScreen';
import { useOtaAutoReload } from '@/hooks/useOtaAutoReload';
import { useHomeWarmup } from '@/hooks/useHomeWarmup';
import { hydrateQueryCache, startQueryPersistence } from '@/lib/queryPersistence';
import { SiriEdgeGlow } from '@/components/motion/SiriEdgeGlow';

const LAST_LOGIN_TOUCH_MIN_INTERVAL_MS = 10 * 60 * 1000;
// Module-level, not a ref: on 2026-12-01 one iPhone on build 53 remounted
// the navigator about twenty times a second for five minutes, and a ref
// resets with every mount, so each one sent its own touch — 5,791 requests
// in one hour from one customer. A module variable survives remounts.
let lastLoginTouchAt = 0;

const queryClient = new QueryClient();

// Known-benign RN core noise: native-driven Animated values (e.g. Home's
// scroll parallax) can emit one update after their JS listeners are gone
// (unmount/tab switch/fast refresh). Nothing is wrong or leaking — see the
// long-standing facebook/react-native issue thread on this exact warning.
// Deliberately NOT "fixed" by adding a no-op JS listener: that would force
// native→JS traffic on every scroll frame just to silence a false alarm.
LogBox.ignoreLogs(['Sending `onAnimatedValueUpdate` with no listeners registered.']);

// Module-level, not component state: fixed once when this module first
// evaluates (real app boot), so a RootNavigator remount can't restart this
// clock and keep the splash screen stuck forever. Investigated a real case
// of this (2026-08-26, see login.tsx's `startOAuthOnboarding` fix) where a
// forced onboarding-state reset on every Google login raced RootNavigator's
// gate into repeated remounts — this alone can't prevent that class of bug,
// but it guarantees the splash can't hang indefinitely even if some other
// future edge case causes repeated remounts here.
const APP_BOOT_TIME = Date.now();
// Dev builds skip the enforced minimum: a Metro-connected launch often boots
// twice in a row (cached bundle first, then the freshly built one triggers a
// reload), and holding the full brand animation on each pass made startup
// feel like it "loads twice". Production keeps the branded minimum.
const MIN_SPLASH_MS = __DEV__ ? 0 : 1820;

type BlockedReason = 'locked' | 'expired' | 'deleted' | null;


function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const theme = useTheme();
  const { session, loading: sessionLoading } = useSession();
  const userId = session?.user.id;
  // Which calls ring here: the support line for staff, or calls addressed
  // to this person for everyone else.
  // Only the two admin accounts take customers' calls (2026-12-06); a CSKH-only
  // account must not see a ringing sheet it cannot answer.
  const isCallAnswerer = useIsCallAnswerer(userId);
  const profileQuery = useProfile(userId);
  const profile = profileQuery.data;
  const profileLoading = !!userId && profileQuery.isPending;
  // A signed-in session whose profile could NOT be fetched is not a signed-out
  // user. Without this the query's error left `profile` undefined, `authed`
  // false, and the whole patient stack unregistered — so `app/index.tsx` sent
  // the user to /login. A cold start with no network silently logged people
  // out of a perfectly valid session (audit 2026-09-16). Hold them on a retry
  // screen instead; the session is untouched and one tap resumes.
  const profileUnavailable = !!userId && profileQuery.isError;
  const updateProfile = useUpdateProfile(userId);
  const language = useAppStore((state) => state.language);
  const setLanguage = useAppStore((state) => state.setLanguage);
  const recoveringPassword = useAppStore((state) => state.recoveringPassword);
  const [blockedReason, setBlockedReason] = useState<BlockedReason>(null);
  const [minimumSplashElapsed, setMinimumSplashElapsed] = useState(() => Date.now() - APP_BOOT_TIME >= MIN_SPLASH_MS);
  // The brand splash is a COLD-LAUNCH cover, not a general "profile is
  // loading" spinner. Once the first boot has fully settled we latch this,
  // and never raise the full-screen splash again — so an in-app action that
  // mints a fresh session (finishing a sign-up, verifying a recovery code,
  // re-logging in) doesn't flash the splash over the auth screens on its way
  // to the next one. The onboarding/reset stacks render straight through the
  // brief profile-load instead (owner report 2026-09-08: "bỏ màn splash").
  const [initialSplashDone, setInitialSplashDone] = useState(false);
  // The splash is a timed piece now, not a spinner: it reports when it has
  // finished and the gate below waits for that as well as for the boot. In
  // development it is not waited on at all (see `SPLASH_HOLDS_BOOT`).
  const [splashPlayed, setSplashPlayed] = useState(!SPLASH_HOLDS_BOOT);

  useEffect(() => {
    if (minimumSplashElapsed) return;
    const remaining = MIN_SPLASH_MS - (Date.now() - APP_BOOT_TIME);
    const timeout = setTimeout(() => setMinimumSplashElapsed(true), Math.max(remaining, 0));
    return () => clearTimeout(timeout);
  }, [minimumSplashElapsed]);

  // True while the very first boot is still assembling (fonts, the restored
  // session, that session's profile, and the branded minimum). The gate below
  // raises the splash only until this settles once; `initialSplashDone` then
  // stays latched so later profile-loads never re-raise it.
  // Home's data is fetched from here, under the splash, and the splash waits
  // for it — otherwise the splash drops onto the app shell's near-white
  // background while Home builds itself, and then onto Home's own loading
  // state. Only on a signed-in boot: an onboarding user is not going to Home,
  // and the hook gives up after its own cap either way.
  // Last launch's answers, read off disk before anything can render Home.
  // The warm-up above can only start the network chain earlier; this one
  // removes it from the critical path entirely from the second launch on.
  const [cacheHydrated, setCacheHydrated] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void hydrateQueryCache(queryClient).finally(() => {
      if (!cancelled) setCacheHydrated(true);
    });
    const stop = startQueryPersistence(queryClient);
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  const homeWarm = useHomeWarmup(session?.user.id);
  const bootLoading =
    !fontsReady ||
    !cacheHydrated ||
    sessionLoading ||
    profileLoading ||
    !minimumSplashElapsed ||
    (!!session && !homeWarm);
  useEffect(() => {
    if (!bootLoading && splashPlayed) setInitialSplashDone(true);
  }, [bootLoading, splashPlayed]);
  // A downloaded OTA update goes into use while the splash is still up, or on
  // a return after a long absence, instead of on the next cold start.
  useOtaAutoReload(!initialSplashDone);
  // Failsafe. `AppSplashScreen` reports in off a plain timer, so the only way
  // this does not fire is the splash subtree throwing before it mounts one —
  // in which case the app must still open rather than sit on the brand
  // forever. Generous: the long cut is 13.8s.
  useEffect(() => {
    if (splashPlayed) return;
    const timeout = setTimeout(() => setSplashPlayed(true), 17_000);
    return () => clearTimeout(timeout);
  }, [splashPlayed]);
  // Latest reminder settings, read by the AppState 'active' handler below to
  // backfill today's local reminder(s) into the notification center on every
  // foreground — not just when settings/day/language actually change (see
  // the effect that populates it further down, and `backfillTodaysReminders`
  // in pushNotifications.ts for why a foreground-triggered check is what
  // actually fixes "reminder fired but never shows up in the inbox").
  const reminderSettingsRef = useRef<{
    dailyEnabled: boolean;
    dailyTime: string;
    eveningEnabled: boolean;
    eveningTime: string;
    language: AppLanguage;
    dayNumber?: number;
  } | null>(null);
  // Activation (claiming a contact, which also provisions every catalog
  // program) is no longer required to enter the app at all — only to unlock
  // the Roadmap tab's real content (see roadmap.tsx's own gate, which
  // computes this itself). `programsQuery` is still needed here for the
  // reminder-scheduling effect below (`currentDay`).
  const programsQuery = useActivatedPrograms(userId);
  // 'admin'/'cskh' TheraHOME-issued accounts are pure staff, not patients —
  // they never have a claimed contact or a real program, so they short-
  // circuit straight past the whole patient onboarding/country sequence
  // into the (staff) shell (see the Stack.Protected split below).
  const isStaffAccount = profile?.accountType === 'admin' || profile?.accountType === 'cskh';
  // Reaching the tabs only needs a session + a loaded profile that's past
  // onboarding/country — activation status plays no part in this anymore.
  const authed = !!session && !!profile;
  // Driven by the stored flag, not by account type. It used to also require
  // `!isTheraIssuedAccount`, which excluded EVERY admin-issued account and
  // so made the "Yêu cầu onboarding" switch in Admin do nothing at all —
  // the opposite of what that switch and this comment promised. Staff
  // (admin/cskh) are the only accounts that skip regardless: they have no
  // patient program to set up. Review accounts are created with the flag
  // already true, so App Review still lands straight in the app.
  const onboardingPending = authed && !isStaffAccount && profile?.onboardingCompleted === false;
  // Same shape: the stored flag decides. `admin-manage-account` always writes
  // country_confirmed = true for the accounts it creates, so they still skip
  // this; only a real signup that has not picked a region yet sees it.
  // Checked after onboardingPending so the intake questions come first.
  const countryPending = authed && !isStaffAccount && !onboardingPending && profile?.countryConfirmed === false;
  const inApp = authed && !onboardingPending && !countryPending && !blockedReason;

  // Android's system call screen — the only thing that rings a locked phone.
  // Armed for anyone signed in, since calls now go both ways. Sits below
  // `inApp`, which several auth checks above feed into.
  // Armed by the SESSION, not by `inApp`.
  //
  // `inApp` additionally waits for `profile`, which is a network fetch, so
  // gating the bridge on it put a server round trip between a ringing phone
  // and the code that turns answering into an `answer_call`. On the one
  // launch that matters most — a VoIP push waking the app on a locked phone
  // — that round trip has not finished when the call is answered, and the
  // answer goes nowhere. The bridge needs none of it: its two RPCs need a
  // session and nothing else.
  //
  // A blocked account still gets no bridge: it must not be able to take
  // calls at all.
  useCallKeepBridge(!!session && !blockedReason, inApp, isCallAnswerer);

  // Also doubles as the "last active" heartbeat the win-back notification
  // job reads (profiles.last_login_at) — a persisted session means most
  // opens never re-authenticate, so touching only on session-id change would
  // almost never fire after the first login. The AppState listener below
  // additionally touches it on every foreground, throttled client-side so a
  // user bouncing in and out doesn't spam the RPC.
  useEffect(() => {
    const activeUserId = session?.user.id;
    if (!activeUserId) return;
    const touch = () => {
      const now = Date.now();
      if (now - lastLoginTouchAt < LAST_LOGIN_TOUCH_MIN_INTERVAL_MS) return;
      lastLoginTouchAt = now;
      void (async () => {
        try {
          const { error } = await supabase.rpc('touch_last_login');
          if (error && __DEV__) console.warn('touch_last_login failed:', error);
        } catch (error) {
          if (__DEV__) console.warn('touch_last_login skipped while offline:', error);
        }
      })();
    };
    const runReminderBackfill = () => {
      const s = reminderSettingsRef.current;
      if (!s) return;
      void (async () => {
        try {
          await backfillTodaysReminders(activeUserId, s.dailyEnabled, s.dailyTime, s.eveningEnabled, s.eveningTime, s.language, s.dayNumber);
        } catch (error) {
          if (__DEV__) console.warn('Reminder inbox sync skipped while offline:', error);
        }
      })();
    };
    touch();
    runReminderBackfill();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        touch();
        runReminderBackfill();
      }
    });
    return () => sub.remove();
  }, [session?.user.id]);

  // Registered once (not per session change) — the listener itself reads
  // the *current* user id via this ref on every notification it receives,
  // rather than closing over a value from whenever it was registered.
  const userIdRef = useRef(userId);
  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);
  useEffect(() => {
    return registerLocalReminderInboxSync(() => userIdRef.current);
  }, []);

  // Refreshes the two local daily reminders with the user's current roadmap
  // day every time the app opens with an active program — see the comment
  // on `scheduleDailyReminder` for why this is needed (local notifications
  // can't self-update their content). Only depends on primitive values so it
  // re-fires exactly when something relevant actually changed (day advanced,
  // settings changed, language changed), not on every render.
  // ACCESSIBLE day, not raw calendar day — an IAP-locked, unpurchased
  // phase 3 caps this at 14, so the daily reminder never announces "ngày
  // thứ 15..28" for content the user can't open (per explicit request
  // 2026-09-04). Same source Home's "Ngày N/X" hero uses. With several
  // activated programs the reminder follows the one the user actually has
  // selected (falling back to the first), matching Home/Roadmap.
  const selectedProductIdForReminder = useAppStore((s) => s.selectedProductId);
  // Only PUBLISHED roadmaps can be reminded about — an owner of a device
  // whose roadmap is still "coming soon" has no day to be reminded of.
  const publishedPrograms = programsQuery.data?.filter((p) => p.product.roadmapPublished);
  const reminderProgram =
    publishedPrograms?.find((p) => p.productId === selectedProductIdForReminder) ?? publishedPrograms?.[0];
  const accessibleProgress = useAccessibleProgress(userId, reminderProgram);
  // undefined until the lock/purchase queries settle — the effect below
  // must not run on the provisional (possibly uncapped) value, because
  // backfillTodaysReminders writes a PERMANENT inbox row and dedupes per
  // day, so a wrong day number would stick.
  const currentDay = !accessibleProgress.isReady
    ? undefined
    : accessibleProgress.day > 0
      ? accessibleProgress.day
      : reminderProgram?.currentDay;
  useEffect(() => {
    if (!inApp || !profile || currentDay == null) return;
    reminderSettingsRef.current = {
      dailyEnabled: profile.dailyReminderEnabled,
      dailyTime: profile.dailyReminderTime,
      eveningEnabled: profile.eveningReminderEnabled,
      eveningTime: profile.eveningReminderTime,
      language: language as AppLanguage,
      dayNumber: currentDay,
    };
    void scheduleDailyReminder(profile.dailyReminderEnabled, profile.dailyReminderTime, language as AppLanguage, currentDay)
      .catch((error: unknown) => {
        if (__DEV__) console.warn('Daily reminder scheduling failed:', error);
      });
    void scheduleEveningReminder(profile.eveningReminderEnabled, profile.eveningReminderTime, language as AppLanguage)
      .catch((error: unknown) => {
        if (__DEV__) console.warn('Evening reminder scheduling failed:', error);
      });
    void backfillTodaysReminders(userId, profile.dailyReminderEnabled, profile.dailyReminderTime, profile.eveningReminderEnabled, profile.eveningReminderTime, language as AppLanguage, currentDay)
      .catch((error: unknown) => {
        if (__DEV__) console.warn('Reminder inbox backfill skipped while offline:', error);
      });
    // The deps below are the reminder FIELDS, deliberately, not `profile`:
    // the object gets a new identity on every background refetch, and
    // rescheduling the device's notifications that often is not free.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    inApp,
    userId,
    profile?.dailyReminderEnabled,
    profile?.dailyReminderTime,
    profile?.eveningReminderEnabled,
    profile?.eveningReminderTime,
    currentDay,
    language,
  ]);

  // A deleted account (delete_account sets profiles.deleted_at and bans the
  // auth row) must never stay in the app. The ban already blocks re-login, so
  // this only fires for a session that outlived the ban; sign out so the gate
  // falls back to onboarding rather than showing a scrubbed, empty shell.
  // Signing out hands the phone back to nobody in particular, so the
  // preferences that belonged to that ACCOUNT go with it — otherwise a
  // test account that picked Malaysia left the login screen, and the next
  // person to use the phone, in Malay (owner, 2026-10-26).
  //
  // Hooked to the auth event rather than to `session == null`, which is
  // also true for the whole of a cold start before the stored session is
  // read — resetting there would wipe the language on every launch.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== 'SIGNED_OUT') return;
      useAppStore.getState().clearAccountPreferences();
      // And the QUERY CACHE with it. It lives on the device while the data
      // in it belongs to one account: a few of its keys carry no user id at
      // all (a signed URL to a paid exercise clip), and every feed query
      // returns the viewer's own unapproved posts. Without
      // this, the next account to sign in on this phone reads them out of
      // cache before anything refetches (QA pass, 2026-10-30).
      queryClient.clear();
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Latched the first time this device ever holds a session, and never
  // cleared: it is what makes the auth stack open on sign-up for someone
  // who has just installed the app, and on sign-in for everybody else.
  useEffect(() => {
    if (session) useAppStore.getState().markSignedInOnce();
  }, [session]);

  // Signing out is right; doing it in silence is not. Until 2026-11-05 a
  // deleted account signed in for real, loaded its profile, and was dropped
  // back to a cleared login form with nothing said — indistinguishable from
  // a typo, so the person retypes a password that was never wrong. The
  // blocked screen says what happened first.
  useEffect(() => {
    if (!profile?.deletedAt) return;
    setBlockedReason('deleted');
    void supabase.auth.signOut().catch((e: unknown) => { if (__DEV__) console.warn('signOut (deleted) failed:', e); });
  }, [profile?.deletedAt]);

  useEffect(() => {
    if (!profile || blockedReason) return;
    // App Review accounts are never blocked or expired (per explicit
    // request 2026-09-03) — a reviewer hitting a lock screen mid-review is
    // an instant rejection. Revoke one by deleting the account instead.
    if (profile.accountType === 'review') return;
    const expired = !!profile.expiresAt && new Date(profile.expiresAt) < new Date();
    if (profile.locked || expired) {
      setBlockedReason(profile.locked ? 'locked' : 'expired');
      void supabase.auth.signOut().catch((e: unknown) => { if (__DEV__) console.warn('signOut failed:', e); });
    }
  }, [profile, blockedReason]);

  useEffect(() => {
    if (!sessionLoading && !profileLoading && onboardingPending) {
      router.replace('/questions');
    }
  }, [sessionLoading, profileLoading, onboardingPending]);

  useEffect(() => {
    if (!sessionLoading && !profileLoading && !onboardingPending && countryPending) {
      router.replace('/country');
    }
  }, [sessionLoading, profileLoading, onboardingPending, countryPending]);

  // Only trust `profile.language` once it's an actual deliberate choice
  // (country.tsx's confirm step, or the Account Settings picker — both set
  // `language_explicit: true` alongside it). Every profile row otherwise
  // defaults to 'vi' at creation regardless of the device's real locale —
  // syncing that unconditionally used to silently overwrite the client's
  // own device-locale-detected default (see useAppStore.ts) back to
  // Vietnamese for any account (including every pre-existing one) that has
  // never actually picked a language.
  // Read as plain values rather than off `profile` inside the effect, so the
  // dependency list can name exactly what it uses instead of the whole object
  // (which changes identity on every refetch).
  const profileLanguage = profile?.language;
  const profileLanguageExplicit = profile?.languageExplicit;
  const profileAccountType = profile?.accountType;
  const profileCountry = profile?.country;
  useEffect(() => {
    if (profileLanguageExplicit) {
      if (profileLanguage === 'vi' || profileLanguage === 'en' || profileLanguage === 'ms') {
        setLanguage(profileLanguage as AppLanguage, { auto: false });
      }
      return;
    }
    // Admin-issued accounts never see country.tsx (RootNavigator treats them
    // as inApp), so they never get `language_explicit` set and used to sit on
    // whatever this device had — a UK-market account read the app, and its
    // onboarding questionnaire, in Vietnamese. The market an Admin picked for
    // the account IS the deliberate choice here, so derive from it. Normal
    // accounts keep the device-locale default until the user picks for real.
    const fromMarket: AppLanguage | null =
      profileAccountType && profileAccountType !== 'normal' && profileCountry
        ? profileCountry === 'VN' ? 'vi' : profileCountry === 'US' ? 'en' : profileCountry === 'MALAY' ? 'ms' : null
        : null;
    if (fromMarket) setLanguage(fromMarket, { auto: false });

    // Then the sync in the other direction, which was missing entirely (owner
    // report, 2026-09-07: "ngôn ngữ ko đồng bộ" — an English UI getting
    // Vietnamese answers from the assistant).
    //
    // Until someone picks a language for real, the app reads what it decided
    // — the device locale, or the market above — off the store, while
    // `profiles.language` keeps whatever the row was created with. Everything
    // written on the SERVER reads that column and never the store:
    // chat-ai-reply's LANGUAGE RULE, the push dispatchers, the
    // system-notification templates. So a customer reading the app in English
    // was answered in Vietnamese, and their notifications arrived in
    // Vietnamese too. Two rows are in exactly that state today, plus one
    // admin-issued UK account still carrying language 'vi'.
    //
    // Writing `language` alone (never `language_explicit`) keeps this a
    // default, not a choice: the settings screen and country.tsx still own
    // the explicit flag, and this branch stops running the moment either sets
    // it. The profile refetch that follows makes the two equal, so it writes
    // once, not on every launch.
    const effective = fromMarket ?? language;
    if (profileLanguage && profileLanguage !== effective) {
      updateProfile.mutate(
        { language: effective },
        { onError: (e: unknown) => { if (__DEV__) console.warn('language sync failed:', e); } },
      );
    }
    // `updateProfile` is a stable mutation object; listing it re-runs this on
    // every render of the provider.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileLanguage, profileLanguageExplicit, profileAccountType, profileCountry, language, setLanguage]);

  if ((bootLoading || !splashPlayed) && !initialSplashDone) {
    return <AppSplashScreen onFinished={() => setSplashPlayed(true)} />;
  }

  if (profileUnavailable) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bgApp, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
        <StatusBar style={theme.dark ? 'light' : 'dark'} />
        <NavigationBar style={theme.dark ? 'light' : 'dark'} />
        <Text style={{ color: theme.colors.textPrimary, fontSize: 16, fontWeight: '600', textAlign: 'center', lineHeight: 24 }}>
          {translate(language, 'homeLoadErrorTitle')}
        </Text>
        <Text style={{ color: theme.colors.textSecondary, fontSize: 14, textAlign: 'center', lineHeight: 20 }}>
          {translate(language, 'checkNetworkRetry')}
        </Text>
        <Button loading={profileQuery.isFetching} onPress={() => { void profileQuery.refetch(); }}>
          {translate(language, 'retry')}
        </Button>
        {/* An escape hatch, so a profile row that can never load (a deleted or
            corrupted account) is not a permanent lock-in. */}
        <Text
          onPress={() => { void supabase.auth.signOut(); }}
          style={{ color: theme.colors.textMuted, fontSize: 14, paddingVertical: 8 }}
        >
          {translate(language, 'signOut')}
        </Text>
      </View>
    );
  }

  if (blockedReason) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bgApp, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 20 }}>
        <StatusBar style={theme.dark ? 'light' : 'dark'} />
        {/* Same idea at the bottom of the screen: Android draws the navigation
            buttons light by default, assuming a dark bar behind them. The tab bar
            paints that strip itself and in light mode it is pale, which left the
            buttons barely legible. No-op on iOS. */}
        <NavigationBar style={theme.dark ? 'light' : 'dark'} />
        <Text style={{ color: theme.colors.textPrimary, fontSize: 16, fontWeight: '600', textAlign: 'center', lineHeight: 24 }}>
          {translate(language, blockedReason === 'locked' ? 'accountLocked' : blockedReason === 'deleted' ? 'accountDeleted' : 'accountExpired')}
        </Text>
        <Button
          onPress={() => {
            setBlockedReason(null);
            router.replace('/login');
          }}
        >
          {translate(language, 'backLabel')}
        </Button>
      </View>
    );
  }

  return (
    // This background is visible for exactly one handoff: the frames between
    // the splash coming down and the first screen painting itself. For a
    // signed-in boot that screen is Home, which is dark — and `bgApp` is
    // near-white, which is the white flash in the owner's video (2026-10-24).
    // Everywhere else a screen paints its own background over this one.
    <View style={{ flex: 1, backgroundColor: inApp ? homeGlassColors.sky[4] : theme.colors.bgApp }}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <NavigationBar style={theme.dark ? 'light' : 'dark'} />
      {/* Android's native-stack default is a fade-and-scale, so tapping a
          roadmap day made the next screen bloom in place while the same tap
          on iOS pushed it in from the right. Matched to iOS on request.
          Scoped to Android: iOS already slides, and leaving it on `default`
          there keeps UIKit's own push/modal behaviour untouched. */}
      <Stack
        screenOptions={{
          headerShown: false,
          animation: Platform.OS === 'android' ? 'slide_from_right' : 'default',
          // app.json permits all four orientations as of 2026-11-11, because
          // ONE screen needs landscape — app/train/[dayId].tsx in television
          // mode. Info.plist has no notion of "this screen only", so
          // permitting it there permits it everywhere: every screen is
          // locked back to portrait here and that one screen opts out.
          // Without this line the iPad column and every phone layout start
          // rotating with the device.
          orientation: 'portrait',
        }}
      >
        {/* Stable cold-launch/deep-link entry. Kept outside every protected
            group so `/` always exists while auth/profile guards switch. */}
        <Stack.Screen name="index" />
        {__DEV__ ? <Stack.Screen name="dev/edge-glow" /> : null}
        {__DEV__ ? <Stack.Screen name="dev/splash" /> : null}
        <Stack.Protected guard={inApp && !isStaffAccount && !recoveringPassword}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="activate" />
          <Stack.Screen name="day/[dayId]" />
          <Stack.Screen name="paywall/[phaseId]" />
          <Stack.Screen name="subscription" />
          <Stack.Screen name="profile/index" />
          <Stack.Screen name="profile/edit" />
          <Stack.Screen name="profile/notifications-settings" />
          <Stack.Screen name="profile/apple-health" />
          <Stack.Screen name="profile/account" />
          <Stack.Screen name="profile/help" />
          <Stack.Screen name="profile/referral" />
          {/* transparentModal, not modal: the route itself draws nothing but
              DeleteAccountModal's own scrim, and a plain 'modal' puts the
              system's grey sheet underneath it — so the dark 78% scrim landed
              on grey and the whole dialog sat in a slab of the wrong colour
              (QA on device, 2026-11-02). Transparent lets Profile show
              through it, which is what a confirmation dialog should look
              like. */}
          <Stack.Screen name="profile/delete-account" options={{ presentation: 'transparentModal', animation: Platform.OS === 'android' ? 'slide_from_bottom' : 'fade' }} />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="community/profile/[userId]" />
          <Stack.Screen name="community/article/[articleId]" />
          {/* Full screen rather than a card: the composer is a whole screen's
            worth of work, and the sheet left a strip of the feed showing
            above it (owner, 2026-10-25). */}
        <Stack.Screen name="community/create" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="chat/ai" />
          <Stack.Screen name="chat/human" />
          <Stack.Screen name="appointments/index" />
          <Stack.Screen name="appointments/book" />
          <Stack.Screen name="quiz/[phaseId]" />
          <Stack.Screen name="trial/check" />
        </Stack.Protected>
        {/* Staff chat screens are reachable from BOTH shells (AssistantBubble
            shows the conversation list to staff inside (tabs) too), so they
            gate on being signed in rather than on a specific shell. */}
        <Stack.Protected guard={inApp}>
          <Stack.Screen name="chat/admin-conversations" />
          <Stack.Screen name="chat/admin-thread/[threadId]" />
          {/* Voice call — also reachable from both shells: the customer opens
              it from the chat header, CSKH from the incoming-call sheet in
              (staff)/_layout.tsx. A full-screen modal rather than a push, so
              it covers the tab bar the way a phone call covers the app. */}
          <Stack.Screen
            name="call/[callId]"
            options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom', gestureEnabled: false }}
          />
          {/* Shared, not patient-only: the staff moderation queue links
              straight to the reported post ((staff)/community.tsx). While
              this sat in the patient block, `isStaffAccount` unregistered it
              and "Xem nội dung bị báo cáo" navigated nowhere — the queue's
              only route to the content it is asking staff to judge. */}
          <Stack.Screen name="community/[postId]" />
        </Stack.Protected>
        {/* Purely-staff TheraHOME accounts (admin/cskh, no patient program)
            — a dedicated 3-tab shell (Chat/Cộng đồng/Thông báo), not the
            patient (tabs). See CLAUDE.md's CSKH-vs-dual-role-admin note. */}
        <Stack.Protected guard={inApp && isStaffAccount && !recoveringPassword}>
          <Stack.Screen name="(staff)" />
        </Stack.Protected>
        {/* Password reset: verifyOtp('recovery') makes a session, so the guards
            above would drop the user into the app before they set a new
            password. This flag holds the reset screen in front until they do,
            over whatever shell the session would otherwise show. */}
        <Stack.Protected guard={recoveringPassword}>
          <Stack.Screen name="reset-password" />
        </Stack.Protected>
        <Stack.Protected guard={!inApp}>
          <Stack.Screen name="(onboarding)" />
        </Stack.Protected>
        {/* Legal docs are reachable from onboarding (pre-auth) as well as
            Profile settings (post-auth), so this route is registered
            unconditionally rather than inside either Stack.Protected group. */}
        <Stack.Screen name="profile/legal/[doc]" options={{ presentation: 'modal', animation: Platform.OS === 'android' ? 'slide_from_bottom' : 'default' }} />
      </Stack>
      {/* Mounted HERE, above the Stack, and nowhere else.
          It used to live inside (tabs)/_layout.tsx and (staff)/_layout.tsx,
          which looked equivalent but is not: every chat screen is a route of
          THIS stack, pushed on top of those shells. With react-native-screens,
          a <Modal> belonging to a screen that is no longer on top renders
          BELOW the top screen — so a call arriving while the user was inside
          a conversation vibrated (the JS was running fine) and showed
          nothing, and only appeared once they backed out. Reported from the
          device, 2026-10-11. As a sibling of the Stack it is above every
          route, including the chat screens, the day detail and the profile. */}
      <IncomingCallSheet enabled={inApp} userId={userId} isStaff={isCallAnswerer} />
      {/* The minimised call, mounted here for the same reason as the sheet
          above: it has to float over every route, including the chat screens
          a user minimises a call in order to read. It renders nothing unless
          a call is actually running. */}
      <OngoingCallBar enabled={inApp} signedIn={!!session && !blockedReason} userId={userId} />
      {/* A root-level transition layer: unlike a glow nested in the day card,
          this survives the native push and can settle over the training
          screen instead of being clipped by the ScrollView. */}
      <SiriEdgeGlow />
      {/* Last, so a REQUIRED update covers everything — the call bar and the
          incoming-call sheet included. It renders nothing until somebody
          sets a threshold in WEB Admin, and it deliberately does not wait
          for a session: a binary too old to talk to the server is too old
          on the onboarding screens too. */}
      <UpdateGate />
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    // Only Home v3's big day numeral uses this weight; it is an ordinary
    // asset from the already-installed @expo-google-fonts/inter, so it costs
    // a download, not a native build.
    Inter_200ExtraLight,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    // The handwriting of the thank-you notes in the cold-launch splash.
    // Caveat, which the design names first, has no Vietnamese subset at all
    // — "Cổ đỡ hơn nhiều rồi" came out as a row of missing glyphs. Patrick
    // Hand is the design's own second choice and covers every string.
    PatrickHand_400Regular,
  });

  useEffect(() => {
    if (fontError && __DEV__) console.warn('Unable to load Inter fonts; using system fallback:', fontError);
  }, [fontError]);

  // React Query's focus refetching is a no-op in React Native until
  // `focusManager` is wired to AppState. Without it, admin-managed reference
  // data (the product list, a roadmap's phases) was fetched once per app
  // launch and never again — deleting a phase in WEB Admin left it on screen
  // for everyone who already had the app open, until they force-quit it
  // (owner-reported 2026-09-05). Registered here rather than at module scope:
  // a module-scope listener is never removed, and Fast Refresh leaves the old
  // one bound to a dead module instance.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      // 'inactive' (iOS only) is not leaving: it is the notification shade,
      // Control Center, a system sheet or a permission prompt over an app
      // that is still running. Counting it made every one of those re-read
      // the whole screen from the server. Really leaving goes on to
      // 'background'.
      if (state === 'inactive') return;
      focusManager.setFocused(state === 'active');
    });
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <RootNavigator fontsReady={fontsLoaded || !!fontError} />
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
