// What the AI assistant may make the app do. An action runs the moment the
// answer arrives, with no confirmation, and the list was written by a
// language model — so the checks that stand between the two are pinned here:
// what is dropped, what order things run in, and what is read aloud.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModule } = require('./call-test-helpers.cjs');

const { parseAiActions, nextWaterCups, validTime, speechLocale, quickScreenCommand, AI_SCREEN_ROUTES } = loadModule('src/lib/aiActions.ts', {});
const plain = (value) => JSON.parse(JSON.stringify(value));

test('well-formed actions pass through unchanged', () => {
  assert.deepEqual(plain(parseAiActions([
    { type: 'log_discomfort', score: 4 },
    { type: 'set_reminder', kind: 'evening', enabled: true, time: '20:00' },
    { type: 'log_water', cups: 2, mode: 'add' },
  ])), [
    { type: 'log_discomfort', score: 4 },
    { type: 'set_reminder', kind: 'evening', enabled: true, time: '20:00' },
    { type: 'log_water', cups: 2, mode: 'add' },
  ]);
});

test('anything that is not a list of known actions becomes nothing', () => {
  for (const raw of [undefined, null, 'open_day', {}, { type: 'open_day', day: 1 }]) assert.deepEqual(plain(parseAiActions(raw)), []);
  assert.deepEqual(plain(parseAiActions([null, 3, 'x', {}, { type: 'delete_account' }, { type: 'purchase', sku: 'p3' }])), []);
});

test('out-of-range and mistyped values are dropped, never clamped', () => {
  assert.deepEqual(plain(parseAiActions([
    { type: 'log_discomfort', score: 11 },
    { type: 'log_discomfort', score: -1 },
    { type: 'log_discomfort', score: 4.5 },
    { type: 'log_discomfort', score: '4' },
    { type: 'open_day', day: 0 },
    { type: 'open_day', day: 1.5 },
    { type: 'log_water', cups: 0, mode: 'add' },
    { type: 'log_water', cups: 21, mode: 'set' },
    { type: 'log_water', cups: 2, mode: 'subtract' },
    { type: 'open_screen', screen: 'admin' },
    { type: 'open_screen', screen: 'constructor' },
    { type: 'open_screen', screen: '/profile/delete-account' },
  ])), []);
});

test('a reminder with a malformed time is dropped whole; without a time it keeps the current hour', () => {
  assert.deepEqual(plain(parseAiActions([{ type: 'set_reminder', kind: 'morning', enabled: true, time: '25:00' }])), []);
  assert.deepEqual(plain(parseAiActions([{ type: 'set_reminder', kind: 'morning', enabled: true, time: '8:00' }])), []);
  assert.deepEqual(plain(parseAiActions([{ type: 'set_reminder', kind: 'night', enabled: true, time: '20:00' }])), []);
  assert.deepEqual(plain(parseAiActions([{ type: 'set_reminder', kind: 'morning', enabled: 'yes' }])), []);
  assert.deepEqual(plain(parseAiActions([{ type: 'set_reminder', kind: 'morning', enabled: false }])), [{ type: 'set_reminder', kind: 'morning', enabled: false, time: null }]);
  assert.equal(validTime('00:00'), '00:00');
  assert.equal(validTime('23:59'), '23:59');
  assert.equal(validTime('24:00'), null);
});

test('data is written before the screen changes, and only one screen opens', () => {
  assert.deepEqual(plain(parseAiActions([
    { type: 'open_screen', screen: 'roadmap' },
    { type: 'log_discomfort', score: 3 },
    { type: 'open_day', day: 2 },
  ])), [
    { type: 'log_discomfort', score: 3 },
    { type: 'open_day', day: 2 },
  ]);
});

test('at most three actions per answer', () => {
  const many = Array.from({ length: 8 }, () => ({ type: 'log_water', cups: 1, mode: 'add' }));
  assert.equal(parseAiActions(many).length, 3);
});

test('every screen the assistant can open is a fixed in-app route', () => {
  for (const route of Object.values(AI_SCREEN_ROUTES)) assert.match(route, /^\/[a-z/-]+$/);
  // Not reachable by voice: these end in something that cannot be undone.
  for (const route of Object.values(AI_SCREEN_ROUTES)) assert.doesNotMatch(route, /delete|paywall|activate/);
});

test('water: add counts up, set replaces, both stay within the card', () => {
  assert.equal(nextWaterCups(3, { cups: 2, mode: 'add' }), 5);
  assert.equal(nextWaterCups(3, { cups: 1, mode: 'set' }), 1);
  assert.equal(nextWaterCups(19, { cups: 5, mode: 'add' }), 20);
  assert.equal(nextWaterCups(4, { cups: 0, mode: 'set' }), 0);
});

test('the recogniser and the voice follow the app language', () => {
  assert.equal(speechLocale('vi'), 'vi-VN');
  assert.equal(speechLocale('en'), 'en-US');
  assert.equal(speechLocale('ms'), 'ms-MY');
  assert.equal(speechLocale('fr'), 'vi-VN');
});

