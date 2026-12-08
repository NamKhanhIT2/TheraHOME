// What counts as "watched". These numbers end up in front of the owner as a
// customer's adherence, so the two ways of inflating them — dragging the
// scrubber, and replaying one part — are pinned here, along with the market
// rule that keeps an English customer off the Vietnamese recording.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModule } = require('./call-test-helpers.cjs');

const { createWatchTracker, resumePosition, resolveMuxPlaybackId, requiredWatchSec } = loadModule('src/lib/lessonWatch.ts', {});

function play(tracker, from, to, step = 1) {
  for (let t = from; t <= to; t += step) tracker.tick(t, true);
}

test('a slice counts once more than half of it has played', () => {
  const tr = createWatchTracker();
  play(tr, 0, 4);
  assert.deepEqual([...tr.takeDirty()], []);
  play(tr, 5, 6);
  assert.deepEqual([...tr.takeDirty()], [0]);
});

test('playing straight through counts every slice once', () => {
  const tr = createWatchTracker();
  play(tr, 0, 59);
  assert.deepEqual([...tr.takeDirty()], [0, 1, 2, 3, 4, 5]);
  assert.deepEqual([...tr.takeDirty()], []);
});

test('replaying a part adds nothing', () => {
  const tr = createWatchTracker();
  play(tr, 0, 19);
  tr.takeDirty();
  tr.tick(0, false);
  play(tr, 0, 19);
  assert.deepEqual([...tr.takeDirty()], []);
});

test('dragging the scrubber across the video counts nothing', () => {
  const tr = createWatchTracker();
  for (let t = 0; t <= 1600; t += 40) tr.tick(t, true);
  assert.deepEqual([...tr.takeDirty()], []);
});

test('time spent paused is not viewing', () => {
  const tr = createWatchTracker();
  play(tr, 0, 3);
  tr.tick(3, false);
  tr.tick(9, true); // resumed after a seek while paused
  assert.deepEqual([...tr.takeDirty()], []);
});

test('double speed still counts the content that went past', () => {
  const tr = createWatchTracker();
  play(tr, 0, 60, 2);
  assert.deepEqual([...tr.takeDirty()], [0, 1, 2, 3, 4, 5]);
});

test('a failed send is carried by the next one', () => {
  const tr = createWatchTracker();
  play(tr, 0, 9);
  const first = tr.takeDirty();
  tr.restore(first);
  play(tr, 10, 19);
  assert.deepEqual([...tr.takeDirty()], [0, 1]);
});

test('resumes mid-lesson, but not from the first seconds or the last', () => {
  assert.equal(resumePosition(600.7, 1680), 600);
  assert.equal(resumePosition(8, 1680), 0);
  assert.equal(resumePosition(1670, 1680), 0);
  assert.equal(resumePosition(NaN, 1680), 0);
});

test('a market with its own YouTube video never borrows the Vietnamese Mux one', () => {
  const day = { mux_playback_id_vn: 'vnvnvnvnvn', video_url_us: 'https://youtu.be/en', video_url_malay: null };
  assert.equal(resolveMuxPlaybackId('VN', day), 'vnvnvnvnvn');
  assert.equal(resolveMuxPlaybackId('US', day), '');
  assert.equal(resolveMuxPlaybackId('MALAY', day), 'vnvnvnvnvn');
  assert.equal(resolveMuxPlaybackId('US', { ...day, mux_playback_id_us: 'usususususus' }), 'usususususus');
});

test('a malformed id means YouTube, not a broken player', () => {
  assert.equal(resolveMuxPlaybackId('VN', { mux_playback_id_vn: 'https://stream.mux.com/x' }), '');
  assert.equal(resolveMuxPlaybackId('VN', {}), '');
});

test('a day counts after 5 minutes, or 90% of a shorter lesson', () => {
  assert.equal(requiredWatchSec(1680), 300);
  assert.equal(requiredWatchSec(200), 180);
  assert.equal(requiredWatchSec(0), 300);
  assert.equal(requiredWatchSec(NaN), 300);
});

test('slices from earlier sessions count towards the 5 minutes but are not sent again', () => {
  const tr = createWatchTracker();
  tr.seed([0, 1, 2]);
  assert.equal(tr.watchedSec(), 30);
  play(tr, 0, 39);
  assert.deepEqual([...tr.takeDirty()], [3]);
  assert.equal(tr.watchedSec(), 40);
});
