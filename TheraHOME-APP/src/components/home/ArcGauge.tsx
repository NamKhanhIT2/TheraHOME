import React, { useEffect } from 'react';
import Animated, { useAnimatedProps, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { homeGlassColors, noelColors } from '@/theme';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useSeason } from '@/lib/season';
import { useTwinkle } from '@/components/seasonal/useTwinkle';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// Geometry straight from the prototype (home-oura.jsx's ArcGauge): a shallow
// 70° slice off the top of a big circle whose centre sits far below the
// visible band, which is why the arc looks almost flat.
const W = 340;
const CX = W / 2;
const CY = 210;
const R = 175;
const A0 = -125;
const A1 = -55;
const BAND_HEIGHT = 80;
/** The prototype draws into an 80px-tall viewBox and then shifts the whole
 * group up by 28 to crop the arc where it wants it. */
// Leave enough air above the arc for the decorative beads. At -28 the old
// beads crossed the viewBox edge: the middle one vanished and the outer two
// were clipped into little downward triangles on the phone.
const LIFT = -18;
const ARC_LENGTH = (R * (A1 - A0) * Math.PI) / 180;

/** Module-scope geometry helper. Everything it produces is static; the live
 * progress animation only changes the path's dash offset on the UI thread. */
function pointAt(angle: number, radius: number = R): [number, number] {
  const rad = (angle * Math.PI) / 180;
  return [CX + radius * Math.cos(rad), CY + radius * Math.sin(rad)];
}

function arcPath(from: number, to: number): string {
  const [x0, y0] = pointAt(from);
  const [x1, y1] = pointAt(to);
  return `M${x0},${y0} A${R},${R} 0 0 1 ${x1},${y1}`;
}

const TRACK = arcPath(A0, A1);
// Four small beads float above the track like the new reference. They are
// decoration, not a scale; the end labels still carry the real 0 and max.
// Radial placement preserves the same gap all the way around the curve.
const TICKS = [0.16, 0.36, 0.58, 0.78].map((f) => {
  const [x, y] = pointAt(A0 + (A1 - A0) * f, R + 12);
  return { x, y };
});
// Noel: the four beads become bulbs on a wire that sags between them.
const NOEL_BULB_COLORS = [noelColors.gold, noelColors.red, noelColors.pine, noelColors.gold];
const NOEL_WIRE = (() => {
  const ends = [pointAt(A0 + (A1 - A0) * 0.04, R + 14), ...TICKS.map((t) => [t.x, t.y] as [number, number]), pointAt(A0 + (A1 - A0) * 0.96, R + 14)];
  let d = `M${ends[0][0]},${ends[0][1] - 5}`;
  for (let i = 1; i < ends.length; i += 1) {
    const [px, py] = ends[i - 1];
    const [x, y] = ends[i];
    d += ` Q${(px + x) / 2},${(py + y) / 2 + 3} ${x},${y - (i === ends.length - 1 ? 5 : 0)}`;
  }
  return d;
})();
const [LABEL0_X, LABEL0_Y] = pointAt(A0 - 4.5, R - 2);
const [LABEL1_X, LABEL1_Y] = pointAt(A1 + 4.5, R - 2);

export interface ArcGaugeProps {
  /** Days reached. */
  value: number;
  /** Days reachable — the gauge's full sweep. */
  max: number;
  /**
   * Whether `value`/`max` are settled.
   *
   * `useAccessibleProgress` reports PROVISIONAL numbers until the phase-lock
   * and purchase queries land — on this account 28 reachable days before, 14
   * after. Animating on those meant the gauge was handed four different
   * targets on every launch (0, 0, 0.5, 1), restarting a 1.2s fill each time,
   * so the head sat near zero for a good while and then jumped about. It
   * holds empty until this is true, then fills once.
   */
  ready?: boolean;
}

/**
 * The hero's progress arc: how far through the programme today is.
 *
 * Mirrors the prototype, which tweens the arc's `d` attribute via a CSS
 * transition. React Native cannot interpolate a path string, so the sweep is
 * drawn by moving a dash offset along the full track instead — same picture,
 * and it runs on the UI thread.
 */
