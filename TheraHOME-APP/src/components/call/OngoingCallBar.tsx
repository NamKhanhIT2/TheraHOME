// The minimised call: a bar across the top saying a call is still running,
// with the time, and a way back into it.
//
// This is the other half of being able to leave the call screen. Without it
// a minimised call is an invisible one — still connected, still billing,
// still carrying someone's voice, with nothing on screen to say so. Every
// caller that lets you navigate away shows one of these, and for the same
// reason: a call you cannot see is a call you forget to end.
//
// It is also what keeps the call visible AFTER the app is left, not just
// after the call screen is: this component arms Android's picture-in-picture
// window (src/lib/callWindow.ts) for as long as a call exists, and draws the
// small view the system puts in it. The bar and that window are the same
// idea one step apart — a call you cannot see is a call you forget to end,
// whether you left the screen or the whole app.
//
// It is also the LAST of the three things that close a LiveKit room (see
// src/lib/callSession.ts). The other two react to this device acting — the
// red button, the room failing. This one watches the `calls` row over
// Realtime, so a call ended by the OTHER side while minimised is noticed
// here and nowhere else.
import React, { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { Icon } from '@/components/icons/Icon';
import { hapticConfirm } from '@/lib/haptics';
import { closeCallSession, openCallSession, useCallSession, type CallSession } from '@/lib/callSession';
import { dismissCall, syncCallMuted } from '@/lib/callkeep';
import { setProximityBlanking } from '@/lib/callScreen';
import {
  CALL_WINDOW_VIDEO_RATIO,
  CALL_WINDOW_VOICE_RATIO,
  armCallWindow,
  exitCallWindow,
  useCallWindowActive,
} from '@/lib/callWindow';
import { useRingtone } from '@/hooks/useRingtone';
import { useCallVideoTracks } from '@/components/call/CallVideo';
import { CallWindowView } from '@/components/call/CallWindowView';
import { useI18n } from '@/lib/i18n';
import {
  CALL_IS_OVER,
  RING_TIMEOUT_MS,
  formatCallDuration,
  useCall,
  useCallDuration,
  useCallTerminator,
  useCallerProfile,
} from '@/hooks/useCalls';

export function OngoingCallBar({ enabled, signedIn, userId }: {
  /** Whether a signed-in user is inside the app at all — decides whether the
   * bar is DRAWN. */
  enabled: boolean;
  /** Whether there is a session at all — decides whether the call is TORN
   * DOWN. Not `enabled`: on a cold start from a call answered on the lock
   * screen, `enabled` is false until the profile has loaded, and tearing the
   * call down in that gap dropped a call the user had just picked up, with
   * the other side left waiting (audit, 2026-12-06). */
  signedIn: boolean;
  userId: string | undefined;
}) {
  const session = useCallSession();
  const pathname = usePathname();
  // On the call screen itself there is nothing to minimise back TO.
  const onCallScreen = pathname?.startsWith('/call/') ?? false;

  // Signing out has to take the call with it. The room is attached to a
  // LiveKit identity minted for an account; leaving it connected after that
  // account has gone would keep billing for a call nobody can see or end.
  useEffect(() => {
    if (!signedIn && session) {
      dismissCall(session.callId);
      void closeCallSession();
    }
  }, [signedIn, session]);

  if (!session || !enabled) return null;
  return (
    <ActiveCall
      // Keyed so a second call gets fresh hooks rather than inheriting the
      // first one's Realtime subscription and duration tick.
      key={session.callId}
      callId={session.callId}
      userId={userId}
      session={session}
      hidden={onCallScreen}
    />
  );
}

/**
 * Split out so the hooks below run only while a call exists.
 *
 * `useCall` subscribes to Realtime and `useCallDuration` ticks every second;
 * neither should be doing anything for the 99% of the app's life when
 * nobody is on the phone. Keyed by call id at the mount site, so a second
 * call gets a fresh subscription rather than a stale one.
 */
function ActiveCall({ callId, userId, session, hidden }: {
  callId: string;
  userId: string | undefined;
  session: CallSession;
  hidden: boolean;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { data: callData, refetch: refetchCall } = useCall(callId);
  const call = callData ?? null;
  const terminate = useCallTerminator(callId);
  const seconds = useCallDuration(call?.answeredAt);
  const [ringExpired, setRingExpired] = useState(false);
  // True while Android is drawing this app as a floating window over
  // whatever the user went off to do.
  const inWindow = useCallWindowActive();

  const isCaller = !!call && call.callerId === userId;
  const peerIsSupport = !!call && isCaller && call.calleeId === null;
  const peerId = call ? (isCaller ? call.calleeId : call.callerId) : undefined;
  const peer = useCallerProfile(peerIsSupport ? undefined : peerId ?? undefined);

  const ending = session.state === 'ending';
  const isParticipant = !!call && (isCaller || call.answeredBy === userId);
  useRingtone(isCaller && call?.status === 'ringing' && !ending && !ringExpired, 'ringback');
  useEffect(() => {
    if (call?.status === 'accepted' && isParticipant && !ending) {
      void openCallSession(callId, call.media);
    }
  }, [call?.status, call?.media, callId, isParticipant, ending]);

  // Owned by the shell, including when the call screen is minimised. Check
  // the original deadline again on resume because mobile timers can pause.
  useEffect(() => {
    if (!isCaller || call?.status !== 'ringing' || ending) return;
    const remaining = () => RING_TIMEOUT_MS - (Date.now() - Date.parse(call.createdAt));
    const expire = () => {
      if (remaining() > 0) return;
      setRingExpired(true);
      void terminate('missed', 'timeout');
    };
    const timer = setTimeout(expire, Math.max(0, remaining()));
    const app = AppState.addEventListener('change', (state) => { if (state === 'active') expire(); });
    return () => { clearTimeout(timer); app.remove(); };
  }, [call?.status, call?.createdAt, isCaller, ending, terminate]);

  useEffect(() => {
    if (!ringExpired || call?.status !== 'ringing' || ending) return;
    const timer = setInterval(() => { void terminate('missed', 'timeout'); }, 5000);
    return () => clearInterval(timer);
  }, [ringExpired, call?.status, ending, terminate]);

  useEffect(() => {
    if (session.state === 'failed' || session.state === 'unsupported') {
      void terminate('ended', session.failureReason ?? 'connection_failed');
    }
  }, [session.state, session.failureReason, terminate]);

  useEffect(() => {
    if (session.state === 'reconnecting' && !session.remoteJoined) {
      // Check for an explicit hangup immediately, even if Realtime/polling
      // was suspended in the background. Otherwise allow peer recovery.
      void refetchCall();
    }
  }, [session.state, session.remoteJoined, refetchCall]);

  // Keep retrying a local hangup while offline; the UI/media stay ended.
  useEffect(() => {
    if (!ending) return;
    const timer = setInterval(() => { void terminate('ended', session.failureReason ?? 'hangup'); }, 5000);
    return () => clearInterval(timer);
  }, [ending, session.failureReason, terminate]);

  // A mute pressed INSIDE the app has to show on the system call screen too,
  // or the two disagree the moment the user looks at the one they did not
  // press. The opposite direction — iOS's own Mute button — is handled in
  // useCallKeepBridge, which is where system actions arrive.
  useEffect(() => {
    if (session.state !== 'live' && session.state !== 'reconnecting') return;
    syncCallMuted(callId, !session.micOn);
  }, [callId, session.micOn, session.state]);

  const tracks = useCallVideoTracks(session.room, session.state === 'live' || session.state === 'reconnecting');
  const atEar = session.state === 'live' && !session.speakerOn && !session.cameraOn && !tracks.remote;
  useEffect(() => {
    setProximityBlanking(atEar);
    return () => setProximityBlanking(false);
  }, [atEar]);

  // The safety net described at the top of the file: the far end hung up
  // while this phone was somewhere else in the app. Nothing on this device
  // acted, so nothing else would have closed the room.
  const over = !!call && CALL_IS_OVER.includes(call.status);
  useEffect(() => {
    if (over) {
      dismissCall(callId);
      void closeCallSession(callId);
    }
  }, [over, callId]);

  // ----------------------------------------------- the call outside the app
  //
  // Armed for as long as a call exists, disarmed the moment it does not.
  // Armed means "a Home press puts this app in a small floating window
  // instead of hiding it" — true of a call, and of nothing else in this
  // app, which is why the flag is held here rather than set once at
  // startup. The shape follows the call: a picture if there is one, a bar
  // if it is only a name and a timer.
  const windowRatio = tracks.remote || tracks.local
    ? CALL_WINDOW_VIDEO_RATIO
    : CALL_WINDOW_VOICE_RATIO;
  useEffect(() => {
    if (over) {
      // A call that ends while the user is in another app would otherwise
      // leave a window floating over their screen showing a conversation
      // that is finished, dismissable only by finding its X.
      armCallWindow(false);
      exitCallWindow();
      return;
    }
    armCallWindow(true, windowRatio);
  }, [over, windowRatio]);
  // Separate from the effect above, and with no dependencies, because this
  // one has to run on EVERY way out — a sign-out, a reload, the session
  // closing underneath. An app left armed shrinks itself every time the
  // user presses Home, forever.
  useEffect(() => () => {
    armCallWindow(false);
    exitCallWindow();
  }, []);

  // Tapping the floating window is how Android expands an app back to full
  // screen, and the thing the user tapped was a call — so that is where
  // they land, not on whatever screen happened to be underneath it when
  // they pressed Home.
  const wasInWindow = useRef(false);
  useEffect(() => {
    if (inWindow) {
      wasInWindow.current = true;
      return;
    }
    if (!wasInWindow.current) return;
    wasInWindow.current = false;
    if (over || ending) return;
    router.navigate({ pathname: '/call/[callId]', params: { callId } });
  }, [inWindow, over, ending, callId]);

  const name = peerIsSupport
    ? t('callSpecialistName')
    : (peer.data?.fullName ?? t('callLabel'));
  const status = ending ? t('callEnding')
    : call?.status === 'ringing' ? t('callRinging')
    : session.state === 'reconnecting' ? t('callReconnecting')
    : !session.remoteJoined ? t('callConnecting')
    : formatCallDuration(seconds);

  // The app IS the window — picture-in-picture shrinks this view tree, it
  // does not get its own — so while the window is up the call replaces
  // everything, including the call screen underneath it. Checked before
  // `hidden`, which only means "the full call screen is in front of me" and
  // is irrelevant at an inch tall.
  if (inWindow && !over) {
    return <CallWindowView name={name} status={status} track={tracks.remote} muted={!session.micOn} />;
  }

  // Rendered-but-hidden rather than unmounted while the call screen is up:
  // unmounting would drop the Realtime subscription above, which is the
  // very thing that has to keep watching.
  if (hidden || over) return null;

  return (
    <View style={[styles.wrap, { top: insets.top + 6 }]} pointerEvents="box-none">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Quay lại cuộc gọi với ${name}`}
        onPress={() => router.navigate({ pathname: '/call/[callId]', params: { callId } })}
        style={({ pressed }) => [styles.bar, {
          backgroundColor: theme.colors.success,
          opacity: pressed ? 0.9 : 1,
        }]}
      >
        <Icon name={session.micOn ? 'phone' : 'mic-off'} size={18} color="#fff" />
        <View style={styles.text}>
          <Text numberOfLines={1} style={[theme.type.captionSm, styles.label]}>{name}</Text>
          <Text style={[theme.type.captionSm, styles.label]}>{status}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kết thúc cuộc gọi"
          hitSlop={10}
          disabled={ending}
          onPress={(event) => { event.stopPropagation(); hapticConfirm(); void terminate('ended', 'hangup'); }}
          style={[styles.end, { backgroundColor: theme.colors.error }]}
        >
          <Icon name="phone-off" size={16} color="#fff" />
        </Pressable>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 8, paddingLeft: 14, paddingRight: 8,
    borderRadius: 999, alignSelf: 'stretch',
    // Enough lift to read as floating over whatever is behind it.
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
  text: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { color: '#fff', fontWeight: '600' },
  end: { width: 32, height: 32, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
});
