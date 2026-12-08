// An OTA update is only safe on the binary it was written for, and the only
// thing tying the two together is the runtime version. It lives in three
// places — app.json and the two git-ignored native folders — and the native
// copies are written by prebuild, not by the build. Bumping app.json and
// archiving without a prebuild ships yesterday's runtime under today's
// version: updates meant for the old binary would reach the new one.
// See docs/ota-updates.md.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const expo = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;

test('app.json points at this project and ties updates to the app version', () => {
  assert.equal(expo.updates.url, `https://u.expo.dev/${expo.extra.eas.projectId}`);
  assert.deepEqual(expo.runtimeVersion, { policy: 'appVersion' });
  assert.equal(expo.updates.requestHeaders['expo-channel-name'], 'production');
  // The app must never wait on the network to start.
  assert.equal(expo.updates.fallbackToCacheTimeout, 0);
});

test('the iOS project carries the same runtime version as app.json', (t) => {
  const plist = path.join(root, 'ios/TheraHOME/Supporting/Expo.plist');
  if (!fs.existsSync(plist)) return t.skip('no ios/ folder — run prebuild');
  const text = fs.readFileSync(plist, 'utf8');
  const runtime = text.match(/<key>EXUpdatesRuntimeVersion<\/key>\s*<string>([^<]*)<\/string>/)?.[1];
  assert.equal(runtime, expo.version, 'run `npx expo prebuild` after changing the version');
  assert.match(text, /<key>EXUpdatesEnabled<\/key>\s*<true\/>/);
});

test('the Android project carries the same runtime version as app.json', (t) => {
  const strings = path.join(root, 'android/app/src/main/res/values/strings.xml');
  if (!fs.existsSync(strings)) return t.skip('no android/ folder — run prebuild');
  const runtime = fs.readFileSync(strings, 'utf8').match(/name="expo_runtime_version">([^<]*)</)?.[1];
  assert.equal(runtime, expo.version, 'run `npx expo prebuild` after changing the version');
});
