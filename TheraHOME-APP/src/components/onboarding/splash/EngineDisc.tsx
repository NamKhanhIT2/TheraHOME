import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { splashColors } from '@/theme';
import { easeInOut, mix, smooth, span, type SplashTimeline } from './timeline';

/*
 * The disc the orb settles into. It is two pieces — a plate, and a puck
 * seated on the middle of it — and the two turn against each other twice
 * over:
 *
 *  - while the disc is held, each face drifts in its own plane, the plate
 *    clockwise and the puck counter-clockwise;
 *  - then they come apart in depth. Both tip about the same diagonal axis,
 *    in opposite senses. The plate lies most of the way down and comes at
 *    the camera until it is the floor of the whole screen; the puck turns
 *    over on it, through edge-on, round to its back, and follows until it in
 *    turn is the whole screen.
 *
 * React Native has no `preserve-3d` and does not depth-sort, so neither piece
 * is a solid. Each one's thickness is a stack of flat slabs slid along the
 * direction its normal leans on screen, drawn back to front.
 */

/** Both pieces are laid out once at full size and scaled, never resized:
 * animating `width` would re-run layout on every frame. */
const PLATE = 440;
/** Exported because the orb widens to exactly this before it hands over. */
export const PUCK = 204;

/** How big the disc is when it first shows, as a fraction of full size:
 * small enough that the plate starts out inside the orb's own outline. */
const START = 0.38;
/** It never quite stops growing. Once it has arrived it goes on creeping
 * outward, by this much in all, until the flip takes over — a disc that sat
 * dead still for a second would read as the app waiting for something. */
const CREEP = 0.1;

/** Half of each piece's thickness in points, and how many slabs stand in
 * for it. Each wall is one colour: it is the overlap of same-coloured slabs
 * that makes a smooth wall, and two alternating shades showed as a stack of
 * lines. */
const PLATE_HALF = 6;
const PLATE_SLABS = 5;
const PUCK_HALF = 8;
const PUCK_SLABS = 9;
/** The face sits this far proud of the topmost slab. */
const FACE_LIFT = 1.5;

const PERSPECTIVE = 900;
/** The axis both pieces tip about runs lower-left to upper-right, 60° off
 * horizontal. A normal that starts out pointing at the viewer therefore leans
 * along (cos 30°, sin 30°) on screen as its piece tips, and that is the
 * direction a slab at some depth has to be slid. */
const TILT_DEG = 30;
const NORMAL_X = Math.cos((TILT_DEG * Math.PI) / 180);
const NORMAL_Y = Math.sin((TILT_DEG * Math.PI) / 180);

/** How far the plate tips. Short of edge-on on purpose: it has to end as the
 * floor of the screen, and a disc seen edge-on is a line. */
const PLATE_TIP = 80;
const PLATE_TIP_RAD = (PLATE_TIP * Math.PI) / 180;
/** What is left of the plate's radius on screen once it is tipped that far,
 * on its far side — the half that perspective shrinks as well as
 * foreshortening. The plate has covered the screen when even this reaches
 * the farthest corner. */
const PLATE_SLIVER =
  (PLATE / 2) *
  Math.cos(PLATE_TIP_RAD) *
  (PERSPECTIVE / (PERSPECTIVE + (PLATE / 2) * Math.sin(PLATE_TIP_RAD)));

/** Degrees per millisecond each face turns in its own plane, once up to
 * speed. */
const PLATE_DRIFT = 0.11;
/** The stretch of the plate's flight over which it stops being a thing with
 * an edge and becomes the floor. */
const FLOOR: readonly [number, number] = [0.5, 0.95];
const PUCK_DRIFT = 0.1;
/** How long the faces take to come up to speed from rest. They used to be at
 * full speed the frame the disc showed, which with the rings on them read as
 * a jolt rather than a start. */
const SPIN_UP = 900;
/** How far the puck's back has gone over to the paper's colour by the time it
 * is the whole screen. */
const PUCK_GLOW = 0.45;

/** How far a face has turned, in degrees: a steady push from rest up to
 * `speed`, then `speed`. Both the angle and the rate are continuous, so the
 * start has no kink in it. */
function spun(t: number, timeline: SplashTimeline, speed: number) {
  'worklet';
  const since = Math.max(t - timeline.discIn[0], 0);
  return since < SPIN_UP
    ? (speed * since * since) / (2 * SPIN_UP)
    : speed * (since - SPIN_UP / 2);
}

