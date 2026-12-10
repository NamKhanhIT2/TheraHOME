// Who is shown which launch popup (src/lib/appPopups.ts). The console lets
// staff aim a popup at a market and at activated / not-yet-activated
// customers, and choose once / once a day / every launch; these are the
// promises that menu makes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModule } = require('./call-test-helpers.cjs');

const { pickAppPopup, isDue, screenRoute, seenKey, MUTED } = loadModule('src/lib/appPopups.ts', {});

const NOW = new Date(2026, 11, 10, 9, 0, 0);
const USER = 'u1';

function popup(over = {}) {
  return {
    id: 'p1',
    market: 'VN',
    audience: 'all',
    layout: 'image',
    imageUrl: 'https://example.test/a.jpg',
    imageAspect: 0.8,
    title: null,
    body: null,
    ctaLabel: null,
    linkKind: 'none',
    linkTarget: null,
    frequency: 'once',
    priority: 0,
    startsAt: new Date(2026, 11, 1).toISOString(),
    endsAt: new Date(2026, 11, 31).toISOString(),
    ...over,
  };
}

function pick(popups, over = {}) {
  return pickAppPopup(popups, { userId: USER, market: 'VN', activated: true, seen: {}, now: NOW, ...over });
}

test('a "once" popup is shown once, then never', () => {
  assert.equal(isDue(popup(), undefined, NOW), true);
  assert.equal(isDue(popup(), new Date(2026, 10, 1).toISOString(), NOW), false);
});

test('a daily popup comes back the next calendar day, not 24 hours later', () => {
  const daily = popup({ frequency: 'daily' });
  assert.equal(isDue(daily, new Date(2026, 11, 10, 0, 5).toISOString(), NOW), false);
  assert.equal(isDue(daily, new Date(2026, 11, 9, 23, 59).toISOString(), NOW), true);
});

test('"Không hiện lại" silences even an every-launch popup', () => {
  const every = popup({ frequency: 'every_open' });
  assert.equal(isDue(every, NOW.toISOString(), NOW), true);
  assert.equal(isDue(every, MUTED, NOW), false);
});

test('market: its own market or ALL', () => {
  assert.equal(pick([popup({ market: 'US' })]), null);
  assert.equal(pick([popup({ market: 'ALL' })])?.id, 'p1');
});

test('audience waits while activation is unknown, but "all" does not', () => {
  assert.equal(pick([popup({ audience: 'not_activated' })], { activated: null }), null);
  assert.equal(pick([popup({ audience: 'activated' })], { activated: null }), null);
  assert.equal(pick([popup({ audience: 'all' })], { activated: null })?.id, 'p1');
  assert.equal(pick([popup({ audience: 'not_activated' })], { activated: false })?.id, 'p1');
  assert.equal(pick([popup({ audience: 'not_activated' })], { activated: true }), null);
});

test('an ended or not-yet-started popup is skipped even if cached', () => {
  assert.equal(pick([popup({ endsAt: new Date(2026, 11, 10, 8).toISOString() })]), null);
  assert.equal(pick([popup({ startsAt: new Date(2026, 11, 10, 10).toISOString() })]), null);
});

test('highest priority wins, then the newest', () => {
  const low = popup({ id: 'low', priority: 0, startsAt: new Date(2026, 11, 9).toISOString() });
  const high = popup({ id: 'high', priority: 5, startsAt: new Date(2026, 11, 1).toISOString() });
  const newer = popup({ id: 'newer', priority: 0, startsAt: new Date(2026, 11, 9, 12).toISOString() });
  assert.equal(pick([low, high, newer])?.id, 'high');
  assert.equal(pick([low, newer])?.id, 'newer');
});

test('one already seen steps aside for the next one due', () => {
  const a = popup({ id: 'a', priority: 5 });
  const b = popup({ id: 'b', priority: 1 });
  const seen = { [seenKey(USER, 'a')]: NOW.toISOString() };
  assert.equal(pick([a, b], { seen })?.id, 'b');
  // Another account on the same phone still gets its own turn.
  assert.equal(pickAppPopup([a, b], { userId: 'u2', market: 'VN', activated: true, seen, now: NOW })?.id, 'a');
});

test('a poster with no picture, or a card with no title, is never shown', () => {
  assert.equal(pick([popup({ imageUrl: null })]), null);
  assert.equal(pick([popup({ layout: 'card', imageUrl: null, title: null })]), null);
  assert.equal(pick([popup({ layout: 'card', imageUrl: null, title: 'Hi' })])?.id, 'p1');
});

test('an unknown screen key opens nothing rather than a wrong screen', () => {
  assert.equal(screenRoute('store'), '/store');
  assert.equal(screenRoute('referral'), '/profile/referral');
  assert.equal(screenRoute('some_future_screen'), null);
  assert.equal(screenRoute(null), null);
});
