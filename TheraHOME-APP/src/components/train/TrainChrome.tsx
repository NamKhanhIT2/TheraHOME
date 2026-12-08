// The pieces of "Tập cùng chuyên viên" that are drawn ON the two pictures.
//
// The screen was rebuilt on 2026-12-07 after the owner put Hinge Health's
// exercise screen beside ours: theirs is two pictures filling the phone with
// a handful of things floating on them; ours was a header, a 16:9 clip, a
// camera pane squeezed to a third of the screen and a footer. These are the
// floating things. They live here rather than in app/train/[dayId].tsx
// because that file is already the session's state machine, and none of
// these knows anything about a session — each one is handed what to draw.
import React, { memo, useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { VideoPlayer } from 'expo-video';
import { homeGlassColors, poseColors, trainColors, useTheme } from '@/theme';
import { Icon } from '@/components/icons/Icon';

/** A round button that sits on a moving picture — the way out, on the clip.
 * 40pt of disc inside a 12pt slop: Apple's floor is 44, and this one is
 * pressed by somebody who has walked back to the phone to press it. */
export function RoundButton({
  icon,
  label,
  onPress,
  style,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={12}
      style={({ pressed }) => [
        styles.round,
        { backgroundColor: trainColors.chip, borderColor: trainColors.chipBorder },
        pressed ? styles.pressed : null,
        style,
      ]}
    >
      <Icon name={icon} size={20} color={homeGlassColors.text} strokeWidth={2.2} />
    </Pressable>
  );
}

/** The bottom of the camera pane, darkened so white type can sit on a
 * living room. A gradient rather than a band: a band is a footer again,
 * and the point of the redesign is that there is no footer. */
export function PaneScrim({ width, height }: { width: number; height: number }) {
  if (width <= 0) return null;
  return (
    <Svg width={width} height={height} style={styles.scrim} pointerEvents="none">
      <Defs>
        <LinearGradient id="trainScrim" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={trainColors.scrim} stopOpacity={0} />
          <Stop offset="0.5" stopColor={trainColors.scrim} stopOpacity={0.46} />
          <Stop offset="1" stopColor={trainColors.scrim} stopOpacity={0.84} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill="url(#trainScrim)" />
    </Svg>
  );
}

/** What the camera pane shows while the camera is off: the app's own dark
 * sky, one shade lighter at the top so the pane reads as a surface and not
 * as a hole under the clip. */
export function SheetGround({ width, height }: { width: number; height: number }) {
  if (width <= 0 || height <= 0) return null;
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id="trainSheet" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={homeGlassColors.sky[3]} />
          <Stop offset="0.6" stopColor={homeGlassColors.sky[4]} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill="url(#trainSheet)" />
    </Svg>
  );
}

const ARC_PAD = 26;
const ARC_RISE = 16;
const ARC_STROKE = 7;
const ARC_KNOB = 9;
/** How tall the arc's drawing is, for whoever lays something out above it. */
export const SESSION_ARC_HEIGHT = ARC_RISE + ARC_KNOB * 2 + 2;

/** Seconds of the session still to go, as `m:ss`, counting down.
 *
 * This is what gives the arc under it a meaning. The first version drew the
 * arc alone, and the owner's question on seeing it was the right one: "có
 * cái đường cong ở dưới cùng là để làm gì đấy, phải có ý nghĩa mới đưa
 * vào" (2026-12-07). A knob sliding along a line says nothing by itself; a
 * knob sliding towards the corner where a clock is running down to 0:00
 * says "this is how much of the exercise is left" without a word of
 * caption — which is also how the reference he sent pairs the two.
 *
 * Its own timer and its own state, for the same reason as the arc.
 *
 * `whole` shows the clip's full length instead of what is left of it: the
 * clock as it will read the moment the session starts. Television mode
 * draws the clock through the countdown, and a second session counts down
 * over a player still parked at the END of the first — which would put
 * "0:00" under a countdown to an exercise that has not begun. */
