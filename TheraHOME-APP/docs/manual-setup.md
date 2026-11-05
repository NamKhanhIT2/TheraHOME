# Manual setup still needed (external dashboard actions)

> Split out of `TheraHOME-APP/CLAUDE.md` (2026-08-28) to keep that file
> small. Content is verbatim from the original — any "see X above/below"
> cross-reference may now live in `../CLAUDE.md` or a sibling file in
> `docs/` (`backend.md`, `auth-and-activation.md`, `motion.md`,
> `feature-notes.md`, `manual-setup.md`, `roadmap.md`).

## Manual setup still needed (external dashboard actions — nothing here can do these)

**Apple In-App Purchase (phase unlock)** — `verify-apple-purchase` needs
these before any purchase can be verified (until then every purchase
attempt fails at the `apple_auth_setup_invalid`/`transaction_not_found`
step — see the function's own error responses):

1. App Store Connect → your app → In-App Purchases → create a
   **non-consumable** product for each phase that should require payment
   to unlock. The 4 ids are ALREADY set in `phase_promos.apple_product_id`
   (normalized 2026-09-03 to match the `ai.therahome` bundle id) — create
   the ASC products with EXACTLY these ids rather than inventing new ones:
   `ai.therahome.neckplus.phase3unlock`, `ai.therahome.neckpro.phase3unlock`,
   `ai.therahome.backplus.phase3unlock`, `ai.therahome.backpro.phase3unlock`.
   (If an id ever needs changing, edit it in WEB Admin: Lộ trình → pick
   product → Giai đoạn → "Quản lý Quiz & Upsell" → tab Nội dung Upsell.)
2. App Store Connect → Users and Access → Integrations → App Store Server
   API → create a new API key (Team Key) → note the **Issuer ID**, the
   **Key ID**, and download the `.p8` file (only downloadable once).
3. Set 4 Supabase secrets for `verify-apple-purchase`: `APPLE_ISSUER_ID`,
   `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (paste the full `.p8` file contents,
   including the `BEGIN/END PRIVATE KEY` lines), `APPLE_BUNDLE_ID` (must
   match `app.json`'s `ios.bundleIdentifier`).
4. `react-native-iap` is a **native module** — the current dev client does
   not have it. Run `eas build --profile development` again and install
   the new build before testing any purchase flow; plain Metro reload is
   not enough (see "Running the app" below, which used to say no native
   build was ever needed — that's no longer true once this feature is
   touched).
5. App Store Connect → Users and Access → Sandbox Testers → create a test
   Apple ID to actually complete a purchase without being charged.
6. Refunds ARE handled now, on both stores, by two daily sweeps rather
   than webhooks: `sync-voided-purchases` (Google, 03:20 UTC, live since
   2026-09-25) and `sync-apple-refunds` (Apple, 03:40 UTC, added
   2026-09-29). Both set `phase_purchases.revoked_at`, which every
   entitlement check filters on. The Apple one needs the same four
   `APPLE_*` secrets as `verify-apple-purchase`; with no iOS purchase on
   file it returns before touching them. Apple's Server Notifications V2
   (and Google's RTDN) remain the real-time upgrade if volume ever makes
   the daily poll silly.

**Google Play Billing (phase unlock, Android)** — code shipped 2026-09-03:
`verify-google-purchase` (deployed), `google_product_id` on `phase_promos`
(editable in WEB Admin's Upsell editor next to the Apple field),
platform-aware `usePhasePurchase`/`usePhaseLockRequirements` (a phase is
gated per platform by its own product id — apple-only phases are simply
open on Android and vice versa). Manual steps before purchases verify:

1. Google Play Console **organization** account (H-COMMERCE GLOBAL COMPANY
   LIMITED — needs a D-U-N-S number; org accounts skip the personal
   accounts' 12-testers/14-days closed-testing requirement).
2. Create the app with package name `ai.therahome` (must match
   `app.json`'s `android.package`; immutable after first upload).
3. Upload a first AAB to Internal testing (`eas build --platform android
   --profile production`) — Play only allows creating in-app products
   after a Billing-enabled build exists.
4. Monetize → In-app products: create one managed (non-consumable-style)
   product per gated phase per device (4 today), set prices, activate;
   paste each id into the phase's "Google Product ID" field on WEB Admin.
5. Google Cloud service account + Play Console → Users and permissions
   (view financial data + manage orders), enable the "Google Play Android
   Developer API", then set 3 Supabase secrets for
   `verify-google-purchase`: `GOOGLE_SERVICE_ACCOUNT_EMAIL`,
   `GOOGLE_SERVICE_ACCOUNT_KEY` (the JSON key's `private_key` PEM,
   real newlines), `GOOGLE_PLAY_PACKAGE_NAME` (= `ai.therahome`).
   New links can take ~24-36h before the API stops returning 401.
6. License testers (Settings → License testing) + a closed-testing track:
   testers install FROM PLAY via the track link (billing is unreliable on
   side-loaded builds) and pay with the auto-refunding test card.
7. Firebase project + `google-services.json` (→ `android.googleServicesFile`
   in app.json) — without it Android remote push silently gets no token;
   local reminders still work.
8. **FCM V1 credentials on EAS — DONE 2026-09-05** (owner uploaded the
   Firebase service-account key `firebase-adminsdk-fbsvc@therahome-7b24e`;
   verified on the EAS project 2026-09-06). Background: `google-services.json`
   only lets the *device* obtain a token; Expo's push service also needs this
   key to talk to FCM. If Android pushes ever stop being delivered with no
   app-side error (token failures are swallowed in `pushNotifications.ts`),
   check this key first: `eas credentials` → Android → "Google Service
   Account Key for Push Notifications (FCM V1)". Not to be confused with the
   Google **Play** service account (item 5, used by `verify-google-purchase`
   and `eas submit`), which is still not on EAS.

**Google sign-in** — until all three are done, tapping "Đăng nhập với Google"
fails with a friendly Vietnamese error (`login.tsx` catches and displays it)
rather than crashing; check the dev console for the underlying Supabase error
if debugging:

1. Create an OAuth client in Google Cloud Console (Web application type is
   enough for this flow — no native Android/iOS client needed since
   `googleAuth.ts` uses the browser-session flow, not native Google Sign-In).
2. In the Supabase dashboard → Authentication → Providers → Google: enable
   it and paste that client's ID + secret.
3. Back in Google Cloud Console, add the redirect URI shown on that same
   Supabase provider page (`https://nyjvtvmllwbyfokldgtj.supabase.co/auth/v1/callback`)
   as an authorized redirect URI on the OAuth client.

**Sign in with Apple** — needs all of this before it works on a real
device/simulator (until then, tapping the button just fails with the
friendly Vietnamese error `login.tsx` shows):

1. Apple Developer Program membership (paid) → Certificates, Identifiers &
   Profiles → Identifiers → register an App ID matching `app.json`'s
   `ios.bundleIdentifier` (currently the placeholder `com.therahome.app` —
   confirm/replace this first) → enable the "Sign In with Apple"
   capability on it.
2. Certificates, Identifiers & Profiles → Keys → create a new Key with
   "Sign In with Apple" enabled → download the `.p8` file (only
   downloadable once) and note its Key ID and your Team ID.
3. Supabase dashboard → Authentication → Providers → Apple: enable it and
   fill in the Services ID (or bundle ID), Team ID, Key ID, and the `.p8`
   private key contents from step 2.
4. This app needs an **EAS dev client** to test this specific flow —
   `expo-apple-authentication` is a native module, unlike Google's
   browser-based flow, so it does not run in plain Expo Go. Everything
   else in the app still runs fine in Expo Go.

**AI chat replies** — `chat-ai-reply` needs a `GROQ_API_KEY` secret (free
tier, chosen 2026-08-19 over a paid provider):
1. Sign up at [console.groq.com](https://console.groq.com) (free, no card
   required) → API Keys → Create API Key → copy it.
2. Set it as a Supabase secret: `supabase secrets set GROQ_API_KEY=gsk_...`
   (Supabase CLI, needs the project linked locally) or dashboard → Edge
   Functions → `chat-ai-reply` → Secrets.
3. Optional: `GROQ_MODEL` secret to override the default
   `llama-3.3-70b-versatile` (e.g. `llama-3.1-8b-instant` for a faster/lower
   free-tier-limit model).

Until the key is set, `chat/ai.tsx` still works end to end (thread creation,
sending, realtime) but every reply is the canned Vietnamese fallback message
rather than an actual model response — check that function's logs
(`mcp__claude_ai_Supabase__query_logs` or the dashboard) if replies look
wrong after the key is set, since a bad key fails the same way as no key.
The system prompt itself is no longer in the function source — it's read
live from the `ai_prompts` table, editable from WEB Admin's "AI Prompts"
screen (see Supabase schema above).

**Shopify order sync** — `shopify-order-webhook` needs both a webhook
created on the Shopify side and its signing secret set on the Supabase
side; until then every request to the function 500s and no real orders
flow into `orders`:

1. Shopify Admin ("TheraHOME Vietnam", `therahomeai.com`) → Settings →
   Notifications → Webhooks → Create webhook → Event **"Order
   creation"** → Format **JSON** → URL =
   `https://nyjvtvmllwbyfokldgtj.supabase.co/functions/v1/shopify-order-webhook`.
   (Changed 2026-08-23 from "Order fulfillment" — see the dated note below
   this list. This is Shopify's legacy per-store notification-webhook
   system, confirmed via the Admin GraphQL API's `webhookSubscriptions`
   query returning empty — it is **not** an app-scoped webhook subscription
   manageable through that API, so switching the event is a manual Shopify
   Admin step, not something doable from here. If an "Order fulfillment"
   webhook to this same URL already exists from an earlier setup pass,
   delete it and create the new one instead of trying to edit its event —
   this legacy webhook type doesn't support changing the event after
   creation.)
2. Copy the **signing secret** shown on that same Notifications page, set it
   as a Supabase secret: `supabase secrets set SHOPIFY_WEBHOOK_SECRET=...`
   (Supabase CLI) or dashboard → Edge Functions → `shopify-order-webhook` →
   Secrets.


## Resend SMTP for auth emails (2026-09-08) — REQUIRED before sign-up works

Registration and password recovery both send a **six-digit code**, not a
link. The code the app expects is the one Supabase puts in `{{ .Token }}`, so
two things have to be set in the Supabase dashboard. Until they are, accounts
can be created but no one receives a code: Supabase's built-in SMTP is capped
at a couple of messages an hour and only delivers to project members.

**1. Authentication → Emails → SMTP Settings** (left sidebar, NOT Project
Settings — direct link `/dashboard/project/nyjvtvmllwbyfokldgtj/auth/smtp`)
— switch on custom SMTP and enter Resend's:

| Field | Value |
|---|---|
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | a Resend API key — create it at resend.com/api-keys |
| Sender email | an address on a domain verified in Resend |
| Sender name | TheraHOME |

The domain must be verified in Resend first, by adding the DNS records Resend
gives you at resend.com/domains. Until it is, **registration fails outright** —
not silently, and not "account created but no email": Supabase rolls the whole
signup back and returns

    500 unexpected_failure — "Error sending confirmation email"

with the real reason only in Logs → auth_logs:

    550 "The therahomeai.com domain is not verified."

Observed exactly this on 2026-09-08 with SMTP configured and the domain not
yet verified. Nobody can create an account in that state.

This step needs the API key, so it is yours to do — the key must not pass
through the repo or this chat.

**2. Authentication → Emails → Templates** (same page, below SMTP) — the
default templates send a link, which this
app has no way to receive. Both of these must contain `{{ .Token }}`:

- **Confirm signup** — replace the `{{ .ConfirmationURL }}` anchor with the
  code, e.g. `Your TheraHOME code is <strong>{{ .Token }}</strong>`.
- **Reset password** — same change.

Leaving a template on the link form is the one failure that looks like a bug
in the app rather than a setting: the email arrives, and the code the screen
asks for is nowhere in it.

Nothing else needs configuring. Sign-in by username, the account/profile
link, and the code verification itself are all in the app and the
`auth-sign-in` Edge Function, and were verified end to end on 2026-09-08.

## LiveKit for voice calling (2026-10-11) — REQUIRED before "Gọi CSKH" works

The voice-call feature is complete in the app and the database, and the
`livekit-token` Edge Function returns **503 `livekit_not_configured`** until
these are done. Nothing here can be done from the repo.

**1. Create a LiveKit Cloud project** — https://cloud.livekit.io, free "Build"
plan, no card.

**The "project data region" is not a latency setting.** It is fixed at
creation and cannot be changed, which makes it look important, but it only
decides where session analytics and (if enabled) recordings are stored. Media
always routes over the shortest path to the edge nearest each participant, so
a VN customer connects to a VN/SEA edge whatever this says. Forcing media into
one region is a separate feature — region pinning — which is Scale-plan only
and would *raise* latency here, so it is not wanted. A project created with
`United States` as its data region is fine and needs no migration; nothing
about this feature stores call media anywhere, since LiveKit does not retain
it.

From **Manage API keys** (dashboard home) or **Settings → Keys**, create a key
and copy three values:

- the project URL, `wss://<something>.livekit.cloud`
- the API key
- the API secret (shown once)

**2. Set them as Edge Function secrets** — Supabase dashboard → Edge Functions
→ Secrets: `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`. The secret
must not pass through the repo or a chat; it is the one credential that, if
leaked, lets anyone mint a token for any room and listen in on any call.

**3. Deploy the two functions** — DONE 2026-10-11: `livekit-token` is live at
version 1 and `dispatch-push` at version 33 (it gained `mode: 'call'`), both
with `verify_jwt` on. Source in `supabase/functions/`; redeploy with
`deploy_edge_function` (same name) after any change. `livekit-token` answers
503 `livekit_not_configured` until step 2 is done, which is the designed
behaviour, not a deploy failure.

**4. Rebuild the dev client / TestFlight build.** `@livekit/react-native` and
`@livekit/react-native-webrtc` are native modules, so no existing build
contains them — same situation as `react-native-iap`. The app does not crash
on an old build: `isCallSupported()` hides the call button and the call screen
explains itself, which is deliberate, but the feature genuinely needs
`eas build --profile development` (or a new store build) before it can be
tested at all.

**What the free tier buys.** 5,000 participant-minutes/month and 50GB of
downstream data, across the whole account. A 1-1 call bills 2
participant-minutes per minute of conversation, so that is **~2,500 minutes of
real calling a month** (~83 minutes a day). Voice uses roughly 0.5 MB per
call-minute, so the 50GB is never the binding limit for audio — the minutes
run out about 40× sooner. Past 5,000 minutes there is no pay-as-you-go step:
the next plan is "Ship" at US$50/month (150,000 minutes), so watch the usage
page if call volume grows.

**Two App Review items this introduces** (iOS):

- `NSMicrophoneUsageDescription` is set, in Vietnamese. Expected.
- `UIBackgroundModes: ["audio"]` is set so a call survives the phone being
  pocketed. Apple asks what this is for; the honest answer is an in-app voice
  call to customer support, which is a legitimate use. If review pushes back,
  the fallback is dropping the background mode and accepting that the call
  ends when the app leaves the foreground.
- `interruptionLevel: 'timeSensitive'` on the call push wants the
  `com.apple.developer.usernotifications.time-sensitive` entitlement. Without
  it the level is simply ignored, so the push still arrives — nothing breaks,
  it just does not pierce Focus modes.

## Google sign-in: "Skip nonce checks" must be ON (2026-10-11)

Supabase dashboard → Authentication → Providers → **Google** → enable
**Skip nonce checks**.

Without it, native Google sign-in fails for every user with a generic
"Không thể đăng nhập với Google lúc này", and the real reason appears only
in the project's auth logs:

    invalid request: Passed nonce and nonce in id_token should either
    both exist or not.

Why it cannot be fixed in code: Supabase's secure path is to hash a raw
nonce (SHA-256), hand the hash to the provider and the raw value to
`signInWithIdToken` — exactly what `appleAuth.ts` does. Google's SDK
generates a nonce internally and embeds it in the id_token, but the free
tier of `@react-native-google-signin/google-signin` exposes no way to
supply one (verified against 16.1.5: the string "nonce" appears nowhere in
the package except its README; the nonce-capable `GoogleOneTapSignIn` is in
the paid tier). So the two sides can never agree, and the toggle is the
supported way out.

What it costs: replay protection on the id_token. The token is still signed
by Google and still checked for signature, audience and expiry, lives one
hour, and never leaves the device except over TLS to Supabase. Apple
sign-in is unaffected — the setting is per provider, and `appleAuth.ts`
keeps its nonce.

## Subscriptions (2026-10-12) — REQUIRED before the "Chọn gói" buttons work

Everything in code is done: `subscription_plans` (the offer, edited in WEB
Admin → "Gói đăng ký"), `user_subscriptions` (who holds what),
`active_plan_code()` (the one place that decides whether a tier is still
valid), the `verify-subscription` Edge Function, and the paywall at
`app/subscription.tsx`.

The buy buttons are off, behind **two** independent gates, both of which
must open:

1. `SUBSCRIPTIONS_ENABLED` in `src/lib/features.ts` — false. A build-time
   switch, same shape as `IAP_ENABLED`.
2. The store must RETURN the product. `canBuy` in
   `src/hooks/useSubscription.ts` requires a product that came back from
   StoreKit / Play Billing, so a product id typed into WEB Admin can never
   on its own offer a purchase that would fail.

### Step 0 — what each tier changes — DONE 2026-10-12/13

This was the blocker: selling a tier that changes nothing is a refund queue
and an App Review rejection under 3.1.1. All seven benefit lines now have
something behind them.

| | no plan | Premium | Plus | Trọn Đời |
|---|---|---|---|---|
| chat AI | 2/day | 20/day | 30/day | 40/day |
| 1-1 calls | none | unlimited | unlimited | unlimited |
| form checks | none | 200 MB/mo | 500 MB/mo | 500 MB/mo |
| weekly report | — | yes | yes | yes |
| habit reminder | — | yes | yes | yes |
| device discount | — | — | 10% | 15% |
| priority reply | — | CSKH sees the tier badge in chat | | |

Enforced by `ai_chat_daily_allowance()`, `start_call`,
`request_form_review`, `dispatch-weekly-reports`,
`suggested_reminder_hour()`, `subscription_plans.perk_discount_code` and
`chat_thread_overview.plan_code`. Every number is editable in WEB Admin →
Gói đăng ký → "Hạn mức của gói".

### Step 1 — Apple: create the subscription products — DONE

All three exist in App Store Connect. Build 46 was rejected under Guideline
2.1(b) not because they were missing but because they were not submitted
WITH the binary, and because the review account had been granted a plan
server-side so the paywall never appeared for it. Both fixed 2026-10-17.

App Store Connect → the app → **Subscriptions**.

1. Create a **Subscription Group** (one group, e.g. "TheraHOME"). Tiers in
   the same group can be upgraded/downgraded between; tiers in different
   groups can be held at the same time, which is not what you want.
2. Inside it, create one **auto-renewable subscription** per renewing plan.
   The two durations are DIFFERENT, and this is the easiest thing to get
   wrong:

   | | Product ID | Duration | VN price |
   |---|---|---|---|
   | Premium | `neckplus_premium_monthly` | **1 month** | 99.000₫ |
   | Premium Plus | `neckplus_premium_plus_quarterly` | **3 months** | 199.000₫ |

   Set the Vietnam price and App Store Connect fills every other country
   itself. If Apple has no tier at exactly 99.000₫ or 199.000₫, take the
   nearest and **put that number back into WEB Admin** — the price label and
   `price_amount_vnd` (which the revenue panel sums) both live there, and a
   price that disagrees with the store makes the reconciliation panel lie.
3. Each one needs, or it stays in "Missing Metadata" and never appears in
   the app: a **localised display name + description**, a **review
   screenshot**, and the group's **Ranking** order set (put Premium Plus
   above Premium — the ranking is what Apple uses to decide which way an
   upgrade goes).
