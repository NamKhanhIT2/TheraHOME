// The skeleton, drawn over a camera frame.
//
// One component for the training screen's camera pane (both layouts) and
// the dev measuring screen, so a joint is the same size and the same colour
// wherever the customer meets it.
//
// HOW IT LOOKS, and why (2026-12-07, twice in one day). The drawing is the
// one Hinge Health puts on its own camera pane, which is what the owner
// pointed at: a coloured disc on each joint, rimmed in a darker shade of
// itself, and between two joints a row of small white BEADS rather than a
// line.
//
// It began as a 1.5pt line with 3pt dots, all one colour: accurate, and
// from the two metres this screen is watched from, a scratch on the
// picture. The first redraw made the joints big and the bones 2.8pt solid
// strokes, and that was wrong the other way — "rất cứng và không giống thực
// tế" (owner, on the device): two solid white bars down a body read as a
// frame bolted on to it. Three things take the stiffness out:
//
//   - BEADS. A dotted bone lets the body show through it, so the eye joins
//     the joints up instead of being handed a rod.
//   - ONE BODY FROM THE SIDE. Every clip is filmed side-on, where the left
//     and right shoulder — and hip, and often knee — sit almost on top of
//     each other. Drawing both gave every torso two parallel rails a few
//     points apart: a ladder. Left and right joints that are close on
//     screen are now drawn as one, and pull apart smoothly as the limbs do
//     (`sides` below), so there is no moment where one dot pops into two.
//   - THE RIM is the joint's own colour, darker, not black.
//
// The colour moved with the first redraw and stays moved: a bone is white
// while its limb is fine and only takes a colour when that limb is the
// thing being corrected. A body moving well is green joints on white beads
// and nothing else.
//
// Only the bones the exercise is scored on are drawn — see `edgesFor` for
// why that is a decision rather than a default.
//
// Plain SVG, not Reanimated. Fifteen points move every single frame, so
// there is nothing to interpolate between — `useAnimatedProps` would add a
// worklet per joint and buy no smoothness. docs/motion.md warns off exactly
// this kind of continuous per-item animation.
import React, { memo } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { poseColors } from '@/theme';
import { POSE_CONFIDENT, POSE_EDGES, POSE_HIDDEN, POSE_STYLE, type PoseKey, type PosePoint } from '@/lib/pose';

/** How a limb is doing. `reference` is the neutral white — a body that is
 * being followed but not scored yet, as in the countdown. */
export type PoseLevel = 'reference' | 'ok' | 'warn' | 'bad' | 'weak';

/** How loudly a verdict speaks, for resolving a joint shared by two bones.
 * `weak` ranks with `ok` on purpose: "we could not see it" must never win
 * over "that limb is out", or an unseen wrist would mute a red forearm. */
const SEVERITY: Record<PoseLevel, number> = { reference: 0, ok: 1, weak: 1, warn: 2, bad: 3 };

/** What a bone's beads are drawn in. White for a limb that is fine: green
 * belongs to the joints. */
const BONE: Record<PoseLevel, string> = {
  reference: poseColors.reference,
  ok: poseColors.reference,
  weak: poseColors.weak,
  warn: poseColors.warn,
  bad: poseColors.bad,
};

/** The joints a body has two of. */
const SIDES: [PoseKey, PoseKey][] = [
  ['earL', 'earR'],
  ['shoulderL', 'shoulderR'],
  ['elbowL', 'elbowR'],
  ['wristL', 'wristR'],
  ['hipL', 'hipR'],
  ['kneeL', 'kneeR'],
  ['ankleL', 'ankleR'],
];

/** `${from}-${to}`, matching POSE_EDGES. */
export type EdgeId = string;

