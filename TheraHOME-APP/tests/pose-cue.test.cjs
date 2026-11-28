// The cue machine and the drawing filter: when the training screen makes a
// sound, and that the steadied skeleton neither shivers nor trails.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModule } = require('./call-test-helpers.cjs');

const { createCueMachine } = loadModule('src/lib/poseCue.ts', {});
const { createPointSmoother } = loadModule('src/lib/poseSmooth.ts', {});

/** Feed one state at 24 fps from `from` to `to` ms; collect what played. */
function run(machine, state, from, to) {
  const played = [];
  for (let t = from; t < to; t += 42) {
    const cue = machine.step(state, t);
    if (cue) played.push([cue, t]);
  }
  return played;
}

test('good chimes once after holding, then stays quiet', () => {
  const machine = createCueMachine();
  const played = run(machine, 'good', 0, 30_000);
  assert.equal(played.length, 1);
  assert.equal(played[0][0], 'good');
  assert.ok(played[0][1] >= 1000 && played[0][1] < 1100);
});

test('a flicker of good says nothing', () => {
  const machine = createCueMachine();
  let played = [];
  for (let t = 0; t < 10_000; t += 600) {
    played = played.concat(run(machine, 'good', t, t + 300), run(machine, 'idle', t + 300, t + 600));
  }
  assert.deepEqual(played, []);
});

test('a short dip out of good does not earn a second chime', () => {
  const machine = createCueMachine();
  const played = [
    ...run(machine, 'good', 0, 3000),
    ...run(machine, 'idle', 3000, 3800),
    ...run(machine, 'good', 3800, 8000),
  ];
  assert.equal(played.length, 1);
});

test('adjust waits, then repeats while it lasts', () => {
  const machine = createCueMachine();
  const played = run(machine, 'adjust', 0, 14_000);
  assert.deepEqual(played.map(([cue]) => cue), ['adjust', 'adjust', 'adjust']);
  assert.ok(played[0][1] >= 1200 && played[0][1] < 1300);
  assert.ok(played[1][1] - played[0][1] >= 6000);
});

test('a wobble shorter than the hold is not a correction', () => {
  const machine = createCueMachine();
  const played = [...run(machine, 'adjust', 0, 800), ...run(machine, 'idle', 800, 3000)];
  assert.deepEqual(played, []);
});

test('fixing it after a correction chimes again', () => {
  const machine = createCueMachine();
  const played = [
    ...run(machine, 'good', 0, 2000),
    ...run(machine, 'adjust', 2000, 4000),
    ...run(machine, 'good', 4000, 6000),
  ];
  assert.deepEqual(played.map(([cue]) => cue), ['good', 'adjust', 'good']);
});

test('lost or idle never makes a sound', () => {
  assert.deepEqual(run(createCueMachine(), 'idle', 0, 60_000), []);
});

const at = (x, y) => [{ k: 'wristL', x, y, c: 0.9 }];

test('a still joint stops shivering', () => {
  const smoother = createPointSmoother();
  let worst = 0;
  for (let frame = 0; frame < 120; frame += 1) {
    const jitter = frame % 2 === 0 ? 0.004 : -0.004;
    const [point] = smoother.push(at(0.5 + jitter, 0.5), frame * 42);
    if (frame > 24) worst = Math.max(worst, Math.abs(point.x - 0.5));
  }
  // 0.4% of the view either way went in; under a third of that comes out.
  assert.ok(worst < 0.0013, `still shivering by ${worst}`);
});

test('a fast joint is not left behind', () => {
  const smoother = createPointSmoother();
  let last = null;
  // Across 60% of the view in half a second.
  for (let frame = 0; frame <= 12; frame += 1) {
    [last] = smoother.push(at(0.2 + frame * 0.05, 0.5), frame * 42);
  }
  assert.ok(0.8 - last.x < 0.03, `trailing by ${0.8 - last.x}`);
});

test('a joint that vanished reappears where it is, not gliding there', () => {
  const smoother = createPointSmoother();
  smoother.push(at(0.2, 0.2), 0);
  smoother.push(at(0.2, 0.2), 42);
  const [point] = smoother.push(at(0.8, 0.8), 1000);
  assert.equal(point.x, 0.8);
});
