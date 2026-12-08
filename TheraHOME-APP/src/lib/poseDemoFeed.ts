// QA ONLY — a stand-in for the camera on "Tập cùng chuyên viên".
//
// That screen is the one part of the app nobody could look at without
// standing in front of a real phone: the simulator has no camera, and
// iPhone Mirroring switches the iPhone's camera off for as long as the Mac
// is driving it ("Camera của iPhone không khả dụng từ máy Mac"). Every note
// about it in docs/feature-notes.md ends "chưa kiểm được ngoài máy thật" —
// which meant the score, the advice, the coloured limbs and the summary
// were laid out blind and first seen by the owner.
//
// With this on, the screen is fed a body instead: the specialist's own
// track, a quarter of a second late, the way a customer following her would
// be. It then goes wrong on purpose on a fixed schedule, so one pass shows
// every state the screen has — following well, a limb out, half out of
// shot, nobody there.
//
// OFF unless the bundle was BUILT with `EXPO_PUBLIC_POSE_DEMO=1` (put it in
// `.env.local`, which is gitignored, build, look, delete it, rebuild). Expo
// inlines the variable at bundle time, so in any build made without it this
// constant is the literal `false` and everything behind it is dead code —
// there is no URL, gesture or account that turns it on in a shipped binary.
import type { PoseFrame, PoseKey, PosePoint } from './pose';
import { trackAspect, type PoseTrack, type TrackPoint, type TrackSample } from './poseTrack';

export const POSE_DEMO_FEED = process.env.EXPO_PUBLIC_POSE_DEMO === '1';

/** How far behind the specialist the stand-in follows. Inside the
 * comparator's ±600ms window, so this alone scores as following well. */
const FOLLOW_LAG_MS = 250;

/** One pass through every state, then round again. Seconds. */
const CYCLE = 24;
const WRONG_ARM_FROM = 12;
const HALF_OUT_FROM = 17;
const GONE_FROM = 21;

const LEGS: PoseKey[] = ['kneeL', 'kneeR', 'ankleL', 'ankleR'];
const WRISTS: PoseKey[] = ['wristL', 'wristR'];

/**
 * One camera frame's worth of points for the moment the clip is at.
 *
 * In VIEW coordinates, like the real thing: the clip is wider than the
 * camera pane is, so the figure keeps its own shape and is laid across the
 * middle of the pane rather than stretched to its height.
 */
export function demoFrame(track: PoseTrack, clipMs: number, paneAspect: number): PoseFrame {
  const frame: PoseFrame = {
    t: clipMs,
    points: [],
    mirrored: true,
    frameWidth: track.frameWidth,
    frameHeight: track.frameHeight,
  };
  const beat = (clipMs / 1000) % CYCLE;
  if (beat >= GONE_FROM) return frame;

  const pose = poseAt(track, Math.max(0, clipMs - FOLLOW_LAG_MS));
  if (!pose) return frame;

  // How tall the clip's frame is inside the pane once it spans its width.
  const squash = paneAspect / trackAspect(track);
  const points: PosePoint[] = [];
  for (const [key, value] of Object.entries(pose) as [PoseKey, TrackPoint][]) {
    if (!value) continue;
    let [x, y] = value;
    const confidence = value[2];
    if (beat >= HALF_OUT_FROM && LEGS.includes(key)) continue;
    if (beat >= WRONG_ARM_FROM && beat < HALF_OUT_FROM && WRISTS.includes(key)) {
      // Forearms thrown well off line: far enough that the elbow angle is
      // out by tens of degrees, which is what turns a limb red.
      x += 0.06;
      y -= 0.2;
    }
    points.push({ k: key, x, y: 0.5 + (y - 0.5) * squash, c: confidence });
  }
  frame.points = points;
  return frame;
}

/**
 * The specialist's pose at a moment, BETWEEN the track's samples.
 *
 * The track is 15 samples a second and the screen asks for 24. Handing back
 * the nearest sample (what `sampleAt` is for, and right for scoring) makes
 * the stand-in move in visible steps, and somebody judging how the skeleton
 * MOVES on this feed would be judging the feed. A real camera frame has no
 * such steps, so neither does this.
 */
function poseAt(track: PoseTrack, timeMs: number): TrackSample['p'] | null {
  const { samples } = track;
  if (samples.length === 0) return null;
  let low = 0;
  let high = samples.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (samples[middle].t < timeMs) low = middle + 1;
    else high = middle;
  }
  const after = samples[low];
  const before = samples[low > 0 ? low - 1 : 0];
  const span = after.t - before.t;
  if (span <= 0) return after.p;
  const along = Math.min(1, Math.max(0, (timeMs - before.t) / span));
  const pose: TrackSample['p'] = {};
  for (const key of Object.keys(after.p) as PoseKey[]) {
    const to = after.p[key];
    const from = before.p[key];
    if (!to) continue;
    pose[key] = from
      ? [from[0] + (to[0] - from[0]) * along, from[1] + (to[1] - from[1]) * along, Math.min(from[2], to[2])]
      : to;
  }
  return pose;
}
