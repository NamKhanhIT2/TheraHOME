import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Reanimated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { noelColors } from '@/theme';
import { useReduceMotion } from '@/hooks/useReduceMotion';

/**
 * Falling snow for the Noel skin (src/lib/season.ts).
 *
 * Plain dots, no blur and no SVG filter: a filter draws nothing on iOS and a
 * live blur cost Home one frame in four (docs/home-ui-rules.md, rules 12 and
 * 21). Every flake is one tiny view moved on the UI thread. It takes no taps,
 * and it fades in at the top of its box and out at the bottom, so the caller
 * decides where it may be seen by sizing the box, never by laying it under
 * the header or the nav.
 *
 * With Reduce Motion on, the flakes stay where they are.
 */

interface Flake {
  x: number; // 0..1 across the box
  phase: number; // 0..1, where in its fall it starts
  size: number;
  opacity: number;
  duration: number; // ms for one fall
  sway: number; // pt either side
  swayTurns: number; // side-to-side swings per fall
}

/** Fixed seed: the same flakes every launch, so a screenshot is repeatable. */
function makeFlakes(count: number): Flake[] {
  let seed = 20261224;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  return Array.from({ length: count }, () => {
    const near = rand() < 0.3; // a few larger, nearer flakes
    return {
      x: rand(),
      phase: rand(),
      size: near ? 3.2 + rand() * 1.6 : 1.6 + rand() * 1.4,
      opacity: near ? 0.75 : 0.4 + rand() * 0.3,
      duration: (near ? 9000 : 13000) + rand() * 6000,
      sway: 6 + rand() * 12,
      swayTurns: 1 + rand() * 1.5,
    };
  });
}

function SnowFlake({ flake, width, height, still, color }: { flake: Flake; width: number; height: number; still: boolean; color: string }) {
  const t = useSharedValue(flake.phase);

  useEffect(() => {
    if (still) {
      t.value = flake.phase;
      return;
    }
    // Finish the fall it started in, then loop from the top forever.
    t.value = withSequence(
      withTiming(1, { duration: flake.duration * (1 - flake.phase), easing: Easing.linear }),
      withRepeat(
        withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: flake.duration, easing: Easing.linear })),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(t);
  }, [flake, still, t]);

  const style = useAnimatedStyle(() => {
    const p = t.value;
    // In over the first 10% of the fall, out over the last 15%.
    const fade = Math.min(1, p / 0.1, (1 - p) / 0.15);
    return {
      opacity: flake.opacity * Math.max(0, fade),
      transform: [
        { translateX: flake.x * width + Math.sin(p * Math.PI * 2 * flake.swayTurns) * flake.sway },
        { translateY: p * height },
      ],
    };
  });

  return (
    <Reanimated.View
      style={[
        styles.flake,
        { width: flake.size, height: flake.size, borderRadius: flake.size / 2, backgroundColor: color },
        style,
      ]}
    />
  );
}

export function Snowfall({
  count = 35,
  color = noelColors.snow,
  style,
}: {
  count?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const reduceMotion = useReduceMotion();
  const flakes = useMemo(() => makeFlakes(count), [count]);
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, style]}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (!box || box.width !== width || box.height !== height) setBox({ width, height });
      }}
    >
      {box
        ? flakes.map((flake, index) => (
            <SnowFlake key={index} flake={flake} width={box.width} height={box.height} still={reduceMotion} color={color} />
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flake: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
});
