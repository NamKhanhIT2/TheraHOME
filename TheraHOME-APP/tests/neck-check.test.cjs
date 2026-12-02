// The free trial's 2-minute neck check. Two things must hold: the same
// answers always give the same score, so day 1 and day 7 can be compared.
// And any numbness down the arm always says "see a doctor", whatever the
// score is.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModule } = require('./call-test-helpers.cjs');

const neck = loadModule('src/lib/neckCheck.ts', {});

const none = { pain: 0, stiffness: 0, frequency: 0, screen: 0, sleep: 0, arm: 0 };
const worst = { pain: 3, stiffness: 3, frequency: 3, screen: 3, sleep: 2, arm: 2 };

test('no strain anywhere scores 0, the worst answers score 100', () => {
  assert.equal(neck.scoreNeck(none).score, 0);
  assert.equal(neck.scoreNeck(none).band, 'low');
  assert.equal(neck.scoreNeck(worst).score, 100);
  assert.equal(neck.scoreNeck(worst).band, 'high');
});

test('pain counts more than screen time', () => {
  const pain = neck.scoreNeck({ ...none, pain: 3 }).score;
  const screen = neck.scoreNeck({ ...none, screen: 3 }).score;
  assert.ok(pain > screen, `${pain} should be above ${screen}`);
});

test('arm numbness always asks for a doctor, even with a low score', () => {
  const result = neck.scoreNeck({ ...none, arm: 1 });
  assert.equal(result.seeDoctor, true);
  assert.equal(result.band, 'low');
  assert.equal(neck.scoreNeck(none).seeDoctor, false);
});

test('a partial check is not complete, and out-of-range answers are clamped', () => {
  assert.equal(neck.isComplete({ pain: 1 }), false);
  assert.equal(neck.isComplete(none), true);
  assert.equal(neck.scoreNeck({ ...worst, pain: 99, sleep: -4 }).score, neck.scoreNeck({ ...worst, sleep: 0 }).score);
});

test('at most three insights, and always at least one', () => {
  assert.equal(neck.scoreNeck(worst).insights.length, 3);
  assert.equal(JSON.stringify(neck.scoreNeck(none).insights), JSON.stringify(["neckInsightRoutine"]));
});

test('before and after: lower is better', () => {
  assert.equal(JSON.stringify(neck.neckChange(64, 41)), JSON.stringify({ delta: -23, better: true }));
  assert.equal(JSON.stringify(neck.neckChange(30, 35)), JSON.stringify({ delta: 5, better: false }));
});
