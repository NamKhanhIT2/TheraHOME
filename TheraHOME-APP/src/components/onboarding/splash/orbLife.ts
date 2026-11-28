/**
 * What the opening orb does once it exists, as keyframes.
 *
 * The orb follows the one in the reference film: a translucent bubble that
 * lands vivid, breathes out into a faint ring, and fills back into a soft
 * blue ring with one pink lobe travelling round it. None of that follows a
 * formula — it was read off the film a frame at a time — so it lives here as
 * tracks rather than as easing inside `AiOrb`.
 *
 * A track is a flat list `[t0, v0, t1, v1, …]`. `t` is in milliseconds from
 * the moment the orb lands (`orbPop[1]`), so negative times are the flood
 * closing in. Before its first key and after its last, a track holds.
 */
export type Track = readonly number[];

export interface OrbLife {
  /** Radius, as a fraction of the landed orb's. */
  readonly size: Track;
  /** Where the ring's inner edge has thinned to half, in radii: 0.5 is a
   * thick bubble, 0.8 a thin ring. */
  readonly inner: Track;
  /** Density in the middle of the blue arc, 0–1. */
  readonly blue: Track;
  /** Density in the middle of the pink lobe, 0–1. */
  readonly pink: Track;
  /** Density where the pink and the blue meet, 0–1. It goes its own way: the
   * two seams are the darkest part of the bubble as it lands and of the ring
   * it settles into, and the palest part of the breath between. */
  readonly seam: Track;
  /** Where the middle of the pink lobe is, in degrees clockwise from 12
   * o'clock. It never wraps: 394 is 34, one turn later. */
  readonly pinkAt: Track;
  /** How much of the ring the pink takes, in degrees. */
  readonly pinkArc: Track;
  /** How far the pale core sits off-centre, toward the pink, in radii. It is
   * what makes one side of the ring thick and the other a crescent. */
  readonly lean: Track;
}

/**
 * Reads a track at `t`. Between keys it is a monotone cubic (the slope at a
 * key is the harmonic mean of the slopes either side, and zero where they
 * disagree), so a value never overshoots the keys it runs between — a plain
 * spline would swell the orb past full size on its way out of the dip.
 */
export function track(keys: Track, t: number): number {
  'worklet';
  const last = keys.length - 2;
  if (t <= keys[0]) return keys[1];
  if (t >= keys[last]) return keys[last + 1];
  let i = 0;
  while (keys[i + 2] <= t) i += 2;
  const t0 = keys[i];
  const v0 = keys[i + 1];
  const v1 = keys[i + 3];
  const h = keys[i + 2] - t0;
  const d = (v1 - v0) / h;
  let m0 = 0;
  if (i > 0) {
    const hp = t0 - keys[i - 2];
    const dp = (v0 - keys[i - 1]) / hp;
    if (dp * d > 0) {
      const w1 = 2 * h + hp;
      const w2 = h + 2 * hp;
      m0 = (w1 + w2) / (w1 / dp + w2 / d);
    }
  }
  let m1 = 0;
  if (i + 2 < last) {
    const hn = keys[i + 4] - keys[i + 2];
    const dn = (keys[i + 5] - v1) / hn;
    if (d * dn > 0) {
      const w1 = 2 * hn + h;
      const w2 = hn + 2 * h;
      m1 = (w1 + w2) / (w1 / d + w2 / dn);
    }
  }
  const s = (t - t0) / h;
  const s2 = s * s;
  const s3 = s2 * s;
  return (
    (2 * s3 - 3 * s2 + 1) * v0 +
    (s3 - 2 * s2 + s) * h * m0 +
    (3 * s2 - 2 * s3) * v1 +
    (s3 - s2) * h * m1
  );
}

/**
 * The first launch: the film's orb, key for key, for its first two seconds.
 *
 *     0  lands as a vivid bubble — blue, with a pink crescent at the upper
 *        right, travelling clockwise;
 *   470  the crescent has swept round to the lower right, and the bubble
 *        breathes out: shrinks by a quarter and thins until it is mostly core;
 *   970  at its faintest, a thread of a ring;
 *  1440  full again, now a soft ring, the pink spread over half of it;
 *  2000  the pink has slowed to a creep at the bottom, on its way round to
 *        the lower left, and the ring has the look it keeps: pale arcs, the
 *        two seams the darkest part, the core pushed toward the pink. This
 *        is where the splash takes it away (`orbSettle`), so the keys after
 *        it only cover the fade.
 */
