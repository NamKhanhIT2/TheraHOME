import React, { useMemo } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { splashColors } from '@/theme';
import { useAppStore } from '@/store/useAppStore';
import { flyingNotes, type FlyingNote } from './notes';
import { clamp01, easeOut, span, type SplashTimeline } from './timeline';

/** The design composes the swarm in a 390pt frame. */
const DESIGN_WIDTH = 390;

/**
 * Text is rendered this much larger than it will be seen at, and the view is
 * pre-scaled back down by the same factor. A React Native view is rasterised
 * at its natural size and then scaled, so a note flying at the camera would
 * otherwise go soft exactly as it becomes the thing you are reading — and
 * the two lines the camera lingers on are the whole point of this act.
 */
const SHARPNESS = 2;

/** Camera focal length, and the near/far planes a note is culled at. These
 * are the design's; changing one changes how crowded the fly-through feels. */
const FOCAL = 520;
const NEAR = 40;
const FAR = 2000;

const BOX_WIDTH = 340 * SHARPNESS;
const BOX_HEIGHT = 110 * SHARPNESS;
const LETTER_HEIGHT = 260 * SHARPNESS;

function Note({
  note,
  scale,
  elapsed,
  timeline,
}: {
  note: FlyingNote;
  /** Screen width over the design's 390, so the swarm reads the same on any
   * phone instead of being cropped on a small one. */
  scale: number;
  elapsed: SharedValue<number>;
  timeline: SplashTimeline;
}) {
  const style = useAnimatedStyle(() => {
    const t = elapsed.value;
    const cp = span(t, timeline.camera);
    // Eases out of the disc quickly, then holds a steady dolly — the design's
    // own curve, which is what makes the first few notes rush past and the
    // later ones drift.
    const camZ = -250 + (4300 * (cp < 0.15 ? (cp * cp) / 0.3 : cp - 0.075)) / 0.925;
    const d = note.z - camZ;
    const visible = d >= NEAR && d <= FAR;
    const s = visible ? FOCAL / d : 0;
    const depthFade = visible ? clamp01((FAR - d) / 600) * clamp01((d - NEAR) / 160) : 0;
    const act = easeOut(span(t, timeline.notesIn)) * (1 - span(t, timeline.notesOut));
    // A note passes through the soft pool of light around the camera. Far
    // writing stays ghostly, then gains ink weight as it approaches.
    const light = 0.48 + 0.52 * clamp01((1550 - d) / 880);
    const shimmer = 0.91 + 0.09 * Math.sin(t / 680 + note.z * 0.006);
    return {
      opacity: depthFade * act * (note.hero ? 1 : 0.85) * light * shimmer,
      transform: [
        { translateX: note.x * scale * s },
        { translateY: note.y * scale * s },
        { scale: (s * scale) / SHARPNESS },
        { rotate: `${note.rotate}deg` },
      ],
    };
  }, [note, scale, timeline]);

  return (
    <Animated.View pointerEvents="none" style={[styles.note, note.long && styles.letter, style]}>
      <Text
        style={[
          styles.hand,
          note.long && styles.letterHand,
          {
            fontSize: note.fontSize * SHARPNESS,
            lineHeight: note.fontSize * SHARPNESS * (note.long ? 1.28 : 1.16),
            color: note.hero
              ? splashColors.noteHero
              : note.strong
                ? splashColors.noteInkStrong
                : splashColors.noteInk,
          },
        ]}
      >
        {note.text}
      </Text>
    </Animated.View>
  );
}

/**
 * The thank-you notes the camera flies through after passing out of the disc.
 */
export function GratitudeNotes({
  width,
  centerY,
  elapsed,
  timeline,
}: {
  width: number;
  centerY: number;
  elapsed: SharedValue<number>;
  timeline: SplashTimeline;
}) {
  const language = useAppStore((state) => state.language);
  const notes = useMemo(() => flyingNotes(language), [language]);
  const scale = width / DESIGN_WIDTH;

  return (
    <Animated.View pointerEvents="none" style={[styles.stage, { top: `${centerY * 100}%` }]}>
      {notes.map((note, index) => (
        <Note
          key={`${note.z}-${index}`}
          note={note}
          scale={scale}
          elapsed={elapsed}
          timeline={timeline}
        />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: { position: 'absolute', left: '50%', width: 0, height: 0 },
  note: {
    position: 'absolute',
    left: -BOX_WIDTH / 2,
    top: -BOX_HEIGHT / 2,
    width: BOX_WIDTH,
    height: BOX_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hand: { textAlign: 'center', fontFamily: 'PatrickHand_400Regular' },
  letter: { top: -LETTER_HEIGHT / 2, height: LETTER_HEIGHT },
  letterHand: { textAlign: 'left' },
});