export function ArcGauge({ value, max, ready = true }: ArcGaugeProps) {
  const reduceMotion = useReduceMotion();
  const noel = useSeason() === 'noel';
  const twinkle = useTwinkle(noel);
  const bulbA = useAnimatedProps(() => ({ opacity: twinkle.a.value }));
  const bulbB = useAnimatedProps(() => ({ opacity: twinkle.b.value }));
  const arcColor = noel ? noelColors.gold : homeGlassColors.text;
  const progress = useSharedValue(0);
  const target = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;

  useEffect(() => {
    // Nothing to chase while the numbers are still provisional.
    if (!ready) return;
    if (reduceMotion) {
      progress.value = target;
      return;
    }
    // The prototype waits 120ms before starting so the arc visibly fills
    // rather than arriving already full.
    progress.value = withTiming(target, { duration: 1200, easing: Easing.bezier(0.3, 0.7, 0.2, 1) });
  }, [progress, ready, reduceMotion, target]);

  // Only the hairline itself animates. The previous concentric bloom layers
  // made a nominally thin stroke read as a thick glowing tube on the phone.
  const sweepProps = useAnimatedProps(() => ({
    strokeDashoffset: ARC_LENGTH * (1 - progress.value),
  }));
  const dash = `${ARC_LENGTH} ${ARC_LENGTH}`;

  return (
    <Svg width="100%" height={BAND_HEIGHT} viewBox={`0 0 ${W} ${BAND_HEIGHT}`}>
      <Defs>
        <LinearGradient id="arcFade" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={arcColor} stopOpacity={0.08} />
          <Stop offset="0.3" stopColor={arcColor} stopOpacity={0.28} />
          <Stop offset="0.56" stopColor={arcColor} stopOpacity={0.58} />
          <Stop offset="0.78" stopColor={arcColor} stopOpacity={0.94} />
          <Stop offset="1" stopColor={arcColor} stopOpacity={1} />
        </LinearGradient>
      </Defs>
      <G translateY={LIFT}>
        <Path d={TRACK} fill="none" stroke={homeGlassColors.gaugeTrack} strokeWidth={0.75} strokeLinecap="round" opacity={0.34} />
        <AnimatedPath
          d={TRACK}
          fill="none"
          // The arc runs left to right and fills from the left, so a
          // horizontal gradient is a fade from its tail to its head: thin
          // and faint where it started, full strength at the point
          // (owner, 2026-10-25).
          stroke="url(#arcFade)"
          strokeWidth={3.4}
          strokeLinecap="round"
          strokeDasharray={dash}
          animatedProps={sweepProps}
        />
        {noel ? (
          <>
            <Path d={NOEL_WIRE} fill="none" stroke={noelColors.wire} strokeWidth={0.7} />
            {TICKS.map((tick, index) => (
              <React.Fragment key={index}>
                {/* Halo as faint rings, not a filter (rule 12). */}
                <AnimatedCircle cx={tick.x} cy={tick.y} r={5.2} fill={NOEL_BULB_COLORS[index]} fillOpacity={0.14} animatedProps={index % 2 ? bulbB : bulbA} />
                <AnimatedCircle cx={tick.x} cy={tick.y} r={2.4} fill={NOEL_BULB_COLORS[index]} animatedProps={index % 2 ? bulbB : bulbA} />
              </React.Fragment>
            ))}
          </>
        ) : (
          TICKS.map((tick, index) => (
            <Circle key={index} cx={tick.x} cy={tick.y} r={1.35} fill={homeGlassColors.text} opacity={0.64} />
          ))
        )}
        {/* A scale needs both ends to mean something. While the programme's
            length is still unknown the gauge shows the track alone rather
            than a "0" against nothing. */}
        {max > 0 ? (
          <>
            <SvgText
              x={LABEL0_X}
              y={LABEL0_Y}
              fontSize={11}
              fill={homeGlassColors.textSoft}
              textAnchor="middle"
              transform={`rotate(${A0 - 4.5 + 90} ${LABEL0_X} ${LABEL0_Y})`}
            >
              0
            </SvgText>
            <SvgText
              x={LABEL1_X}
              y={LABEL1_Y}
              fontSize={11}
              fill={homeGlassColors.textSoft}
              textAnchor="middle"
              transform={`rotate(${A1 + 4.5 + 90} ${LABEL1_X} ${LABEL1_Y})`}
            >
              {max}
            </SvgText>
          </>
        ) : null}
      </G>
    </Svg>
  );
}