// ---- The Edge Function side: what the model's tool calls turn into. ----
const server = loadModule('supabase/functions/_shared/appActions.ts', {});

function tools() {
  const collected = [];
  const byName = Object.fromEntries(server.appActionTools(collected).map((tool) => [tool.definition.name, tool]));
  return { collected, call: (name, input) => byName[name].run(input) };
}

test('server and app agree on the action version and the screen list', () => {
  const app = loadModule('src/lib/aiActions.ts', {});
  assert.equal(server.APP_ACTIONS_VERSION, app.AI_ACTIONS_VERSION);
  assert.deepEqual([...server.APP_SCREENS].sort(), Object.keys(app.AI_SCREEN_ROUTES).sort());
});

test('every tool call the server accepts is one the app will carry out', async () => {
  const { collected, call } = tools();
  await call('log_discomfort', { score: 4 });
  await call('set_reminder', { kind: 'evening', enabled: true, time: '20h' });
  await call('open_day', { day: 3 });
  assert.deepEqual(plain(collected), [
    { type: 'log_discomfort', score: 4 },
    { type: 'set_reminder', kind: 'evening', enabled: true, time: '20:00' },
    { type: 'open_day', day: 3 },
  ]);
  assert.equal(parseAiActions(plain(collected)).length, 3);
});

test('a bad tool input records nothing and tells the model to ask again', async () => {
  const { collected, call } = tools();
  assert.match(await call('log_discomfort', { score: 12 }), /0 đến 10/);
  assert.match(await call('set_reminder', { kind: 'evening', enabled: true, time: 'tối nay' }), /không hợp lệ/);
  assert.match(await call('open_screen', { screen: 'delete_account' }), /Không có màn hình/);
  assert.match(await call('log_water', { cups: 0, mode: 'add' }), /không hợp lệ/);
  assert.match(await call('open_day', { day: 0 }), /không hợp lệ/);
  assert.deepEqual(plain(collected), []);
});

test('the fourth action of one answer is refused', async () => {
  const { collected, call } = tools();
  for (let i = 0; i < 3; i++) await call('log_water', { cups: 1, mode: 'add' });
  assert.match(await call('log_water', { cups: 1, mode: 'add' }), /Đã đủ số thao tác/);
  assert.equal(collected.length, 3);
});

test('spoken times are normalised to HH:MM', () => {
  assert.equal(server.normalizeTime('8:5'), '08:05');
  assert.equal(server.normalizeTime('20h30'), '20:30');
  assert.equal(server.normalizeTime('20h'), '20:00');
  assert.equal(server.normalizeTime('07:30:00'), '07:30');
  assert.equal(server.normalizeTime('24:00'), null);
  assert.equal(server.normalizeTime('8'), null);
  assert.equal(server.normalizeTime(''), null);
});

test('a plain spoken "open X" is answered on the phone', () => {
  const screen = (said) => quickScreenCommand(said)?.screen;
  assert.equal(screen('Mở màn cộng đồng.'), 'community');
  assert.equal(screen('mở tab Lộ trình giúp tôi nhé'), 'roadmap');
  assert.equal(screen('Trợ lý ơi, vào trang cá nhân đi'), 'profile');
  assert.equal(screen('Mở trang chủ'), 'home');
  assert.equal(screen('quay về trang chủ'), 'home');
  assert.equal(screen('Tôi muốn xem thông báo'), 'notifications');
  assert.equal(screen('Open the store'), 'store');
  assert.equal(screen('Go to my profile page please'), 'profile');
  assert.equal(screen('Buka komuniti'), 'community');
  assert.deepEqual(plain(quickScreenCommand('mở cộng đồng')), { type: 'open_screen', screen: 'community' });
});

test('anything more than a plain "open X" is left to the assistant', () => {
  for (const said of [
    '', 'cộng đồng', 'cộng đồng là gì', 'mở cộng đồng rồi ghi mức đau 4', 'mở ngày 3', 'mở máy không lên',
    'làm sao để mở lộ trình', 'ghi mức đau 4', 'mở gói premium', 'open sesame', 'x'.repeat(80),
  ]) assert.equal(quickScreenCommand(said), null, said);
  // Every screen it can name is one the app can actually open.
  for (const said of ['mở trang chủ', 'mở lộ trình', 'mở cửa hàng', 'mở cộng đồng', 'mở hồ sơ', 'mở thông báo', 'mở lịch hẹn', 'mở trợ giúp']) {
    assert.ok(AI_SCREEN_ROUTES[quickScreenCommand(said).screen], said);
  }
});

test('a spoken command stays out of the chat only when the reply is a bare confirmation', () => {
  assert.equal(server.isConfirmationOnly('Mình đã ghi mức đau 4 cho hôm nay.'), true);
  assert.equal(server.isConfirmationOnly('Đã mở cài đặt nhắc nhở.'), true);
  assert.equal(server.isConfirmationOnly(
    'Mình đã ghi mức đau 4. Nếu cơn đau lan xuống tay hoặc kèm tê, bạn nên đi khám sớm và tạm ngưng dùng máy cho tới khi bác sĩ cho phép nhé.',
  ), false);
});
