import React, { useMemo } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { splashColors } from '@/theme';
import { PUCK } from './EngineDisc';
import { track } from './orbLife';
import { ORB_SHADER } from './shaders';
import { easeInOut, mix, smooth, span, type SplashTimeline } from './timeline';

const EFFECT = Skia.RuntimeEffect.Make(ORB_SHADER);

/** Canvas side in points. The shader draws the orb at 0.30 of it in radius,
 * which leaves the flood's out-of-focus edge — it reaches half a radius past
 * the rim — room to die away before the canvas edge could cut it square. */
const CANVAS = 280;
const SPHERE = CANVAS * 0.6;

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

/**
 * The opening orb. One canvas, two jobs:
 *
 *  - blown up far past the screen and out of focus, it is the flood of colour
 *    that closes in from the edges — a transform on the view stretches the
 *    canvas' texture, and a stretched texture is a soft one for free;
 *  - brought back to its own size, where one canvas pixel is one screen pixel
 *    again, it is the sharp orb.
 *
 * What the orb does once it has landed — breathe out to a thread and back,
 * the pink travelling round it — is not decided here. It is read off
 * `timeline.orbLife`, one track per uniform.
 */
export function AiOrb({
  centerY,
  elapsed,
  timeline,
}: {
  centerY: number;
  elapsed: SharedValue<number>;
  timeline: SplashTimeline;
}) {
  const { width, height } = useWindowDimensions();
  // How far the canvas is blown up for the flood: enough for the sphere to
  // reach from its centre past the farthest corner of the screen, with margin
  // because by then its edge is a falloff and not a line.
  const reach = Math.hypot(width / 2, height * Math.max(centerY, 1 - centerY));
  const flood = Math.max(7, ((2 * reach) / SPHERE) * 1.15);

  const uniforms = useDerivedValue(() => {
    const t = elapsed.value;
    const pop0 = timeline.orbPop[0];
    const pop1 = timeline.orbPop[1];
    // Sharpness arrives over the last three quarters of the contraction, so
    // the first thing that moves is still a blur.
    const focus = easeInOut(span(t, [pop0 + 0.25 * (pop1 - pop0), pop1]));
    // The orb's own clock starts as it lands. Before that it is negative,
    // which is the end of each track that describes the flood.
    const life = t - pop1;
    const L = timeline.orbLife;
    // The core leans toward the pink for as long as it is the orb. The puck
    // comes up dead centre, so the lean is gone by the time the seat is half
    // open — otherwise the puck sits against one side of the hole.
    const seat0 = timeline.orbSettle[0];
    const centred = easeInOut(span(t, [seat0, (seat0 + timeline.orbSettle[1]) / 2]));
    return {
      uRes: [CANVAS, CANVAS],
      uTime: t / 1000,
      uFocus: focus,
      // The clear middle the flood closes over.
      uHollow: 1.3 * (1 - smooth(span(t, timeline.orbIn))),
      uBand: track(L.inner, life),
      uLean: track(L.lean, life) * (1 - centred),
      uInk: [track(L.blue, life), track(L.pink, life), track(L.seam, life)],
      // Degrees in the tracks; the shader wants radians, and half the arc.
      uLobe: [(track(L.pinkAt, life) * Math.PI) / 180, (track(L.pinkArc, life) * Math.PI) / 360],
      ...PALETTE,
    };
  }, [timeline]);

  const style = useAnimatedStyle(() => {
    const t = elapsed.value;
    const pop = easeInOut(span(t, timeline.orbPop));
    const settle = easeInOut(span(t, timeline.orbSettle));
    // Its size is its own while it is the orb, and the puck's once it is
    // widening into the seat the puck takes — a seated thing does not breathe.
    const size = mix(track(timeline.orbLife.size, t - timeline.orbPop[1]), 1, settle);
    // In the short cut there is no plate to become; it draws down into the
    // logo that is arriving instead.
    const leave = timeline.cinematic ? 1 : mix(1, 0.4, easeInOut(span(t, timeline.orbOut)));
    return {
      opacity: span(t, [timeline.orbIn[0], timeline.orbIn[0] + 250]) * (1 - span(t, timeline.orbOut)),
      transform: [
        // Exponential, so the contraction looks like one steady pull-back
        // rather than a rush that stalls.
        { scale: Math.pow(flood, 1 - pop) * mix(1, PUCK / SPHERE, settle) * size * leave },
      ],
    };
  }, [timeline, flood]);

  const stageStyle = useMemo(
    () => [styles.stage, { top: `${centerY * 100}%` as const }],
    [centerY],
  );

  if (!EFFECT) return null;
  return (
    <Animated.View pointerEvents="none" style={[stageStyle, style]}>
      <Canvas style={styles.canvas}>
        <Fill>
          <Shader source={EFFECT} uniforms={uniforms} />
        </Fill>
      </Canvas>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: {
    position: 'absolute',
    left: '50%',
    width: CANVAS,
    height: CANVAS,
    marginLeft: -CANVAS / 2,
    marginTop: -CANVAS / 2,
  },
  canvas: { width: CANVAS, height: CANVAS },
});
