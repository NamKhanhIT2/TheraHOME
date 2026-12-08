// How much of a day's lesson has actually been played.
//
// The server keeps, per customer per day, WHICH 10-second slices of the
// video have been seen (public.day_video_watch, see the 2026-12-04
// migration). This file is the client half: it turns the player's clock
// into slices, and decides where a returning customer resumes.
//
// Pure arithmetic on purpose — no React, no player, no network — so the
// rules below are tested directly (tests/lesson-watch.test.cjs).

/** Must match the `* 10` in public.record_day_video_watch. */
export const WATCH_BUCKET_SEC = 10;

/** A Mux lesson day counts as done after this much of it has been watched
 * (owner, 2026-12-04). Must match public.lesson_required_watch_sec. */
export const LESSON_MIN_WATCH_SEC = 300;

/** Seconds of a lesson that must be watched for the day to count: 5 minutes,
 * or 90% of a lesson shorter than that. Mirrors lesson_required_watch_sec. */
export function requiredWatchSec(durationSec: number): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return LESSON_MIN_WATCH_SEC;
  return Math.min(LESSON_MIN_WATCH_SEC, Math.ceil(durationSec * 0.9));
}

// A slice counts once more than half of it has been played. Counting it on
// the first tick would credit ten seconds to somebody dragging the scrubber
// across the timeline; demanding all ten would lose every slice a seek
// landed in the middle of.
const MIN_SEC_IN_BUCKET = 5;

// Two readings of the clock further apart than this did not come from
// playing: it was a seek (or the app was asleep). Generous enough for 2×
// speed at a one-second tick with a late timer.
const MAX_PLAYED_STEP_SEC = 3;

export interface WatchTracker {
  /** Feed the player's clock, about once a second. */
  tick(currentTime: number, playing: boolean): void;
  /** Slices completed since the last call — hand these to the server. */
  takeDirty(): number[];
  /** The send failed: put them back so the next send carries them. */
  restore(buckets: number[]): void;
  /** Slices the server already has from earlier sessions: counted, never
   * sent again. */
  seed(buckets: number[]): void;
  /** Seconds of the lesson seen so far, this session and earlier ones. */
  watchedSec(): number;
}

export function createWatchTracker(): WatchTracker {
  const played = new Map<number, number>();
  const done = new Set<number>();
  let dirty: number[] = [];
  let last: number | null = null;

  return {
    tick(currentTime, playing) {
      if (!Number.isFinite(currentTime) || currentTime < 0) return;
      if (!playing) {
        // Forget the last reading, so a pause followed by a seek does not
        // count the distance between them as viewing.
        last = null;
        return;
      }
      const step = last == null ? 0 : currentTime - last;
      last = currentTime;
      if (step <= 0 || step > MAX_PLAYED_STEP_SEC) return;
      const bucket = Math.floor(currentTime / WATCH_BUCKET_SEC);
      if (done.has(bucket)) return;
      const total = (played.get(bucket) ?? 0) + step;
      if (total >= MIN_SEC_IN_BUCKET) {
        done.add(bucket);
        played.delete(bucket);
        dirty.push(bucket);
      } else {
        played.set(bucket, total);
      }
    },
    takeDirty() {
      const out = dirty;
      dirty = [];
      return out;
    },
    restore(buckets) {
      dirty = buckets.concat(dirty);
    },
    seed(buckets) {
      for (const b of buckets) {
        if (Number.isInteger(b) && b >= 0) {
          done.add(b);
          played.delete(b);
        }
      }
    },
    watchedSec() {
      return done.size * WATCH_BUCKET_SEC;
    },
  };
}

/** Where to start a lesson somebody has opened before, in seconds — 0 means
 * from the top. Not worth resuming a few seconds in, and somebody who
 * stopped within the last half minute has finished: sending them to the
 * closing frame would look like a video that will not play. */
export function resumePosition(lastPositionSec: number, durationSec: number): number {
  if (!Number.isFinite(lastPositionSec) || !Number.isFinite(durationSec)) return 0;
  if (lastPositionSec < 15) return 0;
  if (durationSec > 0 && lastPositionSec > durationSec - 30) return 0;
  return Math.floor(lastPositionSec);
}

const MUX_ID = /^[A-Za-z0-9_-]{8,}$/;

/** Which Mux video a day plays for this market, or '' for "use YouTube".
 *
 * A market with no Mux id of its own but WITH its own YouTube link keeps
 * that link: the Vietnamese Mux video is a different recording, in a
 * different language. Only a market that already borrows the Vietnamese
 * video borrows the Vietnamese Mux id too. */
export function resolveMuxPlaybackId(
  market: string,
  day: {
    video_url_us?: string | null;
    video_url_malay?: string | null;
    mux_playback_id_vn?: string | null;
    mux_playback_id_us?: string | null;
    mux_playback_id_malay?: string | null;
  },
): string {
  const clean = (v: string | null | undefined) => (v && MUX_ID.test(v.trim()) ? v.trim() : '');
  const vn = clean(day.mux_playback_id_vn);
  if (market === 'US') return clean(day.mux_playback_id_us) || (day.video_url_us?.trim() ? '' : vn);
  if (market === 'MALAY') return clean(day.mux_playback_id_malay) || (day.video_url_malay?.trim() ? '' : vn);
  return vn;
}

export function muxStreamUrl(playbackId: string): string {
  return `https://stream.mux.com/${playbackId}.m3u8`;
}

/** A still from the video itself, served by Mux — no upload of our own. */
export function muxPosterUrl(playbackId: string): string {
  return `https://image.mux.com/${playbackId}/thumbnail.jpg?time=3&width=960`;
}
