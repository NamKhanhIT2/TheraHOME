// The two sounds of the training screen — see src/lib/poseCue.ts for WHEN
// they play; this file is only the speakers.
//
// Both are synthesised (two sine notes each, generated in-repo like the
// ringtone) so they ship with the app and carry no licence:
//   pose-good.wav    E5 → A5, rising. "That is it."
//   pose-adjust.wav  A4 → E4, falling and softer. "Look up."
// Rising for right and falling for wrong is the one convention every phone,
// game and appliance already taught the customer.
import { useCallback, useEffect } from 'react';
import { requireOptionalNativeModule } from 'expo-modules-core';
import type { Cue } from '@/lib/poseCue';

// The name expo-audio registers, not its package or class name (CLAUDE.md).
// A binary built before expo-audio simply trains in silence.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const EXPO_AUDIO = requireOptionalNativeModule('ExpoAudio') ? require('expo-audio') : null;

const GOOD = require('../../assets/sounds/pose-good.wav');
const ADJUST = require('../../assets/sounds/pose-adjust.wav');

// THE CUE MUST NOT END THE CLIP.
//
// expo-audio deactivates the app's audio session a tenth of a second after
// one of its players finishes, unless that player was made with
// `keepAudioSessionActive` (AudioModule.swift, `onPlaybackComplete` →
// `deactivateSession`). The session is the APP's, not expo-audio's: the
// specialist's clip is playing through it, in expo-video, and iOS answers a
// deactivation by pausing whatever is still running. So the first "ting" of
// a session stopped the demonstration dead about two seconds in, with the
// score still counting against a frozen frame (seen on the iPhone,
// 2026-12-07).
//
// It went unnoticed for a month because the cues almost never played: they
// wait for `tracking === 'ok'`, and the comparator called nearly every frame
// of a side-on clip 'partial' until that was fixed the same day.
const PLAYER_OPTIONS = { keepAudioSessionActive: true };

interface AudioPlayerLike {
  volume: number;
  play: () => void;
  seekTo: (seconds: number) => unknown;
}

/**
 * @param active  true while a session is being scored. The audio session is
 *                only reconfigured for that long.
 * @returns       a stable function that plays one cue.
 */
export function usePoseCues(active: boolean): (cue: Cue) => void {
  // EXPO_AUDIO is a module-level constant, so the hooks below are called the
  // same way on every render of a given build.
  /* eslint-disable react-hooks/rules-of-hooks */
  const good: AudioPlayerLike | null = EXPO_AUDIO ? (EXPO_AUDIO.useAudioPlayer(GOOD, PLAYER_OPTIONS) as AudioPlayerLike) : null;
  const adjust: AudioPlayerLike | null = EXPO_AUDIO ? (EXPO_AUDIO.useAudioPlayer(ADJUST, PLAYER_OPTIONS) as AudioPlayerLike) : null;
  /* eslint-enable react-hooks/rules-of-hooks */

  useEffect(() => {
    if (!active || !EXPO_AUDIO) return;
    // MIX, never take focus: the specialist is talking on this same screen
    // (the clip plays with sound, owner 2026-10-17) and a cue that ducked or
    // paused them would cost more than it tells. And audible with the
    // ring/silent switch off, because the clip already is — a cue that the
    // switch mutes while the voice carries on is a cue nobody ever hears.
    void EXPO_AUDIO.setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'mixWithOthers',
      shouldPlayInBackground: false,
    }).catch(() => undefined);
    return () => {
      void EXPO_AUDIO.setAudioModeAsync({
        playsInSilentMode: false,
        interruptionMode: 'mixWithOthers',
        shouldPlayInBackground: false,
      }).catch(() => undefined);
    };
  }, [active]);

  return useCallback(
    (cue: Cue) => {
      const player = cue === 'good' ? good : adjust;
      if (!player) return;
      try {
        // Under the voice, not over it.
        player.volume = cue === 'good' ? 0.8 : 0.7;
        void player.seekTo(0);
        player.play();
      } catch {
        // Player torn down mid-session; the screen still shows the verdict.
      }
    },
    [good, adjust],
  );
}