4. The **Paid Applications Agreement** must be active — it already is (the
   phase-unlock products are live).

**Premium Trọn Đời does NOT go here.** It is bought once, so it is a
**Non-Consumable** under **In-App Purchases**, not a subscription, and it
must not be put in the subscription group — a product in a group is
something the buyer can be moved off, which is the opposite of "trọn đời".
Create it as:
   - Type: **Non-Consumable**
   - Product ID: `neckplus_premium_lifetime`
   - Price: the one-off price.

The plan row says which kind it is (`billing_type`, set from the "Loại thanh
toán" picker in WEB Admin), and both the app and the Edge Function read that
rather than guessing: the app asks StoreKit for it as `in-app`, and the
function verifies it against the product endpoint. Get the picker wrong and
the store returns nothing, so the button simply stays "Sắp mở".

No new secret: `verify-subscription` reuses `APPLE_ISSUER_ID`,
`APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` and `APPLE_BUNDLE_ID`, already set for
`verify-apple-purchase`.

### Step 2 — Google Play: create the subscription products — NOT A BLOCKER

> **Moot since the owner switched selling off (confirmed 2026-11-05).**
> `phase_promos.sales_enabled` has been false since 2026-09-24 and all three
> rows of `subscription_plans` have `active = false` since 2026-10-21, both
> set from WEB Admin. The app offers nothing for sale on either platform, so
> this step blocks no release and must not be reported as one. Do it only if
> selling is switched back on.

Nothing has been created on Play yet, so on Android every price button
stays "Sắp mở": `canBuy` requires the STORE to have returned the product,
and an id typed into WEB Admin cannot light up a button on its own. An AAB
can be uploaded before this is done — the rest of the app works — but
nobody could buy a subscription on Android until it is.

Play Console → the app → **Monetise** → **Subscriptions**.

1. **Create subscription** per renewing plan, with the SAME product ids used
   on Apple so WEB Admin holds one string per plan per store and they are
   easy to compare: `neckplus_premium_monthly` and
   `neckplus_premium_plus_quarterly`.
2. Add a **base plan** to each — this is the part people miss. A
   subscription with no base plan returns nothing to the app, and the button
   stays "Sắp mở" with no error anywhere. Auto-renewing, then:

   | subscription | base plan billing period |
   |---|---|
   | `neckplus_premium_monthly` | **P1M** |
   | `neckplus_premium_plus_quarterly` | **P3M** |

   Set the price per region, then **Activate the base plan AND the
   subscription** — two separate buttons, and an inactive base plan behaves
   exactly like a missing one.
3. The app reads the base plan's **offer token** from the product the store
   returns and passes it back on purchase (Play rejects a subscription
   purchase without one). This is automatic — it is only listed here so a
   missing base plan is recognisable: the button stays "Sắp mở".

**Premium Trọn Đời goes somewhere else again**: Play Console → Monetise →
**In-app products** (not Subscriptions), one **one-time product**
(`neckplus_premium_lifetime`), priced and **Activated**. A one-time product
has no base plan and no offer token.

No new secret either: it reuses `GOOGLE_SERVICE_ACCOUNT_EMAIL`,
`GOOGLE_SERVICE_ACCOUNT_KEY` and `GOOGLE_PLAY_PACKAGE_NAME`.

### Step 3 — deploy the Edge Function — DONE 2026-10-12

Deployed (version 2, `verify_jwt` on) and smoke-tested: an empty body answers
`400 missing_required_field`, and a call carrying only the anon key answers
`401 unauthorized` — which is the point, since it binds the purchase to the
caller's own session rather than to anything the client sends.

Redeploy after any change to it:

```
npx supabase functions deploy verify-subscription --project-ref nyjvtvmllwbyfokldgtj
```

### Step 3b — create the two Shopify discount codes

Admin → Gói đăng ký seeds `THERAPLUS10` (10%) and `THERALIFE15` (15%), and
the app shows the code to whoever holds that tier. **Nothing validates it.**
Create both in Shopify (Discounts → Amount off products, percentage, no
minimum) or change the codes in WEB Admin to ones that already exist. A code
that does not work is read by the customer as a broken promise, which is
worse than not offering one.

### Step 4 — put the product ids into WEB Admin

Admin → **Gói đăng ký** → Sửa, per plan: "Mã sản phẩm Apple" and "Mã sản
phẩm Google". Exactly the strings from steps 1 and 2.

The price fields in that tab stay as a fallback only — once a store knows
the product, the app shows the store's own price, which is what the card
will actually be charged.

### Step 5 — flip the switch and build

`SUBSCRIPTIONS_ENABLED = true` in `src/lib/features.ts`. Step 0 is already
done, so this is now the only code change left. A subscription is a native
purchase, so it needs a real build on each platform; it cannot be tested in
Expo Go.

Flipping it alone cannot break anything: `canBuy` ALSO requires the store to
have returned the product, so on a platform where the products do not exist
yet the buttons stay "Sắp mở".

### Step 6 — test with real store sandboxes

- **iOS**: a **Sandbox Apple Account** (App Store Connect → Users and
  Access → Sandbox) signed in on the device under Settings → App Store →
  Sandbox Account. In sandbox a month renews every 5 minutes and
  auto-renews 6 times, which is how to watch a renewal land —
  `verify-subscription` should update the SAME `user_subscriptions` row and
  push `current_period_end` forward, never add a second row.
- **Android**: add the Google account as a **Licence tester** (Play Console
  → Setup → Licence testing) and install from a track that account can
  reach. Test purchases are free and renew every few minutes.
- Check both: `select * from user_subscriptions` has one row per
  subscription, and `select active_plan_code()` as that user returns the
  plan code.

For **Premium Trọn Đời** there is no renewal to watch: buy it once and check
that `user_subscriptions` holds one row with `current_period_end` null and
`active_plan_code()` returns `premium_lifetime`. The null is deliberate —
`active_plan_code()` reads "no end date" as still valid, which is what makes
forever work without a special case.

### The limits, and where the money runs out

Set by the owner on 2026-10-12, enforced from `subscription_plans` (see
migration 202610121800) and editable in WEB Admin → Gói đăng ký → Hạn mức:

| | no plan | Premium | Plus | Trọn Đời |
|---|---|---|---|---|
| chat AI | 2/day | 20/day | 30/day | 40/day |
| calls | — | unlimited | unlimited | unlimited |
| form checks | — | 200 MB/mo | 500 MB/mo | 500 MB/mo |

Sessions and clips are uncapped on purpose: the cost is per minute and per
megabyte, so that is what the budget counts. Prices are 99.000đ a month,
199.000đ for three months, and 1.990.000đ once.

What that costs at FULL usage, which almost nobody reaches. A minute of 1-1
video is ~25 MB of LiveKit egress and 2 participant-minutes; on the Ship
plan that is $0.0005/min and $0.12/GB. A form check is ~5 MB stored plus
~10 MB of egress (specialist watches once, customer maybe once).

The two ceilings to watch, in the order they will be hit:

- **LiveKit free is 5,000 participant-minutes a month** — about 41 hours of
  1-1 calling for the whole app. With calls unlimited this is the first
  thing that will bind, and the answer is the Ship plan.
- **Supabase free file storage is 1 GB, a hard cap that disrupts service**
  rather than billing an overage. The clip pruner below is what keeps this
  away: it holds the standing total near half a month of uploads instead of
  every clip ever sent. The owner's position (2026-10-12) is that the
  monthly quotas will not actually be used up and Pro can wait — which the
  pruner is what makes true. Watch it; Pro is $25/month and 100 GB.

A single account calling continuously is the one case neither ceiling warns
about in advance: aggregate growth is visible, one abusive account is not,
and it could spend the month's call capacity in a couple of days. There is
deliberately no per-account cap (see 202610122000); if it ever happens, the
fix belongs next to whatever notices.

### Clip retention — DONE 2026-10-12

`prune-form-review-clips` (deployed, `verify_jwt` off, shared-secret
header) deletes a form-check video 14 days after it is graded or rejected,
clears the carrying message's `attachment_path` so the chat shows a message
rather than a broken thumbnail, and stamps `form_reviews.clip_deleted_at`.
The review row and the specialist's written answer are kept — that is the
part the customer paid for. A review still `pending` keeps its clip whatever
its age.

Scheduled by pg_cron at 04:10 UTC (11:10 Hanoi), reusing the
`voided_cron_secret` Vault value, so nothing new had to be set up by hand.
Verified end to end through the cron's own call path: `200 {"ok":true,
"pruned":0,"freedBytes":0}` with no reviews on file, and `401` for a caller
without the secret.

### Still missing after all six steps

A **renewal/cancellation webhook**. Right now the row only updates when the
app asks — which it does on every open of the subscription screen (the
silent catch-up in `useSubscription`), so a lapsed subscription stops
granting on its own (`active_plan_code()` checks the date) and a renewal is
picked up next time the user opens the app. What is NOT picked up without the
app opening is a refund or a cancellation, the same gap
`sync-apple-refunds` / `sync-voided-purchases` close for phase unlocks.
Apple App Store Server Notifications V2 and Google's Real-time Developer
Notifications are the proper fix; worth doing before volume, not before
launch.
