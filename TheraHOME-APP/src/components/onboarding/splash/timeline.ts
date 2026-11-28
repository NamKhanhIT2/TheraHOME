/**
 * Every time in this splash, in one place, in milliseconds from the moment
 * the screen mounts.
 *
 * There are two of them. `CINEMATIC` is the full piece (~14s) and plays
 * once, on the first launch after install. `BRIEF` is the ~3.75s cut every
 * launch after that: the orb, then "TheraAI Engine" over the tagline, with no
 * disc, notes or logo.
 * The owner chose that split (2026-11-10) so repeat launches use a short cut.
 *
 * The two share one component; the only thing that differs is this object,
 * so a phase that is cut simply has a window placed past the end of time.
 */

import { PHOENIX_FULL, PHOENIX_SHORT, type OrbLife } from './orbLife';

type Window = readonly [number, number];

/** Far enough past any real `elapsed` that `span()` on it is always 0. */
const NEVER: Window = [1e7, 1e7 + 1];

export interface SplashTimeline {
  /** Whether the disc / fly-through / notes act plays at all. */
  readonly cinematic: boolean;
  /** When `onFinished` fires and the app is allowed to take the screen. */
  readonly total: number;

  /** The flood: out-of-focus colour closes in from the edges of the screen. */
  readonly orbIn: Window;
  /** The flood contracts into the orb and comes into focus. */
  readonly orbPop: Window;
  /** What the orb does from the moment it lands (`orbPop[1]`) until it goes. */
  readonly orbLife: OrbLife;
  /** The orb widens into the seat the puck is about to take. */
  readonly orbSettle: Window;
  readonly orbOut: Window;

  /** The disc — a plate with a puck seated on it — grows out from behind the orb. */
  readonly discIn: Window;
  /** The plate tips one way about the diagonal, most of the way to edge-on. */
  readonly plateSwing: Window;
  /** The plate comes at the camera until it is the floor of the whole screen. */
  readonly plateFly: Window;
  /** The puck tips the other way, through edge-on, round to its back. */
  readonly puckSwing: Window;
  /** The puck follows the plate at the camera until it, in turn, is the whole screen. */
  readonly puckFly: Window;
  /** The puck, by now the backdrop, dissolves into the wash. */
  readonly discOut: Window;

  readonly engineIn: Window;
  readonly engineOut: Window;
  readonly wash: Window;

  readonly notesMount: Window;
  readonly notesIn: Window;
  readonly notesOut: Window;
  readonly camera: Window;

  readonly brandIn: Window;
  /** The tagline's first word starts rising at the open; its last word has
   * landed by the close, whatever the language. Leave the whole line on
   * screen a while after that before `brandOut` / `recenter`. */
  readonly taglineIn: Window;
  readonly recenter: Window;
  readonly brandOut: Window;
  readonly zoomOut: Window;
  readonly fadeOut: Window;
}

/** Opens on the flood; there is no logo and no ink before it (both removed at
 * the owner's request). The orb has two seconds to itself between landing and
 * the disc — `PHOENIX_FULL` needs that long to breathe out and come back as
 * the ring; cut it shorter and the disc arrives while the orb is a thread.
 * The disc is held for a second before it comes apart, so the opposite drift
 * of plate and puck has time to read.
 *
 * The four windows of the flip open together and close one after another: the
 * plate is down in 420ms and is the whole screen by 600; the puck is through
 * edge-on at 400, on its back at 800, and the whole screen by 950. They were
 * read off the reference recording frame by frame — move one and check the
 * other three still hand over to each other. */
export const CINEMATIC: SplashTimeline = {
  cinematic: true,
  total: 14_100,
  orbIn: [0, 700],
  orbPop: [600, 1_500],
  orbLife: PHOENIX_FULL,
  orbSettle: [3_500, 4_300],
  orbOut: [3_750, 4_350],
  discIn: [3_500, 4_500],
  plateSwing: [5_600, 6_020],
  plateFly: [5_600, 6_200],
  puckSwing: [5_600, 6_400],
  puckFly: [5_600, 6_550],
  discOut: [6_550, 6_900],
  engineIn: [3_850, 4_600],
  engineOut: [5_480, 5_860],
  wash: [6_100, 7_400],
  notesMount: [6_200, 10_900],
  notesIn: [6_250, 7_000],
  notesOut: [10_100, 10_700],
  camera: [6_300, 10_700],
  brandIn: [10_300, 11_100],
  taglineIn: [10_850, 11_850],
  recenter: [12_300, 12_800],
  brandOut: [12_250, 12_700],
  zoomOut: [12_500, 13_500],
  fadeOut: [13_000, 13_600],
};

/**
 * Launch two onward. A shorter cut: the same flood and the same orb, which
 * then gives way to the words "TheraAI Engine" and the tagline under them
 * instead of to the plate. No logo (owner, 2026-11-14).
 */
export const BRIEF: SplashTimeline = {
  cinematic: false,
  total: 3_750,
  orbIn: [0, 450],
  orbPop: [350, 1_050],
  orbLife: PHOENIX_SHORT,
  orbSettle: NEVER,
  orbOut: [1_500, 1_900],
  discIn: NEVER,
  plateSwing: NEVER,
  plateFly: NEVER,
  puckSwing: NEVER,
  puckFly: NEVER,
  discOut: NEVER,
  engineIn: NEVER,
  engineOut: NEVER,
  wash: NEVER,
  notesMount: NEVER,
  notesIn: NEVER,
  notesOut: NEVER,
  camera: NEVER,
  brandIn: [1_500, 2_150],
  // The whole line is in by 2.7s and stays, complete, for 0.6s — it was
  // being taken away while its last words were still on their way.
  taglineIn: [1_800, 2_700],
  recenter: NEVER,
  brandOut: [3_300, 3_550],
  zoomOut: [3_300, 3_700],
  fadeOut: [3_400, 3_700],
};

// ── Easing, all worklet-safe: these run on the UI thread every frame. ──

export function clamp01(v: number): number {
  'worklet';
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** 0 before the window, 1 after it, linear through it. */
export function span(t: number, w: Window): number {
  'worklet';
  return clamp01((t - w[0]) / (w[1] - w[0]));
}

export function mix(a: number, b: number, k: number): number {
  'worklet';
  return a + (b - a) * k;
}

export function easeOut(p: number): number {
  'worklet';
  return 1 - Math.pow(1 - p, 3);
}

export function easeInOut(p: number): number {
  'worklet';
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

/** Smoothstep. Eases at both ends like `easeInOut`, but spends less of its
 * time nearly still — a turning disc on `easeInOut` hangs at each end. */
export function smooth(p: number): number {
  'worklet';
  return p * p * (3 - 2 * p);
}

/** Overshoots past 1 and comes back — the orb's and the logo's arrival. */
export function easeBack(p: number): number {
  'worklet';
  const c1 = 1.6;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
}
