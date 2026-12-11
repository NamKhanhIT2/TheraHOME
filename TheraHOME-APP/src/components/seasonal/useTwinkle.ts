import { useEffect } from 'react';
import { Easing, cancelAnimation, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { useReduceMotion } from '@/hooks/useReduceMotion';

/**
 * Two out-of-step glow levels for a string of bulbs: odd bulbs follow `a`,
 * even bulbs `b`, so the string breathes rather than blinking as one.
 * Slow and shallow on purpose (0.55 → 1, 1.6s), never a strobe.
 * Held at full with Reduce Motion on.
 */
export function useTwinkle(enabled = true): { a: SharedValue<number>; b: SharedValue<number> } {
  const reduceMotion = useReduceMotion();
  const a = useSharedValue(1);
  const b = useSharedValue(0.55);

  useEffect(() => {
    // Off (no season): no animation loop runs at all.
    if (!enabled || reduceMotion) {
      a.value = 1;
      b.value = 1;
      return;
    }
    const breathe = { duration: 1600, easing: Easing.inOut(Easing.sin) };
    a.value = withRepeat(withTiming(0.55, breathe), -1, true);
    b.value = withRepeat(withTiming(1, breathe), -1, true);
    return () => {
      cancelAnimation(a);
      cancelAnimation(b);
    };
  }, [a, b, enabled, reduceMotion]);

  return { a, b };
}
