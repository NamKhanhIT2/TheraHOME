import React, { useEffect } from 'react';
import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { ORB_SHADER } from '@/components/onboarding/splash/shaders';
import { PHOENIX_FULL, track } from '@/components/onboarding/splash/orbLife';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { splashColors } from '@/theme';

/**
 * The assistant's orb IS the splash orb (owner, 2026-12-08: "bê nguyên orb
 * như ở màn splash vào đi"): same shader, same palette, same breathing. The
 * splash's own life tracks (`PHOENIX_FULL`, from the moment it lands) are
 * played back and forth so it breathes forever without a jump, and the
 * violet lobe keeps turning on its own clock.
 *
 * On top of that, only two things answer the assistant:
 *  - the voice (`level`, 0–1) swells it and fills the bubble in;
 *  - `thinking` turns the lobe faster.
 *
 * It is drawn for the splash's light field; on a dark ground it would read
 * as a grey smudge, so the voice screen uses that field too.
 */
export type VoiceOrbMode = 'idle' | 'listening' | 'thinking';

const EFFECT = Skia.RuntimeEffect.Make(ORB_SHADER);

/** The shader draws the orb at 0.30 of its canvas in radius. */
export const VOICE_ORB_CANVAS = 1 / 0.6;

function rgb(hex: string): number[] {
  const c = Skia.Color(hex);
  return [c[0], c[1], c[2]];
}

const PALETTE = {
  uBlue: rgb(splashColors.orb.blue),
  uViolet: rgb(splashColors.orb.violet),
  uPink: rgb(splashColors.orb.pink),
  uCore: rgb(splashColors.orb.core),
};

const L = PHOENIX_FULL;
/** The stretch of the splash's life that is the living orb, after it lands. */
const LIFE_FROM = 1000;
const LIFE_SPAN = 2000;

export function VoiceOrb({ size, mode, level }: { size: number; mode: VoiceOrbMode; level?: SharedValue<number> }) {
  const reduceMotion = useReduceMotion();
  const canvas = size * VOICE_ORB_CANVAS;

  const live = useSharedValue(mode === 'listening' ? 1 : 0);
  const busy = useSharedValue(mode === 'thinking' ? 1 : 0);
  useEffect(() => {
    live.value = withTiming(mode === 'listening' ? 1 : 0, { duration: 350 });
    busy.value = withTiming(mode === 'thinking' ? 1 : 0, { duration: 350 });
  }, [mode, live, busy]);

  const time = useSharedValue(0);
  const turn = useSharedValue(160);
  const soft = useSharedValue(0);
  const ticker = useFrameCallback((frame) => {
    const dt = Math.min(frame.timeSincePreviousFrame ?? 16, 64) / 1000;
    const target = (level ? level.value : 0) * live.value;
    soft.value += (target - soft.value) * Math.min(1, dt * 6);
    time.value += dt;
    turn.value += dt * (60 + 140 * soft.value + 220 * busy.value);
  }, false);
  useEffect(() => {
    ticker.setActive(!reduceMotion);
  }, [ticker, reduceMotion]);

  const uniforms = useDerivedValue(() => {
    // Back and forth through the living stretch, so it never jumps.
    const phase = (time.value * 1000) % (2 * LIFE_SPAN);
    const life = LIFE_FROM + (phase < LIFE_SPAN ? phase : 2 * LIFE_SPAN - phase);
    return {
      uRes: [canvas, canvas],
      uTime: time.value,
      uFocus: 1,
      uHollow: 0,
      uBand: track(L.inner, life) - 0.12 * soft.value,
      uLean: track(L.lean, life),
      uInk: [track(L.blue, life) + 0.2 * soft.value, track(L.pink, life) + 0.2 * soft.value, track(L.seam, life)],
      uLobe: [(turn.value * Math.PI) / 180, (track(L.pinkArc, life) * Math.PI) / 360],
      ...PALETTE,
    };
  }, [canvas]);

  const style = useAnimatedStyle(() => {
    const phase = (time.value * 1000) % (2 * LIFE_SPAN);
    const life = LIFE_FROM + (phase < LIFE_SPAN ? phase : 2 * LIFE_SPAN - phase);
    return { transform: [{ scale: track(L.size, life) * (1 + 0.12 * soft.value) }] };
  });

  if (!EFFECT) return null;
  return (
    <Animated.View pointerEvents="none" style={[{ width: canvas, height: canvas }, style]}>
      <Canvas style={{ width: canvas, height: canvas }}>
        <Fill>
          <Shader source={EFFECT} uniforms={uniforms} />
        </Fill>
      </Canvas>
    </Animated.View>
  );
}
