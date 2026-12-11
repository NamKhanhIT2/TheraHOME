import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Tabs, router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useAppStore } from '@/store/useAppStore';
import { useSession } from '@/hooks/useSession';
import { registerUpsaleNotificationActions, syncPushTokenIfGranted } from '@/lib/pushNotifications';
import { ReminderPopup } from '@/components/ReminderPopup';
import { useAppointmentRemindersOnResume } from '@/hooks/useAppointments';
import { reportReferralOnSignin } from '@/lib/referralSignin';
import { ReferralIntroPopup, useReferralIntroDue } from '@/components/ReferralIntroPopup';
import { useActivatedPrograms } from '@/hooks/usePrograms';
import { AppPopupHost } from '@/components/AppPopup';

/**
 * Every tab paints its own floating glass bar now — Home, Lộ trình, Cửa hàng
 * and Cộng đồng each render `HomeGlassNav` inside their own screen, over
 * their own background. The shared opaque strip that used to live here, and
 * the per-route opt-outs that let it stand down one tab at a time, are gone
 * with the last of the light screens (2026-10-25).
 *
 * The navigator still needs a `tabBar`, so this is it.
 */
function NoTabBar() {
  return null;
}

/**
 * The one place a notification's `destination` becomes a tab. It used to be
 * written inline for `type: 'ad'` only, so every other kind that carries a
 * destination silently ignored it — see the water reminder below.
 *
 * `fallback` is what an unknown or missing destination means for that kind
 * of notification, which differs: an ad with nothing to point at is a store
 * ad, a reminder is about the programme.
 */
function tabFor(destination: unknown, fallback: '/home' | '/roadmap' | '/store'): '/home' | '/roadmap' | '/store' | '/community' {
  if (destination === 'home') return '/home';
  if (destination === 'roadmap') return '/roadmap';
  if (destination === 'store') return '/store';
  if (destination === 'community') return '/community';
  return fallback;
}

