// When the app restarts itself into a downloaded OTA update. The failures
// this guards against are a restart that throws away where the customer was
// going (a notification tap, a call, a training session), and a restart loop.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModule } = require('./call-test-helpers.cjs');

const { shouldReload, isBusyPath, AWAY_BEFORE_RELOAD_MS } = loadModule('src/lib/otaReload.ts', {});

const base = {
  moment: 'boot',
  pendingUpdateId: 'new',
  runningUpdateId: 'old',
  lastTriedUpdateId: null,
  appActive: true,
  awayMs: 0,
  path: '/',
  callRinging: false,
  intent: false,
};

test('restarts under the splash when an update is waiting', () => {
  assert.equal(shouldReload(base), true);
});

test('does nothing without a waiting update, or when it is already running', () => {
  assert.equal(shouldReload({ ...base, pendingUpdateId: null }), false);
  assert.equal(shouldReload({ ...base, runningUpdateId: 'new' }), false);
});

test('never restarts twice for the same update', () => {
  assert.equal(shouldReload({ ...base, lastTriedUpdateId: 'new' }), false);
  assert.equal(shouldReload({ ...base, lastTriedUpdateId: 'older' }), true);
});

test('keeps a notification tap or deep link', () => {
  assert.equal(shouldReload({ ...base, intent: true }), false);
  assert.equal(shouldReload({ ...base, moment: 'resume', awayMs: AWAY_BEFORE_RELOAD_MS, intent: true }), false);
});

test('leaves calls, training and drafts alone, and a background launch', () => {
  assert.equal(shouldReload({ ...base, callRinging: true }), false);
  assert.equal(shouldReload({ ...base, appActive: false }), false);
  for (const path of ['/call/abc', '/train/d1', '/trial/check', '/community/create', '/chat/ai']) {
    assert.equal(shouldReload({ ...base, path }), false, path);
  }
});

test('a return restarts only after a long absence', () => {
  const resume = { ...base, moment: 'resume' };
  assert.equal(shouldReload({ ...resume, awayMs: 60_000 }), false);
  assert.equal(shouldReload({ ...resume, awayMs: AWAY_BEFORE_RELOAD_MS - 1 }), false);
  assert.equal(shouldReload({ ...resume, awayMs: AWAY_BEFORE_RELOAD_MS }), true);
});

test('busy paths match whole segments only', () => {
  assert.equal(isBusyPath('/call'), true);
  assert.equal(isBusyPath('/callback'), false);
  assert.equal(isBusyPath('/store'), false);
  assert.equal(isBusyPath('/community'), false);
  assert.equal(isBusyPath(null), false);
});
