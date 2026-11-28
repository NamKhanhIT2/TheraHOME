import React, { useMemo } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { easeOut, span } from './timeline';

/**
 * Text that arrives one unit at a time — a letter, or a word for a sentence —
 * each rising a few points out of nothing as it fades up, and leaves the same
 * way, staggered. This is the Sword reference's wordmark beat (owner,
 * 2026-11-10: "làm hiệu ứng phần chữ đẹp hơn như video"), done without the
 * blur the web design leans on, which React Native has no per-view version
 * of: rise + fade + a settle in scale reads as the same soft focus-pull.
 *
 * Every unit is its own animated view on the shared clock, so a 15-letter
 * line is 15 tiny styles — fine, there are never more than two of these on
 * screen at once.
 */

export interface RevealPiece {
  readonly text: string;
  readonly style?: StyleProp<TextStyle>;
}

interface Unit {
  readonly text: string;
  readonly style?: StyleProp<TextStyle>;
}

function split(pieces: readonly RevealPiece[], by: 'letter' | 'word'): Unit[] {
  const units: Unit[] = [];
  for (const piece of pieces) {
    if (by === 'letter') {
      // `Array.from` walks code points, so a precomposed Vietnamese letter
      // (ộ, ữ) stays one unit instead of splitting off its diacritic.
      for (const ch of Array.from(piece.text)) units.push({ text: ch, style: piece.style });
    } else {
      // Each word carries the space after it. A space must not be a unit of
      // its own: it would take a turn in the stagger like a word, so an
      // eight-word line took fifteen turns and its last words were still
      // waiting when the line was told to leave.
      const words = piece.text.trim().split(/\s+/).filter((w) => w.length > 0);
      words.forEach((w, i) =>
        units.push({ text: i < words.length - 1 ? `${w} ` : w, style: piece.style }),
      );
    }
  }
  return units;
}

function RevealUnit({
  unit,
  index,
  count,
  elapsed,
  start,
  stagger,
  duration,
  rise,
  exitAt,
  exitStagger,
  exitDuration,
  crisp,
  baseStyle,
}: {
  unit: Unit;
  index: number;
  count: number;
  elapsed: SharedValue<number>;
  start: number;
  stagger: number;
  duration: number;
  rise: number;
  exitAt: number | null;
  exitStagger: number;
  exitDuration: number;
  crisp: boolean;
  baseStyle?: StyleProp<TextStyle>;
}) {
  const style = useAnimatedStyle(() => {
    const t = elapsed.value;
    const from = start + index * stagger;
    const p = easeOut(span(t, [from, from + duration] as const));
    // Leaving runs from the far end, so the line empties toward its start —
    // the reverse of how it filled.
    const outFrom = exitAt === null ? 1e7 : exitAt + (count - 1 - index) * exitStagger;
    const q = span(t, [outFrom, outFrom + exitDuration] as const);
    return {
      opacity: p * (1 - q),
      transform: [
        { translateY: (1 - p) * rise - q * rise * 0.7 },
        // Text is drawn once, at its laid-out size; at any other scale the
        // system resamples that picture and the letters go soft.
        { scale: crisp ? 1 : 0.92 + 0.08 * p + 0.04 * q },
      ],
    };
  }, [index, count, start, stagger, duration, rise, exitAt, exitStagger, exitDuration, crisp]);

  return (
    <Animated.View style={style}>
      <Text style={[baseStyle, unit.style]}>{unit.text}</Text>
    </Animated.View>
  );
}

export function RevealText({
  pieces,
  by = 'letter',
  elapsed,
  start,
  stagger = 42,
  doneBy,
  duration = 520,
  rise = 12,
  exitAt = null,
  exitStagger = 22,
  exitDuration = 260,
  crisp = false,
  textStyle,
  style,
  accessibilityLabel,
}: {
  pieces: readonly RevealPiece[];
  by?: 'letter' | 'word';
  elapsed: SharedValue<number>;
  /** When the first unit begins, in splash milliseconds. */
  start: number;
  stagger?: number;
  /** When the last unit has landed, in splash milliseconds. Given, it sets
   * the stagger, so a line of any length is complete by then — a timeline
   * can promise that, and a fixed stagger cannot once the text is
   * translated. */
  doneBy?: number;
  duration?: number;
  /** How far, in points, each unit rises into place. */
  rise?: number;
  exitAt?: number | null;
  exitStagger?: number;
  exitDuration?: number;
  /** Never scale a unit: it rises and fades only, sharp from its first
   * frame. The settle in scale is what reads as a focus-pull, and on a line
   * the eye is asked to read at once it reads as blur (owner, 2026-11-14). */
  crisp?: boolean;
  textStyle?: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const units = useMemo(() => split(pieces, by), [pieces, by]);
  const step =
    doneBy === undefined
      ? stagger
      : Math.max(0, (doneBy - start - duration) / Math.max(1, units.length - 1));
  return (
    <View
      style={[styles.row, by === 'word' && styles.wrap, style]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel ?? pieces.map((p) => p.text).join('')}
    >
      {units.map((unit, index) => (
        <RevealUnit
          key={`${index}-${unit.text}`}
          unit={unit}
          index={index}
          count={units.length}
          elapsed={elapsed}
          start={start}
          stagger={step}
          duration={duration}
          rise={rise}
          exitAt={exitAt}
          exitStagger={exitStagger}
          exitDuration={exitDuration}
          crisp={crisp}
          baseStyle={textStyle}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' },
  wrap: { flexWrap: 'wrap' },
});
