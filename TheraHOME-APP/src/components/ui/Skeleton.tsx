import React, { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Reanimated, {
  Easing,
  cancelAnimation,
  makeMutable,
  useAnimatedStyle,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { homeGlassColors, useTheme } from '@/theme';

/**
 * Placeholder blocks ("bones") for screens whose first paint would otherwise
 * be a bare spinner. The win is that the screen keeps its shape while data
 * loads, so nothing jumps when the real content lands — every screen's
 * skeleton is drawn in the shape of that screen, not as a stack of slabs.
 *
 * `tone="app"` is `bgCardAlt` on `bgCard`, for the light screens. `tone="glass"`
 * is a thin white film (`skeletonBone`) for the dark ones, so a bone takes the
 * colour of the sky or card under it. The dark screens used to borrow the
 * light pairing and painted near-white slabs on the blue (owner, 2026-12-10:
 * "đang ske kiểu 1 khối, 1 cục").
 *
 * Motion is ONE clock for the whole app and one animated view per section
 * (`SkeletonPulse`), never one per bone: the community feed once had to drop
 * its entrance animations for costing frames on release builds, and a
 * shimmer per block is exactly that cost again. Sections pass a `phase`, so
 * the breathing runs down the screen as a wave instead of the whole screen
 * blinking at once. OS Reduce Motion holds it still.
 */
export type SkeletonTone = 'app' | 'glass';

const PULSE_MS = 1600;
/** The lowest a section dims to. Lower reads as blinking, not breathing. */
const PULSE_FLOOR = 0.42;

// Shared by every pulse on screen, and only running while one is mounted.
const clock = makeMutable(0);
let pulses = 0;

function retainClock() {
  pulses += 1;
  if (pulses === 1) {
    clock.value = 0;
    clock.value = withRepeat(withTiming(1, { duration: PULSE_MS, easing: Easing.linear }), -1, false);
  }
}

function releaseClock() {
  pulses = Math.max(0, pulses - 1);
  if (pulses === 0) cancelAnimation(clock);
}

/**
 * Breathes its children. Wrap a section (a card, a row group), not a bone.
 * `phase` is a fraction of the cycle (0–1): a section further down the screen
 * passes a larger one, so it brightens a beat after the one above it.
 */
export function SkeletonPulse({
  children,
  phase = 0,
  style,
}: {
  children: React.ReactNode;
  phase?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    if (reduceMotion) return undefined;
    retainClock();
    return releaseClock;
  }, [reduceMotion]);

  const breathing = useAnimatedStyle(() => {
    if (reduceMotion) return { opacity: 1 };
    const wave = 0.5 + 0.5 * Math.cos(2 * Math.PI * (clock.value - phase));
    return { opacity: PULSE_FLOOR + (1 - PULSE_FLOOR) * wave };
  }, [reduceMotion, phase]);

  return <Reanimated.View style={[style, breathing]}>{children}</Reanimated.View>;
}

export function SkeletonBlock({
  width,
  height,
  radius,
  style,
  tone = 'app',
}: {
  width?: number | `${number}%`;
  height: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  tone?: SkeletonTone;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          width: width ?? '100%',
          height,
          // Text-line bones are pills by default: a 14pt bar with 8pt corners
          // reads as a box, a fully rounded one reads as a line of text.
          borderRadius: radius ?? height / 2,
          backgroundColor: tone === 'glass' ? homeGlassColors.skeletonBone : theme.colors.bgCardAlt,
        },
        style,
      ]}
    />
  );
}

/** A circle bone — avatars, icon wells, calendar days. */
export function SkeletonCircle({ size, tone = 'app', style }: { size: number; tone?: SkeletonTone; style?: StyleProp<ViewStyle> }) {
  return <SkeletonBlock width={size} height={size} radius={size / 2} tone={tone} style={style} />;
}

/** Card-shaped container the bones sit inside, so a skeleton lines up with
 * the real card it stands in for rather than floating on the page. On the
 * dark screens it is the same glass card the real content uses — fill and
 * hairline — so the frame does not change when the content lands. */
export function SkeletonCard({ children, style, tone = 'app' }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; tone?: SkeletonTone }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        tone === 'glass'
          ? {
              backgroundColor: homeGlassColors.surface,
              borderColor: homeGlassColors.hairline,
              borderWidth: 1,
              borderRadius: 20,
              padding: 16,
            }
          : {
              backgroundColor: theme.colors.bgCard,
              borderRadius: theme.radius.lg,
              padding: theme.cardPadding,
            },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** One list row: leading circle plus two text lines. Used by the screens whose
 * loading state stands in for a uniform list. */
export function SkeletonRow({ circle = 44, tone = 'app' }: { circle?: number; tone?: SkeletonTone }) {
  return (
    <View style={styles.row}>
      <SkeletonCircle size={circle} tone={tone} />
      <View style={styles.rowLines}>
        <SkeletonBlock width="62%" height={13} tone={tone} />
        <SkeletonBlock width="88%" height={11} tone={tone} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowLines: {
    flex: 1,
    gap: 8,
  },
});
