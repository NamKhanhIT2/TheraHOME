// Steadies the skeleton that is DRAWN over the camera, and nothing else.
//
// A pose detector does not return the same shoulder twice. Standing still,
// every joint wanders a few pixels from frame to frame, and a skeleton drawn
// straight from that shivers — which reads as the app not being sure where
// the body is. The obvious cure, averaging, trades the shiver for lag: the
// drawing trails the arm, and that reads as slow.
//
// This is the One-Euro filter (Casiez, Roussel & Vogel, CHI 2012), the
// standard answer to exactly that trade: a low-pass filter whose cutoff
// rises with speed. A joint that is barely moving is smoothed hard, so it
// sits still; a joint that is moving fast is hardly smoothed at all, so it
// keeps up.
//
// The SCORE never sees these points. The comparator is fed the raw ones and
// does its own smoothing on angles; filtering twice would only make the
// verdict later.
import type { PoseKey, PosePoint } from './pose';

/** Hz. The cutoff for a joint at rest — lower is steadier and laggier. */
const MIN_CUTOFF = 1.5;
/** How fast the cutoff opens up with speed (speed is in view-widths per
 * second). An arm swung across a third of the frame in half a second is
 * ~0.7/s, which puts the cutoff near 7 Hz — effectively unfiltered. */
const BETA = 8;
/** Hz. Cutoff for the speed estimate itself. */
const SPEED_CUTOFF = 1;
/** A joint unseen for this long starts again from where it reappears,
 * rather than gliding there from wherever it was last seen. */
const FORGET_MS = 250;

interface Axis { value: number; speed: number }
interface Joint { x: Axis; y: Axis; at: number }

function alpha(cutoff: number, seconds: number): number {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / seconds);
}

function step(axis: Axis, raw: number, seconds: number): number {
  const speed = (raw - axis.value) / seconds;
  axis.speed += (speed - axis.speed) * alpha(SPEED_CUTOFF, seconds);
  const cutoff = MIN_CUTOFF + BETA * Math.abs(axis.speed);
  axis.value += (raw - axis.value) * alpha(cutoff, seconds);
  return axis.value;
}

export interface PointSmoother {
  /** `timeMs` is any monotonic clock; only differences are used. */
  push(points: PosePoint[], timeMs: number): PosePoint[];
  reset(): void;
}

export function createPointSmoother(): PointSmoother {
  const joints = new Map<PoseKey, Joint>();
  return {
    push(points, timeMs) {
      return points.map((point) => {
        const held = joints.get(point.k);
        const seconds = held ? (timeMs - held.at) / 1000 : 0;
        if (!held || seconds <= 0 || timeMs - held.at > FORGET_MS) {
          joints.set(point.k, { x: { value: point.x, speed: 0 }, y: { value: point.y, speed: 0 }, at: timeMs });
          return point;
        }
        held.at = timeMs;
        return { ...point, x: step(held.x, point.x, seconds), y: step(held.y, point.y, seconds) };
      });
    },
    reset() {
      joints.clear();
    },
  };
}
