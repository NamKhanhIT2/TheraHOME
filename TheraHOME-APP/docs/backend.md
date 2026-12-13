# Supabase schema & Edge Functions

> Split out of `TheraHOME-APP/CLAUDE.md` (2026-08-28) to keep that file
> small. Content is verbatim from the original — any "see X above/below"
> cross-reference may now live in `../CLAUDE.md` or a sibling file in
> `docs/` (`backend.md`, `auth-and-activation.md`, `motion.md`,
> `feature-notes.md`, `manual-setup.md`, `roadmap.md`).

## Supabase schema

All migrations for Phases 2 **through 6** were applied in one pass back in
Phase 2 (it was cheaper to design the whole schema once than revisit it per
phase) — most tables now have real queries reading/writing them; some are
still waiting on their phase:

- **Reference/admin-managed** (public read, no client write, pre-seeded):
  `products` (1 row as of 2026-09-05: neck-plus — neck-pro/back-plus/back-pro
  were deleted), `program_phases` (2 rows), `program_days` (14 rows — the
  14-day template; `products.total_days` is the number the app counts to),
  `store_categories` (3) + `store_items` (8, real, read by
  `useStoreCategories` — see `app/(tabs)/store.tsx`), `store_campaigns`
  (202612081300: a fixed price on chosen items for a window plus the Store
  tab's popup copy; signed-in users read only `enabled` rows, staff edit
  every row through `staff_store_campaigns` / `staff_save_store_campaign` /
  `staff_set_store_campaign_enabled` (202612101000, the console's "Popup
  quà tặng"); placement columns `show_store_popup` / `show_store_tag` /
  `show_roadmap` / `roadmap_from_day`; `place-app-order` charges the live campaign's price — see
  feature-notes 2026-12-08). Two prices since 202612102300:
  `store_items.non_member_price` and `store_campaigns.items[].non_member_price`
  are what a customer with no `user_programs` row pays (null = the member
  price for everyone); `place-app-order` applies them only when the client
  sends `pricing: 'tiered'`, and never to an App Review account — see
  feature-notes 2026-12-10 "Hai mức giá". `app_popups` (202612102100: the popup shown
  when the app opens, edited in the console's Popup tab; signed-in users
  read only enabled rows inside their window; staff use `staff_app_popups` /
  `staff_save_app_popup` / `staff_set_app_popup_enabled` /
  `staff_delete_app_popup`; per-customer views/clicks in `app_popup_views`,
  written only by `record_app_popup_event` — see feature-notes 2026-12-10),
  gift vouchers (202612102330, the console's Thông báo › Voucher, admin
  only): `voucher_campaigns` (code, amount or percent, window, audience,
  notification copy, `send_at`/`status`) and `voucher_grants` (one row per
  customer given the code; `available` → `used` with the order). Admin reads
  both tables; writes go through `staff_save_voucher_campaign` /
  `staff_set_voucher_campaign_enabled` / `staff_delete_voucher_campaign`,
  counts through `staff_preview_voucher_audience`. `dispatch-upsell-campaigns`
  sends due rounds by calling `grant_voucher_campaign` (grants + inbox rows in
  one transaction). Customers call `my_vouchers()` and
  `check_voucher_code(code, market)`; `place-app-order` checks the code with
  `voucher_check_for` before the insert (409 `voucher_invalid` + reason) and
  spends it with `apply_gift_voucher_to_order` after, instead of the referral
  discount. `app_orders.gift_voucher_id/_code/_discount` record it; a
  cancelled order gives the grant back (trigger
  `gift_voucher_on_order_cancel`). See feature-notes 2026-12-10 "Voucher".
  `articles` (5, not wired to a screen yet).
- **Account** (real, Phase 6): `profiles` (auto-created by a trigger on
  `auth.users` insert from the Google profile's name/avatar). Read/written by
  `src/hooks/useProfile.ts`: `app/profile/edit.tsx` (name, phone,
  treatment_area, goal, avatar upload to the `avatars` bucket),
  `app/profile/account.tsx` (language, data_sharing_enabled),
  `app/profile/notifications-settings.tsx` (daily_reminder_enabled/_time +
  evening_reminder_enabled/_time — two independent morning/evening
  reminders, added 2026-08-19 alongside the onboarding redesign's
  `ReminderPopup`, see "Onboarding redesign" section below — each toggle
  reschedules its own local reminder notification on change),
  `app/(tabs)/home.tsx`/`app/profile/index.tsx` (read-only: name, avatar,
  and — from `useActivatedPrograms`, not `profiles` — streak/adherence/day).
  Also carries `account_type`/`access_level`/`expires_at`/
  `onboarding_completed`/`created_by`/`notes`/`last_login_at` (added for
  TheraHOME-issued accounts — see that section above), `country_confirmed`
  (added 2026-08-19, default `false` on new rows/backfilled `true` on
  existing ones — gates `app/(onboarding)/country.tsx`, see "Onboarding
  redesign" section below), and a `protect_privileged_profile_columns`
  trigger guarding the sensitive ones.
- **Orders (commerce only)**: `orders` — 4 demo rows seeded (matching the
  prototype's mock `landingOrders`: phones `0901234501`–`04`, codes
  `TH-NECK-1037` / `TH-BACK-1074` / `TH-NECK-2210` / `TH-BACK-2381`, all
  `status='pending'` until someone actually activates one), **plus real rows
  synced automatically from the connected Shopify store** — see the
  `shopify-order-webhook` Edge Function below. Since 2026-09-15 an insert here
  also fires `c_enqueue_activation_contacts`, which queues the order's phone
  and email into `product_activation_contacts` with `disabled = true` (listed
  in the WEB Kích hoạt tab, granting nothing until CSKH approves) — migration
  `202609151000_shopify_orders_feed_activation_queue.sql`. The trigger
  swallows its own errors, so nothing it does can fail an order insert.
  Since 2026-12-13 (`202612131600_order_purchase_type.sql`) `orders.purchase_type`
  says what was bought — `single` (machine alone, no pillow), `combo` (machine +
  pillow, or the Combo product) or `other` — set by the webhook from
  `line_items`, and copied onto the queued contacts
  (`product_activation_contacts.purchase_type`). A later update of an order's
  type fills in only contacts still null (`d_purchase_type_to_contacts`), so a
  type CSKH picked by hand is never overwritten. Hand-added contacts get their
  type from the console, where picking one is required. **No client RLS policy at all
  on this table by design** — reachable only through `SECURITY DEFINER`
  functions. The three that used to serve that role — `lookup_order(p_phone,
  p_email)`, `lookup_order_by_code(p_code)` and
  `activate_orders_by_contact(p_phone, p_email)` — had EXECUTE **revoked from
  `public, anon, authenticated`** in `202609021100_security_hardening.sql`, so
  no client can call them any more; the legacy order-activation path is dead
  (app access comes from `product_activation_contacts`, see Activation below).
  What remains reachable is `admin_fetch_user_orders(p_user_id)`, gated on
  `current_web_roles()`, plus the service role. Both `p_phone`-taking
  functions normalize through the shared `normalize_phone_vn(text)` helper
  (strips all non-digits, `84`-prefix → `0`) before comparing, since real
  Shopify phone numbers can arrive in `+84`/spaced/dashed formats that
  wouldn't otherwise exact-match what a user types. `orders` also has a
  `shopify_order_id bigint unique` column, used only as the webhook's
  idempotency key (Shopify redelivers webhooks at-least-once) — it's not
  read anywhere in the app. Phone/email are treated as a **permission
  credential, not a single-order claim**: `activate_orders_by_contact` (used
  by `app/(onboarding)/activate.tsx`'s phone/email flow) activates *every*
  order matching the given phone/email in one call, not just one — a
  customer who bought multiple devices under the same phone/email sees all
  of their programs immediately, rather than needing to separately redeem
  each device's own activation code. It loops calling `activate_order` per
  matching order and swallows `order_already_activated` per-order (a
  different account already owns that specific order) so one collision
  doesn't block the rest of this customer's own devices. The manual
  activation-code and QR-scan paths still target one specific order each
  via `lookup_order_by_code` + `activate_order` — a code is inherently tied
  to a single device, unlike phone/email.
- **App access**: `user_access_contacts` owns the post-Google contact gate.
  `claim_user_access_contact(p_contact)` atomically claims one normalized
  phone/email per `auth.users` account, requires that contact to match at
  least one `orders` row, and rejects reuse by any other account. This is a
  purchase check only: it does not activate or mutate the matching order.
  A pre-provisioned, enabled `admin` or `cskh` contact in
  `web_access_contacts` bypasses the purchase check and is atomically bound
  to the claiming `auth.uid()` through the same RPC.
  A successful claim provisions `user_programs` and
  `user_program_days` for every product; orders and activation codes are not
  part of app access. Product/day insert triggers provision future catalog
  additions for all claimed users.
- **Program progress** (real, Phase 3): `user_programs`, `user_program_days`,
  `pain_logs`, `water_logs` — all read/written by
  `src/hooks/usePrograms.ts`/`useWaterLog.ts`.

  **How a day is completed changed on 2026-08-31 and this section used to
  describe the old way.** There is no "complete" button: a day counts as done
  once its video is watched, via `mark_day_watched(p_user_program_id,
  p_program_day_id)` (`useMarkDayWatched`, called from `app/day/[dayId].tsx`) —
  idempotent, returns `true` only on the newly-marked transition. Which day is
  open is **not** read from `user_programs.current_day` either; it is derived
  on the client from `activated_at` by local calendar day (`daysSinceLocal` /
  `deriveDayStatus` in `src/hooks/usePrograms.ts`, using `localDateString()`
  from `src/lib/localDate.ts` — never `toISOString()`). `useRequestDay` still
  gates opening any un-logged day behind the pain-scale modal, which inserts
  that day's `pain_logs` row.

  **How MUCH of a lesson was watched** (2026-12-04) is a separate record:
  `day_video_watch` (PK `user_program_id, program_day_id`; `buckets` of
  10-second slices, `watched_sec`, `watched_pct`, `last_position_sec`,
  `sessions`), written only by `record_day_video_watch(...)` from
  `src/components/day/MuxLessonPlayer.tsx`, for days whose
  `program_days.mux_playback_id_vn/_us/_malay` is set. Own-row read for the
  customer, read-all for admin/cskh. It does not affect `status`.

  `complete_day(p_user_program_id, p_program_day_id, p_pain_score)` and
  `activate_order(p_order_id)` **still exist in the database** and
  `complete_day` is still granted to `authenticated`, but nothing calls either
  one. Do not build against them — that is the trap this paragraph used to set.
  (`complete_day` was also what inserted the `type='schedule'` inbox row for
  the next unlocked day. With it unused, `type='schedule'` rows now come from
  `record_local_reminder_notification(p_title, p_body, p_destination)`, which
  the app's local daily/evening reminder calls from
  `src/lib/pushNotifications.ts` — verified against the live table, where
  `schedule` is still the most-written type.)
- **Community** (real, Phase 4, expanded post-Phase-6 — see "Community
  expansion" below for the full picture): `community_posts`, `post_comments`
  (self-referencing `parent_comment_id`, depth ≤ 1 enforced by
  `enforce_comment_depth`), `post_likes`, `comment_likes`, `post_saves`,
  `content_reports`, `challenges`, `challenge_participants`, all
  read/written by `src/hooks/useCommunity.ts`/`useChallenges.ts`.
  `likes_count`/`comments_count` on `community_posts` and `likes_count` on
  `post_comments` are trigger-maintained (`bump_post_likes`/
  `bump_post_comments`/`bump_comment_likes`) — never written directly by the
  client. Both reaction tables are world-readable on visible content
  (`public read post reactions` / `public read comment reactions`) — the
  post_likes one was missing until the
  `post_reactions_public_read_realtime` migration (2026-09-03), which is
  why other accounts used to aggregate 0 reactions on every post; that
  migration also added `post_likes`+`comment_likes` to the
  `supabase_realtime` publication so reacts push live. `community_posts`/`post_comments` also carry denormalized
  `author_name`/`author_avatar_url` columns, populated by a
  `set_author_info` trigger on insert: `profiles` RLS only allows selecting
  your own row (no public user directory), so the feed can't join author
  display data client-side — copying it once at insert time avoids needing
  to open that up. Comments don't have an `is_official` column (only posts
  do). Official posts can be created either by a direct DB insert or by an
  Admin with the `admin` web role (`web admin insert official posts` RLS
  policy) via TheraHOME WEB's `CommunityView`.
  Screens: `app/(tabs)/community/index.tsx` (feed), `app/community/[postId].tsx`
  (comments), `app/community/create.tsx` (composer, with image upload and an
  optional phase-milestone tag pulled from the user's current program).
- **Notifications/push** (real, Phase 6): `notifications` (read/written by
  `src/hooks/useNotifications.ts`, realtime; only current writer is
  `complete_day` — see above), `push_tokens` (device Expo push tokens,
  `expo_push_token` has a unique constraint so the client can
  `upsert(..., { onConflict: 'expo_push_token' })` instead of accumulating
  duplicates). See the Push/local notifications bullet under Stack above.
- **Chat** (real, Phase 5): `chat_threads` (kind `ai`/`human`, one open thread
  per kind per user — `useChatThread` does get-or-create, never closes one),
  `chat_messages` (`sender_type` `user`/`ai`/`specialist`). RLS lets a client
  INSERT only `sender_type='user'` rows into their own thread — `ai`/
  `specialist` rows can only come from a service-role context (the Edge
  Function below), never the app. Read/written by `src/hooks/useChat.ts`;
  screens `app/chat/ai.tsx`, `app/chat/human.tsx`.
- **Storage**: two public buckets, both path-convention
  `${userId}/${timestamp}.${ext}` with RLS on `storage.objects` restricting
  insert/update/delete to each user's own folder
  (`(storage.foldername(name))[1] = auth.uid()`; reads are public):
  `community-images` (Phase 4, post photos) and `avatars` (Phase 6, profile
  photos — `useProfile.ts`'s `uploadAvatarImage`).
- **Account deletion** (real, Phase 6): the `delete_account()` RPC (no args,
  `SECURITY DEFINER`, operates only on `auth.uid()`) implements the decision
  recorded below — soft-delete/scrub `profiles` (nulls PII, sets
  `deleted_at`) while hard-deleting `user_programs` (cascades
  `user_program_days`/`pain_logs`), `water_logs`, `notifications`, and
  `push_tokens`, matching what `DeleteAccountModal`'s own copy already
  promises the user. It deliberately never deletes the `auth.users` row
  itself — `post_comments.author_id` is `NOT NULL` and FK'd to `auth.users`
  `on delete cascade`, so deleting `auth.users` would cascade-delete this
  user's comments *and*, through `post_comments.parent_comment_id`'s own
  cascade, any other users' replies nested under them. Instead
  `community_posts`/`post_comments` authored by the deleting user are
  anonymized in place (`author_name` → `'Người dùng đã xoá'`, and
  `community_posts.author_id` — nullable, unlike comments' — set `null`).
  Called from `DeleteAccountModal` before `supabase.auth.signOut()`.

RLS is on for every table; user-scoped tables are locked to `auth.uid()`
(written as `(select auth.uid())` in every policy — the wrapped form avoids
Postgres re-evaluating it per row, flagged by the performance advisor and
fixed). All flagged FK columns have covering indexes. Run
`mcp__claude_ai_Supabase__get_advisors` (`security` and `performance`) after
any further migration — it should come back clean apart from harmless
`unused_index` INFO notices on a low-traffic project.

**Applying more migrations**: use `mcp__claude_ai_Supabase__apply_migration`
(project_id `nyjvtvmllwbyfokldgtj`), one logical change per call. Remember
Supabase grants `EXECUTE` on new functions directly to the `anon` and
`authenticated` roles via `ALTER DEFAULT PRIVILEGES` — **not** via `PUBLIC` —
so `revoke ... from public` alone does nothing; always
`revoke all on function f(...) from public, anon, authenticated` then
re-grant only the role that should actually call it. (This bit us once
already — see the `fix_function_privileges` migration.) Also remember any
table a client subscribes to via `postgres_changes` needs an explicit
`alter publication supabase_realtime add table ...` — see the Realtime
gotcha under Stack above.

**agent_approvals** (added 2026-10-09, WEB only): the approval gate of the
Agent console (`TheraHOME-WEB /agent`). An agent prepares a change that spends
advertising money or alters what customers are told; a person releases it.
Columns: `id` text PK (a stable, idempotent key an agent can re-derive, so
re-running an analysis does not pile up duplicates), `kind`
(`budget`|`content`), `title`, `agent`, `reason`, `from_value`, `to_value`,
`target`, `evidence` jsonb (a short list of label/value pairs — the shape
differs per proposal, so columns would mean a migration per new kind),
`status` (`pending`|`approved`|`rejected`), `decided_by`, `decided_at`,
`created_at`. Partial index on pending rows, which is the console's only hot
query. RLS: **admin writes, admin-or-cskh reads** (two policies; the second
added 2026-10-09 when the console opened to the customer-care accounts). A
cskh UPDATE matches no policy, changes no row, and PostgREST reports zero
rows — which the web client turns into an error rather than a silent success. `decided_by`/`decided_at` are stamped by a BEFORE UPDATE
trigger from `auth.uid()`, never sent by the client; an audit trail the client
fills in is not an audit trail. The client updates with `status = 'pending'`
in the filter, so two open consoles cannot overwrite each other's call.
Migration: `202610091400_agent_console_approvals.sql`. Nothing in the mobile
app reads this table.

**agent_metrics_days / agent_metrics_windows / agent_metrics_campaigns**
(added 2026-10-09, WEB only): the figures the Agent console reads. They were
written into `TheraHOME-WEB/src/lib/agentConsole.ts` as a dated snapshot until
the owner pointed out that this puts the business's revenue, ad spend and
order counts into git history, where deleting the file later does not remove
them.

`agent_metrics_days` is one row per day (Meta spend, orders created by
source). `agent_metrics_windows` is one row per span the console's picker
offers (7/14/30 days) with that window's Pancake totals — stored rather than
derived, because revenue, cancellations and the product mix are their own
per-window reads and cannot be had by adding day counts up. `by_product` is
jsonb: three label/count pairs whose membership changes when a product is
added. `agent_metrics_campaigns` is Meta spend joined to Pancake's
utm_campaign orders, per window.

These are the READ half of reading Meta and Pancake live, not an alternative
to it: the console reads here, and what WRITES here is a separate question —
today a human run through the MCP connectors, later a scheduled job holding
real credentials, with no change to the web code. It is also the right shape
regardless, since a dashboard should not call an ad platform's API on every
page load. `captured_at` is on every row so a screen can say how old its
numbers are.

RLS mirrors `agent_approvals`: admin writes, admin-or-cskh reads. These are
company financials; no policy admits anyone else. Nothing in the mobile app
reads these tables.

**calls** (added 2026-10-11): the signaling half of voice calling. LiveKit
carries the audio; this table carries who is calling whom and whether anyone
picked up, and Realtime on it is what makes the other phone light up.
Migration: `202610111000_voice_calls.sql` (+ a follow-up revoke,
`202610111030_...`).

The split is a cost decision, not just tidiness. LiveKit Cloud bills every
minute a participant is **connected to a room**, free tier included, so
neither side may join a room while the phone rings — waiting happens on this
table, which is free, and the room is joined only once `status` reaches
`accepted`. The Edge Function refuses to mint a token for any other status, so
that rule is enforced server-side rather than trusted to the client. Rough
arithmetic: a 1-1 call bills 2 participant-minutes per minute of conversation,
so the free tier's 5,000/month is ~2,500 minutes of actual calling.

`status` runs `ringing → accepted → ended`, with `declined` / `missed` /
`busy` as the other terminal states. All writes go through four RPCs —
`start_call`, `answer_call`, `end_call` and the internal `expire_stale_calls`
— and the table has **no INSERT or UPDATE policy at all**: a client that could
write it directly could mark its own call `accepted` without anyone answering,
or insert a row that walks around the busy gate below. SELECT is the one
policy (own calls, or everything for admin/cskh).

**One line, one agent.** TheraHOME has a single CSKH line, so at most one call
may be live. That is not a read-then-insert check — two customers tapping
"Gọi" in the same second would both read "free". It is the partial unique
index `calls_one_live_line`, unique over `holds_line` restricted to
`status in ('ringing','accepted')`, so the second insert loses a unique
violation inside its own transaction and `start_call` converts that into a
`busy` row. `holds_line` is what the index keys on (rather than a constant)
specifically so a row can opt out: `start_call` sets it false for
`account_type = 'review'`, per the standing App Review rule — a reviewer must
never be told "đang bận" because a real customer is on the line.

`expire_stale_calls` is the janitor that stops a force-quit app from holding
the line forever (ringing ≥ 45s → `missed`, accepted > 2h → `ended`). It runs
at the top of `start_call` and once a minute through pg_cron after migration
`202610142100_call_transitions_are_serialized.sql`. `answer_call` also checks
the ring deadline. The same migration locks rows for answer/end transitions
and prevents a stale ring timeout from ending an accepted call. See
[call regression checks](qa-calls.md) for validation and deployment notes. It is internal — and note that `revoke ... from public, anon` was
**not** enough to keep it off the REST API, because a default privilege
re-grants EXECUTE on new public functions to `authenticated`; the follow-up
migration revokes it from that role by name. Any future internal RPC here
needs the same explicit revoke.

**Every call leaves a trace in the chat thread** (added 2026-10-11,
`202610111200_...`). `log_call_to_thread()` writes one line into the caller's
human thread on every terminal status — "📞 Cuộc gọi nhỡ", "📞 Cuộc gọi thoại
· 01:35", declined, busy. Without it a call nobody answered left no record
anywhere, which on a one-person line is the likeliest outcome, not an edge
case. It goes in the chat thread rather than `notifications` because the
staff shell's "Thông báo" tab is a **broadcast composer, not an inbox** — a
row there would be written and never seen — while the Chat tab already sorts
by last activity and counts unread. Attributed to the caller
(`sender_type = 'user'`) so it counts as unread for staff. No push: CSKH was
already rung when the call came in. Written from the three RPCs, so a client
that dies mid-call still leaves the trace (the janitor writes it too), and
`end_call`'s already-terminal early return keeps the racing second hangup
from writing a duplicate.

**staff_user_ids()** (added 2026-10-11, `202610111300_...`) — the single
answer to "who is staff". There had been two: `current_web_roles()` checked a
`web_access_contacts` grant AND fell back to `profiles.account_type`, while
`dispatch-push` checked only the contacts table. On this project every
enabled, claimed contact row has an EMPTY `roles` array and all three real
staff accounts are staff by `account_type` alone, so the push function
resolved **zero** recipients — staff had not been getting the "Tin nhắn hỗ
trợ mới" push at all, well before voice calling existed, and the call push
inherited the bug by copying the query. Both push paths now read this
function. Granted to `service_role` only.

App side: `src/hooks/useCalls.ts` (signaling), `src/lib/livekit.ts` (media,
with the native modules loaded lazily so an older build does not crash on
launch), `app/call/[callId].tsx` (one screen for both sides — role comes from
`caller_id`, not the route), `src/components/call/IncomingCallSheet.tsx`
(CSKH's ringing phone, mounted in both shells' layouts) and
`src/components/chat/CallButton.tsx` (the customer's entry point, in the
`chat/human` header).

**app_orders** (added 2026-11-01, `202611011800_orders_placed_in_the_app.sql`)
— an order placed in the app's store, as a row. Written only by
`place-app-order` (service_role; there is deliberately no INSERT policy for
anybody), read and worked by Admin/CSKH in the web console's "Đơn hàng" tab.
Before it, an in-app order existed solely as a paragraph of text inside the
buyer's support thread, so nothing could list, search, count or close one.

Not to be confused with **orders**, the Shopify feed: that one carries an
`activation_code`, is what `claim_user_access_contact` checks a purchase
against, and queues the buyer's contact into `product_activation_contacts`.
An `app_orders` row grants no app access at all.

Product name and both prices are snapshots, not joins — repricing the
catalogue must not rewrite what a customer already bought. `phone_digits`
sits beside `phone` so a search for `0328552894` still finds `032 855 2894`.
Staff may change `status` (`new` → `confirmed` → `shipped` → `delivered`, or
`cancelled`) and `staff_note`; the `touch_app_order` trigger stamps
`handled_at`/`handled_by` the first time an order leaves `new`. The buyer can
read their own rows, so an "đơn của tôi" screen needs no further migration.

**specialists / appointment_slots / appointments** (added 2026-11-13,
`202611121400_appointments_with_a_specialist.sql`) — "Đặt lịch gặp chuyên
viên". The visit itself happens in the specialist's own **Google Meet** room,
not in the app's LiveKit calling: the owner chose not to depend on calling
infrastructure for booked visits. The app only books, reminds and hands out
the link.

- `specialists` — one row per staff member who takes visits: `display_name`,
  `title`, a permanent `meet_url` (strict `meet.google.com/xxx-xxxx-xxx`
  check; the console normalises a pasted link first), `active`. Staff only.
- `appointment_slots` — times a specialist opened, created by
  `open_appointment_slots_for(specialist, from, to, minutes=20, gap=10)`
  (staff only, skips overlaps, ≤14 h per call). Staff may delete a slot only
  while no live booking holds it (RLS).
- `appointments` — a customer holding a slot; `starts_at`/`ends_at` are copied
  so history survives a withdrawn slot (`slot_id` is `on delete set null`).
  At most one non-cancelled booking per slot (partial unique index).
  Customers read their own rows; staff read and update (`completed` /
  `no_show` / `staff_note`).

Customer RPCs (all SECURITY DEFINER, `authenticated` only):
`open_appointment_slots(p_days)` (≥1 h ahead), `book_appointment(slot, topic,
note, starts_at)` (advisory lock per user; one live booking at a time;
errors `already_booked` / `slot_taken` / `slot_past` / `slot_not_found`),
`cancel_appointment(id, reason)` (customer up to 2 h before, error
`too_late_to_cancel`; staff any time), `my_appointments()` (has `has_room`,
never the URL), `appointment_join_url(id)` — the Meet link, only for the
caller's own booked visit, from 10 min before start to 5 min after end (was 30 until 2026-11-13: one shared room; past the window it raises `room_closed`)
(`room_not_open_yet`, `no_room`). Booking and cancelling write a "📅 …" line
into the customer's open `chat/human` thread, so staff see it through the
existing chat alerts.

**App Review bypasses every gate** (`profiles.account_type = 'review'`): no
one-booking limit, no cancel cutoff, the link at any time, and when nobody has
opened a slot it is offered generated 09:00/15:00 VN slots for five days
(`slot_id` null + `p_starts_at`; `book_appointment` creates the slot). This
needs at least one active `specialists` row to exist.

**Weekly hours** (2026-11-13, `202611131000_specialists_keep_weekly_hours.sql`):
`specialist_weekly_hours` (iso_dow 1–7, `starts_at`/`ends_at` in Vietnam time)
plus `specialists.slot_minutes` (20) / `gap_minutes` (10). The cron job
`fill-appointment-slots-daily` (00:05 VN) runs `fill_appointment_slots(14)`,
which fills each not-yet-filled day of the next 14 and records it in
`appointment_days_filled`. Because of that record, a slot withdrawn in the
console is not recreated, and changed hours only reach days not filled yet.
Plain SQL, no HTTP. Seeded for "Bác Long" (hoankenny2002): 08:00–12:00,
13:30–17:00, 20:00–23:00, every day. There is no console screen for these
hours yet; edit the table.

**Who hears about a booking** (2026-11-13,
`202611131400_appointment_slots_one_week_ahead.sql`,
`202611131500_appointment_pushes_go_to_listed_staff.sql`): slots are filled 7
days ahead, not 14. Staff pushes for appointments come from the trigger
`push_appointment_event` on `appointments`. It fires on a booking and on a
customer's own cancellation, but not for App Review bookings. The trigger
posts `{appointmentId, event}` to `notify-staff-alert`, which pushes only to
`appointment_notify_recipients` (seeded: khanha1k59@gmail.com). The app no
longer calls `dispatch-push` after booking. The customer gets ONE local
reminder, 15 min before; it is re-checked against the server on every app
resume while one is pending, so a visit staff cancelled stops ringing. The
recipients also get "⏰ 15 phút nữa có lịch hẹn" from the per-minute cron
`remind-staff-of-visits-every-minute` →
`remind_staff_of_upcoming_appointments()`. That job is plain SQL and only
makes an HTTP call when a visit is due; `appointments.staff_reminded_at`
makes it once per visit (`202611131600_remind_staff_before_visits.sql`).
Slots are listed and bookable only for an active specialist WITH a Meet
room, and booking needs at least 30 min of lead time, App Review excepted
(`202611131610_booking_needs_an_active_room.sql`).

The generated types mark every returned column non-null and `p_slot_id`
required; both are wrong, which is why `src/hooks/useAppointments.ts` calls
these through an untyped `rpc` and maps nulls itself.

## Edge Functions

Three, all on project `nyjvtvmllwbyfokldgtj`. None of their source is
checked into this repo — all were deployed directly via
`mcp__claude_ai_Supabase__deploy_edge_function` and live only on Supabase;
use `mcp__claude_ai_Supabase__get_edge_function` to read the current deployed
source before changing either, and `deploy_edge_function` again (same name)
to redeploy — that creates a new version, there's no separate "edit" step.

`shopify-order-webhook` (`verify_jwt: false` — no Supabase JWT exists on an
inbound Shopify webhook) receives Shopify's **"Order creation"**
notification webhook (topic `orders/create` — changed 2026-08-23 from
"Order fulfillment"/`orders/fulfilled`, see below) from the connected
Shopify store ("TheraHOME Vietnam", `therahomeai.com`). It verifies
`X-Shopify-Hmac-Sha256` against the raw request body using a
`SHOPIFY_WEBHOOK_SECRET` secret (rejects with 401 on mismatch — this is the
only thing stopping anyone from POSTing a fake order and minting themselves
a free activation code), then upserts a row into `orders` via a
service-role client (`onConflict: 'shopify_order_id', ignoreDuplicates:
true`, since Shopify redelivers webhooks at-least-once): `phone`/`email`
pulled from the order/customer/shipping-address with fallback and
normalized (digits-only, `84`-prefix → `0`, email lowercased),
`activation_code` = `TH-<order_number>`, `order_date` from the order's
`created_at`. **Phone normalization changed 2026-09-15**: it used to emit the
domestic form (`+84 912 345 678` -> `0912345678`), which silently dropped the
`+` from a UK/Malaysian number and left it unmatchable; it now ports
`normalize_phone_e164(raw, '84')` 1:1 and emits `+84…`/`+44…`. Rows written
before that keep working — both functions that read `orders.phone`
(`get_default_product_for_contact`, `enqueue_order_activation_contacts`) wrap
it in the normalizer, which is idempotent on an already-`+`-prefixed value. **`product_id` is always hardcoded to `'neck-plus'`** — the
Shopify catalog currently has `TheraNECK+` (the only real device match),
`TheraPillow`, and a `Combo` bundle, none of which map cleanly to the app's
other 3 device programs, and the product decision (made with the user) was
"bought anything → can get into the app" rather than strict product
matching. Revisit this default once TheraNECK PRO / TheraBACK+/PRO exist as
real Shopify products. **Triggers on order creation, not payment or
fulfillment** — moved off "Order fulfillment" per explicit request so a
customer's phone/email is already in `orders`, matchable at the app's
activation code-entry step, the moment they place an order rather than
only once the device ships. Deliberately still not gated on payment status
either way (same reasoning as before the change): most orders show
`financialStatus: PENDING` for a while since COD is common for VN device
sales, so gating on "paid" (or "fulfilled") would both miss real customers
who have a valid order but haven't paid/received yet. The Order payload's
relevant fields (id, order_number, phone/email, customer, shipping_address,
created_at) are the same across every order-related webhook topic, so no
function code changed for this beyond comments — only which Shopify event
calls the URL, which is a **manual Shopify Admin step** (see below) since
this webhook lives in Shopify's legacy per-store notification-webhook
system, not an app-scoped subscription manageable via the Admin GraphQL
API (confirmed: `webhookSubscriptions` returns empty for this store). A
cancelled-right-after-creation order is not un-synced (no
`orders/cancelled` handling) — not requested, and `activate_orders_by_contact`
already only ever grants access to orders a real customer's own phone/
email actually matches, so a stray cancelled-order row is inert, not a
security or UX problem. Only new orders sync this way — no backfill of
pre-existing Shopify orders was done. Needs the `SHOPIFY_WEBHOOK_SECRET`
manual step below; until it's set, every request 500s rather than skipping
verification.

`chat-ai-reply` is the other one.

**Voice and in-app actions (2026-12-04).** The AI chat screen sends
`client: { actions: 1, voice: boolean }` beside `thread_id`. With `actions`
the function adds five tools from `_shared/appActions.ts` (`open_screen`,
`open_day`, `log_discomfort`, `set_reminder`, `log_water`) and the
`APP_ACTIONS_RULE` prompt block; with `voice` it adds `VOICE_RULE` (short,
speakable answers). The tools write nothing: they collect the request and
the response carries it as `actions`, next to `reply` (the answer's text) and
`answered` (false for the limit/fallback copy). The app re-validates and
carries them out under the customer's own session
(`src/lib/aiActions.ts`, `src/hooks/useAiActions.ts`). A caller that sends
no `client` gets exactly the old behaviour. `tests/ai-actions.test.cjs` fails
if the two sides disagree on the screen list or the version. See
`docs/feature-notes.md` (2026-12-04). Deployed as v50 on 2026-12-04 (v49 earlier the same day). Since v50 a request may carry `text` — a SPOKEN turn the app has not stored: an answer that queued actions stores nothing and is counted in `ai_voice_commands` (migration 202612042100, counted by `ai_chat_used_today`), any other answer stores the words and the reply; the response says which in `stored`.

What it does: the client (`useSendChatMessage` in `src/hooks/useChat.ts`)
calls `supabase.functions.invoke('chat-ai-reply', { body: { thread_id } })`
right after inserting the user's own message. The function verifies the
caller owns that thread and it's `kind='ai'` (using a Supabase client bound
to the caller's own JWT, so this respects RLS rather than trusting the
input), loads the last 20 messages as conversation history, reads the live
system prompt from `ai_prompts` (singleton row, admin-editable — see below),
calls the **Groq** API (`https://api.groq.com/openai/v1/chat/completions`,
OpenAI-compatible, model `llama-3.3-70b-versatile` by default, override via
`GROQ_MODEL`) with that prompt (stays on-topic for TheraHOME/rehab, refuses
to diagnose, nudges toward `chat/human` for concerning symptoms), and
inserts the reply as `sender_type='ai'` using a service-role client — a
service-role client is required there specifically because the
client-facing RLS insert policy only allows `sender_type='user'` rows. The
client never sees the reply text directly; it just arrives through
`useChatMessages`'s existing realtime subscription like any other row, so
the AI and a (future) human specialist path share the same message pipeline.

Switched from Anthropic to Groq's free tier (2026-08-19, at the user's
request — no paid API key was available) — `getGroqReply()` in the function
source is the only place that would need to change to switch providers
again; the rest of the pipeline (thread ownership check, history loading,
service-role insert) is provider-agnostic.

If the `GROQ_API_KEY` secret isn't set (see Manual setup below), the
function doesn't error — it inserts a Vietnamese fallback message pointing
the user at `chat/human` instead, so the chat UI stays fully clickable end
to end even before that key exists. Same fallback fires if the `ai_prompts`
row is somehow missing (falls back to a hardcoded `DEFAULT_SYSTEM_PROMPT`
baked into the function).

**AI Prompts admin screen is now real** (`ai_prompts` / `ai_suggested_replies`
tables, migration `202608192000_ai_assistant_admin.sql`) — previously
`AIPromptsView.tsx` in WEB was pure local `useState` with toast-only fake
saves (see WEB's CLAUDE.md history). `ai_prompts` is a one-row singleton
(`id boolean primary key check(id)` trick) holding the system prompt that
**2026-12-05 (v54):** the customer chat runs on `claude-haiku-5-5` (`CHAT_MODEL` in the function; other Claude callers stay on `CLAUDE_MODEL` = Sonnet). A reply is stored as up to three `chat_messages` rows, one per paragraph, with increasing `created_at`. The form of address (anh/chị) is inferred from the thread and enforced per turn. The console's AI tab reads `ai_chat_thread_overview` (same columns as `chat_thread_overview` plus `user_message_count`, `kind='ai'`, security_invoker).

`chat-ai-reply` reads live on every request — editing it from Admin takes
effect immediately, no redeploy. `ai_suggested_replies` backs the AI chat's
empty-state suggestion chips (`useAISuggestedReplies()` in `useChat.ts`),
replacing what used to be a hardcoded 3-string array in `chat/ai.tsx`; falls
back to that same 3-string list client-side if the table has zero active
rows, so the chips are never blank. Both tables are RLS'd to admin/cskh for
writes; `ai_suggested_replies` reads are open to any authenticated user
(mobile), `ai_prompts` reads are admin/cskh-only (mobile doesn't need it —
the Edge Function reads it via service-role, bypassing RLS entirely).

`admin-manage-account` (`verify_jwt: true`) backs TheraHOME WEB's "Tài
khoản TheraHOME" Admin page. Verifies the caller is Admin (via a
JWT-bound client calling `current_web_roles()`, same pattern as
`chat-ai-reply`'s thread-ownership check) before doing anything, then uses
a service-role client for the two things that genuinely need it:
`action: 'create'` (`auth.admin.createUser` + fills in the profiles row +
provisions catalog access — see "TheraHOME-issued accounts" above) and
`action: 'reset_password'` (`auth.admin.updateUserById`). Everything else
about these accounts (editing fields, locking) goes through the normal
authenticated client + RLS from the WEB app directly, not this function —
see `TheraHOME WEB/src/lib/db.ts`. No manual secret needed:
`SUPABASE_SERVICE_ROLE_KEY` is auto-injected into every Edge Function by
Supabase, unlike `GROQ_API_KEY`/`SHOPIFY_WEBHOOK_SECRET` above.


**translate-content** (added 2026-09-04): staff-only VN→EN+MS machine
translation for the WEB Admin's auto-draft feature (see TheraHOME-WEB
docs/feature-notes.md). verify_jwt ON + requires an enabled admin/cskh row
in web_access_contacts claimed by the caller. Uses GROQ_API_KEY (shared
with chat-ai-reply); returns 503 when unset — callers save VN-only.
Source: supabase/functions/translate-content/index.ts.


**livekit-token** (added 2026-10-11): mints the LiveKit access token for one
call, for one participant. The only place that holds `LIVEKIT_API_SECRET` —
shipping it in the app would let anyone mint a token for any room and listen
in on any call. verify_jwt ON, and it additionally checks that the call row is
in `accepted` (not `ringing` — that is the billing rule above, enforced here)
and that the caller is either that call's customer or holds admin/cskh.

The grant it signs is audio-only (`canPublishSources: ['microphone']`), so the
media server refuses a video track even if a future client build tries to
publish one — that keeps the feature in the US$0.99/1,000-participant-minute
audio band by construction instead of by remembering not to turn the camera
on. The JWT is HS256 signed by hand with Web Crypto rather than via
`livekit-server-sdk`, to keep a Node-oriented dependency out of the edge
runtime.

Needs three secrets — `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`
— and returns 503 until they are set (see docs/manual-setup.md). `LIVEKIT_URL`
is returned to the client along with the token on purpose: the app never
hardcodes it, so moving the LiveKit project, or pointing at a self-hosted
server later, is a secret change rather than an app rebuild.
Source: supabase/functions/livekit-token/index.ts.

**dispatch-push** gained a `mode: 'call'` in the same change: rings the staff
phones that are *not* in the foreground (a foreground one is already rung over
Realtime). It re-reads the call row rather than trusting the body, refuses a
call the requester did not place, and sends nothing for a call that is no
longer ringing. Call pushes go to their own Android channel (`calls-v1`, so
CSKH can give them a louder sound and a DND override without touching every
other notification) with `interruptionLevel: 'timeSensitive'` on iOS.
