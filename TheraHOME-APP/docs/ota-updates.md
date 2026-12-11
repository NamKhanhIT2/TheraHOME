# OTA updates (expo-updates / EAS Update)

Installed 2026-12-04. 1.0.6 and 1.0.7 (iOS 58, Android 33) carry it; builds
1.0.5 (56) and earlier never will. The first update ever published went to
runtime 1.0.7 on 2026-12-10 (see "The first publish" below).

## How it is wired

- `app.json`: `updates.url` (EAS project `cfa99e0f-…`, account `khanhnam`),
  `runtimeVersion: { policy: "appVersion" }`, and
  `updates.requestHeaders["expo-channel-name"] = "production"`. The channel is
  in the config because builds are made locally with xcodebuild/gradle, not
  on EAS Build, which is what normally stamps it.
- Default behaviour, no JS of ours: on a cold start the app asks for an
  update in the background and never waits for it (`fallbackToCacheTimeout:
  0`); what it downloads runs on the NEXT cold start. So a fix reaches a
  customer after they have opened the app twice. Debug/dev-client builds do
  not check at all.
- Since 2026-12-11 (owner: customers do not know an update needs the app
  closed) `src/hooks/useOtaAutoReload.ts` restarts the JS into a downloaded
  update at two moments only: while the launch splash is still up, or on a
  return after 15+ minutes in the background. Never during a call, a
  training session, a draft, or when the launch/return was a notification
  tap or deep link (a restart loses the tap). A resumed app also asks the
  server at most once an hour. Rules + tests: `src/lib/otaReload.ts`,
  `tests/ota-reload.test.cjs`. It is itself delivered by OTA, so it only
  helps from the update AFTER the one that carries it.
- If an update crashes on launch, expo-updates falls back to the bundle that
  shipped inside the build.

## The one rule that prevents a crash: version = runtime

An update is only offered to builds whose runtime version matches. With the
`appVersion` policy that is `expo.version` (1.0.5, 1.0.6 …). So:

1. **Any native change means a new version number** — a new native library,
   a permission, a config plugin, an Expo SDK bump. Never ship two builds
   with different native code under one version.
2. **The runtime version is baked into `ios/` and `android/` by prebuild**
   (`ios/TheraHOME/Supporting/Expo.plist` → `EXUpdatesRuntimeVersion`,
   `android/app/src/main/res/values/strings.xml` → `expo_runtime_version`).
   Those folders are git-ignored and survive between builds, so bumping
   `app.json` without re-running `npx expo prebuild` ships the OLD runtime.
   `npm run test:ota` fails when they disagree — run it before every archive.
3. An update is published FROM the commit the build was made from, plus the
   fix. Publishing `main` after it has moved on sends new JS to an old
   binary; if that JS calls a native module the binary lacks, it breaks.

## Publishing

**Never run `eas update` on its own here — use the script:**

```bash
npm run ota:publish -- all "what changed"
npm run ota:publish -- ios --check-only   # export + check, publish nothing
```

Since SDK 55 `eas update` demands `--environment`, and with that flag eas-cli
bundles with `EXPO_NO_DOTENV=1`: `.env` is not read, every
`process.env.EXPO_PUBLIC_*` becomes `undefined`, and `src/lib/supabase.ts`
throws on start. The EAS `production` environment holds no variables, so
nothing fills the gap. `scripts/ota-publish.mjs` exports the bundle itself
with `.env` loaded and `--clear` (Metro's transform cache does not key on
those values, so a warm cache hands back the broken module), refuses if
`.env.local` exists (QA switches such as `EXPO_PUBLIC_POSE_DEMO`), checks every
bundle for the Supabase URL and for the missing-config throw, and only then
runs `eas update --skip-bundler --input-dir`.

Rolling back: `npx eas-cli@latest update:roll-back-to-embedded --channel
production --runtime-version <v> --platform all --non-interactive` sends every
phone back to the bundle inside its build. Add `--rollout-percentage 10` to a
publish to give it to a tenth of installs first. Ask the owner before
publishing, the same as for a build.

To check what phones will actually get, ask the update server the way the app
does (`GET https://u.expo.dev/<projectId>` with `expo-platform`,
`expo-runtime-version`, `expo-channel-name: production`,
`expo-protocol-version: 1` and `accept: multipart/mixed`) and compare
`launchAsset.hash` (base64url SHA-256) with the bundle you checked.
`npx eas-cli@latest update:insights <group id>` counts launches and crashes.

**Size on the phone.** Every update carries all ~95 images, fonts and sounds
(~35 MB) plus the ~10 MB bundle. On iOS expo-updates only skips an asset it
already has *in its own database* (`AppLoader.swift`, `database.asset(withKey:)`),
and the assets shipped inside the build are not in it, so the first update
downloads everything again, about 45 MB per iPhone. Assets the phone already
downloaded are kept, so later updates only fetch what changed. The free EAS
plan allows 100 GiB of update bandwidth and 1,000 updating devices a month
(`npx eas-cli@latest account:usage khanhnam`). On a slow line some files can
time out; the phone keeps its current bundle and finishes on a later launch.
Seen in the simulator on 2026-12-10: 4 of 96 files timed out on the second
launch, the third launch completed the download, and the fourth ran the
update.

To test an update in the simulator, the build must be OLDER than the update:
expo-updates ignores an update whose commit time is earlier than the
embedded bundle's, which a freshly built simulator app always beats. Copy the
`.app`, set `commitTime` in `EXUpdates.bundle/app.manifest` to an earlier date,
re-sign with `codesign --force --sign - --preserve-metadata=entitlements`, and
install the copy.

### The first publish (2026-12-10)

Group `e717c58f` (popup placement code, runtime 1.0.7) was published with plain
`eas update --environment production` and carried no Supabase config — it
would have thrown on every launch. Found by grepping the bundle minutes later,
rolled back to the embedded bundle (`3908bd59`) with 0 launches recorded, then
republished as `b946923f` through the checked path above.

## What the stores allow (read from the live policies, 2026-12-04)

Apple — Developer Program License Agreement §3.3.1(B): interpreted code may
be downloaded only if it does not change the app's primary purpose, does not
bypass OS security, and does not create a store for other apps. §3.3.1(C)
and App Review Guideline 2.5.2 forbid using it to introduce or unlock
features; 2.5.19 forbids hidden or dormant features; §6.1 requires
resubmission for changes to anything using the In-App Purchase API.

Google Play — Device and Network Abuse: an app may not update itself outside
Play or download executable code, except "code that runs in a virtual
machine or an interpreter" — which is what the JS bundle is — and that code
"must not allow potential violations of Google Play policies". Deceptive
Behavior: no apps "that change significantly between versions without
alerting the user".

Working rules for this app:

- **OTA is for**: JS bug fixes, wording and translations, styling and layout
  of screens the reviewer has already seen. Follow each one with a store
  build that contains it.
- **Store build, not OTA**: a new screen, tab or flow; anything touching
  IAP, the paywall, prices or links to payment (the switched-off IAP surface
  above all — turning it on is a reviewed release, never an update or a
  flag flipped right after review); a new kind of data collected; anything
  that would change the age-rating answers or the health claims.
- Never behave differently for a reviewer than for a customer.
- **Privacy labels, in the release that first ships expo-updates**: it sends
  a random per-install id and launch-crash text to Expo. Add **Device ID**
  and **Crash Data** (App Store → App Privacy) and **Device or other IDs** +
  **Crash logs** (Play → Data safety), purpose "App functionality", not
  linked to identity, not used for tracking.
  Source: docs.expo.dev/eas-update/store-privacy-declarations.