interface Piece {
  elapsed: SharedValue<number>;
  timeline: SplashTimeline;
}

/** One flat layer of a piece that is tipped `angle` degrees: a slab `depth`
 * points toward the viewer from the piece's middle.
 *
 * `scale` is listed first, so it is applied last — to the picture, after the
 * perspective. That is what lets a piece be blown up twenty times over
 * without ever passing through the camera: it is a zoom, not an approach. */
function layer(angle: number, scale: number, depth: number) {
  'worklet';
  const slide = depth * Math.sin((angle * Math.PI) / 180);
  return [
    { scale },
    { translateX: slide * NORMAL_X },
    { translateY: slide * NORMAL_Y },
    { perspective: PERSPECTIVE },
    { rotateZ: `${TILT_DEG}deg` },
    { rotateY: `${angle}deg` },
    { rotateZ: `${-TILT_DEG}deg` },
  ];
}

/** The size both pieces share until the flip: growing in, then creeping. */
function seated(t: number, timeline: SplashTimeline) {
  'worklet';
  const grow = easeInOut(span(t, timeline.discIn));
  // The creep starts before the growth has finished and ends after the flip
  // has begun, so at neither end is there a frame where nothing is moving.
  const creep = span(t, [timeline.discIn[1] - 400, timeline.plateFly[0] + 400]);
  return mix(START, 1, grow) * (1 + CREEP * creep);
}

/** `cover` is the scale at which the tipped plate hides the whole screen. */
function platePose(t: number, timeline: SplashTimeline, cover: number) {
  'worklet';
  const swing = span(t, timeline.plateSwing);
  const fly = span(t, timeline.plateFly);
  const appear = span(t, [timeline.discIn[0], timeline.discIn[0] + 200]);
  // Once the puck is the whole screen the plate is wholly behind it.
  const hidden = t >= Math.max(timeline.puckSwing[1], timeline.puckFly[1]);
  return {
    angle: PLATE_TIP * smooth(swing),
    // Exponential in a cubic: it barely moves while it tips, and then the
    // floor comes up all at once. Each frame multiplies the last, which is
    // what a steady approach looks like.
    scale: seated(t, timeline) * Math.pow(cover, fly * fly * fly),
    // The wall is only there to be seen while the plate is tipped and its rim
    // is on screen. Flat on, it is hidden behind its own face.
    walled: swing > 0 && fly < 1,
    // How much of a floor it has become: what the wall and the lip fade by.
    floor: span(fly, FLOOR),
    opacity: hidden ? 0 : appear * (1 - span(t, timeline.discOut)),
  };
}

/** `cover` is the scale at which the puck, flat again, hides the whole screen. */
function puckPose(t: number, timeline: SplashTimeline, cover: number) {
  'worklet';
  const turned = 180 * smooth(span(t, timeline.puckSwing));
  const fly = span(t, timeline.puckFly);
  const appear = span(t, [timeline.discIn[0], timeline.discIn[0] + 200]);
  return {
    turned,
    // A view turned past 90° shows its own front mirrored, not a back. So
    // from edge-on onward the puck is drawn as the mirror image of its turn —
    // the angle it still has to go — with the back face swapped in. A disc is
    // symmetric, so that is the same solid.
    angle: turned < 90 ? -turned : 180 - turned,
    // Gentler than the plate's: it has less far to go and longer to do it,
    // and it must not outrun the plate it is lying on.
    scale: seated(t, timeline) * Math.pow(cover, Math.pow(fly, 1.5)),
    // As for the plate. It matters more here: the puck fades out flat, and a
    // stack of slabs fading behind the face would hold it up.
    walled: turned > 0 && turned < 180,
    opacity: appear * (1 - span(t, timeline.discOut)),
  };
}

function PlateSlab({ depth, cover, elapsed, timeline }: Piece & { depth: number; cover: number }) {
  const style = useAnimatedStyle(() => {
    const pose = platePose(elapsed.value, timeline, cover);
    return {
      opacity: pose.walled ? pose.opacity : 0,
      // A wall a few points deep is a band across half the screen once the
      // plate is blown up, and a dark one. It melts into the face it belongs
      // to on the way, so what arrives is a floor and not a slab.
      backgroundColor: interpolateColor(
        pose.floor,
        [0, 1],
        [splashColors.plateEdge, splashColors.plateFace.base],
      ),
      transform: layer(pose.angle, pose.scale, depth),
    };
  }, [timeline, depth, cover]);
  return <Animated.View pointerEvents="none" style={[styles.plate, styles.plateSlab, style]} />;
}