export const TimeLeft = memo(function TimeLeft({
  player,
  active,
  whole = false,
  style,
}: {
  player: VideoPlayer;
  active: boolean;
  whole?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!active) return;
    const read = () => {
      const duration = player.duration;
      if (!(duration > 0)) return;
      // Whole seconds, so setting the same number again is not a render.
      setLeft(Math.max(0, Math.ceil(duration - (whole ? 0 : player.currentTime))));
    };
    read();
    const timer = setInterval(read, 250);
    return () => clearInterval(timer);
  }, [active, whole, player]);

  if (left === null) return null;
  return <Text style={style}>{`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</Text>;
});

/**
 * How far through the clip the session is, as an arc along the bottom of
 * the camera pane with a knob at "now". Read together with `TimeLeft`,
 * which sits over its right-hand end.
 *
 * It reads the player itself, on its own timer, and keeps its own state —
 * so the five times a second it moves re-render THIS and not the screen
 * above it, which is already redrawing a skeleton twenty-four times a
 * second and has nothing to gain from a twenty-fifth reason.
 *
 * An arc and not a bar: a bar along the bottom edge of a phone is where the
 * home indicator already is, and the two read as one smudge.
 *
 * `pad` is how far in from each end of `width` the arc stops. The default
 * keeps it off the rounded corners of the glass; television mode draws it
 * inside a row that is already inset, and passes just enough for the knob.
 */
export const SessionArc = memo(function SessionArc({
  player,
  active,
  width,
  pad = ARC_PAD,
}: {
  player: VideoPlayer;
  active: boolean;
  width: number;
  pad?: number;
}) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!active) return;
    const read = () => {
      const duration = player.duration;
      // 0 (or NaN) until the clip has loaded enough to know its own length.
      if (!(duration > 0)) return;
      const next = Math.min(1, Math.max(0, player.currentTime / duration));
      // Under a fifth of a percent is under a point of arc on any phone.
      setProgress((held) => (Math.abs(next - held) < 0.002 ? held : next));
    };
    read();
    const timer = setInterval(read, 200);
    return () => clearInterval(timer);
  }, [active, player]);

  const chord = width - pad * 2;
  if (chord <= 0) return null;

  // A shallow slice off the top of a very large circle: `ARC_RISE` points of
  // rise over the whole width of the pane.
  const radius = (chord * chord) / 4 / (2 * ARC_RISE) + ARC_RISE / 2;
  const half = Math.asin(chord / 2 / radius);
  const top = ARC_KNOB + 1;
  const cx = width / 2;
  const cy = top + radius;
  const endY = top + ARC_RISE;
  const length = 2 * half * radius;
  const angle = -half + 2 * half * progress;
  const knobX = cx + radius * Math.sin(angle);
  const knobY = cy - radius * Math.cos(angle);
  const path = `M ${pad} ${endY} A ${radius} ${radius} 0 0 1 ${width - pad} ${endY}`;

  return (
    <Svg width={width} height={SESSION_ARC_HEIGHT} pointerEvents="none">
      <Defs>
        <LinearGradient id="trainArc" x1={pad} y1={0} x2={width - pad} y2={0} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={trainColors.arcFrom} />
          <Stop offset="1" stopColor={trainColors.arcTo} />
        </LinearGradient>
      </Defs>
      <Path d={path} stroke={trainColors.arcTrack} strokeWidth={ARC_STROKE} strokeLinecap="round" fill="none" />
      <Path
        d={path}
        stroke="url(#trainArc)"
        strokeWidth={ARC_STROKE}
        strokeLinecap="round"
        fill="none"
        strokeDasharray={`${length * progress} ${length}`}
      />
      <Circle cx={knobX} cy={knobY} r={ARC_KNOB + 1.5} fill={poseColors.ring} />
      <Circle cx={knobX} cy={knobY} r={ARC_KNOB} fill={trainColors.knob} />
    </Svg>
  );
});

/** The session's average, as a ring that is `score` percent closed. The
 * number is the thing; the ring is there so "78" has a hundred to be out
 * of without a second line of type saying so. */
export function ScoreRing({ score, colour, size = 152 }: { score: number; colour: string; size?: number }) {
  const theme = useTheme();
  const stroke = 10;
  const radius = (size - stroke) / 2;
  const around = 2 * Math.PI * radius;
  const filled = (around * Math.max(0, Math.min(100, score))) / 100;
  return (
    <View style={[styles.ring, { width: size, height: size }]}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={homeGlassColors.gaugeTrack} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colour}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${filled} ${around}`}
          // From twelve o'clock, clockwise — SVG starts a circle at three.
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text
        style={[
          theme.type.display,
          { color: homeGlassColors.text, fontSize: size * 0.34, lineHeight: size * 0.37 },
        ]}
      >
        {score}
      </Text>
      <Text style={[theme.type.caption, { color: homeGlassColors.textFaint }]}>/100</Text>
    </View>
  );
}

/** Phone, a gap, a person: where to stand, said without a sentence. The
 * sentence is still underneath — this is for the customer who has opened
 * this screen ten times and no longer reads it. */
export function SetupDiagram({ distance }: { distance: string }) {
  const theme = useTheme();
  return (
    <View style={styles.diagram}>
      <View style={[styles.well, { backgroundColor: homeGlassColors.surfaceInset }]}>
        <Icon name="smartphone" size={22} color={homeGlassColors.text} />
      </View>
      <View style={styles.span}>
        <View style={styles.dots}>
          {DOTS.map((dot) => (
            <View key={dot} style={[styles.dot, { backgroundColor: homeGlassColors.textFaint }]} />
          ))}
        </View>
        <View style={[styles.distance, { backgroundColor: homeGlassColors.tick }]}>
          <Text style={[theme.type.captionSm, styles.distanceText, { color: homeGlassColors.text }]}>{distance}</Text>
        </View>
      </View>
      <View style={[styles.well, { backgroundColor: homeGlassColors.surfaceInset }]}>
        <Icon name="person-standing" size={24} color={homeGlassColors.text} />
      </View>
    </View>
  );
}

const DOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** One thing worth knowing before pressing Bắt đầu, with a glyph in front
 * of it. Two lines at most: these are sentences, not labels, and shrinking
 * a sentence to fit one line makes the longest language the smallest. */
export function InfoRow({ icon, children }: { icon: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.infoRow}>
      <View style={[styles.infoWell, { backgroundColor: homeGlassColors.surfaceInset }]}>
        <Icon name={icon} size={16} color={homeGlassColors.accent} strokeWidth={2.2} />
      </View>
      <Text style={[theme.type.caption, styles.infoText, { color: homeGlassColors.textSoft }]} numberOfLines={2}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.55 },
  scrim: { position: 'absolute', left: 0, bottom: 0 },
  ring: { alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  diagram: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', width: '72%', maxWidth: 280, gap: 10 },
  well: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  span: { flex: 1, height: 26, alignItems: 'center', justifyContent: 'center' },
  dots: { ...StyleSheet.absoluteFill, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dot: { width: 3, height: 3, borderRadius: 1.5 },
  distance: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  distanceText: { fontSize: 13, lineHeight: 17 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  infoWell: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  infoText: { flex: 1, fontSize: 15, lineHeight: 20 },
});
