// When the training screen makes a sound.
//
// The customer is two metres from the phone, looking at the specialist, not
// at a number. A colour change on a skeleton they are not watching tells
// them nothing; a sound does. Two of them:
//
//   good    "that is it" — once, when they settle into the movement.
//   adjust  "look up, something needs changing" — when a correction has
//           been on screen long enough that it is not a wobble, and again
//           every few seconds for as long as it stays there.
//
// Everything here exists to stop it chattering. The score moves on every
// camera frame; a sound that followed it would be a slot machine, and it
// plays over a specialist who is talking. So a state has to HOLD before it
// speaks, and "good" speaks once per time the customer gets there — silence
// after the chime means "still good".
//
// Pure: time is passed in, nothing is played here. src/hooks/usePoseCues.ts
// owns the speakers.

export type CueState = 'good' | 'adjust' | 'idle';
export type Cue = 'good' | 'adjust';

/** How long "good" has to last before it is announced. */
const GOOD_HOLD_MS = 1000;
/** Longer than `good`: being told off for a half-second wobble is worse
 * than being told a moment late. */
const ADJUST_HOLD_MS = 1200;
/** While the correction stays on screen. */
const ADJUST_REPEAT_MS = 6000;
/** Out of "good" for this long and getting back is worth a second chime. A
 * dip shorter than this is the same stretch of good form, not a new one. */
const REARM_MS = 2000;

export interface CueMachine {
  /** Feed every scored frame. Returns the sound to play now, if any. */
  step(state: CueState, nowMs: number): Cue | null;
  reset(): void;
}

export function createCueMachine(): CueMachine {
  let current: CueState = 'idle';
  let since = 0;
  let goodArmed = true;
  let leftGoodAt: number | null = null;
  let lastAdjustAt: number | null = null;

  return {
    step(state, nowMs) {
      if (state !== current) {
        if (current === 'good') leftGoodAt = nowMs;
        current = state;
        since = nowMs;
        if (state !== 'adjust') lastAdjustAt = null;
      }
      if (current !== 'good' && leftGoodAt !== null && nowMs - leftGoodAt >= REARM_MS) {
        goodArmed = true;
        leftGoodAt = null;
      }
      const held = nowMs - since;

      if (current === 'good') {
        leftGoodAt = null;
        if (goodArmed && held >= GOOD_HOLD_MS) {
          goodArmed = false;
          return 'good';
        }
        return null;
      }
      if (current === 'adjust') {
        const due = lastAdjustAt === null ? held >= ADJUST_HOLD_MS : nowMs - lastAdjustAt >= ADJUST_REPEAT_MS;
        if (due) {
          lastAdjustAt = nowMs;
          // Having been corrected, getting it right is news again.
          goodArmed = true;
          leftGoodAt = null;
          return 'adjust';
        }
      }
      return null;
    },
    reset() {
      current = 'idle';
      since = 0;
      goodArmed = true;
      leftGoodAt = null;
      lastAdjustAt = null;
    },
  };
}