function PuckSlab({ depth, cover, elapsed, timeline }: Piece & { depth: number; cover: number }) {
  const style = useAnimatedStyle(() => {
    const pose = puckPose(elapsed.value, timeline, cover);
    return {
      opacity: pose.walled ? pose.opacity : 0,
      // The wall changes colour as the puck comes round. Across edge-on, not
      // at it: that is when the wall is all there is to see, and a cut there
      // is a flash.
      backgroundColor: interpolateColor(
        pose.turned,
        [72, 108],
        [splashColors.puckEdge, splashColors.puckBackEdge],
      ),
      transform: layer(pose.angle, pose.scale, depth),
    };
  }, [timeline, depth, cover]);
  return <Animated.View pointerEvents="none" style={[styles.puck, styles.puckSlab, style]} />;
}

/** The centre of a patch of colour: `deg` clockwise from three o'clock, on a
 * circle of `radius` about the middle of a `size` box. */
function patch(size: number, radius: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  return { cx: size / 2 + radius * Math.cos(a), cy: size / 2 + radius * Math.sin(a) };
}

/** The plate's patches ride the middle of the band that shows round the
 * puck. */
const PLATE_PATCH = (PLATE + PUCK) / 4;

/* Where each patch rests is worked backwards from the reference. The faces
 * have been turning since the disc first showed, so by the time it is seen
 * whole the plate's warm patch has come round to the top and the puck's cool
 * one to the bottom, and the two pass each other on the right just as the
 * disc tips. */
const PLATE_VIOLET = patch(PLATE, PLATE_PATCH, 160);
const PLATE_BLUE = patch(PLATE, PLATE_PATCH, 340);
const PUCK_BLUE = patch(PUCK, PUCK * 0.23, 200);
const PUCK_LIGHT = patch(PUCK, PUCK * 0.23, 20);

/** A colour that is whole at the middle of its patch and gone at the edge. */
function fade(color: string) {
  return [
    <Stop key="core" offset="0" stopColor={color} stopOpacity={1} />,
    <Stop key="body" offset="0.45" stopColor={color} stopOpacity={0.7} />,
    <Stop key="edge" offset="1" stopColor={color} stopOpacity={0} />,
  ];
}

function Round({ size, fill }: { size: number; fill: string }) {
  return <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={fill} />;
}

/** The bright line along a piece's lip. */
function Lip({ size, stroke }: { size: number; stroke: string }) {
  return (
    <Circle
      cx={size / 2}
      cy={size / 2}
      r={size / 2 - 0.75}
      strokeWidth={1.5}
      stroke={stroke}
      fill="none"
    />
  );
}

/** How much of each ring the bright arc takes, in degrees. */
const ARC = 130;

/**
 * A faint full track with a bright arc running on it — what makes the turning
 * of a face legible. The pastel patches alone were too soft to show which
 * way anything went (owner, 2026-11-11: "làm lại hiệu ứng 2 vòng xoay ngược
 * nhau rõ hơn").
 *
 * The arc is drawn from three o'clock round clockwise by `ARC`, and fades to
 * nothing along its tail. `clockwise` says which way the face carrying it
 * turns, and so which end is the head.
 */
function Ring({
  id,
  size,
  radius,
  width,
  color,
  clockwise,
}: {
  id: string;
  size: number;
  radius: number;
  width: number;
  color: string;
  clockwise: boolean;
}) {
  const c = size / 2;
  const a = (ARC * Math.PI) / 180;
  const from = { x: c + radius, y: c };
  const to = { x: c + radius * Math.cos(a), y: c + radius * Math.sin(a) };
  const head = clockwise ? to : from;
  return (
    <Svg width={size} height={size}>
      <Defs>
        <LinearGradient
          id={id}
          gradientUnits="userSpaceOnUse"
          x1={from.x}
          y1={from.y}
          x2={to.x}
          y2={to.y}
        >
          <Stop offset="0" stopColor={color} stopOpacity={clockwise ? 0 : 1} />
          <Stop offset="1" stopColor={color} stopOpacity={clockwise ? 1 : 0} />
        </LinearGradient>
      </Defs>
      <Circle
        cx={c}
        cy={c}
        r={radius}
        fill="none"
        stroke={splashColors.ringTrack}
        strokeOpacity={splashColors.ringTrackOpacity}
        strokeWidth={width}
      />
      {/* An explicit arc rather than a dashed circle: where a circle's stroke
          starts, and which way it runs, is the platform's business. */}
      <Path
        d={`M ${from.x} ${from.y} A ${radius} ${radius} 0 0 1 ${to.x} ${to.y}`}
        fill="none"
        stroke={`url(#${id})`}
        strokeWidth={width}
        strokeLinecap="round"
      />
      <Circle cx={head.x} cy={head.y} r={width * 1.6} fill={color} fillOpacity={0.18} />
    </Svg>
  );
}