export default function TabsLayout() {
  // Reaching (tabs) at all already implies activation (root layout's guard).
  // The only first-run popup left here is ReminderPopup (morning/evening
  // reminder times + notification permission) — the country/region choice
  // now happens earlier, as its own gated screen in the onboarding stack
  // (app/(onboarding)/country.tsx, see RootNavigator's countryPending gate),
  // so by the time a user reaches the tabs there's nothing else to ask.
  const hasSeenReminderPrompt = useAppStore((s) => s.hasSeenReminderPrompt);
  const [reminderDoneThisSession, setReminderDoneThisSession] = useState(false);
  // The assistant bubble stays off the Community tab (per explicit request
  // 2026-09-04) — it overlapped the feed's action row; chat stays reachable
  // from every other tab.
  // Nothing in the tabs carries the blue assistant bubble any more: Home and
  // Lộ trình seat the mascot in their own floating bar, and the owner asked
  // for it off Cửa hàng and Cộng đồng too (2026-10-25). The chat entrances
  // live in the mascot's sheet and in Hồ sơ.
  const { session } = useSession();
  const userId = session?.user.id;
  // A visit staff cancelled must not still ring its 15-minute reminder.
  useAppointmentRemindersOnResume(userId);

  const showReminderPrompt = !hasSeenReminderPrompt && !reminderDoneThisSession;

  const accountCreatedAt = session?.user.created_at ?? null;

  // "Mời bạn bè" introduction: once per install, a day after this install's
  // first open AND past roadmap Day 1, never over another popup
  // (src/components/ReferralIntroPopup.tsx). The programs query is the one
  // the root layout already ran — read from cache, no extra request.
  const markFirstOpened = useAppStore((s) => s.markFirstOpened);
  useEffect(() => {
    if (userId) markFirstOpened();
  }, [userId, markFirstOpened]);
  const { data: activatedPrograms } = useActivatedPrograms(userId);
  const roadmapDay = Math.max(0, ...(activatedPrograms ?? []).map((p) => p.currentDay));
  const referralIntroDue = useReferralIntroDue(roadmapDay, !userId || showReminderPrompt);
  const [referralIntroClosed, setReferralIntroClosed] = useState(false);

  useEffect(() => {
    if (userId) {
      void syncPushTokenIfGranted(userId).catch((error: unknown) => {
        if (__DEV__) console.warn('Push-token sync skipped while offline:', error);
      });
    }
  }, [userId]);

  // Referral links (src/lib/referralSignin.ts): one request per session that
  // records this phone and, for a brand-new account, who sent it.
  useEffect(() => {
    if (userId) reportReferralOnSignin(userId, accountCreatedAt);
  }, [userId, accountCreatedAt]);

  useEffect(() => {
    void registerUpsaleNotificationActions().catch((error: unknown) => {
      if (__DEV__) console.warn('Notification actions are unavailable:', error);
    });
  }, []);

  // A cold launch from a notification tap delivers the SAME response through
  // both paths below — the listener and the getLastNotificationResponse
  // replay — so the destination was pushed onto the stack twice and backing
  // out landed on it again. Remember what has already been handled.
  const handledNotificationIds = useRef(new Set<string>());
  useEffect(() => {
    function openNotification(response: Notifications.NotificationResponse) {
      const responseId = response.notification.request.identifier;
      if (responseId) {
        if (handledNotificationIds.current.has(responseId)) return;
        handledNotificationIds.current.add(responseId);
      }
      const data = response.notification.request.content.data ?? {};
      if (typeof data.articleId === 'string') {
        router.push({ pathname: '/community/article/[articleId]', params: { articleId: data.articleId } });
      } else if (typeof data.postId === 'string') {
        router.push({
          pathname: '/community/[postId]',
          params: {
            postId: data.postId,
            ...(typeof data.commentId === 'string' ? { commentId: data.commentId } : {}),
            ...(typeof data.parentCommentId === 'string' ? { parentCommentId: data.parentCommentId } : {}),
          },
        });
      } else if (data.type === 'ad' && typeof data.voucherCampaignId === 'string') {
        // Gift voucher push (dispatch-upsell-campaigns): open the voucher in
        // the Store, the same as tapping its inbox row.
        router.push({ pathname: '/store', params: { voucher: data.voucherCampaignId } });
      } else if (data.type === 'ad') {
        // `itemId`: one product of the Store to land on (store.tsx `?item=`).
        const tab = tabFor(data.destination, '/store');
        if (tab === '/store' && typeof data.itemId === 'string' && data.itemId) {
          router.push({ pathname: '/store', params: { item: data.itemId } });
        } else {
          router.push(tab);
        }
      } else if (data.type === 'schedule' || data.type === 'water') {
        // The two purely device-scheduled reminders (training + water).
        // Neither had a branch of its own, so both fell through to the
        // final `else` and opened the roadmap: right by accident for
        // training, wrong for water, whose cup lives on Home. Proven on an
        // Android 16 emulator, 2026-11-05 — the notification said
        // `destination: 'home'` and nothing read it.
        router.push(tabFor(data.destination, '/roadmap'));
      } else if (data.type === 'blog') {
        router.push({ pathname: '/community', params: { filter: 'official', content: String(data.type) } });
      } else if (data.type === 'call') {
        // A dual-role admin can be rung here too. The call screen works
        // out from the row whether they are the caller or the staff, so
        // this one route serves both.
        if (typeof data.callId === 'string') router.push({ pathname: '/call/[callId]', params: { callId: data.callId } });
        else router.push('/chat/admin-conversations');
      } else if (data.type === 'appointment') {
        // Two kinds share this type. The customer's own 15-minute reminder
        // is scheduled on the phone (identifier `appointment-…`, see
        // src/hooks/useAppointments.ts) and opens their visits. A REMOTE
        // one only ever comes from notify-staff-alert to the staff listed in
        // `appointment_notify_recipients` — and those are dual-role accounts
        // living in this shell, whose own visits list is empty. Theirs opens
        // the conversations, where the booking's 📅 line is.
        router.push(responseId.startsWith('appointment-') ? '/appointments' : '/chat/admin-conversations');
      } else if (data.type === 'chat') {
        router.push('/chat/human');
      } else if (data.type === 'inactivity') {
        router.push('/home');
      } else if (data.type === 'roadmap_ready') {
        if (typeof data.productId === 'string') useAppStore.getState().selectProduct(data.productId);
        router.push('/roadmap');
      } else if (data.dayNumber != null && typeof data.productId === 'string') {
        router.push({ pathname: '/day/[dayId]', params: { dayId: String(data.dayNumber), productId: data.productId } });
      } else {
        router.push('/roadmap');
      }
    }

    const subscription = Notifications.addNotificationResponseReceivedListener(openNotification);
    void Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) {
          openNotification(response);
          void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
        }
      })
      .catch((error: unknown) => {
        if (__DEV__) console.warn('Unable to restore the last notification response:', error);
      });
    return () => subscription.remove();
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <Tabs tabBar={() => <NoTabBar />} screenOptions={{ headerShown: false }}>
        <Tabs.Screen name="home" />
        <Tabs.Screen name="roadmap" />
        <Tabs.Screen name="store" />
        <Tabs.Screen name="community/index" />
      </Tabs>
      {showReminderPrompt && userId ? (
        <ReminderPopup userId={userId} onDone={() => setReminderDoneThisSession(true)} />
      ) : null}
      {referralIntroDue && !referralIntroClosed ? <ReferralIntroPopup onClose={() => setReferralIntroClosed(true)} /> : null}
      {/* The launch popup staff write in the console's Popup tab: one per
          launch at most, on Home, and not on a launch where either popup
          above is due or has already been shown — never two in a row. */}
      <AppPopupHost
        userId={userId}
        activated={activatedPrograms ? activatedPrograms.length > 0 : null}
        blocked={showReminderPrompt || reminderDoneThisSession || referralIntroDue || referralIntroClosed}
      />
    </View>
  );
}
