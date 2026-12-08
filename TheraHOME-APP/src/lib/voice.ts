// Talking to the AI assistant: the phone's own speech recogniser turns what
// the customer says into text. Answers are NOT read aloud: the phone's voice
// did that for a few hours on 2026-12-04 and the owner took it out ("bỏ
// giọng đọc ai đi nghe hơi robot") — expo-speech went with it.
//
// What leaves the phone. Only TEXT reaches our servers and the AI provider —
// a spoken question is sent exactly like a typed one. The audio itself goes
// to whoever runs the phone's recogniser (Apple on iOS, Google on most
// Android phones), which may process it on their servers; that is said in
// the permission prompt and in the privacy policy (section 5.1). Nothing is
// recorded to a file, and nothing is listened to unless the mic button was
// just pressed.
//
// The recogniser is a native module added on 2026-12-04. A JS bundle running
// on an older binary must not crash on it, so it is loaded only if the binary
// has it — guarded on the exact name the library itself registers (CLAUDE.md,
// "Guarding an optional native module"):
//   expo-speech-recognition → requireNativeModule("ExpoSpeechRecognition")
// Without it the mic button is simply not drawn.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { useSharedValue, withTiming } from 'react-native-reanimated';
import { speechLocale } from '@/lib/aiActions';

type RecognitionLib = typeof import('expo-speech-recognition');

/* eslint-disable @typescript-eslint/no-require-imports */
const RECOGNITION: RecognitionLib | null = requireOptionalNativeModule('ExpoSpeechRecognition') ? require('expo-speech-recognition') : null;
/* eslint-enable @typescript-eslint/no-require-imports */

/** This binary can listen. */
export const VOICE_INPUT_AVAILABLE = RECOGNITION !== null;

/** Names the recogniser would otherwise hear as ordinary words. */
const BRAND_WORDS = ['TheraHOME', 'TheraNECK', 'TheraBACK', 'TheraAI', 'TheraNECK Plus', 'TheraNECK Pro'];

/** A customer who trails off should not hold the microphone open. */
const MAX_LISTEN_MS = 30_000;

/** Why listening produced nothing. */
export type VoiceInputProblem = 'permission' | 'unavailable' | 'no-speech' | 'failed';

/** iOS only: hand the audio session back to plain playback when listening
 * ends, so the orange "microphone in use" dot goes out and anything played
 * afterwards (a lesson video) is not left in record mode. */
function releaseMicrophoneSession() {
  if (Platform.OS !== 'ios' || !RECOGNITION) return;
  try {
    RECOGNITION.ExpoSpeechRecognitionModule.setCategoryIOS({ category: 'playback', categoryOptions: [], mode: 'default' });
  } catch {
    // The session belongs to whatever is playing; it will set its own.
  }
}

/**
 * One press-to-talk session at a time.
 *
 * `start()` asks for the microphone (and, on iOS, speech recognition) the
 * first time, then listens until the customer pauses — the recogniser
 * decides that — or `stop()` is called. Whatever was heard is handed to
 * `onHeard` once, when listening ends; `cancel()` ends it and hands over
 * nothing. `transcript` is the words so far, for showing in the composer.
 */
export function useVoiceInput(options: {
  language: string;
  onHeard: (text: string) => void;
  onProblem: (problem: VoiceInputProblem) => void;
}) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  // How loud the customer is right now, 0–1, for the orb that listens with
  // them. A shared value: it changes a dozen times a second and must not
  // re-render the chat each time.
  const level = useSharedValue(0);
  // The listeners are registered once; these keep them on the current props.
  const handlers = useRef(options);
  handlers.current = options;
  const heard = useRef('');
  const problem = useRef<VoiceInputProblem | null>(null);
  const cancelled = useRef(false);
  // True between start() and the recogniser's `end`, which covers the gap
  // before `start` fires — a second tap in that gap must not start twice.
  const active = useRef(false);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!RECOGNITION) return;
    const recognizer = RECOGNITION.ExpoSpeechRecognitionModule;
    const subscriptions = [
      recognizer.addListener('start', () => setListening(true)),
      recognizer.addListener('result', (event) => {
        heard.current = event.results[0]?.transcript ?? heard.current;
        setTranscript(heard.current);
      }),
      recognizer.addListener('volumechange', (event) => {
        // The library's scale is -2…10, with anything under 0 inaudible and
        // ordinary speech around 3–7.
        level.value = withTiming(Math.max(0, Math.min(1, event.value / 7)), { duration: 110 });
      }),
      recognizer.addListener('error', (event) => {
        if (event.error === 'aborted') return;
        problem.current =
          event.error === 'not-allowed' || event.error === 'service-not-allowed'
            ? 'permission'
            : event.error === 'no-speech'
              ? 'no-speech'
              : event.error === 'language-not-supported'
                ? 'unavailable'
                : 'failed';
      }),
      recognizer.addListener('end', () => {
        if (timeout.current) clearTimeout(timeout.current);
        timeout.current = null;
        active.current = false;
        setListening(false);
        setTranscript('');
        level.value = withTiming(0, { duration: 200 });
        releaseMicrophoneSession();
        const text = heard.current.trim();
        const failure = problem.current;
        heard.current = '';
        problem.current = null;
        if (cancelled.current) return;
        // Words win over an error: a network hiccup after the sentence was
        // already transcribed should still send the sentence.
        if (text) handlers.current.onHeard(text);
        else handlers.current.onProblem(failure ?? 'no-speech');
      }),
    ];
    return () => {
      cancelled.current = true;
      subscriptions.forEach((subscription) => subscription.remove());
      if (timeout.current) clearTimeout(timeout.current);
      if (active.current) {
        recognizer.abort();
        releaseMicrophoneSession();
      }
    };
  }, [level]);

  const start = useCallback(async () => {
    if (!RECOGNITION || active.current) return;
    const recognizer = RECOGNITION.ExpoSpeechRecognitionModule;
    active.current = true;
    cancelled.current = false;
    heard.current = '';
    problem.current = null;
    try {
      const permission = await recognizer.requestPermissionsAsync();
      if (!permission.granted) {
        active.current = false;
        handlers.current.onProblem('permission');
        return;
      }
      if (!recognizer.isRecognitionAvailable()) {
        active.current = false;
        handlers.current.onProblem('unavailable');
        return;
      }
      recognizer.start({
        lang: speechLocale(handlers.current.language),
        interimResults: true,
        continuous: false,
        maxAlternatives: 1,
        addsPunctuation: true,
        contextualStrings: BRAND_WORDS,
        volumeChangeEventOptions: { enabled: true, intervalMillis: 90 },
        // 'default', not the library's 'measurement': measurement mode turns
        // off the system's gain and leaves anything played afterwards quiet.
        iosCategory: { category: 'playAndRecord', categoryOptions: ['defaultToSpeaker', 'allowBluetooth'], mode: 'default' },
      });
      timeout.current = setTimeout(() => recognizer.stop(), MAX_LISTEN_MS);
    } catch {
      active.current = false;
      setListening(false);
      handlers.current.onProblem('failed');
    }
  }, []);

  /** Stop listening and use what was heard. */
  const stop = useCallback(() => {
    if (RECOGNITION && active.current) RECOGNITION.ExpoSpeechRecognitionModule.stop();
  }, []);

  /** Stop listening and throw away what was heard. */
  const cancel = useCallback(() => {
    if (!RECOGNITION || !active.current) return;
    cancelled.current = true;
    RECOGNITION.ExpoSpeechRecognitionModule.abort();
  }, []);

  return { available: VOICE_INPUT_AVAILABLE, listening, transcript, level, start, stop, cancel };
}