function PlateFace({ cover, elapsed, timeline }: Piece & { cover: number }) {
  const style = useAnimatedStyle(() => {
    const pose = platePose(elapsed.value, timeline, cover);
    return {
      opacity: pose.opacity,
      transform: layer(pose.angle, pose.scale, PLATE_HALF + FACE_LIFT),
    };
  }, [timeline, cover]);
  const drift = useAnimatedStyle(
    () => ({ transform: [{ rotateZ: `${spun(elapsed.value, timeline, PLATE_DRIFT)}deg` }] }),
    [timeline],
  );
  const lip = useAnimatedStyle(
    () => ({ opacity: 1 - platePose(elapsed.value, timeline, cover).floor }),
    [timeline, cover],
  );
  // The ring goes with the lip, for the same reason: blown up, a line of a
  // few points is a band across the screen.
  const ring = useAnimatedStyle(
    () => ({ opacity: 1 - platePose(elapsed.value, timeline, cover).floor }),
    [timeline, cover],
  );
  return (
    <Animated.View pointerEvents="none" style={[styles.plate, style]}>
      {/* The colour turns with the plate… */}
      <Animated.View style={[StyleSheet.absoluteFill, drift]}>
        <Svg width={PLATE} height={PLATE}>
          <Defs>
            <RadialGradient id="plateViolet" gradientUnits="userSpaceOnUse" {...PLATE_VIOLET} r={215}>
              {fade(splashColors.plateFace.violet)}
            </RadialGradient>
            <RadialGradient id="plateBlue" gradientUnits="userSpaceOnUse" {...PLATE_BLUE} r={215}>
              {fade(splashColors.plateFace.blue)}
            </RadialGradient>
          </Defs>
          <Round size={PLATE} fill={splashColors.plateFace.base} />
          <Round size={PLATE} fill="url(#plateViolet)" />
          <Round size={PLATE} fill="url(#plateBlue)" />
        </Svg>
        <Animated.View style={[StyleSheet.absoluteFill, ring]}>
          <Ring
            id="plateRing"
            size={PLATE}
            radius={PLATE_PATCH}
            width={6}
            color={splashColors.plateRing}
            clockwise
          />
        </Animated.View>
      </Animated.View>
      {/* …and the light does not: it belongs to the room, not to the plate. */}
      <Svg width={PLATE} height={PLATE} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient
            id="plateSheen"
            gradientUnits="userSpaceOnUse"
            cx={PLATE * 0.26}
            cy={PLATE * 0.2}
            r={PLATE * 0.7}
          >
            <Stop
              offset="0"
              stopColor={splashColors.plateSheen}
              stopOpacity={splashColors.plateSheenOpacity}
            />
            <Stop offset="1" stopColor={splashColors.plateSheen} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient
            id="plateShade"
            gradientUnits="userSpaceOnUse"
            cx={PLATE * 0.42}
            cy={PLATE * 0.4}
            r={PLATE * 0.62}
          >
            <Stop offset="0.6" stopColor={splashColors.plateShade} stopOpacity={0} />
            <Stop
              offset="1"
              stopColor={splashColors.plateShade}
              stopOpacity={splashColors.plateShadeOpacity}
            />
          </RadialGradient>
        </Defs>
        <Round size={PLATE} fill="url(#plateSheen)" />
        <Round size={PLATE} fill="url(#plateShade)" />
      </Svg>
      {/* The lip is a hairline only at the size it was drawn. It goes as the
          plate comes up, before the zoom can turn it into a white band. */}
      <Animated.View style={[StyleSheet.absoluteFill, lip]}>
        <Svg width={PLATE} height={PLATE}>
          <Defs>
            <LinearGradient
              id="plateRim"
              gradientUnits="userSpaceOnUse"
              x1={PLATE * 0.15}
              y1={PLATE * 0.15}
              x2={PLATE * 0.85}
              y2={PLATE * 0.85}
            >
              <Stop
                offset="0"
                stopColor={splashColors.plateRim}
                stopOpacity={splashColors.plateRimOpacity}
              />
              <Stop
                offset="1"
                stopColor={splashColors.plateRim}
                stopOpacity={splashColors.plateRimOpacity * 0.15}
              />
            </LinearGradient>
          </Defs>
          <Lip size={PLATE} stroke="url(#plateRim)" />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

function PuckFront({ cover, elapsed, timeline }: Piece & { cover: number }) {
  const style = useAnimatedStyle(() => {
    const pose = puckPose(elapsed.value, timeline, cover);
    return {
      opacity: pose.turned < 90 ? pose.opacity : 0,
      transform: layer(pose.angle, pose.scale, PUCK_HALF + FACE_LIFT),
    };
  }, [timeline, cover]);
  const drift = useAnimatedStyle(
    () => ({ transform: [{ rotateZ: `${-spun(elapsed.value, timeline, PUCK_DRIFT)}deg` }] }),
    [timeline],
  );
  // Gone by the time the puck is half way to edge-on, so it is never a band
  // across a zooming face.
  const ring = useAnimatedStyle(
    () => ({ opacity: 1 - smooth(span(elapsed.value, [timeline.puckSwing[0], timeline.puckSwing[0] + 300])) }),
    [timeline],
  );
  return (
    <Animated.View pointerEvents="none" style={[styles.puck, style]}>
      <Animated.View style={[StyleSheet.absoluteFill, drift]}>
        <Svg width={PUCK} height={PUCK}>
          <Defs>
            <RadialGradient
              id="puckBlue"
              gradientUnits="userSpaceOnUse"
              {...PUCK_BLUE}
              r={PUCK * 0.6}
            >
              {fade(splashColors.puckFace.blue)}
            </RadialGradient>
            <RadialGradient
              id="puckLight"
              gradientUnits="userSpaceOnUse"
              {...PUCK_LIGHT}
              r={PUCK * 0.55}
            >
              {fade(splashColors.puckFace.light)}
            </RadialGradient>
          </Defs>
          <Round size={PUCK} fill={splashColors.puckFace.base} />
          <Round size={PUCK} fill="url(#puckBlue)" />
          <Round size={PUCK} fill="url(#puckLight)" />
        </Svg>
        <Animated.View style={[StyleSheet.absoluteFill, ring]}>
          <Ring
            id="puckRing"
            size={PUCK}
            radius={PUCK / 2 - 14}
            width={4}
            color={splashColors.puckRing}
            clockwise={false}
          />
        </Animated.View>
      </Animated.View>
      {/* A darker rim toward the light and a bright line on the far side.
          While both pieces lie flat that is all that tells the puck from the
          plate it sits on. */}
      <Svg width={PUCK} height={PUCK} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="puckShade" cx="56%" cy="56%" r="58%">
            <Stop offset="0.78" stopColor={splashColors.puckShade} stopOpacity={0} />
            <Stop
              offset="1"
              stopColor={splashColors.puckShade}
              stopOpacity={splashColors.puckShadeOpacity}
            />
          </RadialGradient>
          <LinearGradient
            id="puckRim"
            gradientUnits="userSpaceOnUse"
            x1={PUCK * 0.15}
            y1={PUCK * 0.15}
            x2={PUCK * 0.85}
            y2={PUCK * 0.85}
          >
            <Stop offset="0.35" stopColor={splashColors.plateRim} stopOpacity={0} />
            <Stop
              offset="1"
              stopColor={splashColors.plateRim}
              stopOpacity={splashColors.plateRimOpacity}
            />
          </LinearGradient>
        </Defs>
        <Round size={PUCK} fill="url(#puckShade)" />
        <Lip size={PUCK} stroke="url(#puckRim)" />
      </Svg>
    </Animated.View>
  );
}

function PuckBack({ cover, elapsed, timeline }: Piece & { cover: number }) {
  const style = useAnimatedStyle(() => {
    const pose = puckPose(elapsed.value, timeline, cover);
    return {
      opacity: pose.turned >= 90 ? pose.opacity : 0,
      transform: layer(pose.angle, pose.scale, PUCK_HALF + FACE_LIFT),
    };
  }, [timeline, cover]);
  // The nearer it comes the more light it takes. It ends as the whole screen
  // and then gives way to the paper behind it; taking on the paper's colour
  // on the way is what keeps that from being a blue screen that blinks off.
  const glow = useAnimatedStyle(() => {
    const fly = span(elapsed.value, timeline.puckFly);
    return { opacity: PUCK_GLOW * smooth(span(fly, [0.45, 1])) };
  }, [timeline]);
  return (
    <Animated.View pointerEvents="none" style={[styles.puck, style]}>
      <Svg width={PUCK} height={PUCK}>
        <Defs>
          <LinearGradient id="puckBack" x1="15%" y1="10%" x2="85%" y2="90%">
            <Stop offset="0" stopColor={splashColors.puckBack[0]} />
            <Stop offset="1" stopColor={splashColors.puckBack[1]} />
          </LinearGradient>
        </Defs>
        <Round size={PUCK} fill="url(#puckBack)" />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, styles.puckGlow, glow]} />
    </Animated.View>
  );
}