export interface PoseSkeletonProps {
  points: PosePoint[];
  width: number;
  height: number;
  /** Per-limb verdicts. Anything not named falls back to `level`. */
  levels?: Partial<Record<EdgeId, PoseLevel>>;
  /** The colour for everything `levels` does not mention. */
  level?: PoseLevel;
  /** Which bones to draw. Omitted means all of them, which is what the dev
   * screen wants and what no customer-facing screen should: see `edgesFor`
   * in poseCompare. A joint with no drawn bone is not drawn either — a
   * floating dot is noise, not information. */
  only?: Set<EdgeId>;
  /** Dims the whole skeleton. */
  opacity?: number;
}

type Spot = { x: number; y: number; c: number };
type Bone = { id: string; a: Spot; b: Spot; level: PoseLevel; guessed: boolean };
type Joint = { id: string; at: Spot; level: PoseLevel };

const worse = (a: PoseLevel, b: PoseLevel): PoseLevel => (SEVERITY[b] > SEVERITY[a] ? b : a);
/** Two things drawn at the same place are one thing. Half a point is finer
 * than anybody can see and coarse enough to survive float arithmetic. */
const place = (spot: Spot) => `${Math.round(spot.x * 2)}:${Math.round(spot.y * 2)}`;

export const PoseSkeleton = memo(function PoseSkeleton({
  points,
  width,
  height,
  levels,
  level = 'reference',
  only,
  opacity = 1,
}: PoseSkeletonProps) {
  if (width <= 0 || height <= 0 || points.length === 0) return null;

  const dot = Math.max(POSE_STYLE.minDot, width * POSE_STYLE.dotRatio);
  const bead = Math.max(POSE_STYLE.minLine, width * POSE_STYLE.lineRatio);
  const rim = dot * POSE_STYLE.ringRatio;
  const gap = bead * POSE_STYLE.beadGap;

  // Where each joint is DRAWN, in points. Not where it was detected: see
  // the note on sides at the top of this file. Scoring never reads this.
  const at = new Map<PoseKey, Spot>();
  for (const point of points) {
    if (point.c < POSE_HIDDEN) continue;
    at.set(point.k, { x: point.x * width, y: point.y * height, c: point.c });
  }
  const near = dot * POSE_STYLE.mergeNear;
  const far = dot * POSE_STYLE.mergeFar;
  for (const [left, right] of SIDES) {
    const l = at.get(left);
    const r = at.get(right);
    if (!l || !r) continue;
    const apart = Math.hypot(l.x - r.x, l.y - r.y);
    if (apart >= far) continue;
    // 0 while they are on top of each other, 1 once they are clear, and a
    // straight slide in between — so two joints part company, they do not
    // jump.
    const spread = Math.max(0, (apart - near) / (far - near));
    const mx = (l.x + r.x) / 2;
    const my = (l.y + r.y) / 2;
    // A joint seen clearly on one side is seen clearly: the far shoulder
    // is the guessed one, and it must not grey out the near one it joins.
    const seen = Math.max(l.c, r.c);
    at.set(left, { x: mx + (l.x - mx) * spread, y: my + (l.y - my) * spread, c: l.c + (seen - l.c) * (1 - spread) });
    at.set(right, { x: mx + (r.x - mx) * spread, y: my + (r.y - my) * spread, c: r.c + (seen - r.c) * (1 - spread) });
  }

  // Bones first: the joints drawn are the ones they end at. Two bones that
  // now lie on top of each other (both sides of a merged torso) are one
  // bone with the worse of their two verdicts.
  const bones = new Map<string, Bone>();
  const joints = new Map<string, Joint>();
  for (const [from, to] of POSE_EDGES) {
    if (only && !only.has(`${from}-${to}`)) continue;
    const a = at.get(from);
    const b = at.get(to);
    if (!a || !b) continue;
    const edge = levels?.[`${from}-${to}`] ?? level;
    // A limb is only as trustworthy as its worse end. Colouring a bone red
    // because the elbow it hangs from was a guess is how a feature like
    // this loses someone's trust in one session.
    const guessed = a.c < POSE_CONFIDENT || b.c < POSE_CONFIDENT;
    const id = `${place(a)}>${place(b)}`;
    const held = bones.get(id);
    bones.set(
      id,
      held
        ? { ...held, level: worse(held.level, edge), guessed: held.guessed && guessed }
        : { id, a, b, level: edge, guessed },
    );
    // A joint takes the WORST verdict of the bones that reach it. It once
    // took the screen-wide fallback, so a shoulder between two red bones
    // still had a green dot on it (reported from the device, 2026-10-19):
    // the limb said "wrong" and the joint said "fine", in one picture.
    for (const end of [a, b]) {
      const key = place(end);
      const joint = joints.get(key);
      joints.set(key, joint ? { ...joint, level: worse(joint.level, edge) } : { id: key, at: end, level: edge });
    }
  }

  // Each bone as one dashed stroke: a dash of almost no length with round
  // caps IS a bead, and one stroke per bone is a tenth of the nodes that a
  // circle per bead would hand React twenty-four times a second. The stroke
  // stops short of both joints, so no bead peeps out from under a disc, and
  // the spacing is stretched to land a bead exactly on each end.
  const strokes = [...bones.values()].flatMap((bone) => {
    const dx = bone.b.x - bone.a.x;
    const dy = bone.b.y - bone.a.y;
    const length = Math.hypot(dx, dy);
    const inset = dot + rim + bead * 0.75;
    const run = length - inset * 2;
    if (run <= 0) return [];
    const ux = dx / length;
    const uy = dy / length;
    const steps = Math.max(1, Math.round(run / gap));
    return [
      {
        ...bone,
        x1: bone.a.x + ux * inset,
        y1: bone.a.y + uy * inset,
        // A hair past the last bead, or its dash starts exactly where the
        // stroke ends and is never drawn.
        x2: bone.a.x + ux * (inset + run + 0.2),
        y2: bone.a.y + uy * (inset + run + 0.2),
        dash: `0.1 ${run / steps - 0.1}`,
      },
    ];
  });

  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none" opacity={opacity}>
      {/* The halo pass, under everything. A white bead on a white wall is
          invisible without it. */}
      {strokes.map((stroke) => (
        <Line
          key={`halo-${stroke.id}`}
          x1={stroke.x1}
          y1={stroke.y1}
          x2={stroke.x2}
          y2={stroke.y2}
          stroke={poseColors.halo}
          strokeWidth={bead + 2.4}
          strokeLinecap="round"
          strokeDasharray={stroke.dash}
        />
      ))}
      {strokes.map((stroke) => (
        <Line
          key={stroke.id}
          x1={stroke.x1}
          y1={stroke.y1}
          x2={stroke.x2}
          y2={stroke.y2}
          stroke={stroke.guessed ? poseColors.weak : BONE[stroke.level]}
          strokeWidth={bead}
          strokeLinecap="round"
          strokeDasharray={stroke.dash}
          opacity={stroke.guessed ? 0.55 : 1}
        />
      ))}

      {/* Joints last. Halo, rim and fill are three discs rather than one
          stroked one: a stroke straddles the edge, and half of it would eat
          into a disc that is only seven points across. */}
      {[...joints.values()].map((joint) => {
        const guessed = joint.at.c < POSE_CONFIDENT;
        // A guessed joint is smaller as well as grey: it should look like
        // less of a claim, not like a measurement in a different colour.
        const radius = guessed ? dot * 0.7 : dot;
        const tone: PoseLevel = guessed ? 'weak' : joint.level;
        return (
          <React.Fragment key={joint.id}>
            <Circle cx={joint.at.x} cy={joint.at.y} r={radius + rim + 1.2} fill={poseColors.halo} />
            <Circle cx={joint.at.x} cy={joint.at.y} r={radius + rim} fill={poseColors.rim[tone]} />
            <Circle cx={joint.at.x} cy={joint.at.y} r={radius} fill={poseColors[tone]} opacity={guessed ? 0.7 : 1} />
          </React.Fragment>
        );
      })}
    </Svg>
  );
});
