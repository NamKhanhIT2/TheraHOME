# OTA updates (expo-updates / EAS Update)

Installed 2026-12-04. **No build in customers' hands has it yet** — the first
store build made after that date is the first one that can receive an update.
Builds 1.0.5 (56) and earlier never will.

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

```bash
npx eas-cli@latest update --channel production --message "what changed" --platform ios
```

`--platform all` for both. Add `--rollout-percentage 10` to give it to a
tenth of installs first, and `npx eas-cli@latest update:rollback` to undo.
Ask the owner before publishing, the same as for a build.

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