export const PHOENIX_FULL: OrbLife = {
  size: [
    -1000, 1, 0, 1, 470, 1, 520, 0.95, 570, 0.85, 610, 0.795, 690, 0.77, 770, 0.81,
    850, 0.828, 970, 0.84, 1040, 0.863, 1100, 0.913, 1200, 0.932, 1300, 0.958,
    1440, 0.983, 1570, 0.977, 1640, 0.93, 1700, 0.88, 1770, 0.9, 1840, 0.89,
    1900, 0.905, 2040, 0.887, 2100, 0.955, 2170, 0.963, 2240, 0.923, 2300, 0.885,
    2440, 0.922, 2570, 0.946, 2700, 0.934, 2840, 0.969, 3000, 0.979,
  ],
  inner: [
    -1000, 0.54, 0, 0.54, 470, 0.54, 500, 0.58, 570, 0.62, 640, 0.64, 670, 0.66,
    800, 0.67, 840, 0.75, 900, 0.78, 970, 0.81, 1070, 0.77, 1170, 0.72, 1300, 0.67,
    1370, 0.64, 1440, 0.6, 1500, 0.57, 1570, 0.57, 1700, 0.6, 1840, 0.63, 1900, 0.63,
    1970, 0.71, 2040, 0.72, 2170, 0.67, 2300, 0.75, 2370, 0.75, 2440, 0.71,
    2570, 0.71, 2700, 0.69, 2840, 0.63, 3000, 0.61,
  ],
  // The flood is denser than the bubble it lands as: spread over the whole
  // screen, the bubble's own blue is a tint and not a colour.
  blue: [
    -1000, 0.85, -400, 0.85, 0, 0.7, 470, 0.7, 570, 0.6, 670, 0.5, 800, 0.44,
    970, 0.4, 1200, 0.48, 1500, 0.6, 1770, 0.5, 1900, 0.4, 2040, 0.35, 2400, 0.33,
    3000, 0.33,
  ],
  pink: [
    -1000, 0.66, 0, 0.66, 470, 0.66, 570, 0.52, 670, 0.4, 970, 0.37, 1200, 0.55,
    1500, 0.7, 1770, 0.7, 1900, 0.55, 2040, 0.46, 2400, 0.41, 3000, 0.41,
  ],
  seam: [
    -1000, 0.88, 0, 0.88, 470, 0.88, 570, 0.62, 670, 0.4, 970, 0.28, 1200, 0.32,
    1500, 0.38, 1770, 0.4, 1900, 0.5, 2040, 0.6, 2400, 0.68, 3000, 0.68,
  ],
  // Before the landing the film has nothing to copy — its orb pops out of a
  // dot — so the turn is run backwards from where it lands, at the speed it
  // lands with, and eased off toward the start of the flood.
  pinkAt: [
    -1500, -559, -900, -454, -450, -254, 0, 34, 100, 74, 170, 100, 270, 123, 340, 139,
    470, 155, 570, 161, 740, 167, 800, 187, 840, 205, 900, 241, 970, 266, 1040, 274,
    1170, 276, 1240, 298, 1300, 355, 1370, 376, 1440, 400, 1500, 427, 1570, 438,
    1700, 460, 1770, 492, 1840, 515, 1970, 541, 2040, 544, 2400, 562, 2900, 574,
  ],
  pinkArc: [
    -900, 95, 0, 90, 170, 102, 470, 110, 600, 90, 800, 84, 920, 68, 1000, 95,
    1100, 150, 1240, 195, 1370, 225, 1500, 185, 1700, 165, 1840, 150, 2040, 132,
    2400, 145, 2900, 150,
  ],
  lean: [
    -900, 0.25, 0, 0.25, 470, 0.25, 700, 0.15, 1000, 0.08, 1440, 0.08, 1900, 0.18,
    2400, 0.22, 2900, 0.22,
  ],
};

/**
 * Every launch after: the same landing, with the two seconds between it and
 * the ring folded into half of one. It lands vivid, takes one breath, and is
 * already the soft ring — still turning — as it draws down into the logo.
 */
export const PHOENIX_SHORT: OrbLife = {
  size: [-700, 1, 0, 1, 80, 1, 230, 0.86, 450, 0.97],
  inner: [-700, 0.54, 0, 0.54, 80, 0.54, 250, 0.72, 450, 0.66, 850, 0.665],
  blue: [-700, 0.85, -300, 0.85, 0, 0.7, 80, 0.7, 230, 0.46, 450, 0.36, 850, 0.33],
  pink: [-700, 0.66, 0, 0.66, 80, 0.66, 230, 0.44, 450, 0.44, 850, 0.41],
  seam: [-700, 0.88, 0, 0.88, 80, 0.86, 230, 0.4, 450, 0.6, 850, 0.68],
  pinkAt: [-1050, -470, -700, -414, 0, 34, 100, 74, 200, 105, 300, 140, 450, 180, 850, 225],
  pinkArc: [-700, 95, 0, 90, 230, 85, 450, 140, 850, 150],
  lean: [-700, 0.25, 0, 0.25, 250, 0.15, 450, 0.2, 850, 0.22],
};
