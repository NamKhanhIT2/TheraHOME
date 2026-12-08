// "Gọi video" with the specialist, during a booked visit (owner, 2026-12-06).
//
// The in-app video call IS the visit now; the Google Meet room is only the
// fallback. One hook so the three places that offer the call — the visits
// screen, the Home card and the chat header — start it the same way and say
// the same thing when the server refuses.
//
// The server is the gate (`start_call`, see
// supabase/migrations/202612061000_video_call_is_the_appointment_room.sql):
// a customer may call only from ten minutes before one of their booked visits
// until five minutes after it, video only. The buttons mirror that window
// with `roomIsOpen`, so a refusal here means the clock moved under the
// screen, not that the button lied.
import { useState } from 'react';
import { Alert, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useStartCall } from '@/hooks/useCalls';
import { getCallSession } from '@/lib/callSession';
import { hapticConfirm } from '@/lib/haptics';
import { errorMessage } from '@/lib/errorMessage';
import { useI18n } from '@/lib/i18n';
import { isCallSupported } from '@/lib/livekit';
import { formatClock, formatDayNear } from '@/hooks/useAppointments';

export function useVisitCall(threadId?: string | null, options: { replace?: boolean } = {}) {
  const { t, language } = useI18n();
  const queryClient = useQueryClient();
  const startCall = useStartCall();
  const [supported] = useState(isCallSupported);

  /** Before the room opens the button is there (it shows from booking) but
   * explains instead of ringing: nobody is on the other end yet. */
  function notOpenYet(opensAt: string) {
    Alert.alert(t('callVideoLabel'), t('apptCallOpensAtBody', { time: `${formatDayNear(opensAt, language)} ${formatClock(opensAt)}` }));
  }

  function call() {
    if (startCall.isPending) return;
    // A call already running on this phone: go back to it rather than ring
    // a second time.
    const current = getCallSession();
    if (current) {
      router.navigate({ pathname: '/call/[callId]', params: { callId: current.callId } });
      return;
    }
    hapticConfirm();
    void askThenCall();
  }

  // The microphone and camera are asked for BEFORE the specialist's phone
  // rings, the way Messenger asks before it dials. They used to be asked for
  // only once the call was answered, so the specialist picked up to a
  // customer staring at two system dialogs — and a refused camera went
  // unnoticed. The microphone is required; without the camera the call goes
  // ahead with the customer's picture off.
  async function askThenCall() {
    const mic = await requestRecordingPermissionsAsync().catch(() => null);
    if (mic && !mic.granted) {
      Alert.alert(t('callFailedTitle'), t('callNeedsMic'), [
        { text: t('cancel'), style: 'cancel' },
        { text: t('openSettings'), onPress: () => void Linking.openSettings() },
      ]);
      return;
    }
    await ImagePicker.requestCameraPermissionsAsync().catch(() => null);
    place();
  }

  function place() {
    startCall.mutate(
      { threadId: threadId ?? null, media: 'video' },
      {
        // `replace` from the call screen's own "Gọi lại", so calling again
        // does not stack a second call screen on top of the first.
        onSuccess: (row) => (options.replace ? router.replace : router.push)({ pathname: '/call/[callId]', params: { callId: row.id } }),
        onError: (error: unknown) => {
          const message = errorMessage(error);
          if (message.includes('no_live_appointment')) {
            // The window closed (or the visit was cancelled) while the screen
            // was open. Refresh so the button disappears too.
            void queryClient.invalidateQueries({ queryKey: ['appointments'] });
            Alert.alert(t('callFailedTitle'), t('callNeedsVisit'));
            return;
          }
          Alert.alert(t('callFailedTitle'), t('callFailedBody'));
        },
      },
    );
  }

  return {
    /** False on a build without the native LiveKit modules; the Meet room is
     * then the only way in, exactly as before this change. */
    supported,
    call,
    notOpenYet,
    pending: startCall.isPending,
  };
}
