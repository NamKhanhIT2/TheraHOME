// The video call button in a chat header. Video only since 2026-12-06 —
// voice calling was dropped (owner: "ko làm gọi voice nữa").
//
// Used from BOTH sides: the customer's support thread, where it is shown
// from the moment they book a visit until the visit is over (it rings only
// while the visit is open — app/chat/human.tsx decides, `start_call`
// enforces), and the staff thread screen, where only the two admin accounts
// get it, to call that customer back (`calleeId` set).
//
// It does not decide anything about the outcome. One tap creates the call row
// and navigates to the call screen, which renders whatever happened —
// ringing, answered, or 'busy' because the single support line is taken.
//
// Hidden rather than disabled on a build without the native LiveKit modules
// (see src/lib/livekit.ts): a button that cannot work should not be there.
import React from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme';
import { Icon } from '@/components/icons/Icon';
import { hapticConfirm } from '@/lib/haptics';
import { useStartCall } from '@/hooks/useCalls';
import { useVisitCall } from '@/hooks/useVisitCall';
import { isCallSupported } from '@/lib/livekit';
import { useI18n } from '@/lib/i18n';
import { getCallSession } from '@/lib/callSession';

export function CallButton({ threadId, calleeId, opensAt }: {
  threadId: string | undefined;
  /** Staff pass the customer they are calling. Omitted by the customer,
   * whose call rings the two admin accounts for their visit. */
  calleeId?: string | null;
  /** Customer side: set while their visit is booked but not open yet. The
   * button is shown anyway and a tap says when it opens. */
  opensAt?: string | null;
}) {
  return calleeId === undefined
    ? <CustomerCallButton threadId={threadId} opensAt={opensAt ?? null} />
    : <StaffCallButton threadId={threadId} calleeId={calleeId} />;
}

function CustomerCallButton({ threadId, opensAt }: { threadId: string | undefined; opensAt: string | null }) {
  const theme = useTheme();
  const { t } = useI18n();
  const visit = useVisitCall(threadId);
  if (!visit.supported) return null;
  return (
    <HeaderCallButton
      label={t('callVideoLabel')}
      busy={visit.pending}
      onPress={opensAt ? () => visit.notOpenYet(opensAt) : visit.call}
      tint={theme.colors.primary}
      background={theme.colors.primaryTint10}
    />
  );
}

function StaffCallButton({ threadId, calleeId }: { threadId: string | undefined; calleeId: string | null }) {
  const theme = useTheme();
  const { t } = useI18n();
  const startCall = useStartCall();
  const [supported] = React.useState(isCallSupported);
  if (!supported) return null;

  function place() {
    if (startCall.isPending || !calleeId) return;
    const current = getCallSession();
    if (current) {
      router.navigate({ pathname: '/call/[callId]', params: { callId: current.callId } });
      return;
    }
    hapticConfirm();
    startCall.mutate(
      { threadId: threadId ?? null, calleeId, media: 'video' },
      {
        onSuccess: (call) => router.push({ pathname: '/call/[callId]', params: { callId: call.id } }),
        onError: () => Alert.alert(t('callFailedTitle'), t('callFailedBody')),
      },
    );
  }

  return (
    <HeaderCallButton
      label={t('callVideoLabel')}
      busy={startCall.isPending}
      onPress={place}
      tint={theme.colors.primary}
      background={theme.colors.primaryTint10}
    />
  );
}

function HeaderCallButton({ label, busy, onPress, tint, background }: {
  label: string; busy: boolean; onPress: () => void; tint: string; background: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: background, opacity: pressed || busy ? 0.7 : 1 }]}
    >
      {busy ? <ActivityIndicator size="small" color={tint} /> : <Icon name="video" size={19} color={tint} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 38, height: 38, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
});