/** Slab depths from the rearmost to the one just under the face: nothing
 * sorts these, so the order they are listed in is the order they are drawn. */
function depths(half: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => -half + (2 * half * i) / (count - 1));
}

const PLATE_DEPTHS = depths(PLATE_HALF, PLATE_SLABS);
const PUCK_DEPTHS = depths(PUCK_HALF, PUCK_SLABS);

export function EngineDisc({
  centerY,
  elapsed,
  timeline,
}: {
  centerY: number;
  elapsed: SharedValue<number>;
  timeline: SplashTimeline;
}) {
  const { width, height } = useWindowDimensions();
  // Each piece ends as the backdrop in its turn, so each has to outgrow the
  // farthest corner of whatever screen this is, phone or tablet. The plate is
  // lying nearly flat by then, so it has several times further to go.
  const reach = Math.hypot(width / 2, height * Math.max(centerY, 1 - centerY));
  const plateCover = (reach / PLATE_SLIVER) * 1.05;
  const puckCover = Math.max(6, ((2 * reach) / PUCK) * 1.1);
  return (
    <View pointerEvents="none" style={[styles.stage, { top: `${centerY * 100}%` }]}>
      {/* Two sheets, and they have to stay two real views. Tipped opposite
          ways about one axis, the plate and the puck pass through each other,
          and iOS sorts the tilted layers of one parent by depth — so with all
          of them in one parent the plate swallows half the puck. A plain view
          flattens what is inside it, which leaves the puck's sheet lying
          whole on top of the plate's. */}
      <View collapsable={false} style={styles.sheet}>
        {PLATE_DEPTHS.map((depth) => (
          <PlateSlab
            key={`plate-${depth}`}
            depth={depth}
            cover={plateCover}
            elapsed={elapsed}
            timeline={timeline}
          />
        ))}
        <PlateFace cover={plateCover} elapsed={elapsed} timeline={timeline} />
      </View>
      <View collapsable={false} style={styles.sheet}>
        {PUCK_DEPTHS.map((depth) => (
          <PuckSlab
            key={`puck-${depth}`}
            depth={depth}
            cover={puckCover}
            elapsed={elapsed}
            timeline={timeline}
          />
        ))}
        <PuckFront cover={puckCover} elapsed={elapsed} timeline={timeline} />
        <PuckBack cover={puckCover} elapsed={elapsed} timeline={timeline} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // A point, not a box: the sheets are centred on it and every piece is centred
  // in its sheet, so each one's transform origin is the middle of the disc.
  stage: { position: 'absolute', left: '50%', width: 0, height: 0 },
  // The plate's box, and it has to be a real one. Laid out as a point at 0,0 a
  // sheet has an all-zero frame, and on iOS a recycled native view that is
  // handed an all-zero frame keeps the size of its last life: React Native
  // only applies a frame that differs from the one it has stored, and zeros
  // are what it stores when it recycles a view. Every mount but the first then
  // drew the whole disc half a plate up and to the left.
  sheet: { position: 'absolute', left: -PLATE / 2, top: -PLATE / 2, width: PLATE, height: PLATE },
  plate: { position: 'absolute', left: 0, top: 0, width: PLATE, height: PLATE },
  plateSlab: { borderRadius: PLATE / 2, backgroundColor: splashColors.plateEdge },
  puck: {
    position: 'absolute',
    left: (PLATE - PUCK) / 2,
    top: (PLATE - PUCK) / 2,
    width: PUCK,
    height: PUCK,
  },
  puckSlab: { borderRadius: PUCK / 2 },
  puckGlow: { borderRadius: PUCK / 2, backgroundColor: splashColors.discBackground },
});
