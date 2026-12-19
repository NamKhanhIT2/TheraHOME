# Dated feature notes (chronological work log)

> Split out of `TheraHOME-APP/CLAUDE.md` (2026-08-28) to keep that file
> small. Content is verbatim from the original — any "see X above/below"
> cross-reference may now live in `../CLAUDE.md` or a sibling file in
> `docs/` (`backend.md`, `auth-and-activation.md`, `motion.md`,
> `feature-notes.md`, `manual-setup.md`, `roadmap.md`).

## Day completion has two rules on purpose, and days 8-14 keep the simple one (2026-12-14)

Started from a customer message saying he had trained but the app still said
he had not. Three separate faults came out of it; this note is the decision
that closed the thread, because it is the one a future session is most likely
to "fix" by mistake.

**The roadmap credits a day two different ways, and that is deliberate.**

| Days | Player | Counts as done when |
|---|---|---|
| 1-7 | Mux (`mux_playback_id_vn` set) | **5 minutes watched**, measured server-side |
| 8-14 | YouTube webview | **play is pressed** (`onChangeState === 'playing'` → `recordWatch()`) |

Owner confirmed on 2026-12-14: **days 8-14 stay on the webview with
press-play crediting.** Do not move them to Mux, and do not "unify" the two
rules, without him asking. The switch is per-day and data-driven — a day
takes the Mux path only while its `mux_playback_id_vn` is set, and
`onError` falls back to the YouTube embed — so this costs no build either
way, which is exactly why it is tempting to change and why it should not be.

Cost is **not** the reason days 8-14 are on YouTube. Measured the same day:
delivery is ~15,900 min/month against a **100,000 min/month free
allowance** (~16%), and storage is 199 min ≈ 0.60 USD/month, under the
20 USD monthly credit. All 28 lessons on Mux would be ~2.35 USD/month of
storage. The ~150 GB/month figure that once justified YouTube was Supabase
egress, which has no free allowance — different economics. Keep the webview
because the owner chose it, not because Mux is expensive.

Consequences worth knowing before touching any of this:

- **Days 8-14 have no watch tracking at all.** `day_video_watch` rows only
  exist for Mux days, so `reconcile_watched_days()` cannot repair a missed
  credit there — there is nothing to reconcile from. A completion bug on
  those days is invisible and unfixable after the fact. That is the price of
  the simple rule, and it is accepted.
- **Reading "sessions watched" across days 1-7 and 8-14 compares two
  different bars.** The drop-off curve ticks *up* from day 7 (18.4%) to
  day 8 (21.8%) for this reason alone, not because anyone trains more on
  day 8. Any adherence report that mixes the ranges is misleading.
- `products.total_days` is **14** while `program_days` holds **28** days
  with Vietnamese videos for all of them. Days 15-28 are provisioned (9,100
  `user_program_days` rows) but have **never** been completed by anyone,
  because the calendar never unlocks them. Not a bug to fix silently — ask
  the owner whether the cap or the content is wrong.

See also the two fixes from the same investigation:
`202612141000_credit_days_watched_before_their_calendar_day.sql` (a lesson
watched ahead of its calendar day is credited once the day arrives, swept
hourly) and
`202612141200_weekly_report_stops_reading_the_dead_current_day_column.sql`
(the weekly report had been telling 647 of 651 customers they were on day 1).

## Community expansion (reports, richer notifications, progress-share, challenges)

Four migrations (`community_moderation_and_notifications`,
`community_post_types`, `community_challenges`,
`challenge_participants_public_count`) took Community from "feed + one-level
comments" to a fuller social surface. By area:

- **Moderation**: `content_reports` (one table for both posts and
  comments — `content_type`/`content_id`, no cross-table FK since it's
  polymorphic; admin/cskh read+update via RLS). `useReportContent()`
  (`src/hooks/useCommunity.ts`) replaces what used to be a fully fake
  `Alert`-then-toast report button. `community_posts`/`post_comments` both
  got a `hidden` boolean — soft moderation, distinct from a user's own hard
  self-delete (unchanged): the "public read" RLS policies on both tables now
  read `not hidden or author_id = self or admin/cskh`, so an author still
  sees their own hidden content (knows it happened) but nobody else does.
  `post_comments` also got its first-ever UPDATE policy (there wasn't one
  before — comments were insert/delete only) so Admin can set `hidden`.
  TheraHOME WEB's `ReportsView.tsx` is the queue: hide/delete content,
  lock the author's account (reuses `profiles.locked` — no separate
  `blocked_users` table), resolve/dismiss. A minimal anti-spam trigger
  (`enforce_content_rate_limit`) blocks >5 posts or comments per author per
  10 minutes; official posts (`author_id` null) are naturally exempt since
  `NULL = NULL` is never true in the count query.
- **Notifications on social events**: `notify_post_comment_event()` (AFTER
  INSERT on `post_comments` — notifies the post owner, and separately the
  parent comment's author on a reply, skipping duplicates when it's the same
  person) and `notify_post_like_event()` (AFTER INSERT on `post_likes`).
  `complete_day` (see above) now also fires a `streak_milestone`
  notification at 7/14/21/28-day marks suggesting the user share their
  progress. New `NotificationType` values: `comment`/`reply`/`like`/
  `streak_milestone`, deep-linking via a new `notifications.related_post_id`
  column. **Deliberately in-app only** — `dispatch-push` isn't invoked for
  these (unlike the existing human-chat path), to avoid turning every like
  into a push notification; a real product decision to revisit, not an
  oversight.
- **Progress-share posts**: `community_posts.post_type`
  (`text`/`image`/`progress`/`exercise`) + `progress_snapshot jsonb`, frozen
  at share time (never recomputed from live data on render) by
  `app/community/create.tsx`'s type picker, using data already available
  from `useActivatedPrograms`/`useProgramDays`/`usePainLogs` — no new tables
  needed. `src/components/ProgressShareCard.tsx` renders it in both the feed
  and post detail.
- **Challenges**: `challenges` (admin-managed, public reads `active=true`
  ones) + `challenge_participants` (join/read own row; a separate, wider
  "authenticated read all" SELECT policy exists specifically so the feed can
  show a participant *count* without exposing who — the row itself carries
  no PII beyond a `user_id`, and `profiles` RLS already blocks resolving
  that to a name). Completion is **self-declared but not self-issued**: the
  UPDATE policy's `WITH CHECK` re-verifies `user_programs.streak >=
  challenges.target_streak_days` server-side before allowing
  `completed_at` to be set — a client can't just mark itself complete.
  Mobile: the feed's `ChallengeBanner` (join/completed states,
  `src/hooks/useChallenges.ts`). Admin: a "Thử thách" sub-tab inside
  TheraHOME WEB's Cộng đồng page.
- **Real avatars everywhere**: `src/components/CommunityAvatar.tsx` (real
  photo when `author_avatar_url` is set, colored-initial fallback
  otherwise, dark official badge) replaced the feed/comments' inline
  colored-initial-only rendering — the avatar URL columns already existed
  but were never rendered before this pass.
- **Pagination**: `useCommunityPosts`/`usePostComments` take an optional
  `limit` (`DEFAULT_POSTS_PAGE_SIZE` / `DEFAULT_COMMENTS_PAGE_SIZE`) that
  grows via a "Xem thêm" button instead of always fetching the whole table —
  deliberately *not* `useInfiniteQuery`, since that changes the query cache
  from a flat `CommunityPostRow[]` to a paged shape and would have required
  touching every optimistic update that assumes a flat array (e.g.
  `useTogglePostLike`). The one thing this broke and had to be fixed:
  post detail used to find its post inside the (now-capped) feed list, so a
  deep link to an older post would silently fail to resolve — replaced with
  a dedicated `usePost(postId)` that fetches that one row directly.
- **Community guidelines**: added to `src/lib/legalContent.ts` as a fourth
  doc (`'community'`), linked from `app/profile/account.tsx`'s legal list
  and from the composer footer.

## Community notifications (event-driven, grouped — 2026-08-22)

Replaced the old ambiguous `like`/`comment`/`reply` notification types (`like`
covered both post AND comment reactions, indistinguishable client-side) with
four canonical event types: `post_reaction`, `post_comment`, `comment_reply`,
`comment_reaction`. `notifications_type_check` enforces this set alongside
the untouched marketing/upsell types (`schedule`/`inactivity`/`ad`/`blog`/
`chat`/`streak_milestone`).

**Grouping** — reactions (not comments/replies, which always stay one row
per event since each says something different) fold multiple reactors on
the same post/comment into a single row instead of one row per reactor:
`notifications.system_key` is now keyed by `post-reaction:<postId>` /
`comment-reaction:<commentId>` only (actor dropped from the key — that's
the actual behavior change from the pre-2026-08-22 version, which already
had `system_key` but kept one row per actor). `group_actor_ids uuid[]`
holds full membership in join order (`[0]` is the "primary" named actor,
`actor_id`/`actor_name`/`actor_avatar_url` always mirror it);
`second_actor_name` is cached only for the exactly-2-actor case ("A và B").
3+ collapses to "A và N người khác". `notify_post_like_event`/
`notify_comment_reaction_event` now handle `DELETE` too (previously only
`INSERT`/`UPDATE`) — removing a reaction shrinks the group, promotes the
next member to primary, and deletes the row entirely once the group empties
(verified live via a rollback-wrapped transaction during development —
insert→insert→delete→delete, checked group text after each step).

**Template layer**: `format_community_notification(type, actor_name,
second_actor_name, group_count, preview)` is the single place Community
notification copy is generated — all three trigger functions call it rather
than hardcoding their own string concatenation, and it returns Center
text (`title`/`body`) *and* Push text (`push_title`/`push_body`, shorter —
e.g. Center "Nam và 9 người khác đã bày tỏ cảm xúc về bài viết của bạn.",
Push title "Nam và 9 người khác" / body "đã bày tỏ cảm xúc về bài viết của
bạn."). `truncate_with_ellipsis(text, max)` is the shared comment/reply
preview truncator (adds `…`, doesn't just hard-cut). Both are
`revoke all from public, anon, authenticated` (internal helpers only,
called by SECURITY DEFINER triggers under the same owner — see the
`fix_function_privileges` gotcha under Supabase schema above). This is a
deliberate scoping choice, not the full spec: the *Postgres* layer is the
template source of truth (matches how every other notification type in
this table already bakes Vietnamese text server-side); a client-side
i18n-driven formatter consuming structured columns (`reaction_type`,
`group_actor_ids`, `second_actor_name`) is possible later without touching
this business logic, but wasn't built this pass.

**Push is a thin reader, not a second copy of the logic**: `dispatch-push`'s
`mode: 'social'` branch no longer computes its own title/body. It verifies
the caller actually performed the claimed action (still checks
`post_likes`/`comment_likes`/comment ownership — stops a forged payload
from spamming push), then looks up whichever `notifications` row(s) the
trigger already created/updated for that exact event (by `system_key` for
reactions, by `related_comment_id` for comments/replies — a reply produces
up to two rows, post owner + parent comment's author, and both get pushed
independently) and sends `push_title`/`push_body` straight from there. If
push fails or a category toggle blocks it, the Center row still exists —
it was written independently, before dispatch-push is ever called.

**Per-category push toggles** (`profiles.notify_comments`/`notify_replies`/
`notify_reactions`/`notify_community`, all default `true`): schema +
`dispatch-push` gating (`notify_community` is a global override, checked
alongside the specific category) + a "Cộng đồng" section added to
`app/profile/notifications-settings.tsx` reusing the existing `ToggleRow`.
Turning one off only stops push for that category — the trigger functions
that write Center rows never check these, so the in-app inbox is always
complete regardless of push settings.

**Client**: `useNotifications.ts`'s `NotificationRow` gained `reactionType`,
`groupActorIds`, `secondActorName`, `postImageUrl` (joined from
`community_posts.image_url` via the existing `related_post_id` FK — no new
join table). `app/notifications.tsx` renders the reaction emoji (via the
existing `POST_REACTIONS` map from `useCommunity.ts`) as a small white-circle
overlay on the actor's avatar in place of the generic type icon, and a
40×40 thumbnail when the related post has an image. Deep-link tap routing
(`openNotification`) only needed its type-name string literals updated —
the actual routing/scroll/highlight behavior for `related_comment_id`/
`related_parent_comment_id` (open Post Detail → expand thread if needed →
scroll → 1s highlight) already existed in `app/community/[postId].tsx`
from before this pass and needed no changes; a `comment_reply` correctly
lands on the reply itself (not just its parent) because `relatedCommentId`
is the reply's own row id. `_layout.tsx`'s push-tap routing needed **no**
changes at all — it already dispatches on payload field *presence*
(`data.postId`/`data.commentId`), not on the `type` string.

Small dev dataset at migration time (7 `like` + 7 `comment` rows) made a
straight retype safe — old rows were not retroactively merged into grouped
rows; only new reactions from this point on actually group.

**Video attachments in Community posts/comments (2026-08-22)**: was
completely unimplemented, not just broken — the picker in
`app/community/create.tsx` and `app/community/[postId].tsx` was
`mediaTypes: ['images']` only, `uploadCommunityImage` hardcoded
`contentType` to an image mime type regardless of extension, and
`CommunityPostImage` unconditionally rendered a plain `<Image>`. Fixed by
mirroring the pattern the chat feature already uses for the same problem
(`uploadChatAttachment`/`ChatMediaViewer` in `useChat.ts`/
`ChatMediaViewer.tsx`): **no new DB column** — `community_posts.image_url`/
`post_comments.image_url` now hold either an image or a video URL, and
every read site decides which by matching the file extension against
`/\.(mp4|mov|m4v|webm)(?:$|\?)/i` (same regex as `useChat.ts`'s
`attachmentKind`). `uploadCommunityImage(userId, uri, mimeType?)` picks
`video/mp4`/`video/quicktime`/etc. content-type when the extension or
picker-supplied `mimeType` says video; the `community-images` storage
bucket has no mime-type/size restriction so no bucket-side change was
needed. `CommunityPostImage` (used by the feed, post detail, and profile
grid — one component, no caller changes needed) now renders an
`expo-video` `VideoView` with native controls for video URLs, image
`<Image>` otherwise. Composer previews (before upload) show a lightweight
film-icon placeholder rather than an inline video player, matching how the
chat composer already previews a picked video.

**Multi-media posts + shared MediaGrid (2026-08-22)**: `community_posts`
gained `media_urls text[]` (migration `community_posts_media_urls`);
`image_url` is kept untouched (backfilled to `media_urls[1]`) since
`useNotifications.ts`'s thumbnail join already reads it. `useCreatePost`
now takes `media: PostMediaItem[]`, uploads all of them in parallel via
`uploadCommunityImage`, and writes both `image_url` (first item, back-compat)
and `media_urls` (full list). `app/community/create.tsx`'s picker now uses
`allowsMultipleSelection`/`selectionLimit` (cap `MAX_MEDIA = 10`) and each
tap on the image icon *appends* to the existing selection rather than
replacing it; the preview is a horizontal thumbnail strip instead of one
big preview, each thumbnail individually removable.
`src/components/community/MediaGrid.tsx` is the single layout for 2+ items
— Facebook/Instagram-style (1 → delegates to `CommunityPostImage` for its
aspect-ratio logic, 2 → two columns, 3 → one large + two stacked, 4 → 2×2,
5+ → 2×2 with a "+N" scrim on the last cell) — used by the feed, Post
Detail, and the profile post grid so none of them hand-roll their own media
layout. Comments were **not** touched — they're explicitly out of scope
and still single-media via `CommunityPostImage`.

**Video player pausing on blur (2026-08-22)**: a video left playing in the
feed kept its native player (and audio session) alive after the user
navigated into Post Detail — expo-router doesn't unmount the screen
underneath a push, so the old player and the new one (same source) fought
over playback, which looked like "audio still plays, picture frozen".
`CommunityPostVideo` (in `CommunityPostImage.tsx`) and `GridVideo` (in
`MediaGrid.tsx`) both now call `player.pause()` when `useIsFocused()`
(from `expo-router`) goes false.

**Comment UI pass (2026-08-22)**: `app/community/[postId].tsx` — (1) reply
indent was doubled (`thread`'s `marginLeft: 43` *and* `nested`'s own
`marginLeft: 44` both applied), producing an ~87px indent; removed
`nested`'s `marginLeft` so only `thread`'s applies. (2) The timestamp lived
next to the author name inside a `flexWrap` row, so on a long name it
wrapped onto its own line under the name; moved it out to the meta row
(next to "Trả lời"/reaction summary), matching how Facebook actually
places comment timestamps. (3) The comment-row `ReactionButton` (icon-only
variant, no `label` prop — this is the *only* icon-only usage, the
post-level one in `PostActionBar` always passes `label`) shrank from 21px
to 17px. (4) The composer's decorative `<AvatarImg>` (not wrapped in a
`Pressable`, did nothing) was removed; the image-pick icon moved to its
spot (left of the input), and the emoji-toggle icon moved to the input's
right (before Send) — both sized up from 20 to 24. (5) `Icon.tsx`'s
`smile` mapping was actually `Sparkles` (a star/sparkle glyph, not a
smiley — the installed lucide version has no `Smile` export, it was
renamed to `FaceGrinning`/`Laugh`) — remapped to `Laugh`, fixing every
`name="smile"` usage app-wide (comment composer, human-chat composer) at
once, not just this screen. (6) The post detail's 3-dot menu was a fixed
bottom sheet regardless of tap position; changed to a floating popover
positioned from the tap's `pageX`/`pageY` (same clamping approach the
comment long-press menu already used) so it opens near the icon instead of
always at the screen bottom.

## Admin/cskh "Chat" on mobile (2026-08-22)

An admin/cskh Google account can be signed into the patient mobile app too
(same `web_access_contacts`-bound `auth.users` row TheraHOME WEB uses — see
`current_web_roles()`). Previously the FAB always opened `/chat/human`, a
single specialist thread, for every account. `src/hooks/useWebRoles.ts` adds
`useIsStaff(userId)` (calls `current_web_roles()`, checks for `'admin'`/
`'cskh'`); `app/(tabs)/_layout.tsx` passes it into `AssistantBubble`'s new
`isStaff` prop, which swaps the FAB sheet's specialist row from "Chuyên gia
TheraHOME" + online indicator to "Chat" + "Danh sách hội thoại", and routes
to `/chat/admin-conversations` instead of `/chat/human`.

`app/chat/admin-conversations.tsx` lists every `kind: 'human'` thread with
at least one message (`useAdminChatThreads` in `useChat.ts`) — patient
name/avatar/last-message/unread count, sorted by recency. Tapping a row
opens `app/chat/admin-thread/[threadId].tsx`, a near-duplicate of
`app/chat/human.tsx`'s message UI (deliberately copied rather than shared —
the patient screen is a stable, already-tested surface and a generic
shared component would have made "own bubble = sender_type X" a runtime
branch threaded through both call sites for one screen's worth of reuse)
with `own` flipped to `sender_type === 'specialist'`, sending via
`useSendChatMessage`'s new 4th argument (`senderType`, defaults to `'user'`
so `human.tsx`/`ai.tsx` are unchanged), and marking the *patient's*
messages read via the new `markUserMessagesRead` (mirrors
`markSpecialistMessagesRead`).

**Nothing needed on the server** — every RLS policy this required
(`chat_threads`/`chat_messages`/`profiles` SELECT-all for staff, INSERT
`chat_messages` with `sender_type: 'specialist'`, `chat_message_reactions`,
the `chat-attachments` storage bucket) and `dispatch-push`'s `mode: 'chat'`
handling of `senderType: 'specialist'` (pushes the patient, titled "Chuyên
gia TheraHOME") already existed — built for TheraHOME WEB's `ChatView.tsx`
and simply reused as-is, since RLS is keyed off `auth.uid()`/
`current_web_roles()`, not which client (web vs. mobile) is calling.

## TheraHOME-account login screen redesign (2026-08-23)

`app/(onboarding)/thera-login.tsx` (the username/password form reached from
"Đăng nhập bằng tài khoản TheraHOME") got a full visual redesign to match a
supplied reference image — full-bleed `assets/login_background.png` scene,
a dark overlay, 6 looping falling-leaf sprites (`assets/leaf01-04.png`,
reanimated `translateY`/sway/rotate, ported from user-supplied sample code
and adapted to this app's conventions — `useReduceMotion()`-gated instead
of always running, typed props instead of `any`), the existing
`assets/brandmark-glow.png` logo (reused rather than adding a new logo
asset — consistent with `LoginOrbitHud.tsx`/`AnalyzingHud.tsx`), and a
glass-style card. All of `handleSubmit`/the `resolve_thera_login_email`
username-resolution flow is untouched — this was a UI-only pass, same as
the earlier `login.tsx` redesign.

Two deliberate deviations from the reference/sample code:
- **No `expo-blur`.** The sample used `BlurView` for the card; neither
  `expo-blur` nor `expo-linear-gradient` are dependencies of this project
  (confirmed — nothing in the repo imports either; the `LinearGradient`
  used elsewhere, e.g. `LoginOrbitHud.tsx`, is `react-native-svg`'s SVG-defs
  gradient, unrelated). Adding a new native module needs a rebuild that
  can't be verified without a device/simulator here, and the visual gap is
  small once the card background is already this opaque (`rgba(8,23,47,0.62)`)
  — so the card is a solid semi-transparent surface instead of a real
  backdrop blur. Worth revisiting with `expo-blur` if the difference reads
  as more noticeable on-device than expected.
- **Username field, not "Username or Email."** The reference's placeholder
  text doesn't match this screen's actual constraint — TheraHOME accounts
  log in by username only (`resolve_thera_login_email` resolves it to the
  account's real `<username>@thera.local` address; there's no email login
  path for these accounts) — so the placeholder stays "Tên đăng nhập,"
  matching the working password-visibility toggle (`eye`/`eye-off` icons,
  new `eye-off` mapping added to `Icon.tsx`) that the reference also shows.

Verified with a Pillow composite of the actual background/logo assets at
the styled proportions (no simulator here) — logo and card positioning
closely track the reference. `npx tsc --noEmit`/`npx expo lint` clean, same
12-warning baseline.

**Follow-up refinement, same day**: `assets/leaf02.png` was replaced with a
transparent-background version and `assets/leaf05.png` added — the leaf
config now cycles through all 5 images across 7 sprites instead of 4 across
6. `assets/login_background.png` was also replaced; the new asset's own
pixel dimensions (853×1844, aspect ≈2.16) happen to nearly match a typical
phone screen's aspect ratio, so `resizeMode="cover"` crops very little and
the image's sun position (measured via a small Pillow/numpy script —
brightest-pixel centroid — at ~36% down the image) lands at roughly the
same fraction down the actual screen. Per request, the gap between the
brand text and the card (`logoWrap`'s `marginBottom`, now the
`LOGO_CARD_GAP = 168` constant) was widened specifically so the sun shows
through in that gap — tuned by rendering placeholder boxes over the real
background asset at several candidate gap values and visually picking the
one that centered the sun between them (168), not derived from a closed-
form layout calculation (the two boxes' exact pixel heights depend on font
metrics that aren't worth computing by hand — this was empirical, same
verification style used throughout this session for asset-alignment work).

**Keyboard avoidance**: focusing either input now animates two things in
parallax rather than shifting the whole screen uniformly — the card
(`cardLift` shared value) moves the full distance needed, the logo moves
only 35% as far and scales down slightly (`0.86`), both via
`react-native-reanimated`. The lift amount is *not* a hardcoded 120–180px
guess: it's computed from the card's real measured height and the
password field's real measured position within it (both captured via
`onLayout`, refs not state — no need to re-render on every layout pass)
combined with the actual keyboard height from `Keyboard`'s
`keyboardWillShow`/`keyboardDidShow` event (`iOS`/`Android` respectively —
`keyboardWillShow` gives a pre-animation callback synced to the OS's own
keyboard-animation `duration`, which `withTiming` reuses so the two
animations move together instead of visibly lagging). The math always
targets the password field specifically (the lower, binding case) landing
`TARGET_GAP_ABOVE_KEYBOARD = 26`px above the keyboard — clearing password
automatically clears username (higher up) with room to spare, so no
per-field focus-tracking is needed; the same lift applies whichever field
is focused. Deliberately not `react-native-reanimated`'s own
`useAnimatedKeyboard` — it's marked `@deprecated` in favor of
`react-native-keyboard-controller`, a package not in this project, and
adding a new native dependency here hits the same
can't-rebuild-to-verify constraint noted above for `expo-blur`; the plain
`Keyboard` event-listener approach needs no new dependency and isn't
deprecated.

**Second follow-up refinement, same day** (all still in
`app/(onboarding)/thera-login.tsx`):
- `LOGO_CARD_GAP` raised again, `168 -> 196` — on-device the logo icon
  itself was still overlapping the sun's upper edge, not just the text.
  Re-verified with the same placeholder-box-over-the-real-asset Pillow
  technique, this time also boxing the 130px icon sub-region specifically
  to confirm the icon itself (not just the text below it) clears the sun.
- Falling leaves now start `LEAF_SKY_OFFSET = 160`px above the screen's
  top edge instead of only their own height above it — reads as genuinely
  falling from high in the sky rather than fading in a few pixels above
  frame. Each leaf's fall/sway duration is scaled up by the same ratio its
  travel distance grew by, so they still cross the *visible* screen at
  roughly their originally-tuned pace (only the invisible wind-up above
  frame got longer, not the perceived on-screen speed).
- Keyboard-avoidance's lift target changed from the password field to the
  "Tiếp tục" button — per explicit request, the form should scroll up just
  enough to reveal the button (the footnote below it can go under the
  keyboard), not stop with extra clearance below the button. Same
  measured-layout approach as before (`onLayout` on the button instead of
  the password field), gap tightened from 26px to `TARGET_GAP_ABOVE_KEYBOARD
  = 16`px ("vừa khéo" — snug, not a big buffer).
- Tapping anywhere that isn't an interactive control now dismisses the
  keyboard — the screen's content is wrapped in one `Pressable` with
  `onPress={Keyboard.dismiss}` (`styles.dismissLayer`, plain `flex: 1`, no
  background color — reusing `styles.screen` here by mistake on the first
  pass would have painted an opaque layer over the background image, since
  this Pressable sits as a child *in front of* the `ImageBackground`).
  The two `TextInput`s and the back/eye/continue buttons keep working
  normally and don't trigger the dismiss — RN's touch responder system
  already gives the deepest interactive element the tap, standard "tap
  outside to dismiss" pattern, no extra logic needed to exclude them.

`npx tsc --noEmit`/`npx expo lint` clean, same 12-warning baseline.

**Third follow-up — slow render on navigation, fixed at the asset level
(2026-08-23)**: reported as "logo/background take a beat to appear after
tapping into this screen." Root cause: `login_background.png` was a
2.28MB **lossless PNG** of a 853×1844 photographic gradient scene — PNG is
a poor fit for photo content (no discrete edges to compress well), and
that file size meant real, user-visible decode time on first mount, with
nothing having warmed the image cache beforehand. Two changes:
- **Re-encoded as JPEG** (`login_background.jpg`, quality 90, no alpha
  channel to begin with so nothing was lost by dropping it) — 2.28MB ->
  384KB, an ~83% reduction, visually indistinguishable at this quality
  (verified by rendering both and comparing — no visible banding even in
  the smooth gradient sky, the highest-risk area for JPEG artifacts).
  `thera-login.tsx`'s `require()` updated to the new filename; confirmed
  via grep this asset wasn't referenced anywhere else first.
- **`brandmark-glow.png` downscaled 1024×1024 -> 512×512** (stayed PNG —
  it needs its alpha channel) — 433KB -> 108KB. The largest of its 3 actual
  display sizes across the app (`AnalyzingHud.tsx` 44px, `LoginOrbitHud.tsx`
  82px, `thera-login.tsx` 130px) is 130pt; 512px still covers that with
  headroom even at 3x device pixel density, so this is a pure decode-cost
  win with no visible quality change.
- **Prefetch from the previous screen**: `app/(onboarding)/login.tsx` (the
  screen with the "Đăng nhập bằng tài khoản TheraHOME" button) now calls
  `Image.prefetch()` on the background photo's resolved URI as soon as
  *it* mounts — giving the OS a genuine head start (the time the user
  spends reading/deciding on that screen) before they even tap through, on
  top of the file being much smaller to begin with. The logo asset needed
  no equivalent prefetch — `login.tsx` already renders it itself (via
  `LoginOrbitHud`), so it's already warm in the image cache by the time
  someone navigates onward.

Both file replacements verified dimension-preserving (`login_background.jpg`
still 853×1844) before landing, and the sun's position re-measured against
the new (brighter-recolored, per this same request) background — still
close enough to the earlier `LOGO_CARD_GAP` tuning that it didn't need
re-adjusting. `npx tsc --noEmit`/`npx expo lint` clean, same 12-warning
baseline.

**Fourth follow-up — pop-in was still happening, real remaining cause was
the leaf sprites (2026-08-23)**: reported as "the TheraHOME login part
still appears after [navigating], not the whole screen revealing at once"
— the third follow-up's fix (JPEG background, downscaled logo, prefetch)
addressed two of the screen's assets but missed a third: the 5 leaf
sprites (`assets/leaf01-05.png`), which the user had supplied directly
(replacing `leaf02`, adding `leaf05` — see the redesign's original entry
above) and which were never revisited for size afterward. Measured via
Pillow: up to **1536×1024 RGBA PNGs, 1.1–1.7MB each, ~7.4MB combined** —
despite every leaf displaying at only 28–46px on screen. Decoding all 5 of
those simultaneously on mount (on top of the background/logo) was the
actual remaining bottleneck.
- **Downscaled all 5 leaves** to fit a 220×220 box (3x-density headroom
  over the largest actual display size, 46px), alpha preserved (still
  PNG — these need transparency, unlike the photographic background):
  `leaf01` 1164×1351→190×220, `leaf02` 1342×1172→220×192, `leaf03`/`leaf04`/
  `leaf05` 1536×1024→220×147. Combined size **7.4MB → ~145KB** (~98%
  reduction), no visible quality loss at their actual on-screen size.
- **`login.tsx`'s prefetch effect extended** beyond just the background to
  also prefetch the logo and all 5 (now-tiny) leaf sources — previously
  only `login_background.jpg` was prefetched from the previous screen; the
  logo was assumed already-warm from `LoginOrbitHud` rendering it at a
  different size (82px vs. this screen's 130px), which may not actually
  share a decoded-bitmap cache entry across sizes depending on platform, so
  it's now prefetched explicitly here too rather than relying on that
  assumption.
No further code changes to `thera-login.tsx` itself — this was purely an
asset-weight + prefetch-coverage fix. `npx tsc --noEmit`/`npx expo lint`
clean, same 12-warning baseline.

## Welcome screen redesign (2026-08-23)

`app/(onboarding)/welcome.tsx` (the very first screen the app shows) got a
full visual redesign to match a supplied reference image: a full-bleed hero
photo (`assets/welcome.jpg` — a woman mid-exercise pose on a glowing
pedestal, user-supplied, same treatment as `login_background.jpg`) behind
the brand header, with 4 floating "glass" stat cards positioned over it
(Lộ trình checklist, Tiến độ tuần này progress ring, Năng lượng bar, Chuỗi
ngày streak) and two simplified pill buttons at the bottom. Previous
version was a single centered column on the plain `theme.colors.bgApp`
background with the stock `Button` component (icon-capable, variant-based)
— replaced entirely; nothing here reuses `ScreenContainer`/`Button` since
the visual language (full-bleed photo, glass cards, gradient pill) is
custom to this screen, same precedent as `login.tsx`/`thera-login.tsx`.

**Asset**: the user-supplied `welcome.png` was a 1.46MB lossless PNG of
photographic content — same class of problem fixed for
`login_background.jpg` earlier this session (PNG is a poor fit for a photo,
and this is the app's very first screen, so any decode delay here is the
worst possible place for it). Converted to `welcome.jpg` (quality 90) before
ever wiring it up: 1.46MB → 143KB, ~90% smaller, no visible quality loss
verified by rendering both and comparing (the smooth gradient sky is the
highest-risk area for banding — none visible). No PNG version was kept.

**Card positioning**: the 4 cards are absolutely positioned using
percentage `top`/`left`/`right` values against the full screen, not pixel
math — this works cleanly because `welcome.jpg`'s own aspect ratio
(852×1847 ≈ 0.4614) was supplied already close to a typical phone screen's
(e.g. iPhone 14: 390×844 ≈ 0.4621, the same trick already noted for
`login_background.jpg`), so `resizeMode="cover"` crops very little and a
screen-relative fraction lands close to the same point in the photo's own
composition (the raised arm, the pedestal) regardless of device. Tuned by
rendering the actual final percentages as boxes over the real
`welcome.jpg` asset with Pillow and comparing against the reference image,
same empirical verification style used throughout this session for
asset-alignment work (no simulator available here).

**Animated stat cards** (the explicit second ask — "thêm hiệu ứng động"):
- `src/hooks/useCountUp.ts` (new) — a small reusable hook animating a
  displayed integer 0 → target via `requestAnimationFrame` (plain React
  state, not a reanimated worklet — there's no cheap way to drive live text
  content off the UI thread without extra plumbing, and a once-per-frame JS
  state update for a single number is negligible). Respects
  `useReduceMotion()` by jumping straight to the target. Used for the
  weekly-progress ring's "78%", the energy bar's "86%", and the streak
  count's "12".
- The weekly-progress ring is a `react-native-svg` `Circle` +
  `Animated.createAnimatedComponent(Circle)` `strokeDashoffset` tween via
  `useAnimatedProps` — same idiom already established in
  `WaterCard.tsx`/`AnalyzingHud.tsx`/`RoadmapReadyTimeline.tsx`, not a new
  pattern.
- The energy bar is a `width: '${progress*100}%'` tween inside an
  `overflow: hidden` track (reanimated `useAnimatedStyle`).
- The streak card's 4-bar mini sparkline (`StreakBars`/`StreakBar`) uses one
  shared `t` value (0→1) with each bar's height derived via
  `interpolate(t, [barDelay, barDelay+0.5], [0, targetHeight],
  Extrapolation.CLAMP)` inside its own `useAnimatedStyle` — deliberately not
  4 separate `useSharedValue` calls in a `.map()` (would violate the rules
  of hooks); one shared driver value, per-bar delay only affects the
  interpolation window.
- The checklist's 3 checkmarks pop in via reanimated's `ZoomIn` entering
  preset, staggered 180ms apart — reads as "being checked off" on mount.
- The 4 cards themselves also stagger in via the existing
  `fadeUpEntering()` helper from `src/lib/motion.ts` (200/260/320/380ms),
  the same "reveal once on mount" convention used everywhere else in the
  app (Home's cards, Roadmap's day list, ...).

**Buttons**: per explicit instruction, simplified to centered text only —
no icon, no chevron — despite the reference image showing both. Primary
("Bắt đầu cho người mới") is a gradient pill using `react-native-svg`'s
`LinearGradient`/`Rect` behind the text (the established "no
`expo-linear-gradient`, use `react-native-svg`'s own gradient" pattern from
`LoginOrbitHud.tsx`), wrapped in a local `PressScale` (1→0.985 press
feedback) — the same small helper `login.tsx` defines locally for its own
buttons, duplicated here rather than extracted, matching this flow's
existing "each onboarding screen is self-contained" convention. Secondary
("Đã có tài khoản") is a plain translucent-white outlined pill, same
height/radius as the primary button.

**Deliberately omitted**: the reference image's top-left settings gear
icon. It wasn't part of either explicit ask (redesign-to-match-image was
scoped by the accompanying button/animation instructions, which didn't
mention it), and there's no settings destination that makes sense pre-auth
in this app yet — rendering a tappable gear that goes nowhere would be a
worse outcome than a small fidelity gap. Easy to add later if a real
pre-auth settings surface (e.g. language picker, reusing
`useAppStore`'s existing `language`/`setLanguage`) is wanted.

Added `zap`/`flame` to `Icon.tsx`'s name→lucide-icon map (used by the
Năng lượng/Chuỗi ngày cards) — both already present in the installed
lucide version, no new dependency.

Verified via `npx expo export --platform ios` (full Metro bundle, since
there's no simulator here) both before and after the PNG→JPEG asset swap,
plus the Pillow-composite layout check described above.
`npx tsc --noEmit`/`npx expo lint` clean, same 12-warning baseline.

**Follow-up pass, same day — real logo, continuous "spatial UI" motion,
streak-card color fix, glassmorphism/3D card treatment**:

- **Logo**: the first pass used `BrandMark.tsx` (a hand-approximated SVG,
  explicitly documented elsewhere in this file as *not* the actual designed
  icon artwork) recolored blue. Per explicit feedback to use the app's real
  logo, swapped to the real artwork — but `brandmark-glow.png` (the existing
  asset for this) is white-on-transparent, built specifically for the dark
  backgrounds `login.tsx`/`thera-login.tsx`/`AnalyzingHud.tsx` render it on;
  composited onto this screen's light hero photo it was nearly invisible
  (verified by rendering it — confirmed all-white/no visible contrast).
  Rather than reach for `BrandMark.tsx` again, generated
  **`assets/brandmark-blue.png`**: the identical alpha mask from
  `brandmark-glow.png`, recolored to the app's electric blue (`#078BFF`)
  via a Pillow RGB-channel swap with the alpha channel untouched — same
  real logo artwork, just the color variant this screen's light background
  actually needs. `welcome.tsx` now renders it as a plain `Image`, not
  `BrandMark`.
- **Continuous motion, no stutter**: the first pass's card/checkmark
  animations were mount-only (play once, then sit still) and the streak/
  energy/ring numbers only counted up once — read as static after ~1.3s,
  not the "living dashboard" the brief wanted. Added a `FloatingCard`
  wrapper: each of the 4 cards now has a perpetual, independent, UI-thread
  `withRepeat` hover (a few px of `translateY`, ~2.8s per leg, staggered
  start delay per card) so they read as continuously floating rather than
  static once settled. `AmbientGlow` (new) adds 10 small twinkling
  particles + 2 faint diagonal light lines behind the cards, each particle
  on its own slow independent opacity loop, staggered — reads as one
  connected "digital wellness ecosystem" per the brief without being a
  strong sci-fi effect (low opacity throughout, blue-only palette, small
  particle count). Everything continuous is opacity/transform only via
  reanimated `withRepeat` (UI thread) — none of it depends on JS-thread
  React re-renders, so it can't stutter from anything else happening on the
  screen; the one-shot load animations (count-up, ring reveal, checkmark
  pop-in) are deliberately left one-shot (they represent data loading in,
  not ambient motion, so replaying them continuously would be wrong) but
  don't re-fire on re-render since their `useEffect` deps are stable.
- **Streak card recolored**: the flame icon and mini-bars were orange
  (`#FF9D00`), inconsistent with every other card's blue accent — per
  explicit "màu đồng bộ" (consistent color) feedback, both now use the same
  `BLUE` (`#078BFF`) as the rest of the screen. No card uses orange (or any
  color beyond white/electric-blue/navy/gray) anymore, matching the
  supplied "white and electric blue palette" spec.
- **Glassmorphism 3D card treatment**, replacing the first pass's flat
  cards, per the detailed spec supplied: `borderRadius` 18→24, a thin
  glowing outer ring (`cardGlowRing`, a slightly-larger transparent-fill
  rounded rect with a faint blue border — the cheapest available
  approximation of an outer glow without a real blur filter, same
  "duplicate-and-fade" trick `LoginOrbitHud.tsx` already uses for its
  energy arcs), a top-edge "glass sheen" highlight bar, and a stronger,
  bluer, larger-radius shadow (`shadowColor` swapped from a muted
  `#5B87C9` to the electric blue `#00A8FF`, `shadowRadius` 14→20) so cards
  read as hovering above the photo rather than sitting flat on it. Real
  frosted-glass blur-through-background remains out of reach without
  `expo-blur` (same constraint noted throughout this session — no new
  native dependency requiring an unverifiable rebuild), so the translucent
  white fill continues to approximate it, unchanged from the first pass.
  **3D perspective**: each card gets a fixed `rotateY`/`rotateZ` tilt via
  `transform: [{ perspective }, { rotateY }, { rotateZ }, { scale }, ...]`
  — left-side cards tilt one way, right-side cards the opposite way (as if
  angled toward the figure), top cards render ~4% larger than bottom ones
  (`scale: 1.04` vs `0.94`). Positions were nudged slightly asymmetric
  (36%/40% top-side offsets, 56%/58% bottom-side offsets, varying float
  delays per card) per the "balanced but not perfectly symmetric" note,
  and the top-right card was moved (`top` 37%→40%, `right` 5.5%→3%) after
  a Pillow composite check showed it was sitting close enough to the
  figure's raised hand to risk overlapping it — re-verified clear after
  the move, alongside re-confirming none of the 4 cards overlap the face
  or torso.

Verified via `npx expo export --platform ios` (bundles cleanly with the new
`brandmark-blue.png` asset) and fresh Pillow composites of the real
`welcome.jpg` + real `brandmark-blue.png` at their actual on-screen
positions/sizes (logo contrast, all 4 card placements) — no simulator
available here. `npx tsc --noEmit`/`npx expo lint` clean, same 12-warning
baseline.

**Third follow-up, same day — reliable continuous motion, re-centered hero
photo, and a full glassmorphism/3D rewrite per a detailed design spec**:

- **Continuous floating motion made more robust**: reported as "the
  animated effects only play once then stop." The previous pass's
  `FloatingCard` hover already used `withRepeat(..., -1, true)` (reanimated's
  own reverse flag), which should loop indefinitely — but rather than trust
  an unverifiable-without-a-device mechanism, switched to the same explicit
  `withRepeat(withSequence(withTiming(1,...), withTiming(0,...)), -1, false)`
  pattern `thera-login.tsx`'s falling-leaf sway already uses successfully,
  which makes the loop's up/down halves unambiguous. Separately — and more
  likely the actual cause — `energyPercent`/`streakCount` (the two
  `useCountUp` calls that used to live directly in `WelcomeScreen`'s own
  body) were re-rendering the *entire* screen on every animation frame for
  the ~0.9-1.2s they ran (a `useCountUp` tick is a plain React state update
  per `requestAnimationFrame`), which meant every card's `entering` prop
  was being recreated ~60-80 times right as the cards were first appearing.
  Moved both into their own leaf components (`EnergyStat`, `StreakStat`,
  new) that own their `useCountUp` tick locally — `WelcomeScreen` itself no
  longer re-renders during the count-up window at all, which both removes
  the most likely stutter source and is a straightforwardly better
  ownership boundary regardless.
- **Hero photo re-centered**: the user replaced `assets/welcome.png` with a
  version where the figure sits closer to true horizontal center (previously
  slightly left-biased). Re-ran the same PNG→JPEG optimization pass as
  before on the new file (1.55MB → 177KB) and re-derived every card
  position fraction from scratch against the new asset via fresh Pillow
  composites, rather than assuming the old fractions still applied.
- **Full glassmorphism/3D card rewrite** per a detailed supplied spec:
  - Glass fill changed from plain white to a faint blue-tinted white
    (`rgba(237,247,255, α)`), α at two tiers — 0.85 for the top (closer)
    cards, 0.78 for the bottom (farther) ones — the spec's "cards nearer the
    figure render sharper/more opaque, farther ones read as sitting deeper
    in space" depth cue, on top of the existing smaller `scale` already
    applied to the bottom row.
  - Border: thin (1px) white-blue (`rgba(214,236,255,0.9)`) — the previous
    pass's plain near-white border read as too neutral against the spec's
    explicit "no heavy blue border" + "very faint cyan-tinted edge" ask.
  - **Two-layer shadow**, since RN only gives one native shadow per `View`:
    an outer `cardGlow` wrapper (`shadowOffset: {0,0}`, large radius, blue)
    approximating the spec's symmetric ambient glow
    (`0 0 25px rgba(70,190,255,0.10)`), wrapping the inner `card` (its own
    smaller-offset, directional shadow, approximating
    `0 18px 45px rgba(55,130,255,0.12)`) — two nested shadow-casting Views,
    the standard RN approximation of a CSS multi-layer `box-shadow`.
  - **3D tilt values matched exactly to the spec**: TL `rotateY(6°)
    rotateZ(-2°)`, TR `rotateY(-6°) rotateZ(2°)`, BL `rotateY(4°)
    rotateZ(-2°)`, BR `rotateY(-4°) rotateZ(2°)` (previously 8°/6° —
    tightened to the spec's explicit "not more than 8-10°, weaker on the
    smaller bottom cards" values).
  - **Card widths as an explicit fraction of `Dimensions.get('window').width`**
    (`ROUTINE_W`/`PROGRESS_W`/`ENERGY_W`/`STREAK_W`, 30/25.5/19.5/20.5%,
    upper end of each range the spec gave) rather than the previous
    content-sized boxes — required shrinking several font sizes (e.g.
    checklist label 12→10.5, card title 12.5→11.5) and tightening a few
    internal gaps to keep "Tăng cường" (the widest checklist item) from
    overflowing the now-narrower routine card; checked against the real
    Inter font metrics (`node_modules/@expo-google-fonts/inter`) via Pillow
    rather than guessing, since text overflow isn't visible in a static
    layout dump the way a missing asset or wrong color would be.
  - **Connecting light lines removed.** The previous pass's two faint
    diagonal `glowLine` Views were dropped entirely — the spec explicitly
    called out not connecting cards with lines ("giống network diagram");
    only the small twinkling particle dots (`AmbientGlow`) remain, count
    trimmed slightly and opacity lowered further to stay "cực nhỏ."
  - Card positions re-tuned against the re-centered photo: TL/TR both at
    `top: 40%`, `left`/`right: 4.5%`; BL at `top: 56.5%, left: 2%`; BR at
    `top: 52%, right: 2%` — deliberately uneven top offsets between BL and
    BR (56.5% vs. 52%) per the "not a rigid grid" note, re-verified clear of
    the face/arms/legs via fresh Pillow composites at these exact
    fractions.

Verified via `npx expo export --platform ios` (bundles cleanly) and Pillow
composites of the real (re-centered) `welcome.jpg` at the exact final
card fractions, plus a font-metrics check for text-overflow risk in the
narrowest card. `npx tsc --noEmit`/`npx expo lint` clean, same 12-warning
baseline. Still not verified on an actual device/simulator — worth
confirming the floating motion reads as smooth and continuous, and that
none of the tightened card text wraps awkwardly on a real narrow device
(e.g. iPhone SE, 375pt).

**Fourth follow-up, same day — clarified what "continuous" actually meant,
stronger 3D tilt, more card spacing**: the previous pass made the *cards*
hover continuously while the stat numbers/progress played once and held.
Feedback flipped that: the cards can be static, but the numbers/progress
inside them are what should run continuously.

- **`FloatingCard`'s hover motion removed entirely** — it's now a plain
  `View` with a static `transform` (no `useSharedValue`/`useEffect`/
  `withRepeat` left in it at all), just the fixed 3D tilt. `perspective`
  also dropped `900 → 650` (a *smaller* perspective distance reads as a
  *stronger* 3D foreshortening for the same rotation angle — standard for
  RN/CSS 3D transforms), and every card's `rotateY`/`rotateZ` roughly
  doubled: TL `14°/-4°`, TR `-14°/4°`, BL `10°/-4°`, BR `-10°/4°` (was
  6°/4°) — noticeably more "angled panel in space" without tipping into
  the illegible-at-a-glance range.
- **`useCountUp` (`src/hooks/useCountUp.ts`) gained a `loop` mode**: rise to
  `target` → hold ~1s → ease back to 0 → rise again, indefinitely (still
  respects Reduce Motion by jumping straight to `target` and skipping the
  loop). The weekly-progress ring's `strokeDashoffset` tween, the energy
  bar's fill tween, and the streak mini-bars' shared `t` value all got the
  matching reanimated-side treatment
  (`withRepeat(withSequence(riseTiming, withDelay(hold, fallTiming)), -1,
  false)`) so the visual (ring/bar/bars) and the numeral next to it stay in
  sync through every cycle — the weekly ring, "86%" energy readout, and
  streak "12" now read as a live, continuously-updating dashboard rather
  than a one-time load-in. The routine card's checklist is deliberately
  unchanged (still a one-time pop-in) — it's a static list, not a
  number/progress metric, so it wasn't part of this ask.
- **More clearance between cards**: left/right margins widened (4.5%→6%
  for the top pair, 2%→4% for the bottom pair) and the bottom pair's
  vertical offsets pushed down further from the top pair (56.5%/52% →
  59%/55%) — partly requested directly ("tách ra đừng đè vào nhau"), partly
  a hedge against the now-stronger tilt visually extending a card's
  apparent footprint slightly beyond its untransformed layout box.
  Re-verified via a fresh Pillow composite against the real photo that all
  4 cards still clear the figure and now sit clearly apart from each other.

`npx tsc --noEmit`/`npx expo lint` clean, same 12-warning baseline;
`npx expo export --platform ios` bundles cleanly. Still no simulator
available here — worth confirming on-device that the loop's rise-hold-fall
rhythm feels natural rather than distracting, and that the stronger tilt
doesn't read as excessive on an actual screen.

**Fifth follow-up, same day — slower loops, and a full re-spec against a
detailed glassmorphism brief**: two asks. (1) slow down the stat loop
cadence. (2) a very specific design brief (exact rgba/hex values, card
sizes, per-card content layout) to match, which supersedes several of the
previous pass's choices — notably it re-requests card hover motion after
the pass before this one had explicitly removed it; treated as the latest,
more detailed instruction taking precedence.

- **Loop cadence slowed**: `LOOP_RISE`/`LOOP_HOLD`/`LOOP_FALL` (2000/1600/
  800ms, shared across the ring, energy bar, and streak bars/counts) replace
  the previous pass's faster, slightly different-per-stat numbers
  (~1200-1300/1000/550) — a noticeably calmer rise-hold-fall rhythm.
- **Card hover reinstated, slower and phase-staggered**: `FloatingCard` is
  an `Animated.View` again with a `translateY` loop, but tuned to the new
  ask specifically — 4-6px range (settled on ±5px), 5s per leg (~10s full
  cycle, vs. the ~2.4s/leg of the version removed two passes ago), and each
  card starts its loop at a different `floatDelay` (0/800/1600/2400ms) so
  the 4 cards drift out of sync with each other.
- **Exact palette from the brief**: introduced `BLUE_1`
  (`#2563EB`)/`BLUE_2` (`#3B82F6`)/`BLUE_3` (`#60A5FA`)/`BLUE_4`
  (`#93C5FD`)/`TEXT_DARK` (`#1E3A5F`)/`TEXT_GRAY` (`#6B7280`)/`TRACK`
  (`#E5EAF2`) as this screen's own card palette, distinct from the app's
  established onboarding blue (`#078BFF`, still used for the header
  logo/subtitle and the two bottom buttons, which weren't part of this
  card-specific brief). Every card title switched from gray to bold dark
  blue (`TEXT_DARK`) per the brief — previously all 4 were gray.
- **Glass fill lightened**: `rgba(255,255,255,0.6)` (was 0.78/0.85,
  and the near/far two-tier opacity dropped — the brief gives one uniform
  0.55–0.65 range for all 4 cards). Border simplified to
  `rgba(255,255,255,0.8)`.
- **Shadow simplified to one layer** (the brief gives a single
  `box-shadow`, not the earlier two-layer ambient+directional
  approximation): `shadowColor: '#3B82F6', shadowOpacity: 0.15,
  shadowRadius: 18, shadowOffset: {0,12}` on the card's outer wrapper.
- **Tilt matched to the brief's smaller range** (3-6°, down from the
  previous pass's 10-14°) via `perspective(800)` + `rotateY` only (dropped
  `rotateZ` — the brief only calls out `rotateX`/`rotateY`); left cards
  tilt positive, right cards negative, reading as angled toward the figure.
- **Per-card content redone to match the brief exactly**:
  - Routine card: calendar badge is now a small gradient-filled circle
    (`GradientBadge`, a tiny inline `Svg` — RN `View`s can't gradient-fill
    without one) instead of a flat blue circle; each checklist row gained a
    left-side hollow "radio" circle (previously just a bullet dot) and the
    checkmark is now a small solid blue circle with a white check icon
    inside (previously a bare check glyph).
  - Progress ring: gradient stroke (`BLUE_1 → BLUE_3`) via an `<Svg>
    <LinearGradient>`, `url(#ringGrad)` — previously a flat color stroke.
    Track color switched to `TRACK`.
  - Energy bar: rebuilt from a plain `View` fill (which can't gradient) to
    an inline `Svg`/`Rect` with `animatedProps` driving its `width`, filled
    `BLUE_1 → BLUE_4` via `LinearGradient`.
  - Streak card: the mini chart is no longer 4 uniform growing bars — it's
    now 2 small static faint dots (`rgba(59,130,246,0.35)`, "days not yet
    completed") followed by 3 taller ascending bars that still grow via the
    same looping shared-value approach as before, matching the brief's
    "2 faint dots then ascending solid columns" description. The card's
    title is right-aligned per the brief ("căn phải hoặc căn giữa").
- **Card widths increased slightly** (Routine 30→31%, Progress 25.5→26%,
  Energy/Streak 19.5-20.5→21% of screen width) to keep their relative size
  ratios closer to the brief's reference dimensions (Routine the largest,
  Progress roughly square, Energy/Streak the two smallest) while the glass
  fill is now more transparent.

`npx tsc --noEmit`/`npx expo lint` clean, same 12-warning baseline (hit one
real `StyleSheet.absoluteFillObject` type error along the way — this RN
version's types don't have it, same gotcha documented earlier for
`thera-login.tsx`/`CommunityVideoPlayer.tsx` — fixed the same way, an array
style with `StyleSheet.absoluteFill`). `npx expo export --platform ios`
bundles cleanly; re-verified via fresh Pillow composites that all 4 cards
still clear the figure and each other at the new sizes/positions. Still no
simulator here — worth confirming on-device that the reinstated hover
motion at this slower cadence reads as calm rather than distracting, and
that the SVG-based animated energy-bar width doesn't have any
platform-specific rendering quirk (its `animatedProps`-driven percentage
`width` on a plain `Rect` is a pattern not used elsewhere in this repo yet).

**Sixth follow-up, same day — the % readouts are now derived from the same
value that draws each visual, not independently timed**: reported as
"the progress bar/ring and the number must correspond to each other,
0-100%," alongside a reference image confirming the overall card design
was already close (one concrete miss: the streak card's title was
right-aligned, should be left — fixed, `cardLabelRight` style removed).

Root cause: the previous passes' "%" readouts came from `useCountUp`, a
plain JS-thread `requestAnimationFrame` loop running on its own clock,
timed to *match* — via identical duration/delay/easing constants — the
separately-driven reanimated shared value actually drawing the ring/bar/
bars on the UI thread. Two independently-clocked infinite loops given
matching parameters can still drift apart over time (JS thread scheduling
jitter, bridge/JSI timing, GC pauses — none of it bounded), so "give both
loops the same numbers" only approximates sync, it doesn't guarantee it.

Fixed by removing `useCountUp` from this screen entirely and deriving each
displayed number directly from the shared value that already drives its
visual, via `useAnimatedReaction`:
```ts
useAnimatedReaction(
  () => Math.round(progress.value * 100),
  (current, previous) => {
    if (current !== previous) runOnJS(setPercent)(current);
  },
);
```
This makes drift structurally impossible — the number *is* the visual's
current value, not a second animation aimed at matching it. Applied to all
3 stats:
- `WeeklyProgressRing`: `percent` now derived from the same `progress`
  shared value that sets the ring's `strokeDashoffset`.
- Energy: the `fill` shared value moved up from `EnergyBar` into
  `EnergyStat` (which now owns it and passes it down as a prop) so both the
  bar's width and the "86%" text read the same source.
- Streak: same lift for `t`, from `StreakBars` up into `StreakStat`. Also
  tightened each mini-bar's own delay window (`i * 0.25` instead of
  `i * 0.2`) so the last bar finishes growing at exactly `t === 1`, the
  same instant the derived count reaches `target` — previously the bars
  finished slightly earlier than the number.

`useAnimatedReaction`'s default change-detection (compares the "prepare"
function's *return value*, not the raw shared value) means rounding
*inside* the prepare callback is what keeps `runOnJS` from firing on every
sub-integer float change — it only fires when the rounded display value
actually changes, so this is cheap even though the underlying shared value
updates every frame for ~64% of each loop cycle (idle during the hold
phase, where the shared value is constant and no reaction fires at all).

`src/hooks/useCountUp.ts` was deleted — after this change nothing in the
repo calls it anymore (`grep` confirmed), and it was purpose-built for the
now-superseded approach rather than a general utility anything else was
using.

`npx tsc --noEmit`/`npx expo lint` clean (0 errors, same 12-warning
baseline — actually *simpler* now, one fewer file). `npx expo export
--platform ios` bundles cleanly. Still no simulator here — the sync fix is
correct by construction (same source of truth for both the number and the
visual), but worth a final on-device look to confirm the streak bars'
retimed stagger still looks natural.

**Seventh follow-up, same day — the whole custom card overlay was removed,
because the image grew the cards itself**: the user replaced
`assets/welcome.png` again, and this version bakes the 4 stat cards, the
orbiting ring/dots decoration, and all the glow/particle flourishes
directly into the photo — it's no longer a plain hero shot with blank
space for an overlay. Explicit follow-up instruction: no more
animation/effects needed. Two changes, not really separable:

- `app/(onboarding)/welcome.tsx` shrank from the elaborate card system
  (`FloatingCard`, `WeeklyProgressRing`, `EnergyBar`/`EnergyStat`,
  `StreakBars`/`StreakStat`/`StreakDot`/`StreakBar`, `ChecklistRow`,
  `GradientBadge`, `AmbientGlow`/`Particle`, and every reanimated-driven
  loop/tilt/hover/particle-twinkle effect built across the last several
  passes) down to just: the background image, the header text block (logo,
  title, subtitle, description — unchanged, still not baked into the
  image), and the two bottom buttons — all fully static now, no
  `react-native-reanimated` import left in the file at all. The buttons
  kept a plain `Pressable`-driven opacity swap on press (`pressed &&
  styles.btnPressed`) rather than the reanimated `PressScale` wrapper used
  elsewhere in this flow — a instant style swap on tap isn't the kind of
  decorative "animation/effect" this request was about (every button
  anywhere in the app has *some* press feedback), but the elaborate
  spring-loaded scale wrapper was removed along with everything else.
- `src/hooks/useCountUp.ts` doesn't need re-deleting (already gone from the
  previous pass); nothing new was left orphaned since this pass only
  removed code, it didn't introduce a new hook.
- Re-verified via a Pillow composite that the (unchanged) header text block
  comfortably clears the image's now-baked-in orbiting ring decoration —
  the header's bottom edge lands at ~32% of screen height, the ring's own
  bottom edge at ~25%, and the baked-in cards don't start until ~37%, so
  there's real clearance on both sides even though the header was never
  repositioned for this new image.

Asset re-optimized the same way as every prior `welcome.*` replacement this
session: PNG → JPEG quality 90 (1.35MB → 149KB, ~89% smaller), verified
side-by-side for visible quality loss (none) before landing, old PNG
removed.

`npx tsc --noEmit`/`npx expo lint` clean (0 errors, same 12-warning
baseline). `npx expo export --platform ios` bundles cleanly.

**Eighth follow-up, same day — another asset-only refresh**: the user
replaced `assets/welcome.png` once more (same composition/layout as the
previous version — cards, ring, and figure all in essentially the same
positions, just a visual refinement pass on the source art). Same
filename, so `welcome.tsx` (now fully static per the previous entry)
needed no code changes at all — just re-ran the standard PNG→JPEG
optimization (1.6MB → 163KB, ~90% smaller, no visible quality loss) and
swapped the file. `npx tsc --noEmit`/`npx expo lint` clean, `npx expo
export --platform ios` bundles cleanly.

**Ninth follow-up, same day — another asset swap, flagging a real content
change this time**: same routine (PNG→JPEG, 1.72MB → 172KB, no visible
quality loss, old file removed, no code changes needed since the filename
is unchanged) — but unlike the previous two swaps, this version's
composition actually changed: the 4 stat cards ("Lộ trình" / "Tiến độ tuần
này" / "Năng lượng" / "Chuỗi ngày") that had been baked into the image for
the last two updates are gone. The orbiting ring decoration, the figure,
the pedestal, and the wave/particle floor are all still there. Since
`welcome.tsx` no longer renders any card UI of its own (removed entirely
per the "no animation/effects needed" request two entries above, on the
assumption the image was the permanent source for the cards), the welcome
screen will now show *no* stat cards at all — just the figure, the ring,
the header text, and the two buttons. Flagged to the user rather than
silently either leaving it as-is or speculatively rebuilding the card UI —
worth confirming whether this was intentional (a simpler final design) or
the cards should come back, either baked into a future image update or as
a rebuilt React Native overlay.

## Store perf, local-reminder inbox sync, "Gợi ý cho bạn" article cards, feed truncation (2026-08-23)

A bundle of independent fixes/features from the same request, spanning both
this repo and TheraHOME WEB — see that repo's CLAUDE.md for the WEB-side
half (Modal backdrop-click bug, Admin nav change, pin-with-display-info
flow).

**Store tab image slowness fixed via prefetch, not `expo-image`.** Root
cause: `(tabs)/_layout.tsx`'s `<Tabs>` has no `lazy={false}`, so Store's
screen (and its `useStoreCategories` query + every product `<Image>`) only
starts loading the first time a user actually taps that tab — worst right
after a cold launch, matching the report exactly. `useStore.ts` was
refactored to extract `fetchStoreCategories(market)` + a
`storeCategoriesQueryKey(market)` helper shared by both `useStoreCategories`
(the hook) and a new `prefetchStoreCategories(queryClient, language)`, which
`app/(tabs)/home.tsx` now calls once on mount — it warms the exact same
react-query cache entry Store's own hook reads, then `Image.prefetch()`s
every item's `imageUrl`. Same "prefetch from the previous screen" pattern
already used for `thera-login.tsx`'s background image, just applied to
admin-managed remote data instead of a bundled asset — deliberately not
`expo-image` (not a dependency of this project, and adding one hits the
same can't-rebuild-to-verify constraint noted elsewhere in this file).

**Local daily/evening reminders now sync into the notification center.**
These two are the only notifications in the app that are purely
device-scheduled (`expo-notifications`, no server involved) — every other
type (inactivity, streak, chat, community, ad campaigns) already writes its
`notifications` row server-side *before* the push is sent (see
dispatch-push/dispatch-system-notifications), so it survives regardless of
whether the push itself is seen. The two local reminders had no such row at
all — dismissed unread, they were simply gone. Fixed via a new SECURITY
DEFINER RPC, `record_local_reminder_notification(p_title, p_body,
p_destination)` (scoped to inserting exactly one row for the caller's own
`auth.uid()`, type hardcoded to `'schedule'` — there's deliberately no plain
INSERT policy on `notifications` for regular users, every writer is either
a service-role function or a narrow RPC like this one). `scheduleReminder`
in `pushNotifications.ts` now tags each local notification's `data` with a
`reminderKind: 'daily' | 'evening'` marker; a new
`registerLocalReminderInboxSync(getUserId)`, registered once from
`app/_layout.tsx`, listens via `Notifications.addNotificationReceivedListener`
and calls the RPC only for notifications carrying that marker (so remote
pushes, which already have their own row, never get double-inserted).
**Known limitation, inherent to a purely local reminder**: the listener
only fires while the app is actually alive (foreground or backgrounded) —
a reminder that fires while the app is fully killed and gets swiped away
unopened has no event this code can observe, so it won't be backfilled.
Fixing that fully would mean turning these into server-sent pushes, a
bigger change than this pass.

**Home's "Bài viết từ TheraHOME" renamed to "Gợi ý cho bạn"** (`articlesFrom`
i18n key, all 3 languages) and redesigned around a new shared
`src/components/community/ArticleCard.tsx`: white card, large radius, soft
shadow, split left (logo + "TheraHOME" + blue verified tick + time + bold
2-line title + 2-line description) / right (rounded thumbnail) — no
like/comment/save icons, ends in a plain blue "Xem thêm →" text CTA instead,
since this is a curated editorial card, not a social post. The same
component now also renders Community's pinned slot (previously the pinned
post just sorted to the top of the regular feed with a tinted background —
now it gets its own featured card above the feed, and is excluded from the
regular list to avoid showing twice; the "TheraHOME" filter tab still lists
it inline like every other official post, unchanged).

Both placements read through a new `pinnedDisplay(post)` helper in
`useCommunity.ts`, which resolves staff's curated `pinnedTitle`/
`pinnedContent`/`pinnedThumbnailUrl` (new nullable columns on
`community_posts`, see WEB's CLAUDE.md for the admin-side pin flow that
sets them) when present, falling back to the post's own `title`/`text`/
`imageUrl`/first of `mediaUrls` otherwise — works identically for pinned
and non-pinned official posts, so both Home's "newest" card and
Community's pinned card use the same resolution logic.

**Feed post content now truncates with an inline "Xem thêm"**, matching
familiar social-feed behavior — distinct from `ArticleCard`'s CTA, which
navigates to the full post; this expands in place, no navigation. New
`src/components/community/ExpandableText.tsx`: title stays a plain
`numberOfLines={2}` (shows fully if it already fits, clips with an ellipsis
otherwise — no extra logic needed, that's just default RN `Text`
behavior), but *content* needed a custom component since RN's
`numberOfLines` alone can't report whether text overflows a clamp once
the clamp is already applied (`onTextLayout` only ever reports the
already-truncated line count at that point) — so it renders one invisible,
full-height measuring pass first (`position: absolute, opacity: 0`, same
double-render-to-measure technique `Collapsible.tsx` already uses
elsewhere) to decide once whether the toggle is needed, before the real,
correctly-sized-from-frame-one text ever paints — avoids a visible
height-collapse flash in a scrolling `FlatList`. Wired into both the main
feed (`app/(tabs)/community/index.tsx`) and the profile's own-posts list
(`app/community/profile/[userId].tsx`); Post Detail is untouched (that's
already the "full text" destination).

`src/types/database.ts` regenerated twice this pass (once for the 3 new
`community_posts` columns, once for the new RPC) — see WEB's CLAUDE.md for
the actual migrations. `npx tsc --noEmit`/`npx expo lint` clean (0 errors,
same 12-warning baseline) and `npx expo export --platform ios` bundles
cleanly after every piece.

## Active Device Light removed (2026-08-23)

The traveling-light border animation on the Home/Roadmap device switcher
(`ProductDropdown.tsx`) — a comet of light circling the card border on
mount/device-switch — is gone per explicit request. `src/components/
ActiveDeviceLight.tsx` (the SVG comet, `strokeDashoffset`-animated via
plain RN `Animated`) is deleted; `ProductDropdown.tsx` dropped the
`triggerSize`/`lightRun`/`mountedOnce`/`previousProductId` state and the
effect that drove it — none of that existed for any other reason. The rest
of the dropdown (name, chevron, product-switch menu) is unchanged.

## Community video playback overhaul (2026-08-23)

Implemented the full autoplay/mute/immersive-viewer/single-active-video/
background-pause/loading/aspect-ratio behavior for Community videos —
previously videos never autoplayed, were unmuted by default with no custom
controls, tapping did nothing, multiple videos could play simultaneously,
and video aspect ratio was hardcoded (`16/9` single, fixed-square grid)
rather than read from the file.

**`src/store/useVideoPlaybackStore.ts`** (new, ephemeral zustand store,
not persisted) is the one thing every video-playback decision in Community
now goes through: `activeId` (the single video allowed to actually call
`.play()`) and `soundEnabled` (one global mute preference — TikTok/Reels-
style, not per-video: unmute once, later videos stay unmuted until muted
again). Every video component subscribes to `activeId === myId` and
derives its own `playing` purely from that boolean — claiming a new active
id automatically pauses whatever held it before, with no imperative
pause-callback registry. This is also what makes the immersive viewer
correctly pause the underlying feed video on open and hand playback back on
close: opening claims a distinct id, closing releases it, and the feed
item's own effect reclaims if it's still eligible — no special-case
"resume" code exists, it falls out of the store's reactivity.

**`src/components/community/CommunityVideoPlayer.tsx`** (new) is the one
implementation of a Community video item, replacing the near-duplicate
`CommunityPostVideo`/`GridVideo` that used to live inside
`CommunityPostImage.tsx`/`MediaGrid.tsx` (which only reacted to
`useIsFocused`, added earlier purely to stop a screen-left-behind-in-the-
stack audio bug — the new store subsumes that correctly). Takes
`shouldAutoplay` from the caller (see below) and reconciles it against a
local manual pause/play override that resets whenever `shouldAutoplay`
itself changes — so re-entering the viewport always autoplays fresh even
if the user paused it on a previous pass. `mode="single"` (the full-width
case) reads real dimensions from `expo-video`'s `sourceLoad` event
(`useEvent`/`useEventListener`, from the `expo` package — not used
anywhere else in this repo before) and shows the video `contain` at its
true ratio when `>= 4/5` (landscape/1:1/4:5), or `cover`-cropped to `4/5`
when narrower (9:16 and anything taller — a feed "preview"; the uncropped
video is reachable via the immersive viewer). Renders the mute/pause icon
overlay. `mode="grid"` (2+ media cells) keeps the pre-existing fixed-square
crop and is always muted, no icon overlay — too little room, and you can't
meaningfully hear 2+ tiny simultaneous videos anyway. A spinner overlays
while `player.status` (also via `useEvent`) is `'idle'`/`'loading'` — this
app has no video poster/thumbnail image anywhere
(`community_posts.media_urls` stores only the file URL, no separate
thumbnail column or upload-time frame extraction), so this is the
practical equivalent of "slow network → thumbnail + loading," not a real
video-frame thumbnail. A real poster pipeline would be a separate feature.

**`src/hooks/useAppIsActive.ts`** (new) — `AppState`-backed boolean,
folded into `shouldPlay` everywhere so backgrounding the app pauses
whatever's playing.

**`src/components/community/CommunityMediaViewer.tsx`** (new) — full-screen
immersive viewer, styled after the existing `src/components/
ChatMediaViewer.tsx` pattern (dark-backdrop `Modal`, close button) but
extended to page horizontally (`FlatList horizontal pagingEnabled`) across
a whole post's media list starting at the tapped index, not just one item.
Video pages get real `nativeControls` and always-unmuted playback (opening
the viewer is a deliberate "watch this" action, unlike the muted-by-default
feed). **`MediaGrid.tsx`** owns opening it (`viewerIndex` state) — every
cell, image or video, in both the 1-item delegate
(`CommunityPostImage.tsx`) and the 2+ grid, now opens it on tap; previously
tapping media did nothing.

**Viewport-based autoplay is FlatList-only, scoped to the main feed.**
`app/(tabs)/community/index.tsx` was converted from `ScrollView`+`.map()`
to `FlatList` specifically so `onViewableItemsChanged`/`viewabilityConfig`
(`itemVisiblePercentThreshold: 50`) could drive which post is the
autoplay candidate — the correct, idiomatic RN mechanism, and one rejected
in favor of hand-rolling scroll-offset math: this screen has several
conditionally-rendered banners above the list that would constantly shift
any hand-tracked item offsets. The conversion is mechanical — the same
JSX moved into `ListHeaderComponent`/`renderItem`/`ListFooterComponent`/
`ListEmptyComponent`, pagination became `onEndReached` instead of a manual
`onScroll` distance check, no business logic (reaction picker, context
menu, modals) changed meaning. Bonus: FlatList virtualization means
off-screen posts (and their video players) now unmount instead of every
post's video staying mounted at once, as before. Post Detail
(`app/community/[postId].tsx`) and the profile's own-posts list
(`app/community/profile/[userId].tsx`) get every other behavior (mute,
tap-to-immersive, single-active coordination, background pause, loading)
but not per-item viewport tracking — they aren't the "feed" the spec was
about. Post Detail's video autoplays once the screen is focused (the
existing `useIsFocused()` call, now driving this instead of the old ad-hoc
pause effect); the profile list doesn't autoplay at all, items start
paused and the pause/play icon starts them.

`src/lib/mediaKind.ts` (new) extracts the image/video URL-extension check
that was duplicated across `CommunityPostImage.tsx`/`MediaGrid.tsx` into
one `isVideoUri()`, now also used by `CommunityMediaViewer.tsx`.

`npx tsc --noEmit` and `npx expo lint` both clean (0 errors, the same
12-warning baseline, no new warnings) after every file and once more at
the end.

**Not verified on a device** (none available here) — worth checking:
autoplay actually triggering on scroll, sound persisting correctly across
videos after unmuting once, the immersive viewer correctly pausing the
feed on open and resuming it on close, backgrounding the app mid-play, and
a genuine 9:16 clip's in-feed crop vs. its full view in the immersive
viewer.

## System notification copy refresh + 3 new inactivity tiers (2026-08-23)

Migration `202608231400_system_notification_copy_refresh.sql`: rewrote the
`daily_workout`/`evening_reminder`/`inactive_2`/`inactive_3`/`inactive_5`/
`inactive_7` rows in `system_notification_templates` with new copy, and
added 3 new tiers — `inactive_4`, `inactive_10`, `inactive_14` (extending
the table's `template_key` check constraint) — each with its own distinct
title/body rather than the old shared generic "TheraHOME nhớ bạn" text.

`dispatch-system-notifications` (the daily inactivity-check worker) was
updated to match: the hardcoded `[2, 3, 5, 7]` day list (both the template
fetch's `.in(...)` and the per-profile day check) became a single
`INACTIVITY_TIERS = [2, 3, 4, 5, 7, 10, 14]` constant. `create_inactivity_notification`
places no constraint on which day values it accepts, so this needed no DB
function change — only the worker's own tier list. Redeployed (v4); the
local copy in `supabase/functions/dispatch-system-notifications/index.ts`
was kept in sync.

TheraHOME WEB's `NotificationsAdminView.tsx` (Admin → Thông báo → "Nội dung
hệ thống") reads its displayed key list from `Object.keys(META)`, not from
whatever rows exist in the DB — so the 3 new tiers needed `META` entries
there too (`db.ts`'s `SystemNotificationTemplateKey` type extended to
match) or they'd silently never render even though the DB rows exist. See
`TheraHOME WEB/CLAUDE.md` if further detail is needed there — this is a
content/config change, not an architecture one, so no separate WEB entry
was added.

Morning/evening reminder titles are now identical ("Đã đến giờ tập luyện")
by design per this request — only the body text distinguishes them. The
`{{day}}`/`{{days}}` template placeholders are unchanged from before.

## TheraHOME account login for WEB admin/cskh + `(staff)` mobile shell for CSKH (2026-08-23)

Two related changes, both from migration
`supabase/migrations/202608230900_thera_accounts_web_roles_and_admin_seed.sql`
(see `TheraHOME WEB/CLAUDE.md` for the WEB-side half in full):

**`profiles.account_type` now also drives WEB roles.** `current_web_roles()`
gained a second fallback branch — `account_type='admin'` → `{admin,cskh}`,
`'cskh'` → `{cskh}` — alongside the pre-existing `web_access_contacts`
lookup. This is what lets TheraHOME-issued accounts (username/password, no
OAuth — see "TheraHOME-issued accounts" above) log into TheraHOME WEB
directly, and it's also what this section's mobile shell is keyed on.
`profiles.username` (new column, unique case-insensitive) is the login
identifier; `email` for these accounts holds a synthetic
`<username>@thera.local` address, resolved back via the new
`resolve_thera_login_email` SQL RPC. `app/(onboarding)/thera-login.tsx` was
updated to call that RPC before `signInWithPassword` instead of treating its
"Tài khoản" field as a literal email. `account_type` also gained `'admin'`
(exactly one seeded row, see WEB's CLAUDE.md) and `'cskh'` as real values,
extending the existing admin_issued/review/staff/partner/tester set.

**Purely-staff accounts get a dedicated `(staff)` shell, not `(tabs)`.**
This is a *different* scenario from the "Admin/cskh Chat on mobile" section
above: that one is a real *patient* (Google/order-activated) whose identity
is *also* bound to a `web_access_contacts` staff row — they still have a
program, still belong in `(tabs)`, just with an enhanced chat FAB. A
TheraHOME-issued `'admin'`/`'cskh'` account has **no patient program at
all** — forcing it through patient activation/onboarding/country screens (or
faking program data just to satisfy them) would be wrong. Instead:

- `useProfile.ts` now selects/exposes `accountType`.
- `app/_layout.tsx`'s `RootNavigator` computes `isStaffAccount =
  accountType === 'admin' || accountType === 'cskh'` and short-circuits
  `hasAccess`/`onboardingPending`/`countryPending` for it — a staff account
  is always "activated," never sees the intake screens. The single
  `Stack.Protected guard={inApp}` block was split in two:
  `guard={inApp && !isStaffAccount}` keeps `(tabs)` and every patient
  screen exactly as before; a new `guard={inApp && isStaffAccount}` wraps
  the new `app/(staff)/` group.
- `app/(staff)/_layout.tsx` — its own `Tabs`, 3 screens (Chat / Cộng đồng /
  Thông báo, per the user's explicit priority order), a plain header (title
  + role label from `useWebRoles` + a sign-out icon — there's no Profile
  tab in this shell, so this is the only sign-out path) instead of
  `AssistantBubble`/`ReminderPopup` (both patient-only concepts).
- **Chat tab** (`app/(staff)/chat.tsx`): the conversations list, factored
  out of `app/chat/admin-conversations.tsx` into
  `src/components/chat/AdminThreadsList.tsx` so both the new tab root (no
  `BackBar`) and the still-needed pushed screen (the dual-role scenario
  above) share one `useAdminChatThreads`-backed list instead of two copies.
  Tapping a row still pushes `/chat/admin-thread/[threadId]`, unchanged.
- **Cộng đồng tab** (`app/(staff)/community.tsx`): a `content_reports`
  queue — `useContentReports`/`useResolveContentReport` (new, in
  `useCommunity.ts`, mirroring TheraHOME WEB's `fetchContentReports`/
  `resolveContentReport`). Deliberately **view + resolve/dismiss only** —
  verified against live RLS that `community_posts`/`post_comments`
  DELETE/UPDATE (hide/delete a post/comment) and `profiles` UPDATE (lock a
  user) are admin-only, not granted to `cskh`. Offering hide/delete/lock
  buttons here would just fail at the database; a fuller moderation surface
  would need its own RLS change, not attempted in this pass.
- **Thông báo tab** (`app/(staff)/notifications.tsx`): a broadcast
  composer + campaign history — `useNotificationCampaigns`/
  `useSendNotificationBroadcast` (new, in `useNotifications.ts`, mirroring
  WEB's grouped-by-`(type,title,body,created_at)` campaign view). Simplified
  vs. WEB: always targets all users (no per-product targeting), and the
  compose type picker is restricted to the 3 types WEB itself composes
  manually (`schedule`/`ad`/`blog`) — the rest (`chat`,
  `streak_milestone`, `post_reaction`, ...) are system-generated and expect
  `related_*` fields this simple form doesn't collect.
- `admin-manage-account`'s `handleCreate` skips the patient-catalog
  provisioning block (`user_access_contacts` + per-product
  `user_programs`/`user_program_days`) when `account_type === 'cskh'` —
  unnecessary now that `isStaffAccount` grants access directly.

`npx tsc --noEmit` and `npx expo lint` both clean (12 pre-existing baseline
warnings, no new ones).

## Comment screen polish + emoji icon fix + app icon consistency (2026-08-22)

**`app/community/[postId].tsx`**: (1) the reply timestamp went back and
forth this session — first moved out of the name line into the meta row
(to fix long-name wrapping), then moved back next to the name per explicit
follow-up feedback ("ngang với tên" — level with the name). Landed on: time
stays next to the name, but `commentNameLine` dropped `flexWrap` and the
name `Text` got `numberOfLines={1}`/`flexShrink: 1` so a long name truncates
with an ellipsis instead of pushing the time onto its own line — same
visual goal (time never orphaned below the name) via a different mechanism.
(2) The emoji bar (`showEmoji`) didn't close on an outside tap — added
`onTouchStart`/`onScrollBeginDrag` on the comments `ScrollView` and
`onFocus` on the composer `TextInput`, mirroring the exact pattern
`app/chat/human.tsx` already uses for its own emoji bar. (3) Composer
icons (image-pick, emoji-toggle) sized up again (24→26px) with an explicit
38×40 `composerTool` touch target (was relying on `hitSlop` alone); the
`writeComment` placeholder shortened in all three locales ("Viết bình
luận..." → "Bình luận...", etc.) to give them room.

**`src/components/icons/Icon.tsx`**: no change this pass — the `smile` →
`Laugh` fix from the previous entry already covers this file.

**App icon/favicon consistency**: `assets/favicon.png` (was 48×48, a
generic blue chevron/arrow — an unrelated leftover Expo placeholder, not
the TheraHOME mark at all) and `assets/android-icon-monochrome.png` (same
placeholder arrow, wrong asset) were regenerated from `assets/icon.png`
(the real house+leaf+wave mark, matching `BrandMark.tsx`'s pre-auth logo)
using a one-off Pillow script (no image-generation tool was available;
resized `icon.png` directly for the favicon, and did a color-distance
alpha extraction — sample the flat blue background color, alpha = distance
from it — to pull the white mark onto a transparent background for the
Android monochrome layer, which Android tints itself at runtime).
**Deliberately not touched**: `icon.png`/`android-icon-foreground.png`/
`android-icon-background.png` — the foreground and background images are
byte-identical opaque copies of the same artwork (not properly separated
into a transparent foreground + flat background per Android's adaptive
icon model, and the mark isn't inset to the ~66% safe zone, so a circular/
squircle OEM mask will crop it unpredictably). That's a real bug, but a
different one from what was reported (the favicon/monochrome showing the
*wrong logo entirely*) and fixing it correctly means picking a foreground
color with real contrast against the light `backgroundColor` (`#E6F4FE`)
and redoing the safe-zone padding — needs visual iteration on-device, left
as a follow-up rather than guessed at blind.

## Onboarding analyzing screen redesign (2026-08-22, revised same day)

`app/(onboarding)/consent.tsx`'s 0→100% loading state (shown right after
the onboarding questions, before the "ready roadmap" content — the
`loading` branch gated on `percent < 100`) was two plain centered `Text`
lines on the default light background. First pass was a single glowing
progress ring; a same-day follow-up explicitly asked for a real
"futuristic/AI HUD" — multiple concentric layers plus motion, not one
ring — so the visual now lives in its own component,
`src/components/onboarding/AnalyzingHud.tsx`:

- **Layer 0** — a static dim outer track circle.
- **Layer 1** — 12 dots orbiting the center, continuously rotating
  clockwise (`react-native-reanimated` `withRepeat(withTiming(360, ...))`
  driving an `Animated.createAnimatedComponent(G)`'s `rotation`/`origin`
  props — children stay at fixed angles, the whole group spins around
  center).
- **Layer 2** — a dashed "measurement scale" ring, same technique,
  counter-rotating much slower (24s/revolution vs. the dots' 9s) for a
  layered-depth cue.
- **Layer 3** — the actual 0→100% arc: glow duplicate + bright arc + a
  leading dot, `strokeDashoffset` now driven by a reanimated shared value
  that `withTiming`-eases toward each new `percent` step (still the same
  unchanged 45ms countdown `useEffect` in `consent.tsx`) instead of
  jumping in 4%-wide increments — smoother "processing" feel.
- **Layer 4** — a thin static inner frame around the centered content.
- Plus 4 corner HUD brackets (plain `View`s with two borders each, not
  SVG) and a handful of ambient twinkling dots outside the main cluster,
  each with an independent reanimated opacity pulse (`withDelay` staggers
  their phase so they don't blink in sync).
- A `RadialGradient` backglow behind everything, its opacity itself
  breathing via a shared `pulse` value.

No new dependency — `react-native-svg` and `react-native-reanimated` were
already in the project; `expo-linear-gradient` was considered for the
backdrop but isn't installed and wasn't needed (svg's own
`RadialGradient` covers the glow). The center content (logo, bold
percentage, caption) is unchanged in spirit from the first pass, except
the logo is now `assets/brandmark-glow.png` — a real `Image`, not the
hand-drawn `BrandMark` SVG — see the next entry for why. Caption text
comes from the `loadingPreparing` i18n key, passed in as a prop rather
than hardcoded in the component (kept localizable). Verified by
rasterizing the same layered geometry (arcs, dashed ring, dot positions,
corner brackets) with Pillow into a PNG and reading it back, since no
simulator was available to screenshot the actual RN render.

## App icon / brand-mark asset consistency (2026-08-22, revised same day)

Follow-up to the favicon/monochrome-icon fix above: `assets/icon.png` is a
*solid opaque blue square* (correct for an OS app icon, wrong for
compositing into a transparent dark UI), so a new dedicated asset,
`assets/brandmark-glow.png`, was generated from it — same color-distance
alpha-extraction technique as `android-icon-monochrome.png` (sample the
flat blue background, alpha = distance from that color), then cropped
tight to the mark's bounding box with a small pad. This is the actual
designed icon artwork, not the hand-approximated `BrandMark.tsx` SVG
paths — used wherever the brand mark needs to render on a dark/transparent
background in-app (`AnalyzingHud.tsx`, and now `LoginOrbitHud.tsx` below).
Kept separate from `android-icon-monochrome.png` on purpose: that file is
OS icon config (`app.json`'s `android.adaptiveIcon.monochromeImage`) and
shouldn't be repurposed as a general in-app asset even though the pixels
are similar.

## Login screen orbiting HUD (2026-08-22, three passes same day — this
supersedes the earlier "small ring + percent" and "6 icons, no gradient"
iterations; documenting only the final state)

`app/(onboarding)/login.tsx` previously showed a static `BrandMark` above
the wordmark/sign-in buttons. Rebuilt as a dense "AI health-tech HUD" —
`src/components/onboarding/LoginOrbitHud.tsx`, kept as its own component
rather than a variant of `AnalyzingHud.tsx` (used by the onboarding
consent screen) since the motion model differs too much to share cleanly:
orbit rotation + per-icon counter-rotation + per-orbit particles + a
multi-layer entrance stagger vs. AnalyzingHud's simpler single-arc
concentric layers.

**8 layers, innermost to outermost, deliberately packed close together**
(a "unified cluster," not a circular menu with generous gaps):
`INNER_FRAME_R`(51) → `SCANNER_R`(51, same ring) → `TICK_RING_R`(64, 72
radial ticks) → `ENERGY_ARC_R`(79, 3 gradient arc segments) →
`SEGMENTED_RING_R`(95, dashed) → `MIDDLE_ORBIT_R`(115, 3 icons) →
`OUTER_ORBIT_R`(140, 3 icons) → `OUTER_TRACK_R`(159, faint guide).
`CONTAINER` is 416 (was 372 in the prior pass, ~12% larger — the brief
asked for 10–20%). Center logo is `assets/brandmark-glow.png` at 82px
(was 68px pre-redesign), static, with its own small `logoGlow`
`RadialGradient` layered under the shared `hudBackglow` one.

**Every layer has its own independent rotation** — deliberately not one
spinning group (the brief explicitly called this out: "không rotate toàn
bộ HUD như một spinner"):
- tick ring: 70s (barely perceptible — "rất chậm")
- energy arcs: 34s clockwise, 3 arc segments sharing one `energyGradient`
  `LinearGradient` (electric blue → bright blue → cyan → white), 8px
  stroke — not a single-color progress circle
- segmented ring: 46s counter-clockwise (dashed, `strokeDasharray`)
- outer icon orbit: 20s clockwise · middle icon orbit: 15s counter-clockwise
- particles (3 per orbit, riding the same orbit radius): 7s / 5.5s
- scanner: 4s, fastest — a short gradient-trailed arc (`scannerGradient`,
  transparent → cyan → white) sweeping the innermost ring

All via `withRepeat(withTiming(±360, {easing: Easing.linear}), -1)` on
reanimated shared values — UI thread, linear, infinite, so 0°/360° render
identically (no visible reset), independent of React re-renders. **Icon
nodes are plain `Animated.View`s, not nested SVG** — colored circle
background + border + the lucide `Icon` glyph, positioned via
`useAnimatedStyle` translating by `radius`/angle and applying
`rotate: -orbitRotation.value` to counter-spin so they stay upright while
orbiting (nesting real icon glyphs inside a rotating SVG `<G>`, like the
pure-dot particles do, would lose per-badge background/border/shadow
without much more SVG plumbing).

**Entrance stagger**: on mount, four groups fade in with increasing delay
— logo (0ms) → inner ring cluster (200ms) → outer ring cluster (420ms) →
icon nodes (680ms, each individually offset another 25–50ms for a small
cascade), each over a 380ms `Easing.out(Easing.cubic)` fade (SVG groups:
opacity only; logo and icon badges: opacity + a `withSpring` scale-pop
from 0.55–0.7). **Continuous rotation for a given layer only starts once
that layer's own fade finishes** (`withDelay(groupDelay + 380, ...)`) —
motion doesn't begin until the thing doing the moving has actually
appeared.

**Palette** (premium, not neon — soft glow opacities, not saturated
fills): backdrop `#0B1D3A` (was `#16213A`, flatter blue-gray); electric
blue `#087BFF`, bright blue `#00A8FF`, cyan `#00E5FF` for most rings/
nodes; violet `#A78BFA` used on exactly one node (`brain`); orange
`#FB923C` reserved for exactly one node (`activity`) — both per explicit
"use sparingly" instructions in the brief, not applied to every node.
6 orbiting nodes: brain/activity/layers (outer, clockwise) and
bone/trending-up("data")/clipboard-check (middle, counter-clockwise),
interleaved by 60° so they read as one hexagon at rest. Added `bone`,
`heart-pulse` (unused in the final icon set but kept mapped), `layers`,
`sliders` (ditto) to `Icon.tsx` — all present in the installed lucide
version, no new dependency.

**No percent/caption anywhere in this component** — an earlier same-day
pass had a decorative looping 0→100 count and "Đang phân tích..." text,
corrected out because this is the pre-auth login screen and nothing is
actually being analyzed; a fake percentage read as misleading rather than
decorative. The ring that would show progress is now the always-moving,
state-free "energy arc" + "scanner" layers described above.

**Buttons** (`login.tsx`): Apple/Google/TheraHOME-account all standardized
to 62px height, 31px corner radius. Google's plain blue-circle-with-"G"
placeholder replaced with `src/components/GoogleGLogo.tsx` (the standard
4-color Google "G" logomark as SVG paths — no image asset needed, no
external fetch). "Đăng nhập bằng tài khoản TheraHOME" changed from a bare
underlined text link to a full-width outlined pill (border only, unlike
the solid-white Apple/Google buttons) with a leading `user` icon — it was
the one auth option that didn't look like a button. Google and TheraHOME
buttons wrapped in a local `PressScale` component (`login.tsx`) — scale
1→0.985 on press-in (`withTiming`) with a light haptic
(`hapticHoverTick`), spring back to 1 on release; Apple's button is a
native system control and already animates its own press feedback, so
it's the one button left unwrapped.

Verified the full composition (layer radii, gradient arcs, icon
placement, entrance stagger, and fit against the wordmark/buttons below
on a realistic ~844px-tall device) by rasterizing the same geometry with
Pillow, since no simulator was available — a naive bounding-box check
first suggested the HUD's container overlapped the button stack, but the
actual visible content (rings/badges) doesn't reach the container's full
radius (there's glow-fade margin baked into `CONTAINER`), so the
rasterized render confirmed a clean fit with real spacing.

**Fourth pass, same day — exact color-system lock-in + Apple/Google
button parity fix**: the user supplied a full written color spec
("THERAHOME FUTURISTIC LOGIN") superseding the approximated palette
above; every hex value in `LoginOrbitHud.tsx` and `login.tsx` now comes
verbatim from that doc rather than nearby-but-not-identical values chosen
by feel (e.g. electric blue is exactly `#078BFF`, not `#087BFF`; the
energy gradient's first stop is the spec's exact `#086BFF`, a distinct,
separately-specified value). Added a `withAlpha(hex, alpha)` helper in
`LoginOrbitHud.tsx` since the spec gives most colors as "hex + opacity
range" pairs (e.g. "orbit ring mờ: `#1C5793`, opacity 30–50%") rather
than pre-computed rgba strings — converting once in code keeps every
ring's color traceable back to one spec-quoted hex constant instead of
hand-authored rgba literals scattered around. Node colors now follow the
spec's explicit per-node table exactly (brain `#8B5CFF`, activity
`#FF9D00`, layers `#1597FF`, spine/bone `#00D7E8`, data/trending-up
`#00E5FF`, checklist `#9B5CFF`) — note this means two nodes are violet
(brain *and* checklist), overriding an earlier self-imposed "only one
violet node" rule from an earlier pass; the explicit table is the
authority now. Energy arcs gained a second, wider/more-transparent
`BLUE_GLOW` (`#008CFF`) stroke underneath the gradient one, simulating
the spec's "10–18px blur" (no SVG blur filter used — same wider-and-
fainter-duplicate-stroke trick used throughout this component). The logo
now has two stacked radial glows (`logoGlowInner` `#55C7FF`,
`logoGlowOuter` `#008CFF`) instead of one. Particles cycle through three
specified colors (`#53C8FF`, `#E7F7FF`, `#00E5FF`) instead of being flat
white.

Also fixed: Apple and Google sign-in buttons had visibly different text
size/weight because Apple's was still the native
`AppleAuthenticationButton` (fixed system typography, not stylable) while
Google's was a custom `Pressable` with explicit font styles. Replaced the
native Apple button with a custom one — `src/components/AppleLogo.tsx`
(the standard bitten-apple glyph as SVG path data, same technique as
`GoogleGLogo.tsx`) in a `Pressable` sharing one `authBtn`/`authBtnText`
style object with the Google button, so both are now byte-for-byte the
same height/radius/gap/font — only per-button background/text/icon color
overrides differ. `handleAppleSubmit` (the actual `signInWithApple()`
call, session handling, error handling) is completely unchanged — only
the tappable UI element changed, not the auth flow, per the user's
explicit "giữ nguyên toàn bộ auth logic" instruction. Trade-off worth
knowing: the native button auto-complies with Apple's Human Interface
Guidelines for "Sign in with Apple"; a custom button only complies if the
logo/text/sizing stay within Apple's published guidelines, which this
does (correct glyph, "Đăng nhập bằng Apple" wording, adequate contrast/
sizing) but isn't automatically enforced by the platform the way the
native component was.

**Fifth pass — real button-width bug, not a color issue**: the three
sign-in buttons rendered at visibly different widths. Root cause:
`PressScale`'s outer `Animated.View` had no explicit `width` — inside
`bottomBlock`'s `alignItems: 'center'`, an unsized flex child shrink-wraps
to its content, so the inner `Pressable`'s own `width: '100%'` (passed in
via the caller's `style`) was resolving against that already-content-sized
ambiguous parent instead of the real screen width, a classic RN flexbox
footgun. Fixed by giving the wrapper `style={[{ width: '100%' }, animatedStyle]}`
directly, so it stretches to `bottomBlock`'s full width unambiguously
before the inner Pressable's percentage resolves against it. Also added
`paddingHorizontal` to both `authBtn` and `theraBtn` (previously relying
entirely on `justifyContent: 'center'` with no button-level padding), and
tightened `theraBtn`'s long label — 14px (was 15), gap 10 (was 12) — since
"Đăng nhập bằng tài khoản TheraHOME" is right at the edge of fitting even
on the narrowest common iPhone width (375px, ~6px margin each side;
comfortable on everything wider). Re-verified every hex constant in
`LoginOrbitHud.tsx`/`login.tsx` character-by-character against the spec
doc — all were already exact matches, so the "colors don't match" part of
this same feedback was almost certainly the reference screenshot's own
rendering drift (it also showed UI chrome — a gear icon, an extra circular
button — that doesn't exist anywhere in this codebase), not a real
discrepancy in the implementation.

**Sixth pass — HUD density/thinness closer to a tighter reference crop,
plus a two-tone wordmark**: a follow-up reference image (cropped tight to
just the HUD, no login buttons) showed a visibly denser field of small
light dots and thinner ring strokes than what was built. Concretely:
- Added `STARFIELD` — 18 fixed small dots scattered across three radii
  bands (72/103/166, roughly matching the tick/segmented/outer-track
  rings), rendered by a new `Starfield` component riding its own very
  slow (90s) independent rotation, on top of the existing per-orbit
  particles which were too sparse (2-3 dots total) to read as the dotted
  field the reference shows.
- `ENERGY_ARCS` went from three ~60-80° segments to two larger ~110-130°
  ones — closer to the reference's two dominant bright sweeps rather than
  several thinner ones — and every ring stroke got thinner (segmented
  ring 2.5→1.5px, energy arc 8→6px core with a proportionally trimmed
  glow duplicate) per the explicit "nét thanh mảnh" (slender strokes)
  feedback.
- Added a rounded-square glow panel (`Rect`, `rx=26`, translucent
  `BG_DEEP` fill + thin `LOGO_INNER_GLOW` border) directly behind the
  logo — the reference shows the mark sitting in a soft glowing badge,
  not floating bare over the rings.
- `login.tsx`'s "TheraHOME" title is now two-tone — "Thera" stays white,
  "HOME" is `#00A8FF` (Bright Blue) via a nested `<Text>` — overriding the
  earlier written color spec's "TheraHOME: #FFFFFF" (full white), which
  this same follow-up explicitly corrected ("cho sang màu xanh... có thể
  chỉ xanh phần HOME"). The written spec was followed literally until this
  point; take future "the whole title is white" instructions from this
  entry, not the one above it.

## Roadmap-ready timeline animation (2026-08-22)

`src/components/RoadmapReadyTimeline.tsx` — the 3-milestone (day1/day7/
day14) chart on the "ready roadmap" screen (`consent.tsx`, right after the
0→100% analyzing screen) — was a static SVG curve reveal-clipped via a
plain RN `Animated.Value` width trick, no per-node entrance, no
interaction. Rebuilt as a real "personalized roadmap" animation per an
explicit brief; only this component changed, `consent.tsx`'s usage
(`topLabels`/`bottomLabels` props) is untouched.

**Line draw**: real `strokeDashoffset` animation (`strokeDasharray` set to
the path's actual length, offset animated from full-length to 0) over
1400ms — not the old clip-width illusion. Gradient `#FFB13B → #18A7E0 →
#078BFF`.

**Arc-length-timed node/label stagger**: the curve is still 2 Catmull-Rom
cubic-bezier segments (same shape as before), but `buildGeometry()` now
also samples each segment (24 steps) into a piecewise-linear
length→(x,y) lookup table while it builds the `d` string, so a node's
activation delay is `(cumulativeLengthAtNode / totalLength) * 1400ms` —
the actual fraction of the path, not a guessed 1/3, 2/3 split. Verified
this table (monotonically increasing, no NaN, sensible delays — day7
≈755ms, day14 ≈1320ms across several widths) with a Node port of the
exact math before trusting it, since there's no simulator here. Each
`RoadmapNode` (its own component, own shared values) does: scale 0.7→1.15→1
(~300ms), a ripple ring that expands+fades once, and a resting glow halo
— all via `withDelay(nodeDelay, ...)`. Every label (both the top and
bottom rows, 6 `RoadmapLabel` instances) fades + slides up on the same
delay as its corresponding node. Nodes never pulse continuously — the
brief was explicit about this ("KHÔNG pulse liên tục các node").

**Traveling particle**: `RoadmapParticle` reads the same length lookup
table via `interpolate()` inside a `'worklet'` helper, so it sits exactly
on the curve at any progress 0–1 — a white core, a `#00A8FF` glow (two
stacked lower-opacity circles simulating blur, no real blur filter), and
3 shrinking/fading trail dots behind it. Chases the line-draw during the
initial 1400ms run, then (chained via `withSequence` on the *same* shared
value — not a second, separately-timed `.value=` assignment, which would
have raced/canceled the first sequence) enters an infinite ambient loop:
every ~4.5s it resets and re-traces the path once, lighter/faster than
the initial run, purely as a "the system is still working" cue.

**Area gradient**: `transparent → rgba(0,168,255,0.06) → rgba(7,139,255,0.10)`,
revealed via an animated `ClipPath`/`Rect` whose width grows in lockstep
with `lineProgress` — same shared value the line stroke uses, so both
reveal in perfect sync without needing a second timing config.

**Tap interaction**: each node is wrapped in a `Pressable` (36×36 hit
target, larger than the visible 12px dot); tapping does a 1→1.08→1 scale
bump, a light haptic (`hapticHoverTick`), and a brief glow-opacity bump —
no tooltip, since the component only receives label strings (no richer
per-phase data exists to show), and the brief's tooltip request was
explicitly conditional on data support ("nếu dữ liệu hiện tại hỗ trợ").

**Background particles**: 5 fixed low-opacity dots, fading in with the
line — deliberately sparse, not a dense field like the login HUD's
starfield (this screen's brief explicitly warned against "gaming UI").

## Onboarding redesign (2026-08-19, revised twice same day)

Full rewrite of the pre-auth question flow, the "before start" screen, and
the first-run popups/screens shown around login. Three passes happened the
same day; this section describes the **current** end state directly rather
than layering a diff on a diff on a diff. Notable things a later pass threw
away from an earlier one (don't reintroduce without being asked): a
"Chúng tôi có bạn trong tầm tay!" interstitial screen between questions,
a `BodyZonePicker` tappable-silhouette answer for question 2 (reverted back
to a normal `OptionCard` list — deleted), and the 3 body-area cards on the
consent screen (removed for length, along with the `zoneNeckTitle`/
`zoneBackTitle`/`zoneFullTitle` i18n keys' only caller).

**`app/(onboarding)/welcome.tsx`** — two buttons: "Bắt đầu cho người mới" →
`/questions` (unchanged flow), "Đã có tài khoản" → `/login` directly,
skipping questions/consent for returning users. `login.tsx`/
`thera-login.tsx`/`activate.tsx` themselves are untouched.

**`app/(onboarding)/questions.tsx` + `src/lib/mockData.ts`** — 8 questions,
grouped into 3 parts with no screen break between them: Goals (`goal_main`,
`priority_zone`, `home_reason` — `home_reason` is multi-select), Status
(`tension_level`, `tension_timing` — `tension_timing` is multi-select),
Intro (`age_group`, `daily_activity`, `daily_time`). `Question` has a
required `part` field and optional `multi`. The progress bar is a
horizontal sliding fill + "`x`/8" label (replaced the old segmented
`ProgressDots`, deleted since nothing else used it) animated with RN's
built-in `Animated` (predates the `react-native-reanimated` dependency added
for the app-wide motion pass — see "Motion system" below; left as-is rather
than migrated, per that pass's "don't redo existing animation" rule) on
every `qIndex` change, plus a fade+translateY entrance on the question body.
There's no per-question header icon (tried once, removed) — instead each
**answer option** gets a small leading icon that fades/scales in on mount,
staggered by option index: `OptionCard` (`src/components/ui/OptionCard.tsx`)
gained optional `icon`/`index` props for this (backward compatible — its
only other caller, `country.tsx`, doesn't pass them). The icon-per-option
mapping (`OPTION_ICONS` in `questions.tsx`) is index-matched to each
question's `options` array, same order across vi/en/ms, so it's
language-independent — same convention used elsewhere in this file for
day-tile icons.

**The "country" question was removed from this flow entirely** — see the
`country.tsx` screen below. `countryQuestion` in `mockData.ts` keeps the
exact same content/options as a language-keyed export.

**`app/(onboarding)/consent.tsx`** ("ready roadmap" screen) — same
route/behavior (`onboarding_completed` gate, session check either pushes to
`/login` or flips the flag for an already-authenticated caller). UI: a
0→100% counter (a plain custom text style, NOT `theme.type.display` — that
token's `lineHeight:34` clipped a `fontSize:44` override, a real rendering
bug fixed by using an explicit `{fontSize:56, lineHeight:66}` style) before
revealing the "ready" content — heading, `RoadmapReadyTimeline.tsx` (3-point
SVG curve, same Catmull-Rom `smoothPath()`/`Svg`/`Path`/`Circle` convention
as `PainChart.tsx`, illustrative only, no body-area cards below it anymore),
and a "14-day roadmap" preview card (day tiles are icon-only — the
descriptive caption under each icon was removed per feedback, though the
`dayNSub`/`day14Sub` i18n keys are still defined, just unused). The curve's
middle point (day 7) sits noticeably higher than the final point (day 14)
on purpose — visibly still improving, not flattened yet — after feedback
that an earlier version made day 7 look almost identical to day 14. It
reveals left-to-right on mount: an `Animated.View` whose `width` tweens
from `0` to the container's measured width, `overflow:'hidden'`, wrapping
a fixed-full-width `Svg` — a clip-wipe, not a literal stroke-dash draw
(react-native-svg doesn't expose path length here, and reanimated isn't a
dependency). The roadmap card's "Xem tất cả" pill navigates to `/login`
(no real per-user roadmap to show pre-auth). Consent copy
(`healthDataConsent`/`medicalDisclaimer`) is kept verbatim above the CTA.

**`app/(onboarding)/country.tsx`** (new screen, not a popup) — shown once,
right after activation, for every account type, gated by a **new
server-side column** `profiles.country_confirmed` (migration
`country_confirmed_gate`, default `false` on new rows, existing rows
backfilled `true` so this never affects pre-existing accounts) rather than
a device-local zustand flag. `RootNavigator` (`app/_layout.tsx`) computes
`countryPending = hasAccess && !onboardingPending &&
profile?.countryConfirmed === false`, folds it into `inApp`, and
`router.replace('/country')`s to it — same reactive-gate pattern as the
existing `onboardingPending` redirect right above it. Two steps: pick one
of the 3 options, then a dedicated confirmation step (the user explicitly
asked for a second confirmation here since region/language is hard to
correct later) before the actual write. Confirming calls
`updateProfile.mutate({ language, country_confirmed: true })` — this is
also **the fix for a real bug**: the original (pre-this-feature) flow ran
the country question *before* login, so `setMarket`/`setLanguage` only
ever touched local zustand state, and `RootNavigator`'s profile-driven
language effect would silently overwrite it back to the DB default (`'vi'`)
right after login. Running this once `userId` exists closes that gap.
`useProfile.ts`'s `ProfileRow` gained `countryConfirmed`.

**`app/(tabs)/_layout.tsx` post-login popups** — down to just one now:
`ReminderPopup` (country moved to its own pre-tabs screen above). Two
independent toggles (morning/evening, both default on — 07:00/20:30) that
are now genuinely editable, not fixed: tapping the time pill opens a small
time-select sheet (same `TIME_OPTIONS`-list-in-a-`Modal` pattern as
`notifications-settings.tsx`'s `TimeRow`) before confirming. Confirming
requests OS notification permission once (`registerForPushNotifications`),
schedules whichever reminders are toggled on
(`scheduleDailyReminder`/`scheduleEveningReminder`), and persists
everything to the profile — always closes forward regardless of whether
permission was granted, so it can't block onboarding. Gated by
`useAppStore`'s `hasSeenReminderPrompt` (the old
`hasSeenCountryPrompt`/`CountryPopup` pairing was removed entirely, not
just renamed, since that gating moved server-side).

`notifications-settings.tsx` still has its own second `ToggleRow`+`TimeRow`
pair (evening) mirroring the morning one, independent of `ReminderPopup` —
that's the permanent settings surface; `ReminderPopup` is just the one-time
first-run prompt with the same underlying columns.

## Analyzing-screen simplification, reliable local-reminder inbox sync, device-locale default (2026-08-24)

Three independent fixes from the same request.

**`AnalyzingHud.tsx` (the 0→100% onboarding "analyzing" screen) simplified**
per explicit request: dropped the centered logo `Image` and the caption
`Text` (was `loadingPreparing`, "Đang phân tích...") entirely — only the
percentage number remains, centered in the HUD via the same `content`
View (now just `alignItems`/`justifyContent: 'center'` with one child
instead of a 3-item `gap` column), bumped up from 44px to 56px since it's
now the sole focal element. `consent.tsx`'s call site dropped the now-gone
`caption` prop. The `BRAND_MARK` asset import and its `logo`/`caption`
styles were removed as dead code, not just unwired.

**Local daily/evening reminders now reliably reach the notification
center, not just when the app happens to be alive at the exact moment they
fire.** The 2026-08-23 fix (`record_local_reminder_notification` RPC +
`registerLocalReminderInboxSync`'s `addNotificationReceivedListener`) was
real but insufficient in practice: that listener only observes a
notification if the app is foreground/backgrounded-but-not-killed at the
instant the OS fires it — a 7am/8:30pm reminder almost never lands while
someone is actually holding the app open, so in the common case it never
gets recorded at all (confirmed via `execute_sql`: zero `notifications`
rows had been written by that RPC since it shipped, despite the reminder
templates having been in active use). Added a second, complementary path
that doesn't depend on the app being alive at fire time:
`backfillTodaysReminders()` (new, `pushNotifications.ts`) resolves the
same title/body `scheduleDailyReminder`/`scheduleEveningReminder` would
show, and for each enabled reminder whose scheduled time-of-day has
already passed today, calls the RPC directly — deduped via an
AsyncStorage key per `kind`+date so it's a cheap no-op on repeat calls
(before today's time, or after already recording it once). `app/_layout.tsx`
now calls this in two places: the existing profile-driven effect (mount +
whenever reminder settings/day/language change — unchanged trigger, now
doing one more thing), and a new call inside the existing `AppState`
'active' handler (already used for the `touch_last_login` heartbeat) via a
new `reminderSettingsRef` kept current by that same profile-driven effect
— this is the part that actually fixes the reported gap, since it means
every time the user opens/foregrounds the app, whatever reminder(s)
already fired earlier that day get backfilled into the inbox if they
weren't already. `registerLocalReminderInboxSync`'s own foreground-only
listener is unchanged and still complements this (whichever path runs
first for a given day's reminder wins — same dedupe key shape prevents a
double insert if both somehow fire).

**Pre-auth screens (welcome, login, TheraHOME-account login) now respect
the device's language, not just questions/consent (which already did).**
Two separate bugs, both real:
1. `useAppStore`'s `language` defaulted to a hardcoded `'vi'` unconditionally
   — a brand-new install always started Vietnamese regardless of the
   device's actual locale, only ever changing once a user reached
   `country.tsx` post-activation (see "Onboarding redesign" above) or
   manually changed it in Account Settings. Fixed by making the store's
   *initial* value `detectDeviceLanguage()` (new, `useAppStore.ts`) instead
   of a literal `'vi'` — reads `Intl.DateTimeFormat().resolvedOptions().locale`
   (available in Hermes with no extra native module — deliberately not
   `expo-localization`, which isn't a dependency of this project and would
   need a rebuild that can't be verified without a device/simulator here),
   maps `en`/`ms` primary subtags to those languages, anything else to
   `'vi'`. This is only ever the *initial* value: zustand's `persist`
   middleware still rehydrates over it once AsyncStorage resolves, so a
   returning user (or anyone who's ever manually picked a language) keeps
   that choice regardless of what the device reports — this only affects a
   genuinely fresh install with no persisted state yet.
2. Even with the correct default language selected, `welcome.tsx`,
   `login.tsx`, and `thera-login.tsx` (unlike `questions.tsx`/`country.tsx`,
   which already used `useI18n()`) had every visible string hardcoded in
   Vietnamese from their earlier visual redesigns (see the dated redesign
   sections above) — the language selector had nothing to actually switch
   on these 3 screens. Wired all 3 through `useI18n()`/`t()`, adding the
   missing keys (all 3 locales) to `src/lib/i18n.ts`: `personalRoadmapSubtitle`,
   `welcomeDesc`, `startForNewUser`, `haveAccount`, `byContinuingAgree`,
   `and`, `loginLegalPrefix`, `signInWithApple`, `signInWithGoogle`,
   `signInWithTheraAccount`, `or`, `googleSignInError`, `appleSignInError`,
   `signIn`, `username`, `password`, `invalidCredentials`,
   `connectionError`, `theraAccountFootnote` — reused existing keys
   (`terms`/`privacy`/`security`/`continue`) where one already fit exactly
   rather than adding near-duplicates. The "TheraHOME"/"Thera"+"HOME"
   brand wordmark itself is untranslated on purpose (a proper noun).
   **Not touched**: `activate.tsx` (device activation, also still
   hardcoded Vietnamese-only) — not explicitly named in this request; flag
   if it should get the same treatment.

`npx tsc --noEmit`/`npx expo lint` clean (0 errors, same 12-warning
baseline). `npx expo export --platform ios` bundles cleanly.

## Language-choice tracking, Home's pinned-post card, ArticleCard sizing (2026-08-24)

Follow-up to the previous entry's device-locale fix, after the user tested
it with an existing account and still saw Vietnamese.

**Root cause: `profiles.language` was overwriting the client's device
default post-login, and no column distinguished a real choice from an
untouched default.** `RootNavigator` (`app/_layout.tsx`) has always
unconditionally synced `profile.language` down into the local `language`
store on every login — correct once a user has actually chosen a language
(`country.tsx`'s confirm step, or the Account Settings picker), but every
profile row defaults to `'vi'` at creation regardless of device locale, and
there was no way to tell "explicitly set to vi" apart from "just sitting at
the untouched default." So the previous entry's device-locale detection
(correctly showing English on the pre-auth welcome/login screens) got
silently clobbered back to `'vi'` the moment `profile` loaded post-login —
for literally every account that predates this feature, since none of them
have ever explicitly picked a language. Fixed with a new
`profiles.language_explicit boolean not null default false` column
(migration `profiles_language_explicit_flag`) — deliberately **not**
backfilled to `true` for existing rows, so every pre-existing account is
correctly treated as "never chosen," freeing their device locale to take
over. `country.tsx`'s confirm and Account Settings' language picker both
now write `language_explicit: true` alongside `language`; `RootNavigator`'s
sync effect now only fires when `profile.languageExplicit` is true.
`useProfile.ts`'s `ProfileRow` gained `languageExplicit`.

**`useAppStore.ts` also gained a `languageAutoDetected` flag** (persisted,
default `true`) so the device-locale re-check isn't limited to a brand-new
install — `setLanguage(language, { auto })` now takes an options bag
(`auto` defaults `false`, i.e. every existing explicit-choice call site is
unaffected without changes), and a new `onRehydrateStorage` hook re-runs
`detectDeviceLanguage()` (now exported) against the *persisted* state every
time the store rehydrates, but only while `languageAutoDetected` is still
true — once anything sets an explicit choice, it stops following the
device. This is what makes "change the device's language, reopen the app"
keep working across repeated testing/relaunches, not just on first
install, while still never overriding a real choice.

**Home's "Gợi ý cho bạn" now shows exactly one card — whichever post is
actually pinned in Community** (`app/(tabs)/home.tsx`), replacing the
previous "newest post + separately the pinned post" two-card layout, which
could show a different post than what Community itself displayed as
pinned — confusing since both are meant to represent the same curated
slot. Falls back to the newest official post only when nothing is pinned
yet, so the section isn't empty before staff have curated anything.

**`ArticleCard.tsx`'s brand row enlarged** — logo 16→22px, "TheraHOME" text
`captionSm`(11px)→`caption`(13px) bold, verified badge 14→16px — was
reading as too small relative to the rest of the card. Also swapped the
card's hardcoded "Xem thêm →" for the existing `readMore` i18n key (was the
one hardcoded string left in this otherwise-localized component).

`npx tsc --noEmit`/`npx expo lint` clean (0 errors, same 12-warning
baseline). `npx expo export --platform ios` bundles cleanly.
`mcp__claude_ai_Supabase__get_advisors` (security) shows only pre-existing
baseline warnings, nothing new from the migration.

## Market content (VN/UK/ML) vs. UI language, separated for real (2026-08-24)

Large cross-repo pass (plan file: `market content (VN/UK/ML) vs. UI
language — separated for real`), following the user's explicit framing:
*Country/market* answers "which content fits my market?"; *Language*
answers "what language do I read that content in?" — two different axes
this app previously conflated. Confirmed via direct queries this was a
real, currently-broken gap: `store_items`/`store_categories` already had
per-market rows but only VN was populated (8 items, one stray US test row,
zero MALAY) — the WEB admin's old global market `<select>` (localStorage-
persisted in `AppShell.tsx`) made it easy to forget 2 of 3 markets, which
is exactly what happened in practice. `program_days` (roadmap video/
support links) and `community_posts` had no market concept at all —
one global value regardless of market. `system_notification_templates`/
`upsell_campaigns` had no language column — an admin edit silently
overrode the localized client-side i18n fallback with one Vietnamese
string for every user regardless of language.

**Data model, per content type** (each a deliberate, different choice —
see the plan file for the full reasoning):
- **`program_days`**: parallel columns (`video_url_vn/us/malay`,
  `support_tools_url_vn/us/malay`) rather than tripling rows — avoids the
  `user_program_days` auto-provisioning trigger firing for 224 new rows
  per market, and keeps `user_program_days`'s FK/progress semantics
  untouched (still 112 canonical days). Migrated in 2 steps: add+backfill,
  then drop the old flat `video_url`/`support_tools_url` once every reader
  (mobile `usePrograms.ts`, WEB `RoutineView.tsx`/`db.ts`) moved to the new
  columns — both migrations applied, old columns are gone.
- **`store_items`/`store_categories`**: already the right per-market-row
  shape; added `group_key` (existing 9 rows each get their own singleton
  group, zero data loss) so the admin UI can create/edit up to 3 market
  rows as one logical "product"/"category" instead of 3 unrelated rows
  behind a market switcher.
- **`community_posts`** (official posts only): `target_markets text[]`
  (null = visible everywhere, the correct default for every existing post
  and every regular user post) + `title_us/text_us`, `title_malay/text_malay`
  (base `title`/`text` stay VN/default, zero migration for existing rows).
  Per explicit clarification, this is **not** "fill all 3 always" like
  roadmap/products — admin picks which market(s) a post targets, and only
  those need their own content; one shared row (not 3 separate ones) keeps
  likes/comments unified even for a multi-market post.
- **`system_notification_templates`**: `language` column, uniqueness
  became `(template_key, language)` (was `template_key` alone). EN/MS rows
  seeded from content that already existed and was already correct:
  `daily_workout`/`evening_reminder` from `i18n.ts`'s own translations,
  the 7 `inactive_*` tiers from `dispatch-system-notifications`'s
  already-deployed `copy(language, days)` fallback (generic per-language
  text, not per-tier bespoke translation the way the VI rows are — worth
  refining per-tier later via the new admin language tabs).
- **`upsell_campaigns`**: `title_en/body_en`, `title_ms/body_ms` (optional,
  same reasoning as posts — a campaign can target whichever language
  cohorts are ready).
- **Explicitly excluded**: `ai_prompts`/`ai_suggested_replies` — AI
  behavior config, not per-market display content.

**Mobile read paths**: `usePrograms.ts`'s `useProgramDays`/
`useCatalogProgramDays` resolve `video_url_<market> ?? video_url_vn` via a
shared `resolveMarketDayContent()` helper, using `marketForLanguage()`
(already existed in `useStore.ts`, now also imported here — no new
mapping invented). `useCommunity.ts`'s `useCommunityPosts` adds a
`target_markets.is.null,target_markets.cs.{market}` `.or()` filter and
resolves `title_<market>`/`text_<market>` with VN fallback inside `mapPost`
(now takes a `market` param). `pushNotifications.ts`'s
`resolveSystemTemplate()` now queries `.in('language', [language, 'vi'])`
and picks the matching row, falling back to 'vi' then the hardcoded
fallback — mirrors `translate()`'s own fallback shape.

**Edge functions redeployed**: `dispatch-system-notifications` (inactivity
tiers) now keys its template lookup on `template_key:language` instead of
`template_key` alone. `dispatch-upsell-campaigns` now resolves each
recipient's `profiles.language` and sends their matching title/en/ms
variant, falling back to the base VN/default text — same per-profile-
language personalization pattern the system-notifications worker already
used, extended rather than reinvented. **Not changed**: `dispatch-push`'s
`broadcast` mode (used by `create_official_community_post`'s optional
push) still sends one flat title/body to every recipient regardless of
the post's own market targeting — a real, acknowledged simplification
(the push blurb doesn't currently respect the article's per-market
content), flagged here rather than silently scoped in.

**WEB admin UI**: removed the global market `<select>` from
`AppShell.tsx` entirely (its only consumer, `ProductsView`, no longer
needs it). New shared `PillTabs` component (`src/components/ui/
primitives.tsx`) — the same pill-button convention already used ad hoc
throughout Admin — powers every new market/language tab switcher instead
of rebuilding it per view. `ProductsView.tsx` rewritten around
`group_key`-grouped fetch/save (`fetchStoreCategoryGroups`/
`saveStoreCategoryGroup`/`saveStoreItemGroup` in `db.ts`) — one edit modal
per product/category with VN/UK/ML tabs, all 3 required before save.
`RoutineView.tsx`'s day-edit modal gained the same 3-market tabs (all 3
required — a day can have no video at all, e.g. a rest day, but can't
have it for only some markets). `CommunityView.tsx`'s compose modal
gained a VN/UK/ML checkbox row (VN always included, UK/ML opt-in with
their own required fields once checked). `NotificationsAdminView.tsx`/
`UpsaleNotificationsView.tsx` gained VN/EN/MS tabs (optional for both).

**Community tab i18n audit** (separate, smaller, mechanical pass, same
pattern as the earlier welcome/login/thera-login conversion this
session): 8 files had hardcoded Vietnamese UI text despite most of
Community already being localized — `[postId].tsx` (delete/edit
confirmations, comment menu, reply toggles), `create.tsx` (one link),
`ExpandableText.tsx`, `PostActionBar.tsx`, `ReactionButton.tsx`,
`ReactionPicker.tsx`, `ReactionSummary.tsx`, `ProgressShareCard.tsx` — all
wired through `useI18n()`/`t()` with ~25 new keys added across vi/en/ms.
**Known remaining gap, deliberately not touched this pass**: `POST_REACTIONS`
(`useCommunity.ts`) — the reaction emoji/label pairs ("Thích", "Yêu
thích", ...) — are a hardcoded Vietnamese array, not part of the
`i18n.ts` translate() system; every reaction label shown anywhere
(action bar, picker tray, accessibility text) ultimately traces back to
this array regardless of the viewer's language. Converting it needs its
own small design decision (move into `i18n.ts`'s per-language
dictionaries, or make it a function of `language`) — flagged rather than
folded into this already-large pass.

`npx tsc --noEmit`/`npx expo lint` (mobile, 0 errors, same 12-warning
baseline) and `npx tsc --noEmit`/`npm run lint`/`npm run build` (WEB, all
clean) verified repeatedly through the pass. `npx expo export --platform
ios` bundles cleanly. `mcp__claude_ai_Supabase__get_advisors` (security)
shows only pre-existing baseline warnings, nothing new from any of the 8
migrations.

## Market/language pass — closing the two flagged gaps (2026-08-24)

Follow-up to the previous entry, closing both gaps explicitly flagged
there as not built.

**`POST_REACTIONS` reaction labels are now language-aware.** Previously a
flat hardcoded-Vietnamese array (`{ key, emoji, label }`) — every reaction
label anywhere (action bar's "Thích"/current-reaction text, the picker
tray's per-icon accessibility label, the long-press accessibility hint)
traced back to this one array regardless of the viewer's language. Split
`emoji`/`key` (language-independent, unchanged) from `label`: added
`reactionLike`/`reactionHeart`/`reactionSupport`/`reactionHaha`/
`reactionCelebrate` to `i18n.ts` (all 3 languages) and a new
`reactionLabel(key, language)` helper in `useCommunity.ts`. Updated the 3
actual consumers of `.label` — `PostActionBar.tsx`, `ReactionButton.tsx`,
`ReactionPicker.tsx` — to call it with `useI18n()`'s `language`; the other
2 importers (`reactionPickerGeometry.ts`, `app/notifications.tsx`) only
ever used `.key`/`.emoji`, both language-independent, so they needed no
changes.

**`dispatch-push`'s `broadcast` mode now respects a post's market
targeting**, closing the gap where a UK-only or ML-only official post's
"Gửi thông báo" push still went to every user regardless of who could
even see the post it linked to. The edge function's broadcast branch
gained optional `targetMarkets`/`titleUs`/`bodyUs`/`titleMalay`/
`bodyMalay` — when `targetMarkets` is present, recipients are filtered to
`profiles.language`-derived market membership before sending (same
per-profile lookup pattern `dispatch-system-notifications`/
`dispatch-upsell-campaigns` already use); when a market's title/body
variant is supplied, that recipient gets it instead of the base text.
Every other broadcast caller (community reaction/comment notifications
via `mode: 'social'`, chat) is untouched — they never pass these new
fields, so behavior there is byte-for-byte the same as before. WEB's
`createOfficialPost` (`db.ts`) now threads the post's own
`targetMarkets`/`titleUs`/`titleMalay` (and new optional
`notifyTitleUs`/`notifyBodyUs`/`notifyTitleMalay`/`notifyBodyMalay` push-
blurb overrides, same "defaults to the post's own content, editable"
relationship the VN fields already had) through to this call.
`CommunityView.tsx`'s compose modal's notification section gained the
same VN/UK/ML `PillTabs` switcher as the post-content section above it
(shown only when a market checkbox is actually checked) — UK/ML push text
is optional, falling back to that market's own post title/text when left
blank.

`npx tsc --noEmit`/`npx expo lint` (0 errors, same 12-warning baseline)
and WEB's `npx tsc --noEmit`/`npm run lint`/`npm run build` all clean.
`npx expo export --platform ios` bundles cleanly.

## Website domain is configurable, not hardcoded (2026-08-24)

`therahomeai.com` was hardcoded in 5 places (`mockData.ts`'s `landingPage`/
`privacyPolicy`, `help.tsx`'s support-email mailto link ×2, `legalContent.ts`'s
community-guidelines text, and `i18n.ts`'s `viewAllWebsite` copy in all 3
languages) — changing the domain later would have meant hunting through all
of them individually. Centralized into one source of truth: `mockData.ts`
now derives `websiteDomain`/`landingPage`/`privacyPolicy`/`supportEmail`
from `EXPO_PUBLIC_WEBSITE_DOMAIN` (new env var, defaults to
`'therahomeai.com'` if unset — same pattern as the existing Supabase env
vars, added to `.env`/`.env.example`). Every other call site now imports
from there instead of hardcoding the string; `i18n.ts`'s `viewAllWebsite`
became a `{domain}`-templated key (was baked directly into the translated
sentence) with the value passed in from `store.tsx`. Changing the domain
going forward is a one-line env var edit, no code change. `introVideo`
(a fixed YouTube link) and the support hotline phone number were left
as-is — not TheraHOME's own domain. WEB has no hardcoded product domain
anywhere in its real source (only `.design-reference`'s frozen copy, which
is never imported — see that section above).

## Quiz + phase unlock via Apple IAP (2026-08-26)

New end-of-phase flow: once every day in a phase is `done`, the roadmap
shows that phase's quiz (if admin configured one) or — once the quiz is
done, or immediately if there was none — a promo screen with up to two
cards: an optional physical-product cross-sell (plain external links, no
IAP — Apple exempts physical goods) and, unless already purchased, an
"unlock next phase" card that goes through real Apple In-App Purchase
(App Store Review Guideline 3.1.1 requires IAP for unlocking digital
content/features inside the app). Quiz completion itself never unlocks
anything — it's a separate knowledge checkpoint; only a verified purchase
does. iOS only this pass — see "Manual setup" below for the explicit
Android/Google Play Billing follow-up note.

**New tables** (migration `phase_quiz_and_unlock_purchase`): `quiz_questions`
(per phase, `content jsonb` keyed by language — `{vi:{question,options,
correctIndex}, en:{...}, ms:{...}}` — chosen over columns-per-language
since option count varies 2–6), `user_quiz_attempts` (latest attempt per
user+phase, `unique(user_id, phase_id)`), `phase_promos` (admin-editable
content for both cards, 1 row per phase, nullable — phases without a promo
just don't show one), `phase_purchases` (verified purchases only, written
exclusively by `verify-apple-purchase`'s service-role client — no
`authenticated` INSERT/UPDATE policy exists, so a client can never fake
having purchased). RLS follows the existing `program_days`-style pattern
(public SELECT, admin-only write) except `phase_purchases`/
`user_quiz_attempts`, which are own-row-only (+ admin/cskh read-all).

**New edge function `verify-apple-purchase`**: takes `{phaseId,
transactionId}`, builds an ES256 JWT for Apple's App Store Server API
(`jose`), calls `GET /inApps/v1/transactions/{id}` (production, falling
back to the sandbox host), decodes the returned `signedTransactionInfo`
JWS payload directly rather than re-verifying its x5c certificate chain —
deliberate simplification, safe specifically because the payload only
ever reaches this code after an independent, self-authenticated HTTPS call
to Apple's own API (the trust boundary is that round trip, not the JWS
signature itself); full chain verification could be added later as
hardening. Cross-checks `bundleId`/`productId`/`transactionId` against
what's expected, then INSERTs (never upserts) into `phase_purchases` —
insert-not-upsert is load-bearing: upserting on a transaction-id conflict
would let a second caller who obtained the same transaction id (e.g. a
leaked log line) silently steal the purchase by overwriting `user_id`.

**Mobile**: `react-native-iap` (+ its `react-native-nitro-modules` peer) —
**native module, needs an EAS rebuild**, see Manual setup. `useQuiz.ts`
(`usePhaseQuiz`, `useQuizAttempt`, `useSubmitQuizAttempt`),
`usePhasePromo.ts` (`usePhasePromo`, `usePhaseLockRequirements`),
`usePhasePurchase.ts` (wraps `react-native-iap`'s `useIAP()` — fetches the
phase's product so the button can show the real StoreKit `displayPrice`,
drives `requestPurchase`, verifies via the edge function before
`finishTransaction`). New screen `app/quiz/[phaseId].tsx` (scrollable MCQ,
submit, score). New `PhaseFooter`/`PhaseUnlockPromo` components
(`src/components/roadmap/`) — `roadmap.tsx` inserts `PhaseFooter` right
after a phase's last day once `phaseAllDone`, and separately force-locks
(`status: 'locked'`, no-op `onPress`) every day belonging to a phase that
`phase_promos.apple_product_id` is set for but isn't yet purchased — this
layers on top of, not instead of, the existing day-by-day sequential
unlock, and is what stops a payment-gated phase's days from being reached
by direct navigation once their normal sequential status would otherwise
read `current`. `DayRow` gained `phaseId` (previously only had the
already-localized `phase` name string, not enough to key a purchase/quiz
lookup by).

**Found and fixed two pre-existing issues while wiring this up, unrelated
to the feature itself but blocking a clean `tsc`**: (1) `tsconfig.json`'s
own `exclude` array silently replaced (TS `extends` doesn't merge
`exclude`) `expo/tsconfig.base`'s `node_modules` exclusion, so
`react-native-iap`'s raw source (resolved via its package `exports`
map's `"react-native"` condition, which this project's own
`customConditions: ["react-native"]` follows for type-checking too, not
just bundling) was being type-checked directly instead of its compiled
`.d.ts` — fixed by restoring `"node_modules"` in the local `exclude`
array, plus a small `src/types/global.d.ts` ambient shim for the one
remaining `global` reference that surfaced once that file was reachable.
(2) Two unrelated `.catch()`-after-`.then()` chains (`_layout.tsx`'s
`touch_last_login` call, `pushNotifications.ts`'s reminder-inbox sync)
didn't type-check because `supabase.rpc()` returns a `PromiseLike`, not a
full `Promise` — rewritten as `async () => { try {...} catch {...} }()`
IIFEs, which sidesteps the distinction entirely.

`npx tsc --noEmit`/`npx expo lint` (0 errors, same 12-warning baseline)
clean; WEB's `npx tsc --noEmit`/`npm run lint`/`npm run build` clean.
`get_advisors` after the migration shows no new finding classes beyond
the existing baseline. **Not independently testable here**: the actual
purchase flow needs App Store Connect access and a native rebuild neither
of which this environment has — see Manual setup immediately below.

## Returning-user Google/Apple login forced onboarding reset, causing a stuck splash screen (2026-08-26)

Reported as "sau khi đăng nhập bằng gg xong nó hiện splash rồi đứng yên ở đó
luôn" (splash appears after Google login and never goes away). Diagnosed via
Supabase's own request logs rather than a device (none available here):
`GET /rest/v1/profiles` and `GET /rest/v1/user_programs` for the affected
account were firing every ~0.6–0.7s, continuously, for minutes after the
login — hundreds of successful (200) requests in a tight loop, confirmed via
`query_logs` against `edge_logs`. Both queries only ever run together inside
`RootNavigator` (`app/_layout.tsx`), so this was real evidence of
`RootNavigator` itself being repeatedly remounted, not a single hung request
— which also explains the visible symptom: `minimumSplashElapsed`'s timer
(gating the splash screen) restarted on every remount, so with remounts
happening faster than its 1820ms window, the splash could never actually
finish and the app never progressed past it, even though data was loading
fine underneath.

Root cause: `login.tsx`'s `startOAuthOnboarding()` unconditionally set
`profiles.onboarding_completed = false, country_confirmed = false` after
**every** successful Google/Apple sign-in, then `router.replace('/questions')`
— correct for the flow's actual new-signup case (`login.tsx` is also the
final step of welcome→questions→consent for a brand-new user, whose answers
only exist in local zustand state until an account exists to save them
against — see "Onboarding redesign" below), but wrong for a *returning* user
tapping "Đã có tài khoản" and signing back in with an already-onboarded
Google account: this reset their onboarding state and forced them back
through the whole questionnaire on every single login, which is what put
`RootNavigator`'s gate (`onboardingPending` flipping true) and this screen's
own forced `/questions` redirect into the race that manifested as repeated
remounts.

Fixed by distinguishing the two cases via Supabase's own new-vs-returning
signal — `session.user.created_at === session.user.last_sign_in_at` is only
true on an identity's first-ever sign-in. `startOAuthOnboarding(userId,
isNewUser)` now only does the reset-and-send-to-questions dance when
`isNewUser`; otherwise it just `router.replace('/')`, letting `app/index.tsx`
route the already-onboarded user straight into the app the same way a cold
launch with an existing session does. Also hardened `_layout.tsx`
independently of this specific trigger: `minimumSplashElapsed`'s timer now
derives from a module-level `APP_BOOT_TIME` (fixed once when the module first
evaluates) instead of resetting on every `RootNavigator` mount, so the splash
screen can no longer hang indefinitely even under some other future
remount-causing bug — this doesn't prevent remounts, just guarantees they
can't leave the user stuck looking at the splash screen forever.

**Not fully root-caused**: exactly *why* `RootNavigator` was remounting
repeatedly (rather than, say, `app/index.tsx`'s own independent
`useProfile`/`useSession` pair, or an inner Stack redirect bouncing through
`+not-found`) couldn't be pinned down from server-side request logs alone —
that needs Metro's console output or a device to observe directly, neither
available here. The onboarding-reset fix removes the concrete trigger that
was reproduced twice in the logs (two separate Google logins by the same
returning account, both immediately followed by the loop), so it should
resolve the reported symptom; flag it again if a stuck splash still happens
after this without a preceding "returning user via Google/Apple" login.

`npx tsc --noEmit`/`npx expo lint` clean (0 errors, same 12-warning
baseline). `npx expo export --platform ios` bundles cleanly.

## Phase-unlock promo was wired to the wrong phase; seeded real test content (2026-08-26)

Reported as "roadmap tab shows no changes" after the quiz/phase-unlock
feature shipped — root cause was two things, not one: `phase_promos`/
`quiz_questions` were completely empty (nothing to render, verified via
direct query), and separately, `PhaseFooter`/`PhaseUnlockPromo`'s
`phaseId`/`phaseName` props (`roadmap.tsx`) were wired to the phase that
was just *completed* (e.g. Giai đoạn 2) instead of the phase the card is
actually supposed to unlock (Giai đoạn 3) — so even with content configured,
the card would have read "Mở khoá Giai đoạn 2" (the phase already finished)
instead of "Mở khoá Giai đoạn 3", and the lock/purchase check would have
evaluated the wrong phase's `phase_promos` row entirely. `PhaseFooter`
now takes both `phaseId`/`phaseName` (quiz target — the just-completed
phase, unchanged) and `nextPhaseId`/`nextPhaseName` (promo/paywall target —
the phase that follows, `null` if the completed phase was the product's
last one, in which case nothing renders past the quiz).
`roadmap.tsx` already computed `nextDay` for its own `isLastOfPhase` check,
so deriving `nextPhaseId`/`nextPhaseName`/the `unlocked` flag from it was a
small addition, not a new lookup.

Seeded real content for `neck-plus` (migration
`seed_neckplus_phase2_quiz_and_phase3_promo`) so the feature is actually
testable end to end: 3 quiz questions on Giai đoạn 2 (`quiz_questions`,
vi/en/ms), and a `phase_promos` row on Giai đoạn 3 with the TheraNECK PRO
cross-sell card + unlock description, matching the supplied reference
screenshot. `apple_product_id` is a **placeholder**
(`com.therahome.app.phase3unlock`) — App Store Connect setup is still
pending (see Manual setup below); swap it for the real Product ID from WEB
Admin once that exists. Both admin/cskh can now also grant this phase
directly without a real purchase — see TheraHOME-WEB's matching CLAUDE.md
entry (`admin_set_user_phase` now also inserts a `phase_purchases` row when
moving someone into a payment-gated phase).

`npx tsc --noEmit`/`npx expo lint` clean (0 errors, same 12-warning
baseline).

**Same-day follow-up**: replicated the Quiz 2 + Giai đoạn 3 promo seed to
the other 3 products (migration
`seed_remaining_products_phase2_quiz_and_phase3_promo`) — per explicit
request, this gates every product's roadmap the same way (Giai đoạn 1+2
free, Giai đoạn 3 behind IAP), not just `neck-plus`. Cross-sell content per
product: `neck-plus`→TheraNECK PRO, `back-plus`→TheraBACK PRO (same-tier
upsell); `neck-pro`→TheraBACK+, `back-pro`→TheraNECK+ (already the top
tier, so cross-sells the *other* body area instead). All 4
`apple_product_id`s are still placeholders pending real App Store Connect
products. `get_advisors` shows no new finding classes.

## Quiz 1, collapsible phase sections, phase 3 fully hidden until purchased (2026-08-26)

Three follow-up requests on `app/(tabs)/roadmap.tsx`:

- **Quiz after Giai đoạn 1 too** — previously only Giai đoạn 2 had a quiz.
  Seeded 3 more questions per product on each phase-1 id (migration
  `seed_phase1_quiz_all_products`, vi/en/ms, 24 questions total across all
  4 products × 2 phases). No code change needed — `PhaseFooter` already
  reads whichever phase's `quiz_questions` exist generically. Giai đoạn 2
  has no `phase_promos`/`apple_product_id`, so its `PhaseUnlockPromo` half
  stays a no-op after the Phase 1 quiz (renders nothing) — only Giai đoạn 3
  is paywalled, unchanged from the earlier pass.
- **Collapsible phase sections** — each phase header (the uppercase
  "GIAI ĐOẠN N · ..." label) is now a `Pressable` with a `chevron-down`
  icon that rotates -90° when collapsed. Collapsing hides both that
  phase's day nodes *and* its quiz/promo `PhaseFooter` — a tap on the
  chevron is the only way to reveal either. **Revised same day**: the
  first version defaulted every phase open and kept the footer visible
  even while collapsed; per explicit follow-up feedback, only the phase
  containing the user's actual current day now defaults open
  (`currentPhaseId`, derived from whichever day has `status === 'current'`)
  — every other phase, including ones already fully completed, defaults
  collapsed with its footer hidden too, until tapped. Implemented via a
  `collapsedOverrides: Record<phaseId, boolean>` map holding only
  *explicit* taps; the effective state read at render is
  `collapsedOverrides[phaseId] ?? phaseId !== currentPhaseId`, so the
  default follows whichever day is current without needing to
  resync state from the async `days` query on every load.
  **Second same-day fix**: reported as "hoàn thành hết Giai đoạn 2, chưa
  làm quiz thì vẫn phải mặc định mở Giai đoạn 2" — `complete_day` advances
  `status: 'current'` onto the *next* phase's first day the moment the
  prior phase's last day is completed, regardless of whether that next
  phase's quiz was taken or it's still behind the IAP paywall. So once
  Giai đoạn 2 finished, the naive `currentPhaseId` pointed at Giai đoạn 3's
  first day — a phase simultaneously *hidden entirely* by the payment-lock
  filter above — leaving nothing expanded and Giai đoạn 2's own quiz
  prompt collapsed away. Fixed: `currentPhaseId` now only trusts the
  literal current day when that day's own phase isn't in
  `lockedPhaseIds`; otherwise it falls back to the last still-*visible*
  day's phase, which is exactly the just-finished phase whose footer
  (quiz prompt, or the promo once the quiz is done) is what the user
  actually needs to see next. Once that phase is unlocked for real (quiz
  done + purchased), its days stop being filtered and the normal
  current-day branch takes back over.
- **Giai đoạn 3 (and any future paywalled phase) is now fully hidden, not
  just visually locked** — per explicit "CHỈ HIỂN THỊ SAU KHI ĐÃ MUA".
  Previously `paymentLocked` days still rendered as a grayed-out
  `PathNode` with a lock icon; the day loop now `return`s `null` entirely
  for any day whose `phaseId` is in `lockedPhaseIds` (same set already
  computed from `phase_promos.apple_product_id` + `phase_purchases`), so
  neither the phase header nor any of its days appear in the list at all
  until purchased — the "Mở khoá Giai đoạn 3" promo card (on Giai đoạn 2's
  footer) is the only visible sign it exists. This also let `PathNode`'s
  call site drop the `displayDay`/status-override plumbing entirely, since
  every day that still reaches render is guaranteed unlocked — the
  `onPress`'s own `paymentLocked` early-return became dead code and was
  removed with it.

`npx tsc --noEmit`/`npx expo lint` clean (0 errors, same 12-warning
baseline). `npx expo export --platform ios` bundles cleanly.

## Promo cards decoupled from phase collapse, left-image/right-content card layout (2026-08-26)

Two more follow-ups on the same roadmap flow:

- **Quiz done → the phase auto-collapses, but its promo cards must still
  show.** The previous pass kept a phase's entire footer (quiz prompt *and*
  promo cards) tied to that phase's own collapse state, and pinned a
  just-finished phase open specifically so its quiz prompt stayed visible.
  Per explicit follow-up, once the quiz is actually taken the phase should
  collapse — but the "Tìm hiểu thêm"/"Mở khoá ngay" cards need to keep
  showing regardless, since they're the next actionable step, not really
  "that phase's" content anymore. Split `PhaseFooter`'s two halves apart:
  it now takes a `collapsed` prop that hides only the quiz-prompt branch;
  `PhaseUnlockPromo` (the cards) always renders once the quiz resolves, independent
  of `collapsed`. `roadmap.tsx`'s `currentPhaseId` (which phase defaults
  expanded) now also checks a new `useQuizResolvedMap(userId, phaseIds)`
  hook (`useQuiz.ts`, batch `quiz_questions`/`user_quiz_attempts` existence
  check per phase) — the "last visible phase" fallback only pins a phase
  open while *its own* quiz is still unresolved; once taken, nothing forces
  it open anymore and it collapses like any finished phase, while its promo
  cards keep rendering underneath regardless.
- **Card layout: left image / right title+description+2 buttons**, per a
  supplied reference — `PhaseUnlockPromo.tsx`'s cross-sell and unlock cards
  were both top-image/content-below; rewritten to `flexDirection: 'row'`
  with a fixed 108px-wide image on the left (rounded on its left corners
  only) and the title/badge/description/buttons in a `flex: 1` column on
  the right, text sizes/paddings tightened to fit the narrower column
  (title `bodyStrong` not `h2`, description capped `numberOfLines={3}`,
  buttons shrunk to `captionSm` text with smaller vertical padding). No
  behavior change — same fields, same buttons (Tìm hiểu thêm/Xem video
  giới thiệu, Mở khoá ngay/Xem video giới thiệu), same conditional
  rendering per admin-configured field.

`npx tsc --noEmit`/`npx expo lint` clean (0 errors, same 12-warning
baseline). `npx expo export --platform ios` bundles cleanly.

## Completed quiz row was disappearing entirely instead of staying visible in a "done" state (2026-08-26)

Reported as "sau khi mở quizz2 ra thì không thấy quizz, hình như đang bị card
mới che mất." Root-caused via a DB check, not a device: the affected test
account (`khanha1k59@gmail.com`) genuinely already had a
`user_quiz_attempts` row for Giai đoạn 2 (score 2/3) — so the app was
behaving exactly as coded, just not as *intended*: the previous pass's
`PhaseFooter` treated `quizDone` as a hard switch, rendering either the
"take the quiz" prompt or (once done) jumping straight to the promo cards
with **no persistent quiz row at all** — but the original reference image
this whole feature was built from shows Quiz 2 staying visible, just
re-labeled "Đã hoàn thành" with a green check pill, sitting *above* the two
promo cards, not disappearing. Confirmed via explicit follow-up: "khi hoàn
thành quizz2 xong giai đoạn 2 đóng... nhưng khi mở ra vẫn phải thấy quiz" —
auto-collapsing the finished phase by default (previous pass) is correct;
the quiz row disappearing forever once expanded again was the actual bug.

Fixed: `PhaseFooter` now always renders a quiz row while its phase is
expanded and it has a quiz — either the original "Bắt đầu quiz" prompt
(`!quizDone`) or a new completed variant reusing the same row shape with a
green `theme.colors.successTint` pill (check icon + `t('quizCompleted')`,
"Đã hoàn thành" — an existing i18n key that had been added but never wired
up anywhere). Only the promo cards below stay `collapsed`-independent as
before; the quiz row itself now follows `collapsed` in both states, not
just the not-yet-taken one — matches "khi mở ra vẫn phải thấy quiz" exactly:
collapsed hides it, expanding reveals it (done or not).

Deliberately not built this pass (asked, explicitly declined): a
user-facing "Làm lại quiz" (retake) button — `quizRetake` i18n key still
exists unused for whenever that's wanted; the data model already supports
it (`useSubmitQuizAttempt` upserts on `(user_id, phase_id)`), only the UI
entry point is missing.

`npx tsc --noEmit`/`npx expo lint` clean (0 errors, same 12-warning
baseline). `npx expo export --platform ios` bundles cleanly.

## Verified admin can manage both promo cards fully; "Xem video giới thiệu" was already wired, just missing seed data (2026-08-26)

Asked to confirm admin can manage both cards' image/content/links, and to
add a "Xem video giới thiệu" button to each. Checked
`TheraHOME-WEB/src/components/views/PhaseContentModal.tsx`'s `PromoTab` —
already complete on both sides: image upload (`uploadPhasePromoImage`,
reusing the `store-images` bucket), badge/title/description/CTA link/video
link for the cross-sell card, and image/description/video link/Apple
Product ID for the unlock card, all round-tripping through `db.ts`'s
`fetchPhasePromo`/`savePhasePromo` to the matching `phase_promos` columns —
no code gap. `PhaseUnlockPromo.tsx` (mobile) already renders the video
button conditionally on `crossSellVideoUrl`/`unlockVideoUrl` being
non-empty — it just never showed because the earlier seed migrations left
both columns `null`. Filled them (migration
`add_intro_video_urls_to_seeded_phase_promos`) with the app's existing
generic intro video (`mockData.ts`'s `introVideo` link) for all 4 seeded
`phase_promos` rows, so the button now renders as designed; admin can swap
in a real per-product video anytime from the same screen. `get_advisors`
unchanged (no new finding classes — this was a plain content UPDATE).


## Full-screen paywall between "Mở khoá ngay" and the Apple purchase sheet (2026-08-30)

`PhaseUnlockPromo`'s unlock button no longer calls `requestPurchase`
directly — it now navigates to a new modal route `app/paywall/[phaseId].tsx`
(registered with `presentation: 'modal'` in the patient `Stack.Protected`
group). The paywall screen shows the admin-authored `phase_promos` unlock
content (image/description/intro-video) plus three fixed benefit bullets
(new `paywall*` i18n keys, vi/en/ms), and owns the whole purchase flow:
StoreKit price on the CTA, `requestPurchase`, verifying state, error text,
and an unlocked-success state (check icon + "Tiếp tục" → back). The card in
the roadmap therefore dropped its `usePurchasePhase` usage entirely — its
button is always enabled since navigation needs no IAP module, which also
means the paywall screen itself is now viewable in plain Expo Go / a build
without `react-native-iap` (only the CTA inside stays disabled there via
the same `connected` guard as before).

`usePurchasePhase` gained an optional `{ onVerified }` callback (fired
after server verification + `finishTransaction` + query invalidation),
stored in a ref so inline callbacks don't churn the `useIAP` wiring — the
paywall uses it to flip into the success state. If already purchased
(navigated to a stale link), the screen shows the success state instead of
the pitch, via `usePhasePurchases`.

`npx tsc --noEmit` and `npx eslint` on the touched files are clean.

## Paywall redesigned to the supplied mock; all content admin-editable (2026-08-30)

`app/paywall/[phaseId].tsx` rebuilt to match the reference design: round X
close button over a large hero image card, an amber "Nội dung cao cấp"
badge (warning/warningTint tokens), title + subtitle, a white benefits card
(blue circular checks), a package/price card (crown icon, package
name/description, price right-aligned with a "/ trọn gói" suffix), a lock-
icon CTA, and a three-link footer (Điều khoản sử dụng → `/profile/legal/
terms`, Khôi phục giao dịch, Chính sách bảo mật → `/profile/legal/
security`). Icon map gained `crown` and `rotate-ccw`.

Every content block is admin-editable: migration
`202608301000_phase_promo_unlock_paywall_content` added `unlock_badge`,
`unlock_title`, `unlock_subtitle`, `unlock_benefits` (jsonb string array),
`unlock_package_name`, `unlock_package_desc`, `unlock_price_label` to
`phase_promos` (all nullable; mobile falls back to new `paywall*` i18n
defaults per field). `usePhasePromo` reads them; `src/types/database.ts`
regenerated. All four purchasable phase-3 rows were seeded with the mock's
Vietnamese copy ("Mở khoá giai đoạn 3 · {product}", 4 benefits, Gói Pro,
299.000đ). The CTA price still prefers StoreKit's live `displayPrice`;
`unlock_price_label` is display-only fallback — the charge is always the
App Store product's own price.

"Khôi phục giao dịch" is real: `usePurchasePhase` gained `restore()`/
`restoring` built on `useIAP`'s `getAvailablePurchases` + reactive
`availablePurchases` (match consumed by an effect since the promise
resolves before the state lands; an 800ms post-resolve timeout reports
`restore_not_found`, surfaced as its own i18n message). A restored
purchase goes through the same `verify-apple-purchase` server round-trip
(idempotent for the same user).

The admin-granted TheraNECK+ phase-3 unlock from 2026-08-28 was revoked
(`revoked_at` set) so the paywall is visible on all four products again.
`npx tsc --noEmit` + eslint clean on both repos.

## Paywall presentation switched from modal sheet to a full-screen push (2026-08-30)

`paywall/[phaseId]` no longer uses `presentation: 'modal'` in
`app/_layout.tsx` — it now pushes as a regular card like `day/[dayId]`.
Nothing else changed: `ScreenContainer` already applies top/bottom safe-area
insets so the layout is unaffected, dismissal is the same `router.back()`
behind the X button (plus the standard left-edge back swipe instead of
swipe-down), and the legal-doc routes it links to are still their own modal.

Follow-up same day: the layout was re-cut for the full-screen presentation —
the hero image now bleeds edge-to-edge under the status bar (screen uses
`edges={['bottom']}`; the X button offsets itself by `useSafeAreaInsets`'s
top inset instead), hero grew to 360pt with only bottom corners rounded,
and the rest of the content sits in its own 16px-padded container.

## Paywall hero image load-time fix (2026-08-30)

Two-part fix for the hero image loading visibly late on paywall open:
`PhaseUnlockPromo` now calls `Image.prefetch(unlockImageUrl)` as soon as the
promo row loads (roadmap is on screen well before the user taps "Mở khoá
ngay", so the file is in the OS image cache by open time), and the WEB
admin upload path now downscales images client-side before upload (see the
same-dated WEB note). Already-uploaded oversized heroes stay big until
re-uploaded through admin once. `expo-image` was considered and skipped —
it's a native module (another dev-client rebuild) and prefetch+smaller
files address the actual cause.

## Community post moderation, "ting" notification sound, dev double-boot mitigation (2026-08-31)

**Post moderation (CSKH duyệt bài)** — member posts now start `status =
'pending'` and are invisible to everyone except their author and staff
until approved. Migration `202608311000_community_post_moderation`:
`community_posts.status` (pending/approved/rejected; existing rows
backfilled approved), a BEFORE INSERT trigger that forces the initial
status server-side (official/staff posts auto-approve; clients can't
self-approve), a rewritten "public read posts" SELECT policy, a new
"web cskh update any post" policy (CSKH previously couldn't update posts
at all), `post_moderation` added to the notifications type check, and an
AFTER UPDATE trigger that notifies the author on approve/reject (approve
links to the post via `related_post_id`). App side: `useCommunity` maps
`status`; the feed card shows an amber "Đang chờ duyệt — hiện chỉ mình bạn
thấy bài viết này" banner (red "không được duyệt" variant for rejected);
create.tsx alerts "Đã gửi bài viết…" after posting; notifications inbox
renders/routes the new `post_moderation` type. Verified end-to-end in the
simulator: post → pending banner → SQL approve → Realtime clears the
banner; DB-level test confirmed the trigger chain. Test account
`bt1` / `12345678` (auth email `bt1@th.dev`, account_type 'tester',
display name "Boot Test") was created for simulator testing — delete when
no longer useful.

**Notification sound** — new `assets/sounds/ting.wav` (generated bell
tone). All local notifications (`pushNotifications.ts`: channel, daily/
evening reminders, test-blog) and all three push-sending edge functions
(dispatch-push / dispatch-system-notifications / dispatch-upsell-campaigns)
now send `sound: 'ting.wav'`. iOS: the wav was wired directly into
`project.pbxproj` (verified present in the built .app) AND added to the
expo-notifications plugin `sounds` array in app.json so future prebuilds
keep it. Android: channel id bumped `default` → `default-v2` (channel
settings are immutable once created, so the new sound needed a new id) —
dispatch-push sends the matching `channelId`. Requires a dev-client
rebuild (`npx expo run:ios`) to take effect; the edge functions need a
redeploy.

**"App loads twice" on startup** — investigated live in the simulator
(fresh build, both logged-out and logged-in cold starts): the boot is
white native splash → branded splash → app, exactly once; no remount of
`AppSplashScreen` was reproducible. The remaining explanation for the
reported double-load is dev-mode behavior: a Metro-connected launch can
boot the cached bundle then reload when the fresh bundle lands, and each
pass held the full 1.82s branded minimum. Mitigation:
`MIN_SPLASH_MS = __DEV__ ? 0 : 1820` in app/_layout.tsx — dev reloads no
longer replay the long brand animation; production behavior unchanged. If
the double-load is ever seen in a TestFlight/production build, reopen
this investigation.

## Roadmap switched to calendar-based day unlock; watching the video = completion (2026-08-31)

Mechanic change per explicit request. Days no longer unlock by pressing
"Hoàn thành buổi tập" — they unlock automatically, one per local calendar
day since `user_programs.activated_at` (local midnight is the boundary).
Completion is now recorded by actually starting the video (in-frame play
via the YouTube iframe's `onChangeState('playing')`, the "Xem trên
Youtube" button's confirm, or the error-fallback YouTube link) and only
tracks progress — it never unlocks anything.

Labels (PathNode): past watched → "Đã hoàn thành" (green check), past
unwatched → "Chưa hoàn thành" (red), today → "Hôm nay", tomorrow → clock
icon "Mở khoá sau 0h", further out → lock "Chưa mở khóa". New `DayStatus`
values `missed`/`upcoming`; statuses are derived client-side in
`useProgramDays`/`useCatalogProgramDays` via `deriveDayStatus()` +
`daysSinceLocal()` (usePrograms.ts) — the DB row's status only matters
for 'done'. `ActivatedProgram.currentDay` is now the calendar-derived
day (capped at totalDays), so Home's hero and the local reminders'
day-number follow the calendar automatically; the DB `current_day`
column is vestigial.

Server: new `mark_day_watched(p_user_program_id, p_program_day_id)` RPC
(migration `202608311200_calendar_unlock_mark_day_watched`) — marks the
day done idempotently (returns whether newly marked, used to fire the
7/14/last-day share alerts only once), refreshes adherence (done ÷ days
unlocked so far) and streak (terminal consecutive run; rest days don't
break it; streak-milestone notifications preserved), and gates on the
calendar with +1 day of timezone slack. `complete_day` is left in the DB
but the app no longer calls it; its "Ngày N đang chờ bạn" next-day
notification is gone (the local daily reminder covers that job).

Removed from the app: the pain-scale gate before opening a day
(`useRequestDay` deleted; PainScaleModal no longer rendered anywhere —
NOTE: the pain chart keeps its historical data but currently has no
new-entry point; flag this if pain check-ins should return in some form),
`useCompleteDay`/`useDayPainScore`, the finish button/hint on
day/[dayId].tsx (replaced by a "Xem video để hoàn thành" hint), and
roadmap/home now push straight into day detail. Phase quiz/promo footers
now appear when every non-rest day of the phase is done-or-missed (time
has passed), since completion no longer advances anything. Verified live
in the simulator with a program backdated 3 days: labels correct for all
five states, in-frame play marked day 4 done (streak 1, adherence 25%),
and the roadmap/Home "today" selection follows the calendar even after
today is watched.

Follow-up (same day): today's row keeps the "Hôm nay" label even after
it's watched (the circle still becomes the green check) — PathNode gained
an `isToday` prop driven by `program.currentDay`; and the tomorrow label
changed "Mở khoá sau 0h" → "Mở khoá vào 0h" (EN "Unlocks at midnight",
MS "Dibuka pada tengah malam"). Verified in the simulator.

## Sticky roadmap device selection + image-load speedups (2026-08-31)

**Sticky device**: the roadmap's product selection could differ between
app opens for users who never explicitly picked one — the fallback chain
ended at `activatedPrograms[0]` and the `user_programs` query had no ORDER
BY, so Postgres returned rows in effectively random order. Fixes:
`useActivatedPrograms` now orders by `activated_at, id`; and roadmap.tsx
pins the first resolved program into the persisted `selectedProductId`
(zustand persist) so whichever roadmap the user lands on stays their
roadmap until they change it via the dropdown themselves.

**Images**: WEB admin's `uploadStoreItemImage` (Store product cards) and
`uploadPostThumbnail` (pinned-post thumbnails) now run through the same
`downscaleImage` client-side compression as phase-promo images (see WEB
notes 2026-08-30) — multi-MB originals were the main reason Store/roadmap
images loaded slowly. `PhaseUnlockPromo` additionally prefetches the
cross-sell card image alongside the unlock/paywall hero. Store catalog
images were already prefetched from Home's mount. NOTE: images uploaded
before this pass are still the heavy originals on Storage — re-upload the
worst offenders through WEB Admin once so they go through compression.

## App Review compliance pass: wellness wording, AI consent, sources, device FAQ (2026-08-31)

Response to App Store review feedback (5 points). App-side changes:

1. **Third-party AI disclosure + consent**: chat/ai.tsx now blocks the
   composer behind a one-time consent card (persisted
   `aiConsentAccepted` in useAppStore) explaining that message content
   goes to a third-party AI service, what is NOT sent, and that replies
   are fitness reference only — with a link to the privacy policy. The
   privacy policy (legalContent.ts) gained section 5.1 spelling out the
   provider (Groq, US servers), exact data scope, timing (only after
   consent, only when messaging), purpose, and a no-sensitive-info
   warning.
2. **Medical→fitness wording sweep** (vi/en/ms): "Lộ trình phục hồi"→
   "Lộ trình tập luyện", "Biểu đồ sức khoẻ"→"Biểu đồ tiến trình",
   "Chuyên gia TheraHOME"→"Đội ngũ hỗ trợ TheraHOME" (i18n, chat/human
   header, notifications fallback, dispatch-push title — redeployed),
   zone subtitles dropped "Giảm đau"/pain-relief claims, waterTip dropped
   the spinal-disc claim, article titles (mockData + officialArticles +
   DB `articles` rows) de-medicalized, phase-promo seeded copy and the
   `ai_prompts` system prompt rewritten (explicitly: not a medical app,
   no diagnosis/treatment advice, redirect symptom questions to a
   doctor), one `ai_suggested_replies` chip reworded. legalContent's
   remaining rehab/therapy phrasing softened.
3. **Citations**: Help screen gained a "Nguồn tham khảo" section linking
   the WHO physical-activity guidelines, stating content is reference
   only. FAQ answers refreshed (incl. the stale unlock answer — now
   describes calendar unlock).
4. **Hardware explanation in-app**: new FAQ entry "Thiết bị TheraHOME là
   gì?" stating TheraNECK/TheraBACK are home training/relaxation aids,
   not medical devices, measure nothing, and don't sync data with the
   app.

Not code (for App Store Connect): the reviewer also wants a demo video
shot on a REAL iPhone showing the app used together with the physical
device, and review notes explaining the hardware — see the FAQ copy
above for the approved phrasing to reuse.

Follow-up (same day): the login screen and paywall footer were linking the
*information security* doc ('security' — "Chính sách bảo mật thông tin",
the technical-safeguards write-up) where the legally required *privacy
policy* ('privacy' — "Chính sách quyền riêng tư") belongs. Both now link
'privacy'; the paywall footer label became "Quyền riêng tư"/"Privacy"/
"Privasi". The security doc remains available in Profile → Pháp lý only.

## Removed the dev/test notification feature entirely (2026-09-01)

Per explicit request: the "Thử thông báo bài viết" button in
notifications-settings (already __DEV__-gated, now gone completely), its
handler, `scheduleTestBlogNotification` (pushNotifications.ts), and the
whole local AsyncStorage test-inbox subsystem in useNotifications.ts
(`createTestBlogInboxNotification`, TEST_PREFIX rows and their special
branches in read/markRead/markAllRead/delete — the inbox is now purely
server rows). The five test* i18n keys were dropped in all three
languages. `officialArticles.ts` stays — despite its TEST_BLOG_* naming
it is the real content behind the official profile's article list and
the article detail screen.

## Phase promo/paywall content now per-language (2026-09-01)

`phase_promos.translations` (jsonb, migration
`202609011100_phase_promo_translations`) holds optional en/ms overrides
for every text/url field, keyed language → snake_case column name;
images and `apple_product_id` stay shared. `usePhasePromo` resolves the
viewer's language with per-field VN fallback (queryKey now includes
language); `PhaseUnlockPromo`/paywall components are unchanged. Authored
from the WEB Admin's Quiz & Upsell editor (VN/EN/MS tabs).

## Discomfort check-in restored + accessible-days hero + market dropdown names (2026-09-01)

Three per-explicit-request changes, mobile only (needs a new TestFlight
build):
- **Check-in restored**: `useRequestDay` is back (deleted 2026-08-31) —
  tapping TODAY's day on Roadmap or Home's "Bắt đầu" shows
  `PainScaleModal` first; confirming inserts/updates that day's
  `pain_logs` row (the chart's new-entry point again) then opens the
  day. Pure logging under the calendar-unlock mechanic — completion is
  still only `mark_day_watched`. A failed lookup/insert opens the day
  anyway (never blocks the workout). Copy was already the compliant
  "khó chịu"/discomfort wording — no medical terms reintroduced.
- **Home hero "Ngày N/X"**: X is now the count of days in phases the
  user can actually reach — IAP-locked unpurchased phases excluded
  (…/14 while phase 3 locked, …/28 after unlock), the same
  `usePhaseLockRequirements`+`usePhasePurchases` rule Roadmap uses, so
  the two stay in sync. N is capped at X.
- **Dropdown names per market**: `usePrimaryProductIds` grew into
  `usePrimaryProducts` — also returns each device's store-item name for
  the viewer's market (VN fallback), so the Home/Roadmap device
  dropdowns show whatever admin filled per market in the Sản Phẩm tab
  instead of the single-language `products.name`. Home's dropdown now
  also filters to primary-group devices like Roadmap's.

## Only App Review accounts keep auto-provisioned full catalog (2026-09-01)

Per explicit request: admin-manage-account (v23) now auto-provisions the
whole catalog ONLY for `review` accounts (Apple reviewers). Every other
TheraHOME-issued type — `admin_issued` included — goes through the
per-product activation gate: their phone/email must be listed in the WEB
"Kích hoạt" tab. Migration `202609011300_only_review_full_catalog` also
narrows the new-product trigger to `admin`/`review` (+ claimed web
staff), and revoked the previously auto-granted programs/synthetic
`@thera.local` access contacts from existing `admin_issued` accounts
that had never redeemed a real activation contact.

## Bigger body text + text-only, reordered roadmap promo cards (2026-09-03)

Two per-explicit-request UI tweaks, mobile only:
- **Type scale +1px on body tiers**: `src/theme/typography.ts` — body/
  bodyStrong 15→16 (lineHeight 23), caption 13→14 (19), captionSm 11→12
  (17). Heading tiers (display/h1/h2) and button deliberately unchanged —
  the request called the big titles ("Chào…", "Lộ trình…") already big
  enough. Since ~97% of screens style text via `theme.type.*`, this one
  file moves the whole app; per-usage `lineHeight` overrides were audited
  and all still ≥ the new font sizes (only `app/notifications.tsx`'s
  2-line body preview was nudged 16→18 so Vietnamese diacritics don't
  clip).
- **Roadmap promo cards**: `PhaseUnlockPromo` now renders the next-phase
  UNLOCK card first and the cross-sell card second (swapped), and both
  are text-only — the left thumbnail/placeholder column is gone. The
  admin-configured `unlock_image_url` is still prefetched (expo-image
  disk cache) because the paywall screen keeps using it as its hero;
  `cross_sell_image_url` is no longer read by mobile (admin field stays
  harmless).
- **Review-account addendum (same day)**: the bottom promo pair used to
  require ALL of the last phase's days done/missed even for `review`
  accounts — which can finish the survey early via their gating bypass
  and then saw no cards. `bottomPromoPhase` now skips the all-days gate
  for review accounts, so completing the phase survey alone reveals the
  two cards (real accounts unchanged — they can't reach the survey
  early anyway).

## Apple-review prep pass (2026-09-03)

Per explicit request ("làm cho Apple trước"):
- **`supportsTablet` → `false`** in app.json — the iPhone-only layout was
  never tested on iPad and reviewers test what the flag claims (Guideline
  2.4.1 is the classic rejection). Re-enable only after a real iPad pass.
- **Apple IAP product ids normalized** in `phase_promos` (prod DB, safe:
  no App Store Connect products exist yet and the one `phase_purchases`
  row is an already-revoked `admin_granted` grant keyed by phase_id):
  now `ai.therahome.<neckplus|neckpro|backplus|backpro>.phase3unlock`,
  matching the `ai.therahome` bundle id. Old values were the
  `com.therahome.app.*` scheme with NECK+ missing its device segment.
  **Create the ASC non-consumables with EXACTLY these 4 ids** (also
  listed in docs/app-review-notes.md).
- **`docs/app-review-notes.md` added** — draft App Review notes (demo
  account, test path to survey → promo cards → paywall, physical-goods
  cross-sell rationale). Fill in the demo password before submitting.
Still manual before submitting: the App Store Server API key + secrets
and sandbox tester (docs/manual-setup.md), and a legal-counsel pass over
legalContent.ts. Google-side items (RECORD_AUDIO removal, AI-response
reporting, web account-deletion page) intentionally deferred.

## Community reactions visible + live for everyone (2026-09-03)

Two user-reported sync bugs, one root cause each:
- **Other accounts always saw "no reactions"**: `post_likes` only had the
  "own post_likes" RLS policy (unlike `comment_likes`, which has had a
  public-read policy all along), so every client's reaction aggregation
  could only count its OWN rows. Migration
  `post_reactions_public_read_realtime` adds a `comment_likes`-style
  public-read policy (readable when the post isn't hidden) and puts
  `post_likes` + `comment_likes` into the `supabase_realtime` publication.
- **Reacts/new posts reached other clients late**: `useCommunityPosts` now
  also subscribes to `post_likes` (a reaction SWITCH via upsert bumps no
  post-row counter, so the old likes_count-bump path never fired for it);
  `usePost` (detail screen) gets its own per-post subscription
  (community_posts row + its post_likes) — previously it had none, so an
  open detail screen never live-updated; `usePostComments` also listens to
  `comment_likes` (unfiltered — the table has no post_id column to filter
  on). New-post images on OTHER devices now also pop faster: the feed
  queryFn prefetches the top-8 posts' thumbnail/feed/poster variants into
  expo-image's disk cache right when a (usually realtime-triggered)
  refetch lands.

## Upsale scheduling actually dispatches now (2026-09-03)

The Upsale cron had NEVER worked: the old every-5-minutes pg_cron job
(created outside migrations) got 401 UNAUTHORIZED_NO_AUTH_HEADER on every
tick — the Functions gateway rejected it before `dispatch-upsell-campaigns`'
own x-upsell-cron-secret check could run, because the function was deployed
with verify_jwt on and pg_net sends no Authorization header. Fix:
- Redeployed `dispatch-upsell-campaigns` (v15) with **verify_jwt disabled**
  — auth is the function's own check (user-added dual path: the
  x-upsell-cron-secret header, or a service-role bearer). Local source now
  lives at `supabase/functions/dispatch-upsell-campaigns/index.ts`.
- Migration `schedule_upsell_dispatch` (202609031600): unschedules BOTH
  old job names, schedules `dispatch-upsell-campaigns-every-minute`
  ('* * * * *') using the pre-existing Vault secrets `upsell_project_url`
  + `upsell_cron_secret` (the original draft expected differently-named
  secrets that didn't exist, and forgot to unschedule the 5-minute job).
- Verified end-to-end: manual net.http_post returned 200 and flushed the
  two stranded campaigns (8 + 11 recipients, both now status 'sent').
- WEB Admin (user-authored, same day): UpsaleNotificationsView polls every
  30s and flags a scheduled campaign >2min overdue as "Quá hạn · kiểm tra
  Cron".

## Bundled paywall heroes — instant image on open (2026-09-04)

Per explicit request ("đảm bảo khi màn paywall hiện là thấy luôn ảnh"):
4 per-device hero JPGs now ship in the app bundle (`assets/paywall/*.jpg`;
the ~7MB PNG twins were deleted). `src/lib/paywallHeroes.ts` maps them by
device keyword from the promo's product name (usePhasePromo now joins
`program_phases(products(name))` → `productName`). Paywall hero priority:
admin's `unlock_image_url` still wins when set (bundled hero renders as
its expo-image placeholder, so the panel is never blank on a cold cache) →
bundled hero → lock-icon placeholder. TheraNECK+'s stale blue-leaf
`unlock_image_url` was cleared (file kept in `store-images/phase-promos/
7d5d46b0-.../unlock-1788146319087.png`, re-uploadable via WEB Admin's
Upsell editor) so its new bundled hero shows.
- **Same-day addendum**: paywall gained a full-width outline "Xem video
  giới thiệu" row right under the unlock CTA (opens the admin-authored
  `unlock_video_url` in the in-app browser; hidden when unset — all 4
  phases currently have one). Hero height trimmed 360 → 320 to make room.

## Legal documents translated to EN + MS, shown per app language (2026-09-04)

`src/lib/legalContent.ts` now carries all four legal docs (terms/privacy/
security/community) in three languages: the original Vietnamese
(`legalContent`, export unchanged for backward compat), plus new
`legalContentEn` / `legalContentMs` — **AI translations of the VN original,
not counsel-reviewed; the VN text stays the legally-authoritative version**.
New `getLegalDoc(docKey, language)` picks by language with a VN fallback.
Both consumers (`app/profile/legal/[doc].tsx` and
`src/components/LegalDocBody.tsx`) now resolve the doc via `useI18n()`'s
`language`, so the Terms/Privacy screens follow the user's app language.
Kept verbatim across all languages: company name (H-COMMERCE GLOBAL COMPANY
LIMITED), product names, the `${supportEmail}` interpolation in the
community doc, "Last updated" dates, section numbering and `\t• ` bullets
(the LegalDocBody line parser depends on that structure). The public web
copy `TheraHOME-WEB/src/lib/appLegalContent.ts` was synced with the same
three-language data + `getLegalDoc`; its public /terms + /privacy pages
still render Vietnamese only (no web language switcher yet). Both repos
pass `npx tsc --noEmit`.

## Noti ngày tập tôn trọng khóa IAP + 2 chỉnh UI (2026-09-04)

Per explicit request, three changes:

**1. Day notifications stop at day 14 while phase 3 is IAP-locked.**
Two writers were announcing locked days:
- Client daily reminder (`scheduleDailyReminder`/`backfillTodaysReminders`
  — the "ngày thứ N" copy): fed raw `program.currentDay` (calendar day, ran
  to 19). Both callers (`app/_layout.tsx`, `profile/notifications-settings`)
  now feed `useAccessibleProgress().day` — capped at reachable days (14
  locked / 28 purchased), same source as Home's "Ngày N/X" hero — and with
  several activated programs they follow the SELECTED program (falling back
  to the first), not blindly programs[0].
- Server `complete_day` RPC (dead code for current builds — completion is
  `mark_day_watched` — but old installed builds still call it): migration
  `next_day_notification_respects_phase_lock` gates its "Ngày N+1 đang chờ
  bạn" insert on the next day's phase not being IAP-locked-unpurchased
  (locked = phase_promos has apple/google product id AND no unrevoked
  phase_purchases row; platform-agnostic on purpose — the server can't know
  the caller's platform, so it errs on not notifying).

Test matrix (server cases executed as SQL against prod data, client cases
by the shared `useAccessibleProgress` logic Home already ships):
- next day 14 (phase 2, no IAP requirement) → notify ✓ (SQL-verified)
- next day 15, phase 3 unpurchased → suppress ✓ (SQL-verified)
- next day 15, purchase REVOKED → suppress ✓ (SQL-verified)
- next day 15, valid purchase → notify ✓ (SQL-verified)
- reminder copy day: calendar day 19 + locked phase 3 → "ngày thứ 14";
  purchased → "ngày thứ 19"; review accounts → activity-based day (all via
  useAccessibleProgress, the same numbers the Home hero shows)
- multiple roadmaps → reminder follows the selected program's day
- no program → no day-bearing reminder scheduled (unchanged guard)
- winback/inactivity, evening reminder, upsell, streak notis carry no day
  number → unaffected

**2. Language labels localize with the UI** (`profile/account.tsx`): the
picker now reads Vietnamese/English/Malay in English, Tiếng Việt/Tiếng
Anh/Tiếng Malay in Vietnamese, Bahasa … in Malay (new i18n keys
langNameVi/En/Ms) instead of fixed endonyms.

**3. Community tab de-cluttered**: the floating "+" compose FAB is gone
(composing via the share row + empty-state CTA) and the assistant bubble no
longer renders on the Community tab (pathname-gated in the tabs layout;
still on Home/Roadmap/Store).

## Store catalog filled for US + MALAY markets (2026-09-04)

Per explicit request: the "Sản Phẩm" tab only had VN rows. Inserted the US
and MALAY variants directly in prod, following exactly the WEB Admin's
save scheme (row id = `<group_key>-us|-malay`, items linked to that same
market's category row): 3 categories × 2 markets (Neck/Back support
devices, Accessories · Peranti sokongan leher/belakang, Aksesori) and all
8 items × 2 markets with translated names/descriptions (device names stay
TheraNECK+/PRO, TheraBACK+/PRO). Images, external links, preview video,
sort order, has_trial/is_primary and PRICE TEXT are copied from VN as-is —
prices are still shown in ₫ and links point at the VN site; edit per
market in WEB Admin's Sản Phẩm tab when UK/ML pricing/links exist. Mobile
Store + the primary-product dropdown name mapping pick these up with no
app change.

## QA sweep: counter triggers + 5 follow-up fixes (2026-09-04)

Hands-on simulator QA + a static review of the uncommitted diff.
- **CRITICAL, fixed + verified live**: the three counter trigger functions
  (bump_post_likes/bump_post_comments/bump_comment_likes) lacked SECURITY
  DEFINER, so their counter UPDATE ran under the LIKER's RLS ("authors
  update own posts") and silently updated 0 rows for anyone else's content
  — likes/comments were stored but counts never moved. Migration
  `counter_triggers_security_definer` makes all three definer and
  backfills every counter from the source tables (one test post jumped
  0 → 4 likes, live via realtime).
- Reminder cold-start race: `useAccessibleProgress` now exposes `isReady`
  (day/lock/purchase queries settled) and app/_layout.tsx skips reminder
  scheduling + inbox backfill until then — before, the first effect run
  could see the uncapped calendar day and write a permanent "Ngày 15"
  inbox row while phase 3 was locked.
- Feed prefetch no longer downloads whole VIDEO files: legacy video posts
  have no poster, so the fallback URL is the video itself — now filtered
  via isVideoUri.
- EN relative times are now 5m/3h/2d (was "1 days").
- Upsale composer toast now says when EN/MS auto-drafting failed part-way
  instead of claiming success.
- Deleted the accidental nested `TheraHOME-WEB/TheraHOME-WEB/.next` build
  junk (22MB) and un-anchored the `.next/` gitignore pattern.
Known items deliberately left for a decision: assistant bubble overlaps
bottom CTAs on Roadmap/Store; every reaction invalidates every feed
(thundering herd + mid-scroll re-rank at scale); legacy videos show a bare
play tile (poster backfill script skips videos); comment image upload
upscales small images and uploads 2 unused variants; realtime DELETE
events may not match the post_id filter on the detail screen (surrogate
PK); paywall EN/VN upsell titles were hand-edited in admin to "Phase3 …"
(content, not code).

## Community deep QA: UX + security pass (2026-09-04)

End-to-end tester run on the Community tab (dev build, EN locale) plus an
RLS attack round via SQL role simulation. UX: fast-scroll over a media
feed clean (no VirtualizedList warnings), fullscreen viewer OK, composer
caps (10 media / 3000 chars) enforced, 2-image post uploaded 3 variants
each under the author's storage prefix, moderation dialog shown, and the
fixed counter triggers verified in BOTH directions (react 3→4, un-react
4→3). Security — all blocked as intended: strangers see zero pending
posts and zero profiles rows; updating another user's post hits 0 rows;
forging a like as another user and posting under another author_id both
raise RLS violations; inserting one's own post with status='approved' is
forced back to 'pending' by trg_post_moderation_status; storage policies
scope insert/delete to the uploader's own folder; rate-limit + content
filter triggers exist on both posts and comments. New minor find: the
feed's end-of-list "Bạn đã xem hết các bài viết mới." and empty-state
"Tạo bài viết đầu tiên" strings are hardcoded VN (not i18n), and a post
with images saves post_type='text' (render unaffected). Test data cleaned
up (QA post + test reaction deleted); two orphaned test images remain in
the review account's community-images folder — SQL deletion is blocked by
Supabase, remove via dashboard/Storage API if desired.

## "Tạm ngưng bán" switch for the free-agreement launch (2026-09-04)

Per explicit request: the first App Store submission ships under the FREE
apps agreement, so the phase-3 IAP must be invisible — but clearing
apple_product_id would have made phase 3 free. New
`phase_promos.sales_enabled` (migration `phase_promo_sales_enabled`,
default true, currently FALSE for all 4 phases): the phase stays locked
(days hidden, Ngày N/14 cap, no day-15 notification) while the app hides
every selling surface — the greyed locked header on the roadmap, both
promo cards (PhaseUnlockPromo renders null), and with them the only
paths into the paywall. usePhaseLockRequirements now returns
{productId, salesEnabled} per phase. WEB Admin's Upsell editor (VN tab)
gained a "Đang mở bán giai đoạn này" checkbox — tick it once the Paid
Apps Agreement is active and everything reappears on all installs, no
build needed. docs/app-review-notes.md now carries a free-agreement
banner: omit the IAP section and attach no IAPs on the first submission.
- **Addendum (same day)**: a QA check found khanha1k59@gmail.com still saw
  phase 3 of TheraNECK PRO — not a leak in the new switch, but a leftover
  `admin_granted` phase_purchases row created by hand at 14:51 that day
  (sales_enabled deliberately does NOT revoke existing entitlements). It
  was revoked at the owner's request; the whole system now has ZERO
  unrevoked phase purchases, so no account sees phase 3 anywhere.
  Also worth knowing (pre-existing, unchanged): `claim_user_access_contact`
  treats ANY enabled `web_access_contacts` row as staff — it checks only
  `disabled = false`, NOT `roles` — and grants all 4 programs while
  skipping the activation-contact check entirely. That is why this contact
  works without appearing in the WEB "Kích hoạt" tab even though its
  `roles` array is now empty; set `disabled = true` to cut that access.

## Đóng 2 khoảng trống quản trị lớn nhất (2026-09-04)

**A. Tên sản phẩm/giai đoạn đa ngôn ngữ giờ do admin sở hữu.** Trước đây
EN/MS lấy từ bảng tra cứu HARDCODE trong `src/lib/adminContent.ts`, khoá
theo chuỗi tiếng Việt — đổi tên giai đoạn trong WEB là user UK/ML âm thầm
thấy tên tiếng Việt. Migration `localized_product_phase_names` thêm
`name_en`/`name_ms` vào `products` + `program_phases` và backfill đúng nội
dung bảng cũ (người dùng không thấy khác biệt tại thời điểm chuyển). App
đọc theo thứ tự: cột DB → bảng hardcode (lưới an toàn) → tên VN. WEB:
modal "Sửa thông tin" trong tab Lộ trình nay nhập tên UK/ML cho sản phẩm
VÀ từng giai đoạn (`saveLocalizedNames`).

**B. Tab "Nội dung ứng dụng" (mới) + bảng `app_config`.** Hotline
`1900 1234` (số giả, bấm gọi thật), email hỗ trợ và link video nút "Hướng
dẫn nhanh" ở Trang chủ đều hardcode trong bundle — đổi là phải build +
duyệt store. Nay lưu ở `app_config` (RLS: authenticated đọc, admin/cskh
ghi), app đọc qua `useAppConfig` với fallback DB → VN → hằng số built-in
nên xoá dòng cũng không vỡ giao diện. Đã kiểm chứng trên simulator: màn
Trợ giúp hiển thị chuỗi chỉ có trong DB.

## Nội dung pháp lý sửa được từ Admin + vá bẫy phân quyền (2026-09-04)

**Bẫy phân quyền (phòng ngừa, không cấp quyền cho ai).**
`current_web_roles()` coalesce `web_access_contacts.roles` → `profiles.
account_type`, nhưng mảng RỖNG không phải NULL nên chuỗi dừng ngay và tài
khoản mất sạch quyền. Cả 2 contact Google của chủ sở hữu đang ở trạng thái
`roles = '{}'` (effective_roles = []). Không ảnh hưởng vận hành vì admin
đăng nhập bằng TÀI KHOẢN THERAHOME (`therahome`, account_type='admin' →
[admin, cskh]; `cskh01` → [cskh]) đi qua nhánh profiles. Migration
`web_roles_empty_array_falls_through` dùng `nullif(roles, '{}')` để mảng
rỗng rơi tiếp xuống nhánh account_type. Hệ quả: mục "thiếu UI quản lý
admin/cskh" trong bản rà soát KHÔNG còn đúng — tab "Tài khoản TheraHOME"
đã làm việc đó qua account_type.

**Nội dung pháp lý.** 4 văn bản × 3 ngôn ngữ nằm trong HAI file code phải
tự đồng bộ tay, sửa là phải phát hành lại app. Bảng mới `legal_documents`
(khoá `doc_key+language`, RLS: ai cũng đọc — kể cả anon cho trang web,
admin/cskh ghi) + tab "Nội dung ứng dụng → Nội dung pháp lý" trên WEB.
CỐ TÌNH KHÔNG seed: bảng rỗng nghĩa là app dùng đúng bản đóng gói như hiện
nay; editor tự nạp sẵn nội dung gốc để staff sửa từ bản thật; nút "Khôi
phục bản gốc" xoá dòng để quay lại. App đọc qua `useLegalDoc` (override →
bản đóng gói), dùng cho cả tiêu đề màn lẫn nội dung. Đã kiểm chứng
end-to-end trên simulator rồi xoá dữ liệu test.

## FAQ do admin/CSKH quản lý (2026-09-04)

Bảng `faq_items` (sort_order, active, question/answer × vi/en/ms; RLS:
authenticated đọc, admin/cskh ghi) + tab "Nội dung ứng dụng → Câu hỏi
thường gặp" trên WEB: thêm/sửa/xoá, ẩn/hiện, đổi thứ tự bằng mũi tên, và
TỰ DỊCH NHÁP UK/ML khi chỉ điền tiếng Việt (dùng lại `translateDrafts`).
Đã seed đúng 4 câu hiện có ở cả 3 ngôn ngữ nên người dùng không thấy khác
biệt. App đọc qua `useFaqItems` — bảng rỗng hoặc lỗi mạng thì rơi về đúng
4 cặp khoá i18n cũ, nên mục Trợ giúp không bao giờ trống. Đã kiểm chứng
end-to-end trên simulator (thêm 1 câu từ DB → app hiện bản tiếng Anh đúng
vị trí) rồi xoá dữ liệu test.

**Chưa làm — bộ 8 câu hỏi onboarding.** Vẫn hardcode ở `src/lib/mockData.
ts` (`questions`, `countryQuestion`). Khác FAQ ở chỗ nó KHÔNG chỉ là chữ:
mỗi đáp án là một khoá dùng để cá nhân hoá lộ trình, và
`app/profile/edit.tsx` tái sử dụng chính mảng đó làm danh sách lựa chọn —
đưa lên DB mà sai khoá là hỏng luồng onboarding (luồng quan trọng nhất).
Nên làm riêng, kèm ràng buộc khoá đáp án cố định + test kỹ.

## Tab "Khảo sát & Giao dịch" (2026-09-04)

`user_quiz_attempts.answers` và `phase_purchases` đã thu thập dữ liệu từ
lâu nhưng KHÔNG màn nào đọc — muốn xem phải query SQL. Thêm `InsightsView`
(nav Admin) với 2 tab:
- **Kết quả khảo sát**: khối "Tổng hợp câu trả lời" gom theo từng câu hỏi,
  xếp theo đáp án được chọn nhiều nhất kèm thanh % (mục đích thật của
  khảo sát: biết nội dung nào đang bị hiểu sai), + bảng từng lượt nộp,
  bấm "Xem" mở đầy đủ câu hỏi/đáp án. Đọc `answers` jsonb do app ghi
  nguyên văn câu hỏi + đáp án NGƯỜI DÙNG ĐÃ THẤY, nên vẫn đọc được sau khi
  admin sửa câu hỏi.
- **Giao dịch mở khoá**: mọi dòng phase_purchases, phân biệt Apple IAP /
  Google Play / "Cấp tay (Admin)", trạng thái Đang hiệu lực vs Đã thu hồi,
  kèm đếm ở phụ đề.
Không cần migration: RLS `web admin cskh select all ...` đã có sẵn trên cả
hai bảng. Kiểm chứng bằng `next build` (compile + TS + prerender 11 trang)
vì màn admin cần đăng nhập mới xem trực tiếp được.

## Bỏ hotline (2026-09-04)

Chủ sở hữu xác nhận CHƯA có tổng đài, nên số `1900 1234` trong app là số
giả — rủi ro thật vì App Review có bấm thử thông tin liên hệ, và số đó
không thuộc về TheraHOME. Thay vì thay bằng số di động cá nhân, mục hotline
được ẨN: `app_config.support_hotline` để trống (kèm default rỗng trong
`useAppConfig`), và màn Trợ giúp chỉ render dòng hotline khi số có giá trị.
Không còn chuỗi "19001234"/"1900 1234" nào trong mã app. Khi có tổng đài,
điền số ở WEB Admin → Nội dung ứng dụng là mục hiện lại ngay, KHÔNG cần
build mới. Người dùng vẫn còn 3 kênh liên hệ: Trợ lý AI, Chat chuyên gia,
email hỗ trợ — đủ cho yêu cầu "có kênh hỗ trợ" của cả Apple lẫn Google.

## Câu hỏi onboarding: sửa CHỮ được, cấu trúc khoá cứng (2026-09-04)

Mục cuối trong bản rà soát quản trị, làm theo hướng an toàn đã hẹn.

**Vì sao không làm trình tạo câu hỏi đầy đủ.** App lưu câu trả lời dưới
dạng CHUỖI TEXT của đáp án (profiles.treatment_area / goal), và
`localizeSavedAnswer` (app/profile/edit.tsx) dịch hồ sơ cũ sang ngôn ngữ
khác bằng cách tìm VỊ TRÍ chuỗi đó trong danh sách đáp án của một ngôn ngữ
rồi lấy cùng vị trí ở ngôn ngữ đích. Nên THỨ TỰ và SỐ LƯỢNG đáp án là khoá
ngầm: thêm/bớt/đảo là hồ sơ đã lưu bị hiểu sang đáp án khác.

**Thiết kế.** Bảng `onboarding_question_texts` (PK question_key+language;
RLS: anon+authenticated đọc — onboarding chạy trước cả cổng kích hoạt,
admin/cskh ghi), seed đúng nội dung đang bundle nên người dùng không thấy
khác biệt. Ba lớp bảo vệ:
1. WEB `OnboardingContentView` chỉ render đúng số ô đáp án hiện có, KHÔNG
   có nút thêm/xoá/kéo thả; question_key hiển thị read-only; có cảnh báo
   vàng giải thích lý do.
2. `saveOnboardingText` ném `option_count_mismatch` nếu số đáp án lệch.
3. **Chốt chặn cuối ở app**: `useOnboardingContent` BỎ QUA toàn bộ override
   nào có số đáp án khác bản bundle — kể cả sửa thẳng bằng SQL.
`app/(onboarding)/questions.tsx` và `app/profile/edit.tsx` giờ dùng chung
một nguồn (trước đây edit.tsx đọc thẳng mockData nên sẽ lệch chữ với màn
onboarding).

**Kiểm chứng end-to-end trên simulator, đúng 2 kịch bản:**
- Sửa chữ hợp lệ (giữ 3 đáp án) → app hiện "Neck & shoulders (edited)"
  đúng vị trí ✓
- Cố tình nhét 5 đáp án bằng SQL (né UI) → app bỏ qua override, giữ nguyên
  4 đáp án gốc ✓
Đã trả lại nguyên trạng cả 2 câu sau khi test.

## Thị trường đi theo QUỐC GIA, không theo ngôn ngữ (2026-09-05)

**Quy tắc (chủ sở hữu):** giá, link sản phẩm, video lộ trình, tên thiết bị
theo thị trường, bài cộng đồng theo thị trường — tất cả hiển thị theo
QUỐC GIA người dùng trả lời ở onboarding (`profiles.country`), không phụ
thuộc ngôn ngữ app. Khách VN bật tiếng Anh vẫn thấy giá ₫ và link VN.

**Trước đó sai ở đâu:** cột `profiles.country` đã tạo 03/09 đúng mục đích
này nhưng app KHÔNG ghi (country.tsx chỉ lưu language) và KHÔNG đọc; mọi
hook suy thị trường từ `marketForLanguage(language)`. Tệ hơn, bộ chọn ngôn
ngữ ở Cài đặt tài khoản còn `setMarket()` theo ngôn ngữ → khách VN chọn
English là bị đẩy sang cửa hàng US (đã có 1 hồ sơ thật rơi vào ca này).

**Sửa:**
- `src/hooks/useMarket.ts` — nguồn sự thật duy nhất: `profiles.country` →
  market local (đặt lúc xác nhận quốc gia) → ngôn ngữ (chỉ cho tài khoản
  TheraHOME cấp/review vốn không qua màn quốc gia). `StoreMarket` +
  `marketForLanguage` chuyển sang đây, `useStore` re-export để import cũ
  không gãy.
- Thay hết `marketForLanguage(language)` bằng `useMarket()` ở useStore
  (catalog + prefetch), usePrograms (video/support link theo ngày, tên
  thiết bị chính), useCommunity (lọc `target_markets` + nội dung bài).
- country.tsx ghi thêm `country`. Cài đặt tài khoản: ngôn ngữ KHÔNG còn
  chạm market; thêm khối "Quốc gia / Khu vực" (US/EU · VIET NAM · MALAY)
  ghi `profiles.country` — vì chọn nhầm ở onboarding trước đây là bị khoá
  giá sai vĩnh viễn. Backfill hồ sơ còn null từ ngôn ngữ (chỉ 1 hồ sơ).
- Đã kiểm chứng trên simulator với app_review1 (English): US/EU → cửa hàng
  US; bấm VIET NAM → cửa hàng VN với giao diện vẫn English.

## WEB Sản Phẩm: xoá theo từng thị trường (2026-09-05)

**Lỗi:** một "nhóm"/"sản phẩm" trong Admin là 3 dòng VN/US/MALAY chung
`group_key`; thùng rác xoá theo `group_key` nên đang xem UK mà xoá "Thiết
bị hỗ trợ lưng" là VN mất theo — dù hộp thoại có ghi "cả 3 thị trường",
người dùng không đọc và cũng không mong đợi thế khi đang lọc UK.

**Sửa (db.ts + ProductsView.tsx):**
- `deleteStoreCategoryMarket/deleteStoreItemMarket(groupKey, market)`:
  chỉ xoá dòng của thị trường ĐANG XEM. Hộp thoại nói rõ "Bản VN, ML giữ
  nguyên", có checkbox "Xoá ở mọi thị trường" nếu thật sự muốn; thị trường
  cuối cùng thì cảnh báo đỏ. Thùng rác ẩn khi nhóm/sản phẩm không bán ở
  thị trường đang xem.
- Bỏ luật "bắt buộc điền đủ 3 thị trường" (không tương thích với "không
  bán ở UK"). Tab để trống = không bán ở đó → không tạo dòng; tab của
  thị trường ĐÃ có dữ liệu mà để trống thì từ chối
  (`market_has_data_X`) và chỉ về thùng rác — ngừng bán không bao giờ là
  tác dụng phụ của một lần sửa (dòng nhóm cascade sang sản phẩm). Điền
  nửa (tên không giá) bị chặn. Tab modal đánh dấu "· trống" để catalog
  thiếu thị trường vẫn nhìn thấy ngay chứ không âm thầm.
- Danh sách: "(không bán ở UK)" / "Không bán ở thị trường UK — bấm sửa để
  thêm" thay cho chữ đỏ "chưa có nội dung"; "n/3 thị trường · không bán:
  UK, ML".
- Kiểm chứng thật trên Admin bằng nhóm test tạo qua SQL: xoá ở UK → DB chỉ
  mất 2 dòng US (nhóm + sản phẩm), VN/MALAY nguyên; đã dọn nhóm test.

## Trợ lý AI trả lời theo ngôn ngữ app; CSKH thấy ngôn ngữ khách (2026-09-05)

**Lỗi:** `chat-ai-reply` chỉ nhận `thread_id`, không biết ngôn ngữ người
dùng; prompt Admin ghim "bằng tiếng Việt"; tin dự phòng chỉ tiếng Việt →
khách UK/ML nhận toàn tiếng Việt.

**Quy tắc (chủ sở hữu):** AI nói cùng ngôn ngữ với GIAO DIỆN
(`profiles.language`). Ngôn ngữ app mặc định theo máy cho tới khi người
dùng tự chọn, nên "máy tiếng Anh → AI tiếng Anh" tự đúng mà không cần đọc
locale riêng. Nếu người dùng gõ bằng ngôn ngữ khác, AI theo ngôn ngữ họ
gõ. Tách bạch với thị trường: quốc gia quyết giá/nội dung, ngôn ngữ quyết
chữ nghĩa.

**Sửa:** hàm đọc `profiles.language` của chủ thread (service-role) và NỐI
`LANGUAGE_RULE[lang]` vào CUỐI system prompt (để thắng mọi câu về ngôn ngữ
còn sót trong prompt Admin); `FALLBACK_MESSAGE` 3 thứ tiếng; response trả
thêm `lang` để debug. Prompt trong `ai_prompts` đã bỏ cụm ", bằng tiếng
Việt," cho trung lập. Mã nguồn hàm giờ có trong repo
(`supabase/functions/chat-ai-reply/index.ts` — trước đây chỉ tồn tại trên
Supabase). Deploy v24, verify_jwt giữ true.

**WEB CSKH:** `fetchChatThreads` lấy thêm `language, country`; ChatView
hiện badge "English · UK" cạnh tên (nổi màu vàng khi khác tiếng Việt, ẩn
ở danh sách nếu là tiếng Việt để không rối) — chuyên viên là người thật,
phải nhìn thấy mới trả lời đúng ngôn ngữ.

**Cùng đợt — chữ tiếng Việt ghim cứng quanh chat AI:** tiêu đề/phụ đề màn
chat AI, placeholder ô nhập, link "Cần hỗ trợ trực tiếp?" chuyển sang i18n
(`aiInstantNoDoctor`, `aiInputPlaceholder`, `aiNeedHuman`). Chip gợi ý
(`ai_suggested_replies`) chỉ có một cột `text` tiếng Việt → thêm
`text_en/text_ms` (migration 202609051000), app chọn theo ngôn ngữ với
fallback VN, danh sách fallback bundle cũng 3 thứ tiếng. Lý do quan trọng
hơn thẩm mỹ: chip là thứ người dùng GỬI, và AI trả lời theo ngôn ngữ họ
gõ — một chip tiếng Việt dưới giao diện tiếng Anh sẽ lật cả cuộc hội thoại
sang tiếng Việt. WEB AI Prompts: thêm chip tiếng Việt → tự dịch nháp UK/ML
(translate-content), sửa inline, blur là lưu; 3 chip đang có đã điền tay.

**Kiểm chứng:** simulator, app_review1 (English). Lần 1 gõ bằng bàn phím
Telex nên câu bị biến thành tiếng Việt lơ lớ → AI trả lời tiếng Việt: đúng
luật "theo ngôn ngữ người gõ", không phải bằng chứng cho luật tiếng Anh.
Lần 2 bấm chip "How is my roadmap going?" (đã dịch) → AI trả lời hoàn toàn bằng tiếng Anh ✓. Đã xoá các tin test khỏi thread AI của tài khoản review.

## Thông báo theo ngôn ngữ người nhận; bài viết theo thị trường (2026-09-05)

**Chủ sở hữu báo:** "đang ở UK nhưng noti vẫn tiếng Việt". Rà toàn bộ đường
đi thông báo, tìm được 6 nguồn tiếng Việt cứng:
1. `dispatch-push` v25 bỏ qua hoàn toàn `targetMarkets/titleUs/bodyUs` mà
   WEB gửi → push bài mới đi tiếng Việt cho MỌI người, kể cả thị trường
   không được nhắm.
2. Trigger `notify_official_post_inbox` fan-out bản VN cho mọi profile,
   không lọc thị trường.
3. Push tương tác (react/bình luận/trả lời) + inbox: template tiếng Việt.
4. Chat: "Đội ngũ hỗ trợ", "Chuyên gia TheraHOME", "Đã gửi một ảnh/tệp".
5. Duyệt bài (`notify_post_moderation`).
6. `complete_day` / `mark_day_watched`: "Đến giờ tập", "Chuỗi N ngày".

**Quy tắc:** chữ theo NGÔN NGỮ app của người nhận; bài chính thức đi tới
ai và bản nào theo THỊ TRƯỜNG (`profiles.country`, null → suy từ ngôn ngữ).

**Sửa:**
- `dispatch-push` v26 (nguồn trong repo): ghép tin NHẮN THEO TỪNG NGƯỜI
  NHẬN — đọc `profiles(language,country)`; broadcast lọc theo
  `targetMarkets` và chọn bản US/MALAY; social/chat dùng template 3 thứ
  tiếng; `attachment: true` thay literal "Đã gửi một ảnh" (vẫn nhận literal
  cũ cho client chưa cập nhật). Staff luôn nhận tiếng Việt.
- Migration `notifications_localized`: helper `notification_copy(lang,key,n)`
  + `profile_language(uid)`; viết lại 6 hàm trên để chèn đúng ngôn ngữ
  người nhận; inbox bài chính thức lọc thị trường + chọn bản theo thị trường.
- App `notifications.tsx`: tiêu đề react/comment/reply được DỰNG LẠI từ cột
  cấu trúc (actor_name, second_actor_name, group_actor_ids) bằng i18n → đổi
  ngôn ngữ là hàng cũ cũng đổi theo. (DB vẫn lưu tiêu đề tiếng Việt, chỉ
  còn là fallback.)

**Cùng đợt — quét chuỗi tiếng Việt ghim cứng phía người dùng** (agent rà
`app/` + `src/`): màn chặn tài khoản, chat người thật (giờ theo locale, "Đang
gửi…", nhãn trợ năng), bảng tin cộng đồng (lỗi tải, "Tạo bài viết đầu tiên",
footer), Cài đặt thông báo (cả khối Cộng đồng), `friendlyCommunityError`
(8 thông điệp lỗi), ProductVideoModal, ResilientCommunityImage, nút "Mở
TheraHOME" và tên kênh Android trong `pushNotifications.ts`, DeleteAccountModal
"Hủy", vài accessibilityLabel. ~45 khoá i18n mới. Chủ ý KHÔNG dịch màn
staff `(staff)/*`, `admin-thread`, AdminThreadsList — nhân viên là người
Việt.

**WEB CSKH/Admin — Đăng bài:** thêm ô "Ghim bài lên đầu Cộng đồng ngay khi
đăng" (dùng tiêu đề + 160 ký tự đầu làm thẻ; sửa ảnh/chữ qua nút ghim sau).
`createOfficialPost` trả về `postId`. Push chat từ chuyên viên gửi
`attachment` thay literal.

**Chưa kiểm chứng thật:** push tới máy thật (cần push token); đã kiểm
`notification_copy` bằng SQL và typecheck. Push bài mới đúng thị trường
sẽ tự thể hiện ở lần đăng bài kế tiếp — nếu khách VN vẫn nhận bài UK, xem
`profiles.country` của họ trước.

## Ghim và sửa bài: đủ 3 thị trường (2026-09-05)

Chủ sở hữu báo 2 lỗi, cả hai đều do rà chưa kỹ ở các đợt trước:

**1. "Chỉnh sửa mới chỉ có ở VN".** Modal Sửa bài chỉ đọc/ghi `title`+`text`
(bản gốc = VN); `fetchCommunityPosts` thậm chí không SELECT title_us/text_us.
Nghĩa là bản UK/ML sau khi đăng KHÔNG BAO GIỜ sửa được, kể cả bản dịch nháp
tự động sai. Nhãn "(VN)" cũng sai với bài UK-only vì bản gốc của bài đó là
tiếng Anh.

**2. "Chọn ghim nhưng không có cụ thể ghim ở quốc gia nào".** Ghim đã theo
thị trường từ 04/09 (chỉ bỏ ghim bài chồng lấn), NHƯNG thẻ ghim chỉ có MỘT
bộ cột `pinned_title/pinned_content/pinned_thumbnail_url` → bài ghim cho
VN+UK hiện cùng một thẻ tiếng Việt cho cả hai. Và nhân viên không thấy/không
chọn được ghim ở thị trường nào.

**Sửa (migration 202609051300):**
- `pinned_markets text[]`: pin sống ở thị trường nào (null = mọi thị trường
  bài nhắm → pin cũ giữ nguyên hành vi).
- Thẻ ghim theo thị trường: `pinned_{title,content,thumbnail_url}_{us,malay}`.
- `set_official_post_pinned` nhận `p_markets` + bộ tham số theo thị trường;
  chặn ghim ra thị trường bài không nhắm (`pin_market_not_targeted`); chỉ bỏ
  ghim bài có pinned_markets CHỒNG LẤN.

**App:** `isPinnedForMarket(post, market)` quyết định slot ghim; `mapPost`
chọn thẻ ghim theo thị trường (fallback VN). Home + tab Cộng đồng dùng chung.

**WEB:** modal Ghim có ô chọn thị trường (chỉ liệt kê thị trường bài nhắm) +
tab soạn thẻ riêng từng thị trường, mặc định lấy nội dung bài CỦA thị trường
đó chứ không phải bản Việt; upload ảnh riêng mỗi thị trường. Modal Sửa bài
giờ có đủ khối "Hiển thị cho thị trường" + tab UK/ML, sửa được cả target
markets, và chặn lưu nếu một thị trường đang tick mà chưa có nội dung.

**Kiểm chứng bằng SQL trên dữ liệu thật (đã dọn sau đó):** dựng 1 pin VN +
1 pin UK, mô phỏng ghim thêm ở UK → chỉ pin UK bị thay, pin VN nguyên; truy
vấn theo 3 thị trường trả về 3 bài ghim + 3 thẻ khác nhau đúng như app đọc.

## Cộng đồng + Khảo sát chuyển hẳn sang CSKH (2026-09-05)

Chủ sở hữu chuyển 2 tab khỏi Admin. Không chỉ đổi menu — mỗi tab có một
điều kiện quyền phải nới, nếu không CSKH nhận màn hình chết:
- **Khảo sát & Giao dịch**: RLS `user_quiz_attempts` / `phase_purchases` vốn
  đã cấp SELECT cho cả admin lẫn cskh → chỉ cần chuyển menu.
- **Cộng đồng**: trước đây CSKH chỉ có bản rút gọn (`pinOnly`) và tab Thử
  thách là Admin-only vì policy `challenges` chỉ cấp ghi cho admin, kể cả
  ĐỌC bản nháp (active = false). Migration 202609051400 đổi thành
  admin+cskh cho cả ALL lẫn SELECT. Bỏ luôn prop `pinOnly` (giờ là mã chết)
  cùng các nhánh ẩn nút sửa/ẩn bài theo prop đó.

Admin không còn 2 tab này; tài khoản admin vẫn xem được bằng nút "Chuyển
sang CSKH" ở góc dưới thanh bên.

## Nút "Hướng dẫn nhanh" mở video của đúng ngày (2026-09-05)

Trước đây luôn mở `app_config.home_intro_video_url` (một video giới thiệu
cố định). Giờ mở `today.video` — video của ngày đang hiện trên thẻ, đã phân
giải theo thị trường trong usePrograms; thiếu thì mới rơi về link chung.
An toàn với paywall: `today` đã được neo về ngày cuối còn truy cập được khi
giai đoạn sau còn khoá, nên không mở được video của giai đoạn chưa mua.
Nhãn nút giữ nguyên theo yêu cầu. Kiểm chứng trên simulator: bấm ra đúng
"Ngày 14: Duy trì cột sống cổ khỏe lâu dài" (trước đó ra video giới thiệu).

## Rà soát toàn diện web + app (2026-09-05, chiều)

Hai agent đọc toàn bộ mã (WEB 38 phát hiện, APP 23) + tự kiểm tầng DB
(policy, advisor, log). Dưới đây là những gì ĐÃ SỬA; danh sách còn lại ghi
ở cuối để không quên.

**Nặng — app**
- `useWaterLog` + khoá dedupe nhắc tập dùng ngày UTC → ghi nhầm ngày cho
  người dùng lệch giờ; thêm `src/lib/localDate.ts`.
- Hero Home render trên số liệu TẠM (trước `isReady`) → có cửa sổ trỏ vào
  ngày của giai đoạn khoá; giờ hiện spinner tới khi lock/purchase tải xong.
- `day/[dayId]` không kiểm tra khoá giai đoạn: mọi lối vào ngoài roadmap
  (push, inbox, history) phát được video chưa mua. Thêm gate → paywall
  (nếu đang bán) hoặc về roadmap; review account miễn.
- Rollback optimistic của màn chi tiết bài dùng sai query key (thiếu
  market) → không bao giờ rollback. Dùng prefix-match.
- `dispatch-system-notifications`: Map template theo key bỏ qua language →
  bản ngôn ngữ cuối thắng cho MỌI người. Chọn theo `(key, lang)` + fallback vi.
- `dispatch-upsell-campaigns`: title_en/ms/body_en/ms lưu mà không dùng →
  push + inbox theo ngôn ngữ từng người nhận.

**Trung bình — app:** useProgramDays thiếu `language` trong key; paywall bỏ
qua `salesEnabled` (deep link vẫn thấy nút mua); "Ẩn danh" hardcode; share
card lấy program đầu tiên thay vì program đang chọn; gửi AI/khảo sát/toggle
thông báo im lặng khi lỗi; `useQuiz` throw khi content thiếu ngôn ngữ;
`authorId!` non-null trên bài member; 3 route ngoài Stack.Protected;
options null ở onboarding override.

**Nặng — web:** modal Sửa bài (do tôi làm sáng nay) chặn lưu mọi bài cũ không
có bản UK/ML; link sản phẩm ở Lộ trình key sai id (store_items.id vs
products.id) nên luôn "Chưa có link"; `updateProductInfo` ghi link "" cho
CẢ 3 thị trường khi chỉ đổi tên (mất dữ liệu); Lộ trình cắt cứng 14/28 ngày
không sửa được ngày 15–28; UsersView hiển thị "20/14"; `fetchChatThreads`
ký URL từng ảnh (N+1) — gom một lệnh.

**Trung bình — web:** sửa target_markets không đối chiếu pinned_markets;
lỗi ảnh hiện thành "Không thể lưu"; bình luận ẩn không thấy/không bỏ ẩn
được; hủy Upsale báo thành công dù đã gửi; updateAIPrompt 0-row im lặng
(upsert); bản dịch chip không rollback (controlled input); toast khoá tài
khoản bắn trước khi ghi; onboarding thiếu ngôn ngữ không tạo được (upsert +
nút "Tạo từ VN"); quiz add/remove option lệch số lượng giữa ngôn ngữ (giờ
đồng bộ + validate); `admin_set_user_phase` chỉ nhìn apple (giờ apple OR
google); dispatch-push fire-and-forget (giờ await + báo trong toast).

**DB/RLS:** CSKH thiếu quyền ẩn/xoá bình luận và khoá tác giả (policy +
trigger cho phép đổi RIÊNG `locked`); drop overload 5 tham số của
`set_official_post_pinned` còn lộ cho anon; revoke execute helper nội bộ;
15 index FK thiếu; 2 index trùng; 8 policy `auth.uid()` → `(select
auth.uid())`. Mirror schema drift `system_notification_templates.language`.

**Chưa sửa (ghi để làm sau):** InsightsView gom câu hỏi theo chuỗi thô nên
tách 3 dòng theo ngôn ngữ; RoutineView link sản phẩm chỉ VN; phase lookup
theo `name` `.single()`; ảnh mồ côi khi ghim/lưu fail sau upload; 500
notifications rồi slice 30; ô Tìm kiếm/chuông topbar trang trí; profile
card cộng đồng dùng currentDay thô; `landingPage` chung 3 thị trường;
TAB_ITEMS.label + 3 export adminContent là mã chết; bật Leaked Password
Protection trong Supabase Auth (thao tác dashboard).

## TestFlight: bảng tin Cộng đồng trống một màn + footer đè lên ảnh (2026-09-05)

Bản release đầu tiên sau nhiều thay đổi hiện: khoảng trống cao cả màn hình
dưới hai nút lọc, và dòng "You are all caught up" vẽ chồng lên ảnh bài.
Bản dev trên simulator KHÔNG tái hiện. Nguyên nhân: mỗi dòng của FlatList
(`renderPost`) bọc trong `Reanimated.View entering={fadeUpEntering(...)}`.
Danh sách này ảo hoá (initialNumToRender 3, windowSize 5) nên cell được tái
sử dụng; entering chạy lại trên cell tái sử dụng và ở release build đo sai
kích thước/vị trí → dòng trống chiếm chỗ, footer đo ở vị trí cũ. Bỏ
`entering` khỏi dòng bài (giữ FadeIn ở cấp danh sách). Store/Roadmap vẫn
giữ hiệu ứng vì chúng `map` trong ScrollView, không ảo hoá. Kiểm chứng bằng
`expo run:ios --configuration Release` trên simulator.

## Xuất bản lộ trình: chỉ TheraNECK+ có nội dung thật (2026-09-05)

**Hiện trạng phát hiện:** cả 4 sản phẩm dùng CHUNG 28 link video của
TheraNECK+ (NECK PRO / BACK+ / BACK PRO là bản sao); ngay NECK+ thì ngày
15–28 lặp lại video ngày 1–14. Dropdown thiết bị trên app đọc theo cờ
"nhóm chính" của CỬA HÀNG (`store_categories.is_primary`), nên Admin không
có cách nào giữ một lộ trình chưa xong ra khỏi app; tài khoản review được
cấp cả 4 lộ trình → reviewer mở TheraBACK và thấy video cổ. Rủi ro Apple
2.1 (placeholder) / 2.3 (nội dung sai thiết bị).

**Quyết định chủ sở hữu:** chỉ NECK+ có lộ trình; PRO không dùng chung
video được; khách đã mua BACK/PRO thấy thẻ "đang hoàn thiện" + được báo
khi mở; giai đoạn 3 NECK+ là placeholder, phải chặn mở bán khi còn thiếu/
lặp video. Tab Lộ trình trên web tách khỏi tab Sản phẩm, CRUD độc lập.

**Sửa (migration 202609051600):**
- `products.roadmap_published` (default FALSE = nháp; NECK+ = true). Xoá
  các URL sao chép ở 3 sản phẩm còn lại để bảng sẵn-sàng trung thực (0/28).
- `roadmap_readiness(product_id)` (staff): theo thị trường — số ngày có
  video, danh sách ngày thiếu (bỏ ngày nghỉ), danh sách ngày LẶP video của
  ngày trước (dấu hiệu placeholder).
- Trigger publish false→true → ghi inbox `roadmap_ready` (loại mới, có
  CHECK) cho mọi khách đang có `user_programs` của sản phẩm đó, đúng ngôn
  ngữ (`roadmap_ready_copy`), loại review/admin/cskh. Push qua
  `dispatch-push` mode `roadmap_ready` (v27) do WEB gọi ngay sau khi bật.

**App:** `useRoadmapProducts(products, activatedIds, isReview)` thay
`usePrimaryProducts` ở Home + Roadmap: liệt kê lộ trình đã xuất bản, cộng
lộ trình nháp mà khách ĐÃ kích hoạt (không áp cho review). Roadmap:
`RoadmapComingSoonCard` thay danh sách ngày; Home: hero đổi sang trạng thái
"đang hoàn thiện" và ưu tiên chọn program đã xuất bản khi chưa chọn tay;
màn Ngày redirect về roadmap; nhắc tập chỉ cho program đã xuất bản; inbox/
push `roadmap_ready` → chọn sản phẩm rồi mở tab Lộ trình.

**WEB Lộ trình:** badge "Đang hiển thị / Nháp"; bảng sẵn-sàng 3 thị trường;
nút Xuất bản (confirm, cảnh báo nếu còn thiếu/lặp) · Ẩn lộ trình · Xoá
(chặn khi đã có khách kích hoạt → hướng sang Ẩn); sửa được tên giai đoạn
tiếng Việt. Khảo sát & Upsell: KHÔNG cho bật "Đang mở bán" khi giai đoạn
còn ngày thiếu video hoặc lặp video ngày trước (VN làm chuẩn). Kích hoạt:
badge "Lộ trình chưa xuất bản" để CSKH biết khách sẽ thấy thẻ chờ.

**App Review:** review account chỉ còn thấy TheraNECK+ — khớp test path.

## Chỉ còn lộ trình TheraNECK+; xoá hẳn 3 bản nháp (2026-09-05, tối)

**Chốt của chủ sở hữu:** không giữ NECK PRO / BACK+ / BACK PRO ở trạng
thái "Nháp" — xoá luôn. Tab Kích hoạt (web) chỉ liệt kê sản phẩm còn trong
tab Lộ trình (cả hai đọc `products`, nên tự đồng bộ). App: khi danh sách
chỉ có 1 sản phẩm thì ô chọn không có mũi tên trỏ xuống và không bấm được.

**Migration 202609051700 `roadmap_hard_delete`:**
- `user_programs.product_id` → ON DELETE CASCADE (kéo theo pain_logs,
  user_program_days, user_quiz_attempts vốn đã cascade theo user_programs);
  `pain_logs.program_day_id` → CASCADE; `notifications.related_product_id`
  / `related_day_id` → SET NULL. `orders.product_id` giữ NO ACTION: sản phẩm
  đã có đơn hàng KHÔNG xoá được (WEB báo `has_orders`).
- Xoá 3 products nháp (28 ngày sao chép mỗi cái, 6–7 user_programs của tài
  khoản review/tester/admin_issued/normal, 3–4 contact kích hoạt, 1 thông
  báo `roadmap_ready` của neck-pro). store_items từng trỏ neck-pro nay
  `product_id = null` — hàng trên Cửa hàng vẫn còn nguyên.

**App:** `ProductDropdown` nhận `products.length <= 1` → chỉ là nhãn tĩnh.
Roadmap/Home chỉ chọn trong danh sách nhìn thấy (`dropdownProducts`), kể
cả khi `selectedProductId` lưu máy trỏ vào lộ trình đã bị ẩn/xoá; tên hiển
thị rút gọn phần sau dấu "·" (TheraNECK+). Chart anchor ở Home cũng vậy.

**WEB Lộ trình:** Xoá không còn chặn "đã có khách kích hoạt"; confirm nêu
số tài khoản sẽ mất tiến trình + nhật ký đau; chỉ chặn khi có đơn hàng.
Cơ chế Xuất bản/Ẩn (`roadmap_published`) GIỮ NGUYÊN cho lộ trình mới sau
này: tạo → nháp → đủ video → Xuất bản.

**Còn lại:** 3 IAP neckpro/backplus/backpro vẫn nằm trong App Store Connect
("Ready to Submit", không đính vào version) — không xoá vì mất Product ID
vĩnh viễn; `storekit/Configuration.storekit` vẫn khai báo đủ 4 để test.
`src/lib/adminContent.ts` còn bản dịch dự phòng cho 3 id cũ — vô hại.

## Video theo ngôn ngữ nhờ YouTube, không quay lại (2026-09-05, tối)

**Chốt:** video chỉ quay tiếng Việt một lần (14 ngày giai đoạn 1–2; giai
đoạn 3 chưa làm). Tiếng Anh/Malay lấy từ YouTube: chủ kênh bật
**Auto-dubbing** (bản âm thanh AI), thêm phụ đề dịch và bản dịch tiêu đề/
mô tả trong YouTube Studio cho 14 video.

**App (`src/lib/youtubePlayerLang.ts`):** player nhúng ở màn Ngày tập và
`ProductVideoModal` truyền `playerLang` + `cc_lang_pref` theo ngôn ngữ app,
`showClosedCaptions` bật cho en/ms và tắt cho vi. Player nhúng KHÔNG ép
được bản âm thanh nào phát — YouTube chọn theo ngôn ngữ tài khoản/máy của
người xem (đổi được ở bánh răng); phụ đề là lớp dự phòng chắc chắn.
Cần test trên máy thật đặt tiếng Anh sau khi Studio đã có bản dịch.

## Lộ trình NECK+ rút còn 14 ngày, bỏ giai đoạn 3 (2026-09-05, tối)

Chủ sở hữu chốt: mới quay xong 14 ngày nên xoá hẳn "Giai đoạn 3 · Mở rộng
toàn diện" và đặt `products.total_days = 14`.

**Đã xoá theo (CASCADE từ `program_phases`):** 13 ngày tập (ngày 15–27, vốn
là video lặp của ngày trước), 98 dòng tiến trình `user_program_days`, 1
`pain_logs`, và 1 `phase_purchases` — dòng mua này là `platform =
'admin_granted'` và đã `revoked_at` từ 30/8, không phải giao dịch tiền thật.

**Hệ quả cần nhớ khi làm giai đoạn 3 sau này:** `phase_promos` của giai đoạn
3 mất theo, nên phải tạo lại thẻ Upsell + `apple_product_id`
`ai.therahome.neckplus.phase3unlock` (và `google_product_id`) trong tab
Khảo sát & Upsell. Hiện `phase_promos` của neck-plus rỗng.

**Kiểm tra sau khi xoá:** 14/14 ngày có video ở cả VN/UK/ML, không lặp;
Roadmap app chỉ còn Phase 1 + Phase 2 với đủ 7 ngày mỗi giai đoạn; Home hiện
"DAY 14 / 14".

## Rà soát toàn diện đợt 2 (2026-09-05, khuya)

Chạy 3 nhóm rà soát song song (vòng đời sản phẩm mới, tab Cộng đồng, đồng bộ
web↔app) cộng với advisor của Supabase. Những mục ĐÃ SỬA:

**Bảo mật (migration 202609051800 + 202609051810):** hàm trigger và hàm phụ
trợ (`notify_roadmap_published`, `provision_*`, `auto_claim_*`,
`profile_language`) vẫn gọi được qua `/rest/v1/rpc`; `set_official_post_pinned`
/ `roadmap_readiness` / `create_official_community_post` gọi được ẩn danh.
BÀI HỌC: `revoke ... from anon, authenticated` KHÔNG đủ — Postgres cấp
EXECUTE cho `PUBLIC` theo mặc định, phải `revoke ... from public` rồi grant
lại đúng vai trò. `resolve_thera_login_email` giữ quyền anon vì đăng nhập cần.

**Lộ trình rỗng làm treo app (nặng nhất):** `useAccessibleProgress` đặt
`isReady` là `days.length > 0 && ...`. Sản phẩm đã xuất bản nhưng chưa có ngày
tập nào → `isReady` false vĩnh viễn → thẻ Home quay vòng mãi VÀ nhắc tập
không bao giờ được đặt lịch (vì `_layout.tsx` chờ `isReady`). Nay điều kiện
là "các query đã settle" (`daysQuery.isFetched`), có xử lý riêng việc
`usePhaseLockRequirements` bị `enabled:false` khi không có phase nào. Kèm
theo: Roadmap hiện thẻ "đang hoàn thiện" thay vì màn trắng; WEB CHẶN xuất bản
khi 0 ngày và cảnh báo khi số ngày < `total_days`.

**Guard `has_orders` là code chết:** `orders` bật RLS mà không có policy nào,
nên `select count` từ client luôn trả 0. Thêm RPC `product_order_count`
(migration 202609051820, gated admin/cskh) để guard thật sự chạy.

**Cộng đồng:**
- Ảnh CSKH gắn vào bài chính thức KHÔNG BAO GIỜ hiện: web ghi `image_url`,
  app chỉ render `media_urls`. Nay `mapPost` coi `image_url` như media 1 phần
  tử KHI `media_urls` rỗng (không bao giờ đè media của thành viên).
- `resolvePostMarketContent` khoá cả biến thể theo TITLE → bài dịch phần thân
  nhưng không có tiêu đề vẫn ra tiếng Việt. Nay mỗi trường fallback riêng.
- Tab hồ sơ lọc bài từ 100 bài mới nhất của feed chung → quá 100 bài thì bài
  của chính mình biến mất trong khi số đếm ở header vẫn đúng. Thêm
  `useAuthorPosts` / `useSavedPosts` truy vấn theo tác giả và theo lượt lưu.
- `useTogglePostSave` không hoàn tác `savesCount` khi lỗi và không invalidate
  key chi tiết bài.
- Toast lỗi dùng nhầm chuỗi "Chưa có nội dung."; toast chặn người dùng dùng
  nhãn mệnh lệnh; hộp thoại xoá bài có tiêu đề trùng nội dung.
- Chân trang "Đang tải thêm" không bao giờ hiện (điều kiện `isRefetching` sai
  hướng khi dùng `keepPreviousData`), thay vào đó hiện "đã xem hết".
- Màn chi tiết bài: lỗi mạng hiện thành "không tìm thấy bài viết", không có
  nút thử lại, kéo làm mới không refetch chính bài đó; ẩn bài và báo cáo
  không có phản hồi gì.
- Deep-link tới bình luận cuộn lại + nháy highlight mỗi lần refetch nền.
- Feed refetch mỗi khi BẤT KỲ ai thả cảm xúc ở BẤT KỲ bài nào → nay debounce
  1.5s.

## Quét lớp lỗi "bấm hai lần" (2026-09-06)

Chủ sở hữu chỉ ra rằng ba đợt rà soát trước bỏ sót cả một lớp lỗi. Đúng:
những đợt đó nhắm vào logic, đồng bộ và trải nghiệm, KHÔNG đợt nào hỏi
"nút này bấm hai lần thì sao". Đợt này quét đúng lớp đó trên cả hai dự án.

**Bằng chứng từ dữ liệu thật:** thông báo nhắc tập trùng cách nhau 0,00 giây
(lỗi tranh chấp check-then-act, đã vá ở migration 202609061000 + khoá
in-flight trong `pushNotifications.ts`), và hai bài chính thức trùng cách
nhau 1,4 giây (nút Đăng bài không khoá). Đã quét 9 bảng khác: chat trùng là
do người dùng gõ lại thật (gần nhất cách 29 giây), các bảng còn lại sạch.

**App — nghiêm trọng nhất:** hai màn chat (`chat/human.tsx`,
`chat/admin-thread/[threadId].tsx`) khai báo state `saving` nhưng KHÔNG BAO
GIỜ gọi setter, nên `disabled={saving}` luôn false và mọi guard `|| saving`
đều vô hiệu. Hai lần chạm = hai tin nhắn + hai push. Nay dùng
`sendMessage.isPending`.

**App — các guard đã thêm:**
- `useRequestDay.confirmPain` và `day/[dayId].tsx confirmCheckIn`: chặn ghi
  trùng `pain_logs` (nhật ký đau bị đếm hai lần).
- `(tabs)/_layout.tsx`: tap thông báo lúc mở app nguội đi qua CẢ listener lẫn
  `getLastNotificationResponseAsync`, đẩy màn hình hai lần vào stack. Thêm
  `handledNotificationIds`.
- `usePhasePurchase.purchase`: `verifying` chỉ bật SAU khi store gọi lại, nên
  khoảng giữa lúc chạm và lúc StoreKit hiện lên là nút vẫn bấm được — hai lần
  chạm gửi hai `requestPurchase`. Thêm ref, xoá ở cả hai callback.
- Báo cáo bài/bình luận ở feed và màn chi tiết.
- Broadcast của nhân viên: `await` không có try/catch nên lỗi thành unhandled
  rejection, màn hình đứng im và người gửi bấm lại — đúng cách để gửi trùng.

**Web — các guard đã thêm** (mẫu chung: early return TRÊN handler + `disabled`
trên nút; chỉ `disabled` là thua vì lần chạm thứ hai có thể tới trước khi
React kịp render lại):
- Lộ trình: Thêm sản phẩm, Thêm ngày, Sửa thông tin, Thêm giai đoạn, Xuất
  bản, Xoá giai đoạn (tách khỏi cờ dùng chung với Lưu), Xoá ngày, Đánh số lại,
  Gán lại ngày.
- Cộng đồng: Tạo thử thách (trước còn không `await`), Duyệt/Từ chối bài (mỗi
  lần đều gửi thông báo cho tác giả), Ẩn/Hiện bài, Xoá bài.
- Cửa hàng: Thêm nhóm, Thêm sản phẩm (mỗi lần bấm sinh `group_key` mới nên
  tạo hẳn bản ghi trùng ở cả 3 thị trường), Xoá.
- Khảo sát & Upsell: Lưu câu hỏi, Xoá câu hỏi, Lưu nội dung upsell, Lên lịch
  Upsale, Hủy lịch.

**Web — hai lỗi cờ dùng chung:**
- `LegalContentView`: `reverting` vừa là cờ "modal đang mở" vừa là prop
  `busy`, nên nút Khôi phục bị khoá NGAY khi mở — tính năng khôi phục bản gốc
  chưa bao giờ chạy được. Tách thành hai cờ.
- `OnboardingContentView` và `ActivationView`: một cờ dùng chung khiến thao
  tác trên dòng KHÁC bị nuốt im lặng (bấm Lưu câu 2 khi câu 1 đang gửi thì
  không có gì xảy ra). Nay chỉ chặn đúng dòng đang chạy.

**Phát hiện khi chạy thử app:** nút gửi trong hai màn chat hiện hình TRÒN vô
nghĩa thay vì ngón cái — `'thumbs-up'` là tên biểu tượng DUY NHẤT trong toàn
bộ codebase thiếu trong bảng `ICONS` của `Icon.tsx`, nên rơi vào placeholder.
Đã map. (Đã viết script đối chiếu 43 tên đang dùng với 80 tên trong bảng để
chắc chắn không còn tên nào thiếu.)

## Ba lỗi hiển thị trên màn onboarding (2026-09-06)

Chủ sở hữu báo màn 8 cỡ chữ không đều. Đúng, và tìm thêm hai lỗi cùng loại
khi đi hết 8 màn trên simulator.

1. **Màn 8 (thời gian mỗi ngày):** tiêu đề được tách thành BA `<Text>` riêng,
   mỗi cái mang `adjustsFontSizeToFit` + `numberOfLines={1}`, nên MỖI DÒNG tự
   co độc lập — dòng dài nhất bị thu nhỏ nhiều nhất, dòng ngắn giữ nguyên cỡ.
   Gộp thành MỘT `<Text>` với ngắt dòng tường minh để cả khối co cùng nhau.
2. **Màn 4 (cơ thể thường cảm thấy thế nào):** dòng đầu có `numberOfLines={1}`
   nhưng KHÔNG có `adjustsFontSizeToFit`, nên bản tiếng Anh bị cắt cụt thành
   "How does your b…". Gộp thành một `<Text>`, cho phép 3 dòng, chữ tự xuống
   dòng — không mất chữ, cỡ đồng nhất.
3. **Màn 2 (vùng ưu tiên):** tiêu đề và mô tả lấy màu từ `theme.colors`, mà
   các màn onboarding LUÔN nền sáng còn theme của người dùng là TỐI — nên chữ
   gần như trắng trên nền sáng, gần như vô hình. Đổi sang màu cứng `#102D59`
   / `#687790` giống hệt các màn hero khác trong cùng file.

## Tài khoản Google mới KHÔNG hề thấy onboarding (2026-09-06)

Chủ sở hữu đăng nhập Google bằng tài khoản mới và không thấy màn câu hỏi.

**Nguyên nhân:** `profiles.onboarding_completed` được thêm ở migration
202608181200 với `default true`, lý do ghi trong chính migration đó là "để
mọi dòng ĐANG CÓ không bị kéo ngược vào onboarding". Nhưng DEFAULT áp cho cả
dòng MỚI, và `handle_new_user` chỉ insert id/email/full_name/avatar_url nên
lấy đúng mặc định đó. Cổng trong `_layout.tsx` là
`onboardingPending = ... && profile?.onboardingCompleted === false`, nên
điều kiện không bao giờ đúng với người đăng ký Google/Apple.

Hệ quả: kể từ 18/08, bộ câu hỏi intake CHỈ tài khoản admin cấp với "Yêu cầu
onboarding = Có" mới thấy. Khách thật chưa từng thấy. Lưu ý stack onboarding
có `initialRouteName: 'login'`, nên câu hỏi nằm SAU đăng nhập chứ không phải
trước — không có đường nào khác để tới màn đó.

**Lỗi thứ hai cùng họ:** cổng còn có `!isTheraIssuedAccount`, loại trừ MỌI
tài khoản do TheraHOME cấp — nên công tắc "Yêu cầu onboarding" trong trang
tạo tài khoản Admin KHÔNG có tác dụng gì, trái hẳn với điều nó hứa và với
chính comment ở cổng đó. Nay chỉ tài khoản staff (admin/cskh) bỏ qua mặc
định; còn lại do cờ đã lưu quyết định. Tài khoản `review` vẫn vào thẳng app
vì trang tạo tài khoản đặt sẵn cờ này là true cho loại đó.

**Sửa (migration 202609061200):** `alter column onboarding_completed set
default false`. DEFAULT chỉ áp khi INSERT nên dòng cũ giữ nguyên `true`,
không ai đang dùng bị kéo lại. Tài khoản staff/TheraHOME cấp vẫn bỏ qua
onboarding vì cổng lọc theo `account_type`, và `admin-manage-account` luôn
ghi cột này tường minh.

Đã đặt lại `onboarding_completed = false` cho tài khoản test
`khanhsiuit2@gmail.com` để kiểm tra ngay.

## Gỡ ô chọn quốc gia khỏi app — chống lách giá (2026-09-06)

Chủ sở hữu chỉ ra rằng ô "Quốc gia / Khu vực" trong Cài đặt tài khoản là do
TÔI tự thêm (commit 3fe3a9d, lúc tách market khỏi language), không phải yêu
cầu — và nó mở đúng một lỗ hổng thương mại: khách nước ngoài chọn VN là thấy
GIÁ VN và LINK MUA VN, rẻ hơn.

**Sửa hai lớp:**
1. `app/profile/account.tsx`: ô chọn thành nhãn CHỈ ĐỌC hiện khu vực hiện
   tại, kèm câu "cần đổi thì liên hệ TheraHOME qua mục Trợ giúp"
   (`countryRegionLocked`).
2. Migration `202609061100`: trigger `protect_privileged_profile_columns`
   chỉ cho chính chủ ghi `country` khi `country_confirmed` CÒN false — tức
   đúng một lần ở màn onboarding. Sau đó chỉ `admin` (hoặc service_role) đổi
   được. Gỡ nút thôi là chưa đủ vì REST API vẫn nhận lệnh ghi.

CSKH muốn đổi khu vực cho khách thì nhờ Admin — thẻ "Quốc gia / Thị trường"
trong ngăn kéo User của tab Admin (thêm ngày 2026-09-05) vẫn làm được.

## Quét lớp lỗi "bấm hai lần" — phần còn lại (2026-09-06)

Hoàn tất ~30 mục hạng thấp trong hai báo cáo quét. Mẫu áp dụng ở mọi nơi:
early return TRÊN handler + `disabled` trên nút, cờ RIÊNG cho từng hành
động, và hộp `window.confirm` đặt TRƯỚC khi chiếm cờ (nếu không, bấm Huỷ sẽ
khoá cứng dòng đó).

**Web:**
- `ReportsView`: trước KHÔNG có cờ bận nào — Ẩn, Xoá, Khoá tài khoản, Đã xử
  lý, Bỏ qua đều bấm lại được. Nay một cờ theo dòng.
- `FaqContentView`: `ConfirmModal` không nhận prop `busy` nên nút xoá không
  bao giờ bị khoá; đảo thứ tự là vòng lặp update tuần tự chạy chồng nhau;
  nút Ẩn/Hiện ghi lại TOÀN BỘ dòng chụp lúc render nên có thể xuất bản đè
  nội dung cũ — nay đọc lại dòng hiện tại trước khi ghi.
- `UsersView`: `saveContact` không `await` kết quả (toast thành công hiện
  cùng lúc với toast lỗi); Lưu phân quyền / Lưu thị trường / Khoá tài khoản
  không có cờ bận nào; Gỡ sản phẩm và Chuyển giai đoạn thiếu early return.
- `TheraAccountsView`, `NotificationsAdminView`: thêm early return.
- `AIPromptsView`: hai nút không có prop `disabled`; `saveTranslation` chạy
  ở mỗi lần blur nên tab qua hai ô là hai lần ghi — nay bỏ qua khi giá trị
  không đổi.
- `ChatView`: thả cảm xúc và xoá tin nhắn không có cờ nào (bấm đúp là bật rồi
  tắt lại ngay).

**App:**
- `profile/edit.tsx`: `handleSave` thiếu early return nên hai lần chạm gọi
  `router.back()` HAI LẦN, nhảy quá màn Hồ sơ; `pickAvatar` không có `catch`
  nên upload lỗi vẫn hiện ảnh vừa chọn như thể đã lưu.
- `profile/account.tsx`: ba công tắc (ngôn ngữ, quốc gia, chia sẻ dữ liệu)
  đổi state cục bộ TRƯỚC rồi mới ghi, không có `onError` — ghi lỗi là app
  hiện một đằng, hồ sơ lưu một nẻo. Nay hoàn tác và báo lỗi.
- `DeleteAccountModal`: xoá tài khoản thất bại hoàn toàn im lặng trên thao
  tác nặng nhất của app.
- `(onboarding)/consent.tsx`: `await` không try/catch → unhandled rejection,
  người dùng kẹt ở màn đồng ý mà không biết vì sao.
- Ẩn bài / ẩn bình luận / đánh dấu đã xem video: thêm `onError`.
- `useNotifications`: một lệnh DELETE nằm TRONG queryFn nên chạy lại mỗi lần
  refetch và mỗi lần realtime invalidate, chặn cả lượt đọc, lỗi bị vứt. Nay
  chạy tối đa một lần mỗi phiên, ngoài đường đọc.
- Xoá hai hook chết `useMyPostLikes` / `useTogglePostLike`: không nơi nào
  dùng, và rollback của chúng đã hỏng sẵn (chỉ khôi phục set lượt thích,
  để lại số đếm trên feed sai vĩnh viễn).
- 5 lệnh `void ...invoke('dispatch-push')` nay log lỗi ở DEV — trước đây
  push chết là im hoàn toàn, không cách nào chẩn đoán.
- 3 lệnh `signOut()` trôi nổi không `catch`.

## Hoàn thiện đợt 4 (2026-09-06)

**Cộng đồng (app):**
- ~~Tab "Tất cả" cho hiện bài chính thức~~ — ĐÃ HOÀN TÁC ngày 2026-09-06 theo
  ý chủ sở hữu: "Tất cả" là feed của THÀNH VIÊN, bài TheraHOME chỉ xuất hiện
  ở thẻ ghim đầu trang và trong tab TheraHOME. Trộn vào đọc như thể có bài
  chưa ghim tự nhiên hiện ra. Đây là thiết kế cố ý, không phải nhãn sai.
- Chặn người dùng nay chặn cả BÌNH LUẬN của họ, không chỉ bài viết.
- Báo cáo xong bài tự ẩn khỏi feed của người báo cáo; thêm unique index
  `content_reports_unique_reporter_item` (migration 202609060900) để một người
  không spam được cùng một nội dung, lỗi trùng dịch thành "Bạn đã báo cáo rồi".
- Thả cảm xúc không còn làm feed tự sắp xếp lại: thứ hạng đọc `myReactions` /
  `savedSet` qua ref, chỉ tính lại khi DANH SÁCH BÀI đổi.
- Nút đăng bài đổi từ "Tiếp" sang "Chia sẻ"; thoát giữa chừng có hỏi lại.
- Hồ sơ cộng đồng có kéo-làm-mới và trạng thái lỗi mạng kèm nút thử lại.
- Tên thiết bị trên thẻ chia sẻ và hồ sơ lấy cùng nguồn với ô chọn lộ trình
  (`products.name`), trước lấy từ tên hàng trong Cửa hàng nên lệch nhau.

**Hiệu năng:** khay cảm xúc chỉ setState khi biểu tượng đang trỏ ĐỔI (trước
mỗi cử động ngón tay là vẽ lại toàn bộ thẻ đang hiển thị); trình xem ảnh toàn
màn giới hạn `windowSize=3` nên không dựng 5 trình phát video cùng lúc; timer
toast được dọn khi unmount; bấm ảnh mở bản GỐC thay vì bản feed thu nhỏ.

**CSKH (web):** `fetchCommunityPosts` giới hạn 200 bài và chỉ lấy bình luận
của đúng số bài đó (trước tải TOÀN BỘ bài + TOÀN BỘ bình luận sau mỗi thao
tác). Bài chính thức thiếu bản dịch cho thị trường nó nhắm tới có badge
"Thiếu bản UK / ML". Tab Báo cáo trên app nhân viên mở được nội dung bị báo
cáo và hai nút không còn quay cùng lúc.

**Bấm đúp tạo bài trùng (2026-09-06):** nút "Đăng bài" trong modal soạn bài
chính thức KHÔNG có khoá khi đang gửi, nên bấm hai lần là gọi
`createOfficialPost` hai lần. Đã xảy ra thật: hai bản ghi "relax in 5
minutes" cách nhau 1,4 giây (13:42:30.7 và 13:42:32.1 ngày 04/09). Thêm cờ
`savingPost` chặn lần gọi thứ hai và khoá nút với nhãn "Đang lưu...".

**Nhãn trung thực:** ô "Phân quyền tài khoản" ghi rõ app CHƯA đọc trường này
nên "Hạn chế" không hạn chế gì, muốn chặn thật thì dùng Khóa tài khoản.
`TheraHOME-WEB/CLAUDE.md` sửa lại mô tả cấp quyền: đơn Shopify KHÔNG tự cấp
quyền dùng app, vẫn phải nhập contact ở tab Kích hoạt (đúng thiết kế).

## Đã xử lý hết 10 mục tồn đọng (2026-09-05, khuya — đợt 3)

1. **Giá & link mua theo QUỐC GIA.** `usePhasePromo` tách hai đường: chữ đọc
   theo NGÔN NGỮ, còn `unlock_price_label` + `cross_sell_cta_url` đọc theo
   THỊ TRƯỜNG (`marketBucket`: US→bucket `en`, MALAY→`ms`, VN→cột gốc). Khách
   VN đặt app tiếng Anh không còn thấy giá và link UK. Query key thêm market.
   Nhãn tab trong `PhaseContentModal` viết lại cho đúng ý nghĩa kép.
2. **RLS (migration 202609051830):** `app_config`, `faq_items`,
   `legal_documents`, `onboarding_question_texts`, `ai_prompts` chỉ còn
   `admin` được GHI. An toàn vì `current_web_roles()` fallback theo
   `profiles.account_type`, và 'admin' ở đó trả về {admin,cskh}.
   `system_notification_templates` GIỮ staff-wide vì tab đó nằm trong nav CSKH.
3. **Cột thị trường/danh tính (migration 202609051840):** trigger
   `protect_privileged_profile_columns` chặn thêm `country`,
   `country_confirmed`, `email` khi người sửa KHÔNG phải chính chủ. Admin vẫn
   qua được. Bù lại: tab User trên Admin có thẻ "Quốc gia / Thị trường" để sửa
   khi khách chọn nhầm lúc onboarding (trước phải sửa bằng SQL).
4. **`store_items.product_id`:** modal sản phẩm trong Cửa hàng có ô "Lộ trình
   liên kết"; `saveStoreItemGroup` nhận và ghi `product_id` cho cả 3 thị
   trường. Trước đây KHÔNG có UI nào ghi cột này.
5. **Phân trang bình luận:** lấy `limit + 1` bản ghi MỚI NHẤT rồi đảo chiều để
   hiển thị (trước lấy cũ nhất nên bình luận vừa gửi của chính mình bị cắt);
   `hasMore` từ bản ghi dư quyết định nút "Xem thêm" (trước so số ROOT với số
   DÒNG nên có reply là nút biến mất); thêm `keepPreviousData` để bấm xem thêm
   không trắng màn.
6. **Lỗ hổng số ngày (migration 202609051850):** `complete_day` tìm ngày kế
   bằng `day_number > hiện tại ORDER BY day_number LIMIT 1` thay vì `+1`, và
   `current_day` nhảy tới số ngày CÓ THẬT. Một lỗ hổng trước đây làm đứt hẳn
   chuỗi mở ngày. WEB thêm cảnh báo + nút "Đánh số lại các ngày"
   (`renumberProgramDays`) — cố ý để admin bấm, vì đánh số lại đổi bài tập mà
   khách đang tập dở nhìn thấy.
7. **Lệch `total_days`:** marker "Hôm nay" trên Roadmap tự bám vào ngày CÓ
   THẬT gần nhất (trước `current_day` vượt số ngày là mất hẳn marker).
8. **CSKH duyệt bài thấy ảnh/video:** `fetchCommunityPosts` select thêm
   `media_urls` / `media_feed_urls` / `media_poster_urls`, hàng bài hiện dải
   thumbnail 84px bấm mở bản gốc.
9. **Broadcast từ app staff:** loại `review`/`admin`/`cskh` khỏi danh sách
   nhận (trước gửi cho tất cả), và thêm chip chọn thị trường VN/UK/ML — nhân
   viên gõ một thứ tiếng nên phải chọn thị trường đọc được thứ tiếng đó.
10. **Dọn tham chiếu chết:** `adminContent.ts` bỏ 3 sản phẩm đã xoá;
    `paywallHeroes.ts` bỏ 3 matcher (3 file JPEG không còn nằm trong bundle,
    ảnh vẫn ở `assets/paywall/` nếu sau này cần); `docs/backend.md`,
    hai `CLAUDE.md`, `usePrograms.ts`, `shopify-order-webhook` sửa lại số
    "4 sản phẩm / 28 ngày / 12 phases".

**Ghi chú:** advisor Supabase còn cảnh báo `resolve_thera_login_email` gọi
được ẩn danh — ĐÚNG THIẾT KẾ, đăng nhập cần nó trước khi có session. Và
"Leaked Password Protection" vẫn phải bật tay trong dashboard Supabase Auth.

**(Lịch sử) Danh sách tồn đọng trước khi xử lý:**
1. `usePhasePromo` chọn nội dung upsell/paywall theo NGÔN NGỮ chứ không theo
   QUỐC GIA, trong đó có `unlock_price_label` và `cross_sell_cta_url` — tức
   GIÁ và LINK MUA. Hiện chưa lộ vì `phase_promos` đang rỗng, nhưng sẽ sai
   ngay khi soạn nội dung IAP. Cần sửa TRƯỚC khi bật bán.
2. RLS cho `cskh` ghi được `app_config`, `faq_items`, `legal_documents`,
   `onboarding_question_texts`, `ai_prompts` — đều là tab chỉ có trong nav
   Admin. CSKH có thể sửa prompt AI và văn bản pháp lý qua API.
3. CSKH sửa được `country` / `email` / `full_name` của mọi khách qua API
   (trigger chỉ chặn `account_type`/`access_level`/`expires_at`/...). Ngược
   lại, Admin KHÔNG có UI nào sửa `country` cho khách thường — khách chọn sai
   quốc gia lúc onboarding phải sửa bằng SQL.
4. Không có UI nào ghi `store_items.product_id`, nên sản phẩm mới không bao
   giờ gắn được với mục bán hàng (ô link ở "Sửa thông tin" ghi 0 dòng, im
   lặng).
5. Phân trang bình luận: nút "Xem thêm" tính sai ngưỡng, bấm vào thì trắng
   màn (thiếu `keepPreviousData`), và sắp xếp cũ→mới nên bình luận mới của
   chính mình bị cắt mất ở bài đông.
6. Xoá 1 ngày giữa lộ trình để lại lỗ hổng số ngày; nhiều nơi giả định ngày
   liên tục bắt đầu từ 1 (`complete_day` tìm ngày kế bằng `day_number + 1`).
7. `total_days` không được đối chiếu với số dòng `program_days`; lệch thì
   Roadmap mất hẳn dấu "Hôm nay".
8. CSKH duyệt bài mà không thấy ảnh/video của bài (`fetchCommunityPosts`
   không select `media_urls`).
9. Broadcast từ app staff bỏ qua thị trường và chỉ gửi tiếng Việt.
10. `adminContent.ts` / `paywallHeroes.ts` còn tham chiếu 3 sản phẩm đã xoá;
    docs còn ghi "4 sản phẩm / 28 ngày / 12 phases".

**Cache app không cập nhật khi Admin đổi lộ trình (2026-09-05, tối):** chủ
sở hữu báo simulator vẫn thấy Giai đoạn 3 sau khi đã xoá. Nguyên nhân:
`useProducts` và query `program_phases` để `staleTime: Infinity`, và
`focusManager` của React Query chưa nối với `AppState` — trên React Native
refetch-on-focus không tự chạy. Hệ quả: dữ liệu do Admin quản chỉ nạp một
lần mỗi lần mở app, phải thoát hẳn app mới thấy thay đổi.

Sửa: hai query đổi sang `staleTime: 5 phút`; `_layout.tsx` đăng ký
`AppState → focusManager.setFocused(state === 'active')` **trong `useEffect`
có cleanup**, không phải ở phạm vi module. Bản đầu tôi đặt ở module scope và
app crash ngay ("Property 'focusManager' doesn't exist") — Fast Refresh giữ
lại listener cũ trỏ vào module instance đã chết, và listener đó không bao
giờ được gỡ. Đây là bẫy cần nhớ cho mọi listener toàn cục khác.

**WEB (`fetchUsers` / `fetchUserPrograms`):** rút ngắn lộ trình để lại
`user_programs.current_day` vượt quá `total_days` (1 tài khoản còn ở 15), nên
cả hai hàm nay `Math.min(current_day, total_days)` trước khi hiển thị và
trước khi dò giai đoạn hiện tại — app vốn đã tự cap theo lịch, chỉ trang
Admin là hiện "Ngày 15 / 14".

## 2026-09-06 — Rà soát iOS/Android: không xung đột cấu hình, sửa 4 điểm chỉ lộ trên Android

Yêu cầu: "đảm bảo bản iOS và Android không có conflict, bug và hoạt động
mượt mà". Cách làm: `expo-doctor` (16 gói lệch patch → `expo install --fix`,
21/21 đạt), đối chiếu `app.json`/`eas.json`/manifest Android sinh ra/
`google-services.json`, một lượt quét code riêng cho khác biệt nền tảng
(kiểm chứng từng điểm trên source thư viện trong `node_modules`), rồi build
lên máy Samsung Galaxy A12 (Android 11) thật.

**Đã xác nhận đúng, không phải sửa:** Apple Sign-In chỉ bật trên iOS; IAP
đã tách SKU/`verify-google-purchase` cho Google Play; kênh thông báo
`default-v2` được tạo trong code; ảnh/âm thanh thông báo, adaptive icon,
`POST_NOTIFICATIONS`, scheme `therahome://` đều có trong manifest; image
picker trên Android 13+ không cần quyền; thanh tab bệnh nhân đã chừa
`insets.bottom`; `expo-status-bar`, font, haptics, `expo-video`/`expo-image`
đều cross-platform.

**Sửa (chỉ ảnh hưởng Android, iOS giữ nguyên):**

1. **Nhắc nhở hằng ngày rơi vào kênh "Miscellaneous"** —
   `scheduleReminder` không truyền `channelId`, nên expo-notifications tự
   tạo kênh dự phòng: chuông mặc định, độ ưu tiên thấp, trong khi push đến
   đúng kênh `default-v2` (`ting.wav`, MAX). Nay `ensureAndroidChannel()`
   dùng chung, gọi trước cả hộp thoại xin quyền (Android 13+ chỉ hiện hộp
   thoại khi app đã có ít nhất một kênh) và trước mỗi lần lên lịch; trigger
   DAILY kèm `channelId` trên Android.
2. **Thanh tab của tài khoản staff (`(staff)/_layout.tsx`) bị thanh điều
   hướng Android đè lên** — thiếu `useSafeAreaInsets` mà `(tabs)/_layout`
   đã xử lý; nay `height: 76 + insets.bottom`.
3. **Hai sheet "Báo cáo" (feed + chi tiết bài) vẽ dưới thanh điều hướng** —
   RN 0.86 với edge-to-edge làm mọi `<Modal>` tràn cả hai thanh hệ thống;
   thêm `insets.bottom` vào padding đáy như `AssistantBubble` đã làm.
4. **`SYSTEM_ALERT_WINDOW` xuất hiện trong manifest release** — do template
   prebuild của Expo thêm sẵn; Play liệt kê nó là quyền nhạy cảm ("hiển thị
   trên ứng dụng khác") dù app không dùng. Chặn bằng
   `android.blockedPermissions` trong `app.json`.

**Đính chính:** khoá service-account Firebase (FCM V1) ĐÃ được chủ sở hữu
upload lên EAS ngày 2026-09-05 (kiểm tra lại qua API EAS ngày 06); tôi ghi
nhầm là còn thiếu. Trên EAS còn thiếu keystore Android và khoá Play
submit — chỉ cần khi build AAB lên Play, chưa cần lúc này. App Links
`https://therahomeai.com` mở app không được cấu hình (cả hai nền tảng) —
cần `assetlinks.json` trên domain nếu muốn.

**Lưu ý môi trường build local:** `expo run:android` thất bại với JDK 25 của
Android Studio ("A restricted method in java.lang.System has been called" ở
bước CMake của nitro-modules/worklets). Dùng OpenJDK 17
(`brew install openjdk@17`, `JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home`).
EAS dùng JDK 17 sẵn nên build cloud không bị ảnh hưởng.

### Cùng ngày — iOS bất ngờ về màn đăng nhập sau khi reload: lưu phiên trong SecureStore bị "hồi sinh" phiên cũ

Hiện tượng: simulator đang ở Home (đã đăng nhập Google lúc 04:16Z), reload
lúc 04:55Z thì về màn đăng nhập. Auth log Supabase ghi 3 lần
`refresh_token_not_found` từ chính client đó, trong khi phiên 04:16Z vẫn còn
nguyên trong `auth.sessions` (1 token, chưa từng refresh). Tức là app đã
khôi phục một phiên KHÁC, cũ hơn, từ bộ nhớ. Cùng mẫu này lặp lại trong log:
sau mỗi lần đăng nhập mới, vài phút sau client lại refresh phiên cũ, và lần
"đăng xuất" 04:15:56Z xoá phiên cũ chứ không xoá phiên `user2@thera.local`
vừa đăng nhập.

Nguyên nhân trong adapter `src/lib/supabase.ts` (cũ): phiên lớn (Google,
>1800 ký tự) lưu thành manifest `${key}_chunks` + các mảnh; phiên nhỏ lưu
thẳng vào `key`. `getItem` ưu tiên manifest nếu nó tồn tại, còn `setItem`
xoá manifest bằng `deleteItemAsync(...).catch(() => {})`. Khi lệnh xoá đó
không thành công (nuốt lỗi), manifest cũ vẫn còn → lần đọc kế tiếp trả về
phiên cũ dù `key` đã có phiên mới. Ngoài ra `getItem` đọc thiếu mảnh thì
*xoá luôn* toàn bộ, và các thao tác không được xếp hàng trong khi supabase-js
đọc storage ở mỗi `getSession()`.

Sửa: tách thành `src/lib/secureSessionStorage.ts` (thuần TS, không import
RN để test được bằng Node): entry `key` là nguồn sự thật — hoặc chứa giá
trị, hoặc header `__chunked__:<n>` ghi SAU CÙNG khi n mảnh `${key}_c<i>` đã
ghi xong; ghi mới luôn *set* `key` nên không phụ thuộc lệnh xoá; đọc thiếu
mảnh trả `null` chứ không xoá; mọi thao tác qua một hàng đợi; `removeItem`
xoá `key` trước và KHÔNG nuốt lỗi để supabase-js biết đăng xuất chưa thành.
Layout cũ vẫn đọc được (người dùng hiện tại không bị đăng xuất khi cập nhật)
và được dọn ở lần ghi đầu tiên. Harness 13 tình huống (round trip, xoá
thất bại, migrate layout cũ, manifest cũ + `key` mới, đọc xen kẽ ghi) đều
đạt. Cần xác nhận thêm trên máy thật: đăng nhập → tắt hẳn app → mở lại
vẫn giữ phiên.

### Cùng ngày — bỏ hẳn khối "Quốc gia/Khu vực" trong Cài đặt tài khoản

Yêu cầu chủ sở hữu: không hiển thị thị trường trong app (trước đó là hàng
chỉ-đọc). Thị trường vẫn được chọn một lần ở onboarding, khoá ở DB (migration
202609061100) và chỉ CSKH đổi được từ ngăn người dùng trên Admin.
`app/profile/account.tsx` chỉ còn Google account, Ngôn ngữ, Chia sẻ dữ liệu
và mục Pháp lý. Khoá i18n `countryRegion`/`countryRegionLocked` giữ lại vì
Admin/onboarding còn dùng nhãn tương tự.

## 2026-09-07 — Thanh tab dưới trên iOS bị nhô cao: inset đếm hai lần

Chủ sở hữu báo thanh Home/Lộ trình/Cửa hàng/Cộng đồng trên iOS nhô lên cao
hơn trước. Đúng, và do commit `c9ee2c6` ("Android: give the tab bar, the
keyboard and the FAB the insets they need", 2026-09-06) gây ra — commit đó
sửa một lỗi Android thật nhưng áp dụng cho cả hai nền tảng.

**Vì sao sai:** 84pt CHÍNH LÀ chiều cao thanh tab chuẩn của iOS — 49pt phần
điều khiển cộng 34pt dải home indicator. Vùng an toàn đã nằm sẵn trong con
số 84 mà thiết kế dùng. Thêm `paddingBottom: insets.bottom` là đếm dải đó
lần thứ hai, đẩy toàn bộ thanh lên 34pt trên iPhone có home indicator. Nút
trợ lý nổi cũng đi theo vì nó được đặt `bottom: 96 + insets.bottom`.

Trên Android thì ngược lại: không có gì được tính sẵn, app vẽ tràn viền từ
SDK 52 nên thanh điều hướng hệ thống che mất nhãn tab nếu không chừa chỗ.
Lỗi Android đó là có thật và phải giữ nguyên cách sửa.

**Cách sửa:** một quy tắc chung trong `src/hooks/useTabBarInset.ts` — trả về
`insets.bottom` trên Android, trả về 0 trên iOS. Dùng ở ba chỗ: thanh tab
bệnh nhân, nút trợ lý nổi, và thanh tab tài khoản nhân viên. Chỗ thứ ba là
lỗi của chính tôi hôm 2026-09-06 (`060b80d` đổi thành
`height: 76 + insets.bottom`), mắc y hệt và cũng làm thanh nhân viên cao
thêm 26pt trên iPhone; nay quay lại `84 + tabBarInset`.

Đối chiếu số liệu để chắc chắn iOS trở về đúng như trước `c9ee2c6`:

| Thành phần | Trước c9ee2c6 | Sau c9ee2c6 | Hiện tại (iOS) |
| --- | --- | --- | --- |
| Chiều cao thanh tab | 84 | 118 | 84 |
| Đáy nút trợ lý | 96 | 130 | 96 |

**Không đụng tới:** mọi chỗ khác dùng `insets.bottom` đều là modal, sheet
báo cáo và màn onboarding — không có gì chừa sẵn chỗ cho chúng nên chúng
phải giữ inset thật trên cả hai nền tảng. Phần padding của bottom sheet
trong `AssistantBubble` vì thế vẫn dùng `insets.bottom`, cố ý khác với FAB
ngay phía trên nó.

## 2026-09-07 — Lộ trình: giai đoạn chứa ngày hôm nay luôn mở sẵn

Yêu cầu: mở tab Lộ trình lần đầu thì giai đoạn chứa ngày hôm nay phải bung
ra, không phải đóng lại. Tài khoản của chủ sở hữu mở lên thấy TẤT CẢ giai
đoạn đều đóng. Hai nguyên nhân độc lập, cả hai đều nằm trong memo
`currentPhaseId` của `app/(tabs)/roadmap.tsx`:

1. **`current_day` chạy quá số ngày của lộ trình.** Tài khoản đó có
   `current_day = 15` trong khi lộ trình chỉ có 14 ngày. Ngày "hôm nay" được
   dò bằng `days.find(d => d.id === program.currentDay)` nên không khớp ngày
   nào. `deriveDayStatus` cũng không đánh dấu ngày nào là `'current'` vì điều
   kiện là `dayNumber === todayDay` mà todayDay = 15. Kết quả: không xác định
   được ngày hôm nay. (Cùng gốc với lỗi Admin hiện "Ngày 15 / 14" đã cap hôm
   2026-09-05, nhưng chỗ này chưa được cap.)
2. **Quy tắc tự đóng khi giai đoạn đã xong.** Giai đoạn nào có đủ ngày
   done/missed VÀ đã nộp khảo sát thì bị đóng mặc định vì "không còn gì để
   làm bên trong". Lộ trình hoàn thành thì đúng vào trạng thái đó, nên ngay
   cả khi dò được ngày hôm nay thì giai đoạn vẫn đóng.

**Sửa:** ngày hôm nay dò theo ba bước — ngày đang `'current'`, rồi đúng số
`current_day`, cuối cùng là ngày lớn nhất còn tồn tại mà nhỏ hơn hoặc bằng
`current_day` (chính là cái cap còn thiếu). Tìm ra là mở, không còn điều kiện
done/survey nào chặn nữa. Lọc bỏ giai đoạn bị khoá IAP trước khi dò nên ngày
hôm nay không bao giờ rơi vào giai đoạn chưa mua.

**Giữ nguyên:** các giai đoạn KHÁC vẫn đóng mặc định, nên hai thẻ khuyến mãi
ở cuối danh sách vẫn có khoảng trống như yêu cầu 2026-09-03 — chỉ khác là
giai đoạn 2 (chứa ngày hôm nay) nay mở thay vì đóng. Bấm tay để đóng/mở vẫn
được giữ trong phiên và vẫn reset khi đổi thiết bị. Lộ trình xem trước (chưa
kích hoạt) không có `program` nên vẫn theo nhánh cũ: mở giai đoạn cuối nếu
khảo sát của nó chưa nộp.

**Kiểm chứng:** mô phỏng lại đúng logic trên dữ liệu thật của 8 tình huống
(hoàn thành 14/14 với current_day 15, giữa giai đoạn 1, ngày 1, ngày cuối
giai đoạn 1, ngày đầu giai đoạn 2, ngày hôm nay đã xem xong, giai đoạn 2 bị
khoá IAP, và lộ trình xem trước). Trước khi sửa, tình huống của chủ sở hữu
trả về `null` (đóng hết); sau khi sửa trả về đúng giai đoạn 2.

## 2026-09-07 — Ngôn ngữ không đồng bộ, và bàn phím che ô nhập mã kích hoạt

### Giao diện tiếng Anh nhưng trợ lý trả lời tiếng Việt

Ảnh chụp: toàn bộ khung chat là tiếng Anh ("TheraHOME AI Assistant",
"Type your question...") nhưng câu trả lời của AI là tiếng Việt.

**Nguyên nhân:** hai nguồn ngôn ngữ chỉ đồng bộ MỘT chiều.
`useAppStore.language` (giao diện) khởi tạo từ locale của máy, còn
`profiles.language` giữ nguyên giá trị lúc tạo tài khoản. `_layout.tsx` chỉ
sao chép profile → store khi `language_explicit = true`; chiều ngược lại
không hề có. Mà MỌI thứ sinh ra ở phía server đều đọc cột đó chứ không đọc
store: LANGUAGE RULE của `chat-ai-reply`, `dispatch-push`,
`dispatch-system-notifications`, mẫu `system_notification_templates`. Nên
khách đọc app bằng tiếng Anh nhận câu trả lời và cả thông báo bằng tiếng
Việt. Kiểm tra DB: 2 tài khoản khách đang ở đúng trạng thái này
(`language = 'vi'`, `language_explicit = false`).

**Sửa:** thêm chiều còn lại vào cùng effect đó. Ngôn ngữ app đang thực sự
dùng (locale máy, hoặc thị trường với tài khoản do Admin cấp) được ghi vào
`profiles.language` khi hai bên lệch nhau. **Chỉ ghi `language`, không bao
giờ ghi `language_explicit`** — đây vẫn là giá trị mặc định chứ không phải
lựa chọn, nên màn Cài đặt và `country.tsx` vẫn là nơi duy nhất đặt cờ đó, và
nhánh này ngừng chạy ngay khi cờ được đặt. Sau khi ghi, profile refetch làm
hai bên bằng nhau nên chỉ ghi một lần, không lặp mỗi lần mở app.

**Gộp luôn trường hợp thứ hai** phát hiện khi kiểm tra DB: tài khoản do Admin
cấp cho thị trường UK (`user3`) vẫn mang `language = 'vi'`. Nhánh thị trường
trước đây `return` sớm nên không ghi ngược lại profile. Nay nhánh thị trường
và nhánh locale dùng chung một lần ghi. Đã sửa luôn dòng dữ liệu đó về `en`
cho khớp ngay, không phải chờ tài khoản mở app.

### Bàn phím che ô nhập mã kích hoạt

`app/activate.tsx` không có `KeyboardAvoidingView` — chỉ một `ScrollView` với
`body` là `flexGrow: 1` + `justifyContent: center`. Nội dung căn giữa nên khi
bàn phím hiện lên không có gì đẩy nó lên, ô nhập liên hệ và nút "Xác nhận" bị
che. Nay bọc trong `KeyboardAvoidingView behavior="padding"` giống các màn
chat và màn soạn bài: vùng cuộn co lại, nội dung căn giữa lại trong phần còn
trống, phần thừa cuộn tới được (`keyboardShouldPersistTaps="handled"` đã có
sẵn).

### System prompt còn ghi "lộ trình 28 ngày" — đã sửa cùng ngày

`ai_prompts.system_prompt` (sửa ở tab Prompt AI trên WEB) vẫn mô tả "lộ trình
tập luyện 28 ngày", nên AI nói với khách đúng con số đó — thấy rõ trong ảnh
chụp. Lộ trình thật hiện là 14 ngày (`products.total_days`).

Sửa theo hướng KHÔNG ghi con số nào nữa, vì chính việc ghi cứng "28" là thứ
đã lỗi thời khi rút xuống 14 và sẽ lỗi lại nếu sau này có sản phẩm dài ngắn
khác nhau. `chat-ai-reply` không gửi kèm bất kỳ ngữ cảnh nào về chương trình
của người dùng (không có số ngày, không có sản phẩm), nên AI vốn không có cơ
sở để nói con số đó. Nay câu mô tả là "lộ trình tập luyện theo từng ngày", và
thêm một quy tắc: không tự nêu tổng số ngày, ai hỏi thì mời mở tab Lộ trình
trong app để xem đúng số ngày của sản phẩm mình.

Đây là nội dung sống trong DB, `getSystemPrompt` đọc lại mỗi lần gọi, nên có
hiệu lực ngay — không cần build lại app hay deploy lại Edge Function. Phần
còn lại của prompt giữ nguyên từng chữ (sửa bằng `replace()` có kiểm tra
trước/sau, không gõ lại toàn bộ).

## 2026-09-07 — Chat: tin nhắn mới hiện ngay, và bỏ khoảng trống phía trên

### Phải thoát ra vào lại mới thấy tin nhắn mới

**Đã loại trừ trước:** `chat_messages` CÓ trong publication `supabase_realtime`,
và một channel `postgres_changes` trên bảng đó subscribe thành công bằng
chính khoá anon của dự án (thử bằng script Node ngày 07/09). Hạ tầng realtime
không có vấn đề gì — lỗi nằm ở vòng đời kết nối phía app.

Ba thiếu sót trong các lệnh `supabase.channel(...).on(...).subscribe()` trần,
cả ba đều dẫn tới cùng một kết quả là màn hình đứng yên cho tới khi người
dùng rời đi rồi quay lại (lúc đó `focusManager` mới refetch):

1. **Trạng thái subscribe bị vứt đi.** `CHANNEL_ERROR`, `TIMED_OUT`, `CLOSED`
   trông y hệt thành công, nên channel không join được — hoặc chết giữa
   chừng — chẳng ai biết, càng không thử lại.
2. **Không phản ứng gì khi app bị đưa xuống nền.** iOS/Android treo websocket;
   những gì ghi vào DB trong lúc đó không bao giờ được gửi tới, vì
   postgres_changes không có replay.
3. **Ngay cả khi rejoin thành công thì lỗ hổng vẫn còn.** Kết nối lại chỉ cho
   biết thay đổi TIẾP THEO, không bao giờ bù những cái đã lỡ — nên bắt buộc
   phải refetch ở MỖI lần join, không chỉ lần đầu.

Kiểm chứng bằng script chạy thật với server: sau khi gọi
`realtime.disconnect()`, callback trạng thái báo về `CHANNEL_ERROR` và channel
chuyển sang `errored`; kết nối lại thì có `SUBSCRIBED` lần nữa. Đáng chú ý:
supabase-js TỰ rejoin channel cũ khi socket trở lại — nghĩa là điểm 3 mới là
lỗi cốt lõi, vì code cũ không hề refetch ở lần rejoin đó.

**Sửa:** hook dùng chung `src/hooks/useRealtimeSync.ts` — báo trạng thái, thử
lại có backoff (1s, 2s, 4s, 8s, rồi 15s), dựng lại channel khi app trở lại
foreground nếu nó không còn ở trạng thái `joined`, và **gọi `onSync` ở mỗi lần
join thành công** để bù đúng lỗ hổng nói trên. Áp dụng cho `useChatMessages`,
`useAdminChatThreads` và `useNotifications` (tin nhắn mới của chuyên gia cũng
sinh một dòng `notifications`, hộp thư và badge cũ y hệt).

**Chưa đổi:** ba subscription trong `useCommunity.ts` vẫn là bản trần. Chúng
có debounce riêng và nhiều listener nên chuyển đổi nặng hơn; bảng tin lại có
sẵn kéo-để-làm-mới. Cùng lớp lỗi, để lần sau.

### Khoảng trống thừa phía trên đoạn hội thoại ngắn

Cả ba màn chat dùng `FlatList inverted` với `contentContainerStyle` chỉ có
`flexGrow: 1`. Trên danh sách đảo ngược, `justifyContent` mặc định
(`flex-start`) là ĐÁY màn hình, nên một đoạn hội thoại 4 tin nhắn bị ghim
xuống dưới cùng và chừa cả màn hình trống phía trên.

Messages, Telegram, WhatsApp đều đổ nội dung từ trên xuống và chỉ bắt đầu
cuộn khi hội thoại dài hơn màn hình. Thêm `justifyContent: 'flex-end'` (trên
danh sách đảo ngược, đó chính là ĐỈNH màn hình) cho cả ba màn. Hội thoại dài
không đổi gì: khi nội dung cao hơn khung nhìn thì `flexGrow`/`justifyContent`
không còn tác dụng, danh sách vẫn ghim ở tin mới nhất như cũ.

### Cùng ngày — tin nhắn tới nằm dưới mép ô nhập, phải tự cuộn mới thấy hết

Bên GỬI thì đúng: `submit()` gọi `scrollToOffset({ offset: 0 })` ngay sau khi
xoá ô nhập, nên bong bóng của mình luôn hiện đủ. Bên NHẬN không có gì tương
đương, và tệ hơn là danh sách được cấu hình để CỐ Ý không cuộn:
`maintainVisibleContentPosition={{ minIndexForVisible: 0 }}` bảo danh sách giữ
nguyên vị trí khi có dòng thêm vào index 0 — mà trên danh sách đảo ngược,
index 0 chính là tin mới nhất. Nên tin vừa tới rơi xuống dưới mép nhìn thấy,
phần dưới nằm sau ô nhập. `app/chat/ai.tsx` còn không khai báo prop này.

`autoscrollToTopThreshold` là nửa còn thiếu. "Top" ở đây là theo trục của
danh sách đảo ngược, tức đầu MỚI NHẤT: khi người đọc còn trong khoảng đó tính
từ tin mới nhất thì danh sách bám theo tin mới; khi họ đã cuộn lên đọc lịch
sử thì để yên. Đúng cách Messages/Telegram/WhatsApp hành xử — dính đáy trừ
khi bạn chủ động cuộn đi, và không bao giờ giật màn hình giữa lúc đang đọc.

Đặt trong `src/lib/chatListProps.ts` để cả ba màn dùng chung một giá trị
(120pt, hơn hai dòng bong bóng một chút) thay vì ba object rời dễ lệch nhau.
Đã đối chiếu mã nguồn RN 0.86: cả `MaintainVisibleScrollPositionHelper.kt`
(Android) và `RCTScrollView.m` (iOS) đều đọc `autoscrollToTopThreshold`, prop
này không bị bỏ qua thầm lặng ở nền tảng nào.

Sửa kèm: nút 👍 gửi nhanh ở cả hai màn không hề cuộn như `submit()`, nên bong
bóng của chính mình cũng rơi xuống dưới mép.

**Đã kiểm tra và KHÔNG phải sửa:** đường gửi vốn đã optimistic —
`useSendChatMessage.onMutate` chèn bong bóng vào cache ngay lập tức,
`onError` hoàn tác, `onSettled` invalidate. Cảm giác gửi tức thì đã đúng
chuẩn từ trước; chỉ nửa nhận là hỏng.

## 2026-09-16 — Ba thị trường: nội dung quản trị thôi rơi về tiếng Việt

Bốn chỗ khiến người dùng EN/MS đọc tiếng Việt, tìm ra trong đợt rà soát trước
phát hành.

**Thứ tự ưu tiên của `useAppConfig.get()` bị ngược.** Cũ:
`value_{lang} → value_vi → fallback → DEFAULTS`. Cột tiếng Việt trong database
đứng TRƯỚC chuỗi `t()` mà nơi gọi đã dịch sẵn, nên một dòng quản trị chỉ điền
tiếng Việt lại đè lên bản tiếng Anh có sẵn trong bundle. Bốn dòng `app_config`
đang thiếu `value_en` tại thời điểm rà soát, tức lỗi đang xảy ra thật.

Giờ tách theo ngôn ngữ: người đọc tiếng Việt vẫn lấy `value_vi` trước (sửa
trong WEB Admin phải có tác dụng), người đọc EN/MS lấy
`value_{lang} → fallback → value_vi → DEFAULTS`. Giữ `value_vi` ở cuối chứ
không bỏ: với khoá không có chuỗi dịch sẵn nào, tiếng Việt vẫn hơn ô trống.

**`challenges` không có chiều ngôn ngữ nào** — một cột `title`, một cột
`description`, nên banner thử thách hiện đúng chuỗi quản trị gõ vào cho mọi
thị trường, và không thể viết logic dự phòng vì không có biến thể để chọn.
Migration `202609161200` thêm `title_en/title_ms/description_en/description_ms`
(cho phép rỗng, thuần bổ sung, bản iOS 21 đang chờ duyệt không đọc tới).
`useActiveChallenge` chọn theo ngôn ngữ rồi lùi về tiếng Việt, cùng quy tắc
với bài viết chính thức. Form tạo thử thách trong WEB Admin có thêm ô EN/MS,
bỏ trống thì dùng lại bản tiếng Việt.

**Trục biểu đồ đau ghi `N1 N2 N3`** — `N` là "Ngày", cứng trong mã. Thêm khoá
`dayAbbrev` (N/D/H).

**Màn chọn quốc gia hiện thô `US/EU`, `VIET NAM`, `MALAY`** ở cả ba ngôn ngữ,
kể cả trong câu xác nhận. Các chuỗi này là KHOÁ ỔN ĐỊNH (`mapSelection`,
`marketForCountryOption`, và `profiles.country` suy ra từ chúng) nên giữ
nguyên, chỉ nhãn hiển thị được dịch. Thêm `countryOptionUS` thay vì dùng
`countryNameUS`, vì lựa chọn này gồm cả EU và Anh chứ không riêng Hoa Kỳ.

**WEB Admin giờ chỉ ra chỗ chưa dịch.** Trước đó không gì phân biệt "đã dịch"
với "vẫn đang lùi về tiếng Việt", nên khoảng trống nằm im không ai thấy. Thêm
`MissingTranslationNote` + `countMissing` vào `ui/primitives.tsx`, gắn vào
"Nội dung ứng dụng" (kèm dòng tổng "Còn N ô chưa dịch") và danh sách thử thách.

Câu chú thích cũ ở "Nội dung ứng dụng" ghi "để trống = dùng bản VN" **đã sai**
sau khi đổi thứ tự ưu tiên: để trống giờ nghĩa là app dùng bản dịch sẵn có,
chỉ khi không có mới lùi về VN. Đã sửa lại cho đúng.

Đo trước khi sửa nên tránh được hai việc thừa: 13/14 ngày "thiếu nhãn nội dung
thêm tiếng Anh" thực ra là **chưa bật** tính năng đó cho thị trường UK/ML (0/14
ngày có link), và màn đó đã hiện "Đang ẩn" theo từng thị trường rồi. Hai chiến
dịch upsell thiếu bản dịch là bản thử từ 03/09, đã gửi xong, và màn đó nay tự
dịch nháp EN/MS khi tạo.

Còn để lại có chủ ý: tên giai đoạn, tên sản phẩm vẫn lùi về tiếng Việt khi
chưa dịch — hiện cả hai bảng đều đã dịch đủ (0 thiếu), nên chưa cần chỉ báo.

### IAP Android: ba lỗi nhỏ trong luồng mua (2026-09-26)

Chủ dự án nhờ rà lại IAP trên Android sau khi giao dịch thật đầu tiên chạy
được. Ba thứ sửa ở đây đều **không phải lỗi chặn mua** — chúng nằm ở chỗ app
nói gì với khách khi có chuyện xảy ra.

**1. Bấm "Huỷ" ở màn Google cũng bị báo lỗi.** `onPurchaseError` đổ mọi lỗi
vào một câu duy nhất, "Không thể hoàn tất giao dịch. Vui lòng thử lại." — kể
cả khi khách chủ động đóng màn thanh toán. Đóng màn là một quyết định, không
phải hỏng. `react-native-iap` có sẵn mã `ErrorCode.UserCancelled`; giờ gặp mã
đó thì im lặng.

**2. Thanh toán chờ xử lý bị coi là thất bại.** Google có trạng thái "pending"
cho các cách trả tiền chậm (chuyển khoản, trả tại quầy): đơn đã tạo nhưng tiền
chưa về. `verify-google-purchase` gộp nó chung với "canceled" và trả 400, nên
khách thấy báo lỗi dù tiền có thể về sau đó, và không có gì kiểm tra lại. Giờ:

- Hàm trả `{ ok: false, pending: true }` với mã **200**, không phải 4xx —
  `supabase-js` quy mọi phản hồi non-2xx về một `FunctionsHttpError` chung,
  nên để 4xx là app không phân biệt được "đang chờ" với "hỏng".
- App hiện câu "Google đang xử lý thanh toán…" màu cảnh báo, **không** gọi
  `finishTransaction` (giao dịch chưa xong thì vẫn còn trong tài khoản).
- Thêm một lần **dò lại im lặng**: mở màn paywall là hỏi Google xem tài khoản
  còn giao dịch nào chưa ghi nhận không, có thì xác minh luôn. Cùng đường này
  vá nốt trường hợp app bị tắt giữa lúc trả tiền và lúc xác minh. Im lặng có
  chủ ý — khác nút "Khôi phục giao dịch" do khách bấm nên phải trả lời.
  Mỗi mã giao dịch chỉ xác minh một lần mỗi lần mở màn, nếu không màn hình sẽ
  quay vòng.

**3. Khôi phục sau khi đã hoàn tiền báo mở khoá nhưng vẫn khoá.** Hàm chỉ hỏi
"đã có dòng của chính người này chưa" rồi trả `ok`, không nhìn cờ `revoked_at`
mà `sync-voided-purchases` đã đặt. Kết quả: màn xanh "Đã mở khoá" chồng lên
một lộ trình vẫn đang khoá. **Quyền truy cập không đổi** — hoàn tiền thì phải
khoá, đó mới là điều đúng; chỉ câu trả lời là sai. Giờ trả
`{ ok: false, revoked: true }` và app nói thẳng: giao dịch đã được hoàn tiền,
muốn xem tiếp thì mua lại.

Nhân đây, một hiểu nhầm đáng ghi lại: **"Khôi phục giao dịch" không trừ tiền
lần nữa.** Nó chỉ đọc lại những gì tài khoản Google đã sở hữu và xin cấp lại
quyền — dành cho người cài lại app, đổi máy, hoặc giao dịch chưa kịp ghi nhận.
Sau khi hoàn tiền thì khách không còn sở hữu gì để khôi phục, nên mở khoá ở đó
là cho không nội dung. Muốn xem tiếp là mua lại qua nút "Mở khoá ngay".

Tương thích ngược: bản app đang chạy ngoài kia gặp `ok:false` sẽ hiện câu lỗi
chung như trước với trường hợp 2, và với trường hợp 3 thì hiện câu lỗi chung
thay vì màn "đã mở khoá" sai — dở hơn bản mới nhưng vẫn hơn hiện trạng.

### Rà lần hai: hai lần xác minh cùng một giao dịch (2026-09-26)

Rà lại IAP sau khi sửa ba lỗi ở mục trên thì thấy **chính bản sửa đó mở ra một
đường đâm nhau**: lần "dò lại im lặng" mới thêm có thể gửi đúng giao dịch mà
`onPurchaseSuccess` đang gửi — cửa hàng đưa cùng một giao dịch cho app hai lần,
một lần qua callback mua, một lần qua danh sách giao dịch của tài khoản.

Nếu hai lần gọi chồng lên nhau, một lần ghi được, lần kia đụng chỉ mục duy nhất
`phase_purchases_google_purchase_token_key` và hàm trả **500** kèm câu lỗi của
Postgres — tức là khách vừa trả tiền xong, quyền đã được ghi, mà màn hình báo
"Không thể hoàn tất giao dịch". Vá cả hai đầu:

- **App**: nhớ mã giao dịch đã gửi đi (`verifiedTokensRef`), gửi một lần mỗi
  lần mở màn. Chỉ nhớ **sau** khi đã qua kiểm tra "đang chờ thanh toán", nếu
  không một giao dịch pending sẽ bị đánh dấu là đã gửi và lúc tiền về sẽ không
  ai dò lại nữa.
- **Máy chủ**: lỗi `23505` không còn là 500. Đọc lại dòng vừa bị người kia ghi:
  cùng chủ thì trả thành công (hoặc `revoked` nếu đã hoàn tiền), khác chủ thì
  vẫn là `transaction_already_claimed`.

Ràng buộc duy nhất ở DB vốn đã đúng và đó là thứ đã chặn dòng trùng — chỗ sai
chỉ là cách hàm diễn giải lỗi đó.

**Đã soát mà không sửa, có lý do:**
- **Roadmap nháy khoá một nhịp** khi dữ liệu mua chưa về: `lockedPhaseIds` coi
  phase là khoá khi chưa biết. Đây là chiều an toàn — chiều ngược lại sẽ loé
  nội dung đã trả tiền cho người chưa mua. Để nguyên.
- **Đổi tài khoản**: mã giao dịch gắn chặt với người mua đầu tiên (đúng), nhưng
  người đăng nhập bằng tài khoản khác rồi bấm khôi phục chỉ nhận câu lỗi chung.
  Cần một câu riêng "giao dịch này thuộc tài khoản khác" — chưa làm, chờ ý chủ
  dự án.
- **Nội dung vẫn không chặn ở phía máy chủ**: `program_days` cho đọc công khai
  và thời gian chờ 49 giờ tính theo đồng hồ máy. Vẫn như đã ghi hôm qua.

### Rà lần ba: hai đường lỗi còn lại của Play (2026-09-26)

Hai mã lỗi `react-native-iap` có thể trả về mà app chưa xử lý, đều rơi vào câu
"Không thể hoàn tất giao dịch" chung chung:

**`deferred-payment`** — đây là **cách thứ hai** Play nói "trả tiền sau". Lần
trước mới xử lý một đường: giao dịch được trao cho app với trạng thái pending.
Nhưng với một số cách thanh toán, Billing trả lời ngay lời gọi mua bằng mã lỗi
này chứ không trao giao dịch nào. Cùng ý nghĩa, giờ cùng một câu: "Google đang
xử lý thanh toán…".

**`already-owned`** — Play nói tài khoản đã sở hữu sản phẩm. Trước đây thành
ngõ cụt: app báo lỗi, khách bấm mua lại thì Play lại từ chối vì đã sở hữu, lặp
vô hạn. Mà đúng ra đây không phải lỗi thanh toán — tiền đã trả rồi, chỉ là bản
ghi phía ta chưa có (xác minh đứt giữa chừng, hoặc mua bằng lần đăng nhập
khác). Giờ app tự chạy đúng thao tác của nút "Khôi phục giao dịch": hỏi Play
danh sách giao dịch của tài khoản rồi xác minh, nên kết cục là mở khoá chứ
không phải bế tắc.

**Đã đo, không có vấn đề:** bản build kéo theo `com.android.billingclient`
**9.1.0** (qua `openiap-google` 3.3.2) — đọc từ báo cáo hợp nhất manifest của
lần build release gần nhất, không phải đoán từ package.json. Google đang yêu
cầu tối thiểu bản 7, nên không có rủi ro bị từ chối khi nộp bản mới.

**Tìm thấy, chưa sửa — chờ chủ dự án quyết:**

- **Khoá "mở" khi chưa biết.** `lockedPhaseIds` trong `roadmap.tsx` trả về tập
  rỗng khi truy vấn `phase_promos` chưa về **hoặc lỗi**, nghĩa là trong khoảng
  đó không giai đoạn nào bị khoá. Với người chưa mua mà lịch đã quá ngày 14,
  ngày 15–28 hiện ra và bấm được. Bình thường chỉ là một nhịp chớp, nhưng nếu
  truy vấn đó **hỏng** (mạng chập chờn, dữ liệu ngày vẫn còn trong bộ đệm) thì
  mở suốt phiên. Cách sửa gọn: nhớ lại danh sách giai đoạn tính phí đã biết
  trên máy, để một lần hỏi hỏng không bị hiểu thành "không có gì phải trả tiền".
- **Cửa sổ 800ms của nút khôi phục** có thể trả lời "không tìm thấy giao dịch"
  sớm hơn lúc danh sách kịp về trên máy chậm. Tự lành ngay sau đó (phần dò lại
  sẽ xác minh), nên chưa đụng vào con số đã được cân.
- **Đổi tài khoản**: vẫn chỉ có câu lỗi chung.

### Không biết thì phải khoá, chứ không phải mở (2026-09-26)

Vá lỗ hổng ghi ở mục trên. `usePhaseLockRequirements` hỏi `phase_promos` xem
giai đoạn nào phải trả tiền; khi **hỏng**, react-query để `data` là undefined,
và mọi chỗ kiểm tra đọc đúng ý ngược lại: "không giai đoạn nào phải trả tiền".
Một lần mạng chập là ngày 15–28 mở cho người chưa mua, suốt phiên đó — mà dữ
liệu ngày vẫn còn trong bộ đệm nên màn hình trông vẫn bình thường.

**Hai lớp vá:**

1. **Nhớ câu trả lời gần nhất trên máy** (`AsyncStorage`, khoá theo nền tảng vì
   cột sản phẩm khác nhau). Hỏi thành công thì ghi đè; hỏi hỏng thì dùng lại
   danh sách đã biết thay vì trả về rỗng. Chỉ giữ những giai đoạn màn hình đang
   hỏi, phòng khi một giai đoạn đã bị xoá. Bản ghi hỏng thì bỏ qua và báo lỗi
   thật như cũ. Ghi là "bắn đi rồi quên" — đĩa đầy không được phép làm hỏng một
   lượt hỏi đã thành công.
2. **Giữ khung xương chờ trên Roadmap** cho tới khi danh sách đó trả lời. Trước
   đây trong lúc chờ, màn hình vẽ luôn các ngày với `lockedPhaseIds` rỗng —
   chớp một nhịp, nhưng bấm được. Thêm một nhịp chờ rẻ hơn một nhịp lộ nội dung
   chưa bán. Phải dời `useSteadyLoading` xuống dưới chỗ khai báo truy vấn khoá;
   hook vẫn gọi vô điều kiện nên thứ tự hook không đổi.

Hướng vá chọn theo nguyên tắc: **khi chưa biết thì nghiêng về khoá**. Màn hình
ngày (`app/day/[dayId].tsx`) vốn đã chờ dữ liệu khoá trước khi quyết định, giờ
nó cũng được hưởng phần nhớ trên máy — hỏi hỏng không còn nghĩa là mở.

Chưa làm: câu thông báo riêng cho trường hợp **giao dịch thuộc tài khoản khác**.
Chỗ đó `supabase-js` gộp mọi phản hồi non-2xx thành một lỗi chung, nên muốn
phân biệt thì hàm phải trả 200 kèm cờ riêng — tức là sửa máy chủ và deploy thêm
một lần nữa, chờ chủ dự án.

### Làm theo cách chuẩn: đọc thẳng kết quả, đọc thẳng mã lỗi (2026-09-26)

Chủ dự án: "cách nào chuẩn nhất, phổ biến nhất thì làm". Hai chỗ trong luồng
IAP đang tự chế trong khi cả hai thư viện đều có đường chính thức.

**1. Khôi phục giao dịch: dùng API trả về danh sách, bỏ hẹn giờ.** Hàm
`getAvailablePurchases` **của hook** chỉ làm mới state phản ứng và trả về
`Promise<void>` — nên code cũ phải đặt hẹn 800ms rồi đoán "quá hạn thì coi như
không có giao dịch nào", tức là đua giữa một hẹn giờ và một lượt vẽ lại. Bản
**mệnh lệnh** cùng tên (export ở gốc thư viện) **trả về thẳng mảng giao dịch**,
và ví dụ trong tài liệu của chính thư viện là: lấy danh sách → xác minh trên
máy chủ → `finishTransaction`. Đã viết lại theo đúng mẫu đó.

Gọn hơn hẳn: bỏ được `availablePurchases`, effect tiêu thụ nó, `restoreRequestedRef`
và `verifiedTokensRef`. Cả nút "Khôi phục", lần dò im lặng lúc mở màn, và nhánh
"đã sở hữu" giờ đi chung một hàm `claimOwnedPurchase({ announce })` — `announce`
phân biệt ai hỏi: người bấm nút thì phải trả lời dù có hay không, lần dò im
lặng thì không nói gì khi không có gì. Đường đua "xác minh hai lần cùng lúc"
vá hôm qua cũng biến mất về mặt cấu trúc (phía máy chủ vẫn giữ phần chịu lỗi
23505, vì nó đúng trong mọi trường hợp).

**2. Đọc mã lỗi thật của edge function.** `supabase-js` gộp mọi phản hồi non-2xx
thành một `FunctionsHttpError` với câu chung — nhưng **nó giữ nguyên `Response`
ở `error.context`**, nên mã lỗi hàm gửi về vẫn đọc được:
`await error.context.clone().json()`. Đây là cách chuẩn, và nó xoá luôn lý do
hôm qua phải trả 200 kèm cờ riêng.

Nhờ vậy trường hợp **giao dịch thuộc tài khoản khác** (409
`transaction_already_claimed`) có câu riêng: "Giao dịch này đã gắn với một tài
khoản TheraHOME khác. Hãy đăng nhập đúng tài khoản đã mua." Trước đó là "thử
lại" — lời khuyên vô nghĩa, vì thử lại không bao giờ qua và mua lại thì Play
chặn vì đã sở hữu. **Không phải sửa máy chủ, không phải deploy thêm.**

**Hai mục chuẩn khác, cân nhắc rồi KHÔNG làm:**
- **Đối chiếu giao dịch lúc mở app** (Google khuyến nghị gọi
  `queryPurchasesAsync` ở `onCreate`/`onResume`). Ở đây quyền sở hữu nằm trên
  máy chủ và bền, còn màn paywall đã đối chiếu đúng lúc khách nhận ra vấn đề —
  giai đoạn khoá thì thẻ mời mua nằm ngay đó, bấm một cái là chạy. Đổi lại,
  mở kết nối Billing ngay lúc khởi động app là thứ rủi ro nhất có thể ship khi
  không test được trên máy thật.
- **`obfuscatedAccountId`** khi gọi mua (Google khuyến nghị, giúp tín hiệu
  chống gian lận và tra cứu đơn). Nó sửa đúng lời gọi lấy tiền, mà lợi ích gần
  như bằng 0 khi mã giao dịch đã được gắn chặt với người mua ở phía máy chủ.
  Để dành cho lần nào có máy thật để thử.

### Thu hồi khi Apple hoàn tiền (2026-09-29)

Android có lưới chắn hoàn tiền từ 25/09, iOS thì chưa — nên nếu bật bán trên
iOS trước khi làm việc này, đúng cái lỗ hổng vừa bịt bên Google sẽ mở lại bên
Apple: khách mua, xem hết, xin hoàn tiền, `revoked_at` vẫn trống và nội dung
vẫn mở. `sync-apple-refunds` lấp chỗ đó.

**Vì sao hỏi từng giao dịch chứ không nhận thông báo đẩy của Apple.** Apple
không có endpoint kiểu "liệt kê mọi đơn đã hoàn" như `voidedpurchases` của
Google. Đường đẩy là App Store Server Notifications V2, nhưng mỗi thông báo là
một JWS phải xác thực chuỗi chứng chỉ x5c ngược về CA gốc của Apple mới tin
được — một endpoint công khai có quyền thu hồi truy cập là thứ phải làm đúng
tuyệt đối, mà lại chưa thể test cho tới khi iOS bán thật. Trong khi đó ta đã
giữ sẵn danh sách giao dịch còn hiệu lực trong bảng của mình, số lượng ít, và
Apple trả lời "đơn này bị hoàn chưa" qua đúng App Store Server API mà
`verify-apple-purchase` đang dùng. Nên: hỏi bằng khoá của mình, trên danh sách
của mình. Cùng hình dạng và cùng nhịp ngày với tác vụ bên Google — một cách xử
lý hoàn tiền, không phải hai.

**Ba chi tiết đáng ghi:**
- **Đọc bảng của mình trước, gọi Apple sau.** Chưa có giao dịch iOS nào thì hàm
  trả về ngay, chưa đụng tới bốn secret `APPLE_*`. Nhờ vậy lên lịch được **ngay
  bây giờ** dù chủ dự án chưa tạo khoá App Store Server API — nó chạy mỗi sáng
  và không làm gì cả, thay vì lỗi mỗi sáng.
- **Tra cứu hỏng thì không thu hồi.** Apple không trả lời (mạng, giới hạn gọi,
  giao dịch sandbox cũ) thì đếm vào `unknown` và để nguyên quyền. Thu hồi khi
  chưa biết là lấy mất nội dung của người đã trả tiền — sai chiều.
- **Lấy đúng mốc thời gian Apple báo** (`revocationDate`) làm `revoked_at`, chứ
  không phải `now()`. Bên Google buộc phải dùng `now()` vì `voidedpurchases`
  là một dòng sự kiện; Apple thì nói thẳng lúc nào.

Lịch: 03:40 UTC (10:40 giờ Hà Nội), lệch 20 phút sau tác vụ Google để hai cái
không đụng nhau. Dùng chung secret trong Vault và chung RPC `cron_secret_matches`.

**Đã deploy và lên lịch cùng ngày**, sau khi chủ dự án đồng ý. Kiểm tại chỗ:
gọi đúng câu lệnh mà pg_cron sẽ gọi → `200 {"ok":true,"checked":0,"revoked":0,
"unknown":0}`; gọi không kèm khoá bí mật, và gọi với khoá sai → cả hai đều
`401 unauthorized`. Hàm để `verify_jwt = false` (pg_cron không gửi Authorization)
nên chính lớp kiểm khoá này là thứ giữ cửa — vì vậy phải thử cả hai chiều.

### Bật IAP trên iOS để test sandbox — build 22 (2026-09-29)

Chủ dự án đã tạo đủ bốn sản phẩm non-consumable trong App Store Connect
(`ai.therahome.{neckplus,neckpro,backplus,backpro}.phase3unlock`, trạng thái
Prepare for Submission), Paid Apps Agreement đã Active, và bốn khoá
`APPLE_*` đã nằm trong Supabase. Nên iOS đã đủ điều kiện để mua thử.

**Ba việc phía mình:**

1. `phase_promos.apple_product_id` của Giai đoạn 3 = `ai.therahome.neckplus.phase3unlock`.
   Trước đó đang trống — nghĩa là dù cờ có bật, iOS vẫn không khoá gì.
2. `IAP_ENABLED_IOS = true`, build number 21 → 22. Nhớ bump **ba chỗ**:
   `app.json`, `ios/TheraHOME/Info.plist` (`CFBundleVersion` mới là nguồn thật
   mà bản archive đọc), và `CURRENT_PROJECT_VERSION` ở hai config trong pbxproj.
   Chỉ `app.json` được git theo dõi vì `ios/` nằm trong .gitignore.
3. **`verify-apple-purchase` được kéo về ngang hàng với bản Google.** Đối chiếu
   bản đang chạy với mã nguồn thì giống hệt — nhưng nó vẫn thiếu hai thứ mà bản
   Google đã có từ 26/09:
   - Giao dịch đã bị thu hồi (hoàn tiền) vẫn trả `ok: true`, tức là màn xanh
     "Đã mở khoá" chồng lên một lộ trình vẫn khoá. Giờ trả `revoked: true`.
   - Hai lần xác minh cùng một giao dịch đâm nhau ở chỉ mục duy nhất
     `apple_transaction_id` thì trả 500. Giờ đọc lại dòng vừa bị ghi và coi là
     thành công.
   Đáng ghi: bản Apple này viết trước, bản Google chép theo — nên mọi sửa chữa
   học được ở bên Google đều phải hỏi lại "bên Apple đã có chưa".

**Mua trong TestFlight là giao dịch sandbox** — không mất tiền, dùng chính
Apple ID của người test, không cần tạo tài khoản sandbox riêng. Hàm xác minh
đã thử lần lượt máy chủ production rồi mới tới sandbox của Apple, nên cùng một
mã chạy được cho cả hai môi trường.

**Một hệ quả có chủ ý:** từ bản 22 trở đi, người dùng iOS nào đã qua ngày 14 sẽ
thấy Giai đoạn 3 bị khoá thay vì mở free như hiện nay (đo được 4 người, chưa ai
xem ngày nào của giai đoạn 3).

### Giai đoạn có bán thì lịch không được quyết định nữa (2026-09-29)

Phát hiện khi dựng tài khoản test cho iOS: đặt ngày kích hoạt lùi 20 ngày thì
sau khi mua, ngày 17–20 mở ngay — luật chờ 49 giờ không hề có tác dụng. Lý do:
cơ chế cũ cho mở mọi ngày thoả `day_number <= elapsed + 2`, mà với người đã bỏ
tập lâu thì những ngày đó đã "tới hạn" theo lịch từ trước.

Nghĩa là hàng rào chống mua-xem-hết-rồi-đòi-hoàn-tiền **hở đúng với nhóm dễ làm
việc đó nhất**: người bỏ tập lâu rồi quay lại mua. Đo hôm nay: **18 trong 86 lộ
trình** đã qua ngày 15, **5 lộ trình đã qua ngày 28** — nhóm 5 này mua là nhận
trọn 14 ngày ngay lập tức, không chờ giây nào.

**Luật mới, một câu:** giai đoạn nào có bán thì **chỉ** luật giao dịch quyết
định; lịch không có tiếng nói. Giai đoạn miễn phí giữ nguyên luật lịch như cũ.

Sửa ở ba nơi, cùng một ý:
- `mark_day_watched`: hỏi `phase_promos` xem giai đoạn có mã sản phẩm không; có
  thì bắt buộc `v_bought_open` (hoặc tài khoản duyệt app), không thì dùng lịch.
  **Kèm theo một lỗ hổng lặng lẽ khác được bịt:** trước đây hàm này tin app sẽ
  giấu giai đoạn tính phí khỏi người chưa mua — giờ chính máy chủ từ chối.
- `roadmap.tsx`: gom hai nhánh rải rác thành một vị từ `dayBlocked`, dùng chung
  cho cả nút bấm lẫn `useRequestDay`.
- `day/[dayId].tsx`: `dayOpenable`, `progressLocked`, `canRecordWatch` cùng đi
  theo `paidPhase`. Ngày **đã xem rồi vẫn mở** — không lấy đi thứ khách đã hoàn
  thành. Tài khoản duyệt app vẫn miễn trừ.

`useRequestDay` đổi tham số từ `isBoughtDayOpen` sang `isDayBlocked`: người gọi
biết nhiều hơn cái ngày tự nó biết, nên để người gọi quyết định. Không truyền
gì thì vẫn là luật lịch (màn Home).

**Cách vá hàm SQL cũng đáng ghi:** migration không khai báo lại cả hàm mà đọc
`pg_get_functiondef` rồi `replace` đúng hai đoạn, và **báo lỗi nếu không tìm
thấy neo**. Hàm dài ~90 dòng, phần lớn là streak/adherence/thông báo mốc —
chép tay lại toàn bộ chỉ để đổi một khối `if` là cách dễ làm sai nhất.

Kiểm bằng dữ liệu thật, năm tình huống: tester iOS ngày 16 mở / ngày 17 khoá
(đang chờ 49h); Android đã qua hạn chờ ngày 28 mở; **khách bỏ tập chưa mua ngày
17 khoá** (trước đây mở); khách đó ngày 5 miễn phí vẫn mở.

**Nửa máy chủ có hiệu lực ngay, nửa app thì phải chờ build.** Máy chủ từ chối
ghi nhận tiến độ, nhưng bản app cũ vẫn cho *xem* video những ngày đó — nên lỗ
hổng chỉ đóng hẳn sau khi bản mới tới tay khách.

### Tuân thủ: đếm những ngày đã tới lượt, và không bao giờ đứng yên nữa (2026-10-01)

Sau khi sửa cột "Ngày" ở Admin thì lộ ra chuyện thứ hai: **Nguyen Hoang Anh Minh
tới ngày 14, tập 2 buổi, vẫn ghi 100%**. Tung Van Phan ngày 10, tập 1 buổi,
cũng 100%.

**Nguyên nhân không phải công thức sai mà là nó chỉ chạy một nửa thời gian.**
Phép tính nằm ngay trong `mark_day_watched`, nên nó chỉ được tính lại **lúc có
người xem xong một ngày**. Ai bỏ tập thì con số đóng băng ở lần cuối cùng họ
còn chăm: tập 2/2 ngày → 100%, rồi mười hai ngày trôi qua mà mẫu số không ai
cộng thêm.

**Công thức mới, nói bằng một câu:** trong những ngày **thực sự tới lượt** của
người này, họ hoàn thành bao nhiêu?

- Giai đoạn miễn phí: một ngày tới lượt khi lịch chạm tới nó.
- Giai đoạn **tính phí**: chỉ tới lượt nếu đã mua, và theo đúng luật giao dịch
  (hai ngày đầu ngay, phần còn lại sau thời gian chờ). Nhờ vậy **không mua Giai
  đoạn 3 không bao giờ làm tụt điểm của ai** — nếu không thì mọi khách cũ sẽ
  tự động xấu đi vào ngày mình bật bán, một kiểu phạt người ta vì không chịu
  trả tiền.
- Ngày nghỉ không phải bài tập của ai, nên bỏ khỏi cả tử số lẫn mẫu số.
- Chặn trần 100: giai đoạn đã mua mở được những ngày lịch chưa tới, không ai
  nên đọc thấy 130%.

**Ba thay đổi:**
1. `adherence_pct_for(user_program_id)` — **một định nghĩa duy nhất**, dạng hàm
   SQL. `mark_day_watched` giờ gọi nó thay vì mang bản sao riêng.
2. Chạy lại cho toàn bộ 103 lộ trình ngay lập tức.
3. Tác vụ `recompute-adherence-daily` lúc 10:00 sáng mỗi ngày (giờ VN). Mẫu số
   lớn lên theo lịch dù khách có mở app hay không — đó chính là lý do con số
   cũ nói dối, nên phải có người tính lại hằng ngày.

**Tác động, đo trên dữ liệu thật:** trung bình 55% → **26%**. 57 lộ trình giảm,
**0 lộ trình tăng**, 46 giữ nguyên. Khách chăm chỉ không mất gì: Tuan HoKhac
100→100, Khanh 100→100, Hùng 93→93. Người tụt là người đáng tụt: tập 1 buổi rồi
nghỉ, trước ghi 100%, giờ ghi 5–13%.

**Không cần build app.** Cả app lẫn Admin đều đọc cột `adherence_pct`, và cột
đó giờ đúng. Nhưng lưu ý: màn Hồ sơ trong app **có hiện con số này cho khách**,
nên nhiều người sẽ thấy phần trăm của mình tụt hẳn trong lần mở app tới.

### Admin hiện phân số đứng sau phần trăm (2026-10-01)

"1/14 ngày tới lượt" nói rõ hơn "7%": nhìn phân số là biết ngay phải gọi điện,
còn phần trăm thì phải nghĩ một nhịp. Chỉ sửa web, **không đụng app** — đúng
yêu cầu của chủ dự án là không build lại.

**Điểm đáng ghi là chỗ lấy số.** Phân số phải khớp tuyệt đối với phần trăm nằm
cạnh nó, mà phần trăm thì tính từ tập "ngày đã tới lượt" với đủ luật giai đoạn
tính phí. Đếm lại bằng TypeScript ở web là tự tạo bản sao thứ hai của luật mở
khoá — lần đổi luật tiếp theo là hai bên lệch nhau. Nên tách
`available_day_ids_for()` ra thành một hàm riêng, `adherence_pct_for()` viết
lại để dùng nó, và thêm `admin_adherence_parts()` trả về cả ba con số cho toàn
bộ lộ trình trong một lượt gọi. Một định nghĩa, ba nơi dùng.

Hàm mới là **staff-only**: nó trả về dữ liệu của toàn bộ khách hàng, mà web
Admin không giữ khoá service — nó gọi bằng phiên đăng nhập của chính admin/CSKH.
Đã thử gọi bằng khoá công khai: trả về `not_authorized`.

Nhân tiện bỏ luôn đoạn đếm theo trang viết hôm trước — một lượt gọi RPC thay
cho vòng lặp phân trang, và database đếm thì không bị cắt bớt.

Kiểm: viết lại `adherence_pct_for` xong, 0 lộ trình lệch so với giá trị đang
lưu. Ví dụ Admin sẽ hiện: Hùng "93% · 13/14", Hung Vu "71% · 10/14",
Tung Van Phan "10% · 1/10" (anh này mới tới ngày 10 nên mẫu số là 10, không
phải 14).

## Voice calling to the CSKH line (2026-10-11)

"Gọi CSKH" in the `chat/human` header. One customer rings one shared support
line; CSKH answers on their own phone, in the app.

**Why LiveKit, and why free tier.** The three candidates were ZEGOCLOUD,
Agora and LiveKit. ZEGOCLOUD's per-minute price is the cheapest in the middle
band, but its ready-made Call Kit (the part that rings) rides on ZIM, whose
Signaling plan is **US$99/month** — and that $99 buys exactly the pieces this
repo already has: a Realtime channel and a push pipeline. Agora has the most
generous recurring free tier for pure voice (10,000 minutes/month vs
LiveKit's 5,000). LiveKit won on two things neither of the others offers: the
client components are open source so there is no "pay or build your own UI"
fork in the road, and it can be self-hosted later on a VPS **without changing
a line of client code**, which is the only real escape from a per-minute
vendor. See docs/manual-setup.md for what the free tier actually buys.

**The one rule the whole design turns on.** LiveKit bills every minute a
participant is *connected to a room*, free tier included. So nobody may sit in
a room waiting. Ringing happens entirely on a Postgres row + Realtime (free);
the room is joined only when `status` becomes `accepted`. This is enforced in
three places so no single bug can start the meter: the client only connects on
`accepted`, the `livekit-token` function refuses to mint a token for any other
status, and the call screen disconnects on unmount rather than on a status
change (so a swipe-back or a hardware-back also releases the room, not just
the red button). The naive version of this feature — CSKH's app joining a
room to "listen for calls" — would burn 14,400 minutes a month doing nothing,
roughly 3× the entire free tier.

**One line, one agent.** Enforced by a partial unique index, not an
application check; see `calls` in docs/backend.md for why a read-then-insert
loses the race and how `holds_line` keeps App Review accounts exempt.

**Ringing without a $99 plan, honestly scoped.** CSKH's phone is rung two
ways: a modal over whichever staff tab they are on (Realtime, instant, free)
and a push on its own Android channel with iOS `timeSensitive` for when the
app is not in the foreground. What this deliberately does **not** do is a
native ring over a locked screen — that needs CallKit + VoIP push on iOS and
a full-screen intent on Android, which is several days of native work for a
support line whose phone sits with the app open during working hours. The
push is the out-of-hours path; tapping it lands on the same call screen.

**Things that bit during the build, recorded so they don't bite again:**

- The `useCallTerminator` "end this call exactly once" guard was first a
  boolean. That is correct on the call screen, which unmounts between calls,
  and wrong in `IncomingCallSheet`, which stays mounted for the staff's whole
  session: declining one call latched the flag and would have silently
  swallowed the decline of every call after it. It is now keyed by call id.
- Connecting to the room is guarded by a ref, not by the `media` state. Two
  renders can both read `media === 'idle'` before the first `setState` lands,
  and joining twice under the same identity makes LiveKit evict the first
  participant — which the user experiences as the call dropping the instant
  it connects.
- `revoke ... from public, anon` did not keep `expire_stale_calls` off the
  REST API; a default privilege re-grants EXECUTE to `authenticated` on new
  public functions. Caught by the database linter right after shipping, fixed
  by `202610111030_voice_calls_revoke_janitor_from_clients.sql`.
- Four icon names (`phone-off`, `mic`, `mic-off`, `headphones`) were missing
  from `src/components/icons/Icon.tsx`'s map and would have silently rendered
  the placeholder circle — including on the hang-up button.
- The native modules are required lazily (`src/lib/livekit.ts`). A top-level
  import would throw while the JS bundle is still evaluating on any build made
  before they were added, taking the whole app down on launch for a feature
  the user may never open.
- **`expo-image-picker`'s `microphonePermission: false` silently deleted the
  mic permission.** Adding `android.permission.RECORD_AUDIO` to
  `android.permissions` in app.json was not enough: that plugin option emits
  `<uses-permission android:name="...RECORD_AUDIO" tools:node="remove"/>`,
  which wins regardless of who declared the permission. The first prebuild
  after the feature was written produced a manifest with the mic permission
  REMOVED — a build that compiles, installs, rings, connects, and then has no
  audio, with nothing in the logs pointing at the manifest. Fixed by giving
  that option a real string instead of `false`.
  `cameraPermission` stays `false` deliberately: the call is audio-only, so no
  CAMERA permission in the manifest is a third lock on that, alongside the
  token's `canPublishSources: ['microphone']` and the client never asking for
  a camera track.
  Lesson for any future permission here: after changing `app.json`, re-run
  `npx expo prebuild --platform android --clean` and grep the generated
  manifest for `tools:node="remove"` — the app.json array is a request, not
  the result.

### Finishing pass (2026-10-11, same day)

Two gaps closed after the first build went on a device.

**Missed calls were invisible.** The `calls` row existed but no screen read
it, so a customer ringing an unattended line left no trace for anyone. Every
terminal status now writes a line into that customer's human chat thread
(`log_call_to_thread`), which puts it at the top of CSKH's conversation list
with an unread badge and no new UI. Chat thread, not the `notifications`
table: the staff shell's Thông báo tab turned out to be a broadcast composer
rather than an inbox, so a notification row there would never have been seen
by anyone.

**Staff push had been reaching nobody — since before this feature.**
Verified on the live database: `dispatch-push` resolved 0 recipients while 3
accounts could actually answer. It filtered `web_access_contacts.roles`, but
every enabled, claimed contact row on this project carries an empty roles
array; the accounts are staff through `profiles.account_type`, which only
`current_web_roles()` knew about. So the existing "Tin nhắn hỗ trợ mới" push
had been silently dropping, and the new call push copied the same query and
the same bug. `staff_user_ids()` is now the one place that answers it and
both paths read it.

A third thing worth recording because the test, not the code, was wrong
twice: a direct `UPDATE calls ...` run while impersonating `authenticated`
silently affects zero rows, because the table deliberately has no UPDATE
policy. And several inserts inside one transaction share `now()`, so
`order by created_at desc limit 1` picks arbitrarily among them — use `ctid`
or read each row back by id when verifying inside a single transaction.

### Apple rejected build 25 — ITMS-90683 (2026-10-11)

Upload succeeded, then Apple's automated scan bounced it:

> ITMS-90683: Missing purpose string in Info.plist … must contain an
> `NSCameraUsageDescription` key

**The audio-only design did not survive contact with Apple's binary scan.**
The app never opens a camera, the LiveKit token forbids a video track, and
no camera permission was declared anywhere — but `LiveKitWebRTC.framework`
*links* camera APIs, and the scan reads the binary, not the intent. Any app
embedding WebRTC needs the purpose string whether or not it uses a camera.

So iOS now ships `NSCameraUsageDescription`, worded to say plainly that the
app does not use the camera. It is inert: iOS shows a purpose string only
when something actually requests that hardware, and nothing here does. The
locks that still bite are the token's `canPublishSources: ['microphone']`
(server-side, decisive), the client never creating a video track, and
Android — which is not subject to this scan — still carrying
`<uses-permission android:name="…CAMERA" tools:node="remove"/>`.

**And the same app.json trap fired a second time.** Setting
`ios.infoPlist.NSCameraUsageDescription` did nothing: `expo-image-picker`'s
`cameraPermission: false` strips the key afterwards, exactly as its
`microphonePermission: false` had stripped Android's RECORD_AUDIO earlier the
same day. The plugin option is the only source that reaches the built
Info.plist, so the string lives there now, with a byte-identical copy left in
`ios.infoPlist` so it cannot matter which one wins.

The rule, now proven twice: **app.json's permission arrays are a request, not
the result.** After any permission change, re-run prebuild for BOTH platforms
and read the generated `Info.plist` / `AndroidManifest.xml` back. A rejected
upload also consumes its build number — 25 is burned, this went up as 26.

### Two-way calling, video, and a ringtone (2026-10-11)

The owner tested the first cut and named three gaps, all real: no ringing
sound, no way for CSKH to call OUT, and no video. "Tham khảo messenger/zalo
để làm đủ chức năng."

**A correction that changed the decision.** The audio-only choice was argued
here on cost, quoting US$0.99 vs $3.99 per 1,000 participant-minutes. That is
ZEGOCLOUD's and Agora's pricing, not LiveKit's — **LiveKit Cloud bills
connection minutes regardless of media type.** Video costs bandwidth, the
free tier's other limit, and the two limits land in roughly the same place:
5,000 minutes ≈ 2,500 1-1 call-minutes, and 50GB ≈ 2,800 call-minutes of
720p. So video was nearly free all along and the restriction was mostly
mistaken. `adaptiveStream` and `dynacast` are enabled for video calls to keep
the bandwidth side honest.

**The data model was the real gap.** It described "a customer rings the
support line", not "a call": `caller_id` was always the customer and the
ringing side was always staff. `callee_id` fixes it, and its NULL carries
meaning — NULL means the call is to the support line (any staff may answer),
set means it is to that one person (how CSKH calls a customer back). The
customer-side RLS policy had to widen too, or a customer could not read the
row that is meant to ring their phone.

**The old app keeps working, because the old function was dropped.**
`create or replace` with new parameters makes a NEW function rather than
replacing the old one, and leaving both would make `start_call(p_thread_id =>
…)` — exactly what the shipped build sends — ambiguous, so Postgres would
reject it. With only the 3-arg version present, that same call resolves and
the new parameters take their defaults: an audio call to the support line.

**Things the verification caught, not review:**
- `end_call` still used the one-way rule (caller or staff), so in a call CSKH
  placed TO a customer the customer could answer and then not hang up.
- `dispatch-push`'s call branch rang EVERY staff phone regardless of
  direction, so CSKH calling a customer would have woken the whole team and
  never reached the person being called.

**The ringtone is synthesised, not sourced** — `assets/sounds/ringtone.wav`,
a 440+480 Hz pair on a 1.2s-on/1.8s-off loop, generated by a few lines of
Python so it ships with the repo and carries no licence. `ting.wav` could not
do this job: it is a single notification ding, and the in-app (Realtime) path
played nothing at all. The callee hears the ring; the caller hears a quiet
ringback at a quarter of the volume, because it is feedback, not a summons.
Vibration runs with it, since a phone on silent is exactly the case sound
cannot cover. Still not a lock-screen ring — that needs CallKit and a
full-screen intent.

**Camera is now a real permission.** The "four locks" claim in the earlier
entry is down to three: the token's `canPublishSources` built from the row's
`media` (server-side, decisive), the client not creating a video track on an
audio call, and the room's own grant. The Android CAMERA block and the
"we do not use the camera" iOS string are gone, because now the app does.

### Three reports, one root cause each (2026-10-11)

The owner tested the shipped build and reported: camera on but no picture, no
ringtone on an incoming call, and nothing at all when the app is closed or
the phone is locked. All three were real, none was a design question, and
each had a single identifiable cause.

**No picture: a guard with the wrong name.** `CallVideo.tsx` loaded
`@livekit/react-native` only if `requireOptionalNativeModule('LiveKitReactNative')`
returned something. The library registers itself as `LivekitReactNativeModule`
— lowercase k, `Module` suffix — which is the key its own `LKNativeModule.js`
reads. Nothing is registered under the package name, so the guard was null on
every device on every build. `<CallVideo>` rendered a grey rectangle and
`useCallVideoTracks` reported no cameras in either direction, while the rest
of the call worked: the room connected, audio flowed, the camera button lit
up and published a real track that nobody could see. No error, no log, clean
typecheck.

**No lock-screen ring on iOS: the same mistake, in `voipPush.ts`.** Guarded
on `RNVoipPushNotification` (the pod's name); registered as
`RNVoipPushNotificationManager` (the ObjC class). So `registerVoipPush()`
returned a no-op on every iPhone, the PushKit `register` event had no
listener, and `voip_tokens` held zero rows — measured, and the reason nothing
could ever ring. The native half had been correct the whole time: AppDelegate
calls `voipRegistration()` at launch and iOS hands a token straight back. The
APNs secrets were correct too (probed: the function gets past its own config
check and fails only on authentication). One identifier was the entire gap.

Both now key off `NativeModules.<exact key>`. See the rule in CLAUDE.md.

**No ringtone: the audio session was never configured.** Nothing in the app
had ever called `setAudioModeAsync`, so iOS stayed on the default
`soloAmbient` category — the one the ring/silent switch mutes and the one iOS
drops the moment another app wants audio. `useRingtone` now sets
`playsInSilentMode: true`, `interruptionMode: 'doNotMix'` and
`shouldPlayInBackground: true` before playing, and hands the session back
when the ring stops. Deliberate, not an oversight of the user's silent
switch: this is a call on a support line, and CallKit's own ring behaves the
same way. The restore races LiveKit's own session setup in principle — in
practice `connectCall` only touches audio after an Edge Function round trip,
so it always lands last. A call with no sound is the symptom to look for if
that ever changes.

**Staff still had no push token, after the fix that was supposed to give them
one.** The previous entry's fix synced an ALREADY-granted permission on the
assumption staff are asked somewhere else. Nowhere asks: a CSKH account never
passes through onboarding. Re-measured after shipping it — still zero rows.
The staff shell now calls `registerForPushNotifications`, which prompts.

**Dismissing a call echoed back as a decline.** Android's `endCall` /
`endAllCalls` run `Connection.onDisconnect()`, which emits
`RNCallKeepPerformEndCallAction` — the same event the user tapping Decline
produces, with nothing to tell them apart. The bridge swept "ghost" calls
every time the app became active, and answering on the lock screen is exactly
what brings the app to the foreground: answer, sweep, echo, `end_call`, dead
call, one round trip after picking up. Fixed on both sides — dismissals
issued by the app are recorded and their echo swallowed for four seconds, and
the blanket foreground sweep is gone in favour of dismissing the one call the
app knows has ended (`useCallTerminator`).

**Also wired, all previously written and never called:** `getInitialEvents`
(answering from a cold start was lost before JS existed), `hasPhoneAccount`
(Android keeps the phone account DISABLED until the user flips it in
Settings, and `displayIncomingCall` silently does nothing until they do — so
there is now a prompt, once per launch), and `setCurrentCallActive` (the
system UI stayed on "ringing" behind a connected call). A declined
phone-account alert no longer aborts setup either: CallKeep rejects its own
promise when the user taps "Để sau", which used to skip registering the
background task entirely, so declining once meant never being rung again.

**Still open.** A phone whose app has been KILLED keeps ringing if the caller
gives up — only a cancel push can reach it, and there is none yet. CallKit
audio-session hand-off is unverified (iOS may need LiveKit's session started
from `didActivateAudioSession`). Speaker/earpiece routing still needs a real
device; the emulator has one audio device.

### Unringing a phone nobody is holding (2026-10-11)

The gap the previous entry left open: a call screen raised by a push, on a
phone whose app is closed, has nothing alive behind it to take it down. The
caller gives up and the phone rings on until someone answers a call that
ended minutes ago. Realtime cannot help — it needs a running app, and the
whole reason that screen exists is that there isn't one.

So a second push, on both channels, sent at the two moments a call stops
being ringable without the receiving phone having done anything:

- the caller hangs up or rings out — detected server-side as `answered_at`
  still being null on the row `end_call` returns, rather than from whatever
  status the client believed it was in;
- another CSKH answers first — every other staff phone is still ringing.

Two rules keep it from becoming a weapon. It is refused while the call is
still `ringing`, so it can only ever follow a real resolution; and it is
never sent back to whoever resolved it, which on the "answered first" path
is the one device holding a live conversation.

**It is its own Edge Function, `dispatch-call-cancel`, and briefly was not.**
The first version added a `call_cancel` mode to `dispatch-push` — 400 lines
serving broadcasts, chat, social and roadmap pushes, all of which would have
been redeployed, hand-transcribed, to add one branch. Ninety lines in their
own function cost fifteen duplicated lines of Expo send and put nothing else
at risk. The iOS half stays in `dispatch-voip-push` (`cancel: true`), because
PushKit is a different service with different tokens.

**Apple has no exception for a cancel.** "Stop ringing" is still a VoIP push
and still owes CallKit a reported call — an app that takes one without
reporting is killed, and repeat offenders stop receiving VoIP pushes
entirely. So the AppDelegate reports the call and ends it in the same breath;
iOS shows nothing when the two happen together. The one case it refuses is a
cancel for a call already active on that device: reporting a duplicate uuid
fails and the end that followed would hang up a live conversation. The server
already excludes that device, so this is the second line of defence — and if
it ever fires, skipping Apple's rule once is the cheaper mistake.

**The plugin now replaces its own output instead of skipping it.**
`withVoipPushKit.js` guarded on `contents.includes('PKPushRegistryDelegate')`,
which meant an AppDelegate that already had the extension was left alone — so
this change would never have reached a device. It now carries a version
marker and cuts the old extension out before appending the new one.

### Minimising, the ear, and a weak line (2026-10-11)

The three things Messenger and Zalo have that this did not.

**Minimising meant moving the call out of the screen that owned it.** The
LiveKit `Room` lived in `app/call/[callId].tsx` and was disconnected on
unmount — deliberately, because LiveKit charges for every connected minute
and tying the room's life to the screen's made it impossible to leave one
running by accident. It also made it impossible to leave the screen: any
navigation hung up. The room now lives in `src/lib/callSession.ts`, a plain
external store the call screen and the new `<OngoingCallBar>` are two views
of.

The billing rule was restated, not dropped. A room is open only while a row
is `accepted`, and three independent things close it:

1. `callSession` itself, on the room's `disconnected` and on the far end
   leaving;
2. `useCallTerminator`, after any `end_call` — the red button, either view;
3. `<OngoingCallBar>`, which is mounted for the whole signed-in session and
   watches the row over Realtime. This is the only one that catches a call
   the OTHER side ends while minimised, because nothing on this device acts.

Signing out closes it too: the room is attached to a LiveKit identity minted
for an account, and leaving it connected past that account would bill for a
call nobody can see or end. Screen unmount is no longer one of the three and
must not become one again.

Hardware back now minimises instead of being swallowed — except while the
call is still ringing, where it is still swallowed, because the give-up
timer for an unanswered call lives in that component and backing out would
unmount it and leave the other phone ringing with only the server's janitor
behind it.

**Proximity is a local Expo module, `modules/therahome-proximity`.** Not a
package: the ones that do this are unmaintained and old-architecture only,
and this app has already lost a day to a third-party calling library that
loaded cleanly and then failed at runtime under the New Architecture. The
whole surface is one boolean, so owning it costs less than trusting it.

Neither platform is asked for a sensor reading. Both are told "a call is in
progress": iOS gets `UIDevice.isProximityMonitoringEnabled`, Android a
`PROXIMITY_SCREEN_OFF_WAKE_LOCK` — the same lock the system dialer uses —
released with `WAIT_FOR_NO_PROXIMITY` so the screen does not light up
against a cheek the instant the call ends. Reading the raw sensor and
blacking out a `View` would mean fighting the OS for the screen, and losing
that fight is a phone that cannot be woken mid-call. It is armed only for a
connected call with no picture on screen: a video call is being looked at,
and blanking that would be the bug rather than the fix.

**The network indicator is LiveKit's own measure, worse end wins.** Each
participant carries a `connectionQuality` computed from packet loss and RTT.
"Your line is fine, theirs is not" is not a distinction the person holding
the phone can act on differently — either way, wait or move — so the worse
of the two is what gets shown, and only when it is `poor` or `lost`.
"Excellent" on screen is noise.

### A handset that changes accounts can never register again (2026-10-11)

Staff push tokens were still zero after two fixes aimed at exactly that, and
the reason was in neither of them.

`push_tokens` has one policy, `user_id = auth.uid()`, for every command. The
client upserts on the token itself (`onConflict: expo_push_token`), which is
right — a device has ONE Expo token and must not accumulate a row per
account. But an upsert that lands on an existing row is an UPDATE, and the
USING clause is evaluated against the row ALREADY THERE. If that row belongs
to whoever used the handset last, the write is refused.

Nothing said so. PostgREST returns the refusal in `error`, and the client
never read it.

Measured: the emulator being used to test CSKH had registered at 20:43 the
same evening under a test patient account ("android 36"). So the staff-shell
fix that was supposed to give CSKH a token could not have worked on the one
device it was being tested on — and would have worked on a fresh phone,
which is the worst kind of bug to chase.

`register_push_token` is a SECURITY DEFINER RPC that keys on the token and
reassigns it to whoever is signed in now, the same shape `register_voip_token`
already had for PushKit. Ownership follows the handset. `auth.uid()` is read
inside the function and never passed in, so no client can claim another
device.

The error is now logged unconditionally rather than behind `__DEV__`. That
is the third time today a swallowed error cost hours — the login screen's
empty catch, the two native-module guards that failed silently, and this.

### "Các nút chưa hoạt động" (2026-10-11)

Three things, found by reading rather than reproducing — a two-party video
call cannot be staged from a laptop with one handset signed in.

**Switching cameras could only ever go one way.** It read
`mediaStreamTrack.getSettings().facingMode` and flipped whatever it found.
When the platform does not report that setting the comparison
`undefined === 'environment'` is false, so every press asked for the back
camera: the first tap looked like it worked and every tap after it did
nothing. The session now remembers which way the camera points and
`switchCallCamera` is told where to go. It also falls back from
`restartTrack` (livekit-client's supported API, renegotiates) to
`applyConstraints` (react-native-webrtc's in-place swap), because they fail
on different devices.

**Every control swallowed its own failure.** `.catch(() => revert)` with no
log is, in a release build, indistinguishable from a button that was never
wired up — which is exactly the report that came back, with nothing anywhere
to say which of the two it was. They all log now. Fourth time today.

**And the toggles could lie.** The optimistic flip is right — a control that
waits for a round trip feels dead — but nothing corrected it afterwards, so
a `setCameraEnabled` that did not take left the label saying "Bật camera"
over a camera that was still publishing. `setCallCamera` and
`setCallMicrophone` now read the state back off the participant and the
session is patched with the truth.

**Controls get out of the way over video**, as asked and as every other
caller behaves: tap the picture to hide them, tap again to bring them back,
and they leave on their own four seconds after the last touch. Only over
video — on the identity card there is nothing underneath worth revealing,
and hiding the End button of a call with no picture is just a way to lose
it. The self-view is `pointerEvents="none"`: it is something to look at, not
something to press, and it has no business swallowing a tap meant for the
picture behind it.

### The self-view, the picture quality, and what a call screen looks like (2026-10-12)

**"Đổi camera thì ô nhỏ bị đơ, trong khi máy bên kia vẫn thấy đổi."** Both
halves of that sentence are the diagnosis. `restartTrack` stops the old
MediaStreamTrack and acquires a new one, so the far end sees the change
immediately — it is a new track on the wire. The local preview had no reason
to think anything had happened: same publication, same participant, same
object identities all the way down, so React never re-rendered and the
RTCView went on showing the last frame of a track that had stopped.

The session now carries a `cameraEpoch`, bumped whenever the local camera
track is replaced, and the preview is keyed on it. A new camera gets a new
view rather than an old one nobody told. It costs a frame of black, which is
what a camera switch looks like anyway.

**"Màn hình lớn đang lấy video chất lượng thấp đúng không?"** Yes.
adaptiveStream asks for a layer matched to the view's size in PHYSICAL
pixels and livekit-client reads React Native's pixel ratio correctly, so a
full-screen view on a 3x phone asks for about 1170x2532 — and then gets the
best the sender has, which was capped at 960x540 by
`videoCaptureDefaults`. 540p stretched over a modern phone is exactly as
soft as it looked. Now 720p: about 1.7 Mbps on the top simulcast layer, so
50GB of downstream is ~3,900 call-minutes, still well past the 2,500
call-minutes the connection-minute allowance runs out at. The binding limit
does not move, so the picture may as well be sharp.

**The video was never full-bleed.** An absolutely positioned child is laid
out inside its parent's padding, and the picture was a child of a
SafeAreaView padded 24pt each side and 32pt top and bottom. Against a black
background the inset was invisible; it just looked like a video that did not
quite fill the phone. The screen is two layers now: the picture in an
unpadded outer view, and everything a finger or an eye needs in an inner
SafeAreaView marked `box-none`, so a tap that lands on none of it falls
through to the picture — which is what hides the controls.

**The big frame is the other person.** Always: their picture when they have
one, their face and name on black when they do not. The first version put
whichever camera existed into the big frame, so a call where only you had
switched your camera on filled the screen with your own face. Tapping the
small window swaps them, which is the one case where your own camera belongs
in the big frame.

**The self-view can be dragged**, and springs to whichever corner it was let
go nearest — `src/components/call/CallPip.tsx`, built on PanResponder and
Animated rather than adding a gesture library for sixty lines. On Messenger
and Zalo the little window is in the way exactly when something important is
underneath it, and the learned response is to flick it aside; a self-view
that cannot be moved makes people hold the phone differently instead.

**Mirroring follows the camera.** A mirrored rear camera shows the world
back to front, with every sign and every face in it reversed.

**The screen does not lock during a call.** Both platforms lock on their own
idle timeout no matter what is on screen, and a video call watched without
touching anything hits it every time. Added to the local native module
rather than as a dependency — `isIdleTimerDisabled` on iOS,
FLAG_KEEP_SCREEN_ON on Android, additive to files that already compile.

**And the chrome never hides while something is wrong.** A frozen picture
with no caption is the worst thing this screen can show, because the user
cannot tell a bad line from a crashed app. Reconnecting or a lost line
brings the controls back and the auto-hide timer does not start again until
it has passed.

### "Tôi tập thế này đúng chưa?" — chấm bài tập qua video (2026-10-12)

The one question somebody doing rehab alone at home cannot answer, and the
one no amount of software answers for them. The customer records a clip of
themselves doing a day's exercise; a specialist watches it and writes back.

**Almost nothing new travels.** The clip is an ordinary attachment in the
customer's existing support thread — `chat_messages.attachment_path` already
carried video, and `useChat` already distinguished video from image by
extension — so the upload, the signed URL, the push, the unread badge, the
reply and the whole staff conversation screen are the ones that already
work, and none of it was re-implemented. What a chat cannot carry is the two
things `form_reviews` holds: WHICH exercise the clip is of, and whether
anyone has dealt with it yet.

That is also why the review row points AT a message rather than owning the
video. `sendChatMessageRequest` now returns the id it inserted, which is the
only change the chat needed.

**The three steps are deliberately not atomic.** Upload, post, then file the
review. If the first two fail nothing has happened and the customer retries.
If the REVIEW fails — over the allowance, say — the clip is already in the
conversation where a specialist can see it. The worst case is a video in a
chat, which is a perfectly ordinary thing for a chat to contain; deleting a
clip somebody just recorded because a counter said no is worse.

**The allowance is a server-side function, not a client constant.**
`form_review_monthly_allowance()` returns 4 and `form_review_max_pending()`
returns 1, and the client READS them rather than knowing them, so what the
customer is told and what the server enforces cannot drift. The monthly one
is the lever a paid tier will pull; the pending one is operational — a queue
one person can flood is a queue that starves everyone else.

**The table has no INSERT or UPDATE policy at all.** Every transition goes
through `request_form_review` / `complete_form_review`, which is what makes
"your own clip", "staff only" and the allowance real rather than advisory.
Verified against production in rolled-back transactions: the happy path
files a pending row; a second clip while one waits is refused; the same clip
twice is refused; a non-staff caller cannot complete one; and the fifth clip
in a month is refused with `monthly_allowance_reached`.

**The "Đã chấm" button is in the thread, not in a queue screen.** The work
happens in the conversation — watch the clip, type the answer — so the
button that says it is done belongs where it cannot be ticked by somebody
who has not actually replied.

**Still open:** there is no separate push when a review is marked reviewed.
The specialist's reply is itself a chat message, which already pushes, so
the customer hears about it — but a clip answered with no written reply
would update the card silently. Staff discoverability is the conversation
list's unread badge plus the clip's caption ("Nhờ chuyên viên xem giúp em
bài tập Ngày N"); if clips start getting missed, a pending count belongs on
the staff conversations header.

## Tập cùng chuyên viên — live motion tracking (2026-10-16)

The specialist on top, you underneath, and the part of you that is out of
step turning red while you move. Asked for by the owner as "realtime motion
tracking", with Sword Health's on-video skeleton as the visual reference.

It sits beside the existing `FormReviewCard`, deliberately: one asks a human
and answers in hours, the other answers while you are still on the mat.
Gated on a paid plan from day one (owner, 2026-10-16), like chấm dáng tập.

### The detector is ours, and it is two different detectors

`modules/therahome-pose` (read its README before touching it) — Apple's
**Vision** on iOS, **MediaPipe**'s pose landmarker on Android. Not
`react-native-vision-camera`: nothing in that ecosystem publishes support
for RN 0.86 / Expo SDK 57 (its v5 line states a 0.81 / Expo 54 floor), and
this app has already lost a day to a third-party native library that linked
fine and then failed at runtime under the New Architecture. iOS avoids
MediaPipe specifically because its pod wants `use_frameworks!` and the
Podfile already carries LiveKit WebRTC, CallKeep, VoIP PushKit and Google
Sign-In.

Two models disagree slightly about where a shoulder is. That is paid for by
never comparing coordinates: both are reduced to the same fifteen canonical
points, and **everything above compares joint ANGLES**. An angle is the same
for a tall man two metres away and a small woman one metre away, which
position comparison never is.

Two things in that module are easy to get wrong and are commented at length
where they live: the preview is mirrored while the analysed frames are not
(both detectors label joints anatomically, so a mirrored person comes back
with left and right swapped — the app would paint the wrong arm red), and
frame coordinates are not view coordinates (the preview fills the view and
crops the frame; `viewPoint` undoes that on both platforms, identically).

### The specialist's movement is precomputed, not detected live

`scripts/pose-track.py` turns a demo clip into a track on a Mac, with the
slow accurate model, and writes a QC video with the skeleton burned in.
Running a second detector on the reference video at playback time would
double the cost on the cheapest phone we support AND make "correct"
slightly different every time the clip played.

**Clips have to cooperate, and the first two did not.** The owner's exercise
clip (2026-10-16) contained two camera push-ins, at 5.1s and 10.9s; across
one of those the torso grows 50% on screen and every angle after it is
measured against a different camera. The first cut detector compared pixel
histograms and missed it completely — a one-second push-in changes the
picture too gradually. It now measures the SKELETON instead (shoulder
midpoint jumping, torso length changing), which catches cuts, zooms and the
detector losing the person with the same two numbers.

The second surprise: that exercise is performed **lying down, filmed from
the side**. The track therefore carries a `view` of `front` or `side`, and
the comparison scores a different set of angles for each — a camera at the
customer's side cannot see shoulders tilt, and scoring it would be measuring
noise and calling it form. It also means the setup instruction differs: a
side-on exercise needs the phone propped near the floor.

### Not telling people they are wrong when they are not

Three mechanisms, each of which existed because without it the skeleton
flickers red at someone doing nothing wrong:

- **A ±600ms window.** The customer is matched against the best-fitting
  moment nearby, not the exact frame. Someone copying a video is always a
  beat behind it; scoring them against the exact frame paints them red for
  being human.
- **EMA smoothing**, then **three consecutive bad frames** before a limb
  goes red.
- **Confidence.** A joint the camera cannot see is grey and takes no part in
  any measurement. A limb is only as trustworthy as its worse end. "We
  cannot see your arm" is never "your arm is wrong".

`src/lib/poseCompare.ts` is pure arithmetic with no React and no runtime
imports, so it is tested on its own: `npm run test:pose`
(`tests/pose-compare.test.cjs`). Every test there is a thing that, if it
broke, would show a customer a red limb they did not deserve.

The wording lives apart from the maths in `src/lib/poseHints.ts`, under two
rules: say what to DO rather than what is wrong with them (nothing uses the
word "sai"), and only claim a direction where the angle has one — measures
taken against the vertical wrap at ±180°, so "bigger" and "smaller" mean
nothing a customer could act on.

### Where the gate actually is

The `exercise-reference` bucket is **private**, and the storage policy wants
`active_plan_code() is not null`. Without a plan `createSignedUrl` is
refused, so there is no clip, whatever the client does. `usePlanGate` is the
polite version of the same no. Review accounts pass, because
`active_plan_code()` already returns a plan for `account_type = 'review'`.

Which days HAVE a demonstration is a separate, unguarded question
(`days_with_exercise_reference()`): the card has to appear for people who
have not paid — that is the point of it — while the track stays unreadable.

### Privacy

Nothing the camera sees leaves the phone: no upload, no frame kept, nothing
written to Supabase but the numeric result of a session. The screen says so
before it asks for the camera. `NSCameraUsageDescription` and the
`expo-image-picker` camera string were rewritten to say it too (they only
mentioned video calls), and §2.4 was added to the privacy policy in both
`src/lib/legalContent.ts` and the WEB copy.

### What the owner's own reference changed (same day)

The owner sent Sword Health's product video for comparison, and two things
in it were better than what had been built:

- **The skeleton is white, not coloured.** White with a dark halo under it
  reads on a white wall, a wooden floor and grey leggings alike, and it
  leaves colour free to mean something — green, amber and red say how the
  movement is going, and nothing else on the body is coloured at all. The
  first version used gold for the neutral skeleton and spent the one thing
  the feature needs to say on decoration.
- **Only the bones the exercise is scored on are drawn** (`edgesFor` in
  `poseCompare.ts`). A skeleton showing every bone it can find looks like a
  debug overlay. It also quietly fixes two eyesores: shoulder-to-shoulder
  and hip-to-hip collapse to a dot when the camera is at the customer's
  side, and crossed legs on a seated front-on exercise tangle into a knot.

`scripts/pose-track.py`'s QC render follows both, so what a track is
approved on looks like what the customer will see — scored bones exactly as
the app draws them, everything else faint, because a joint going wrong
OUTSIDE the scored set is still a sign the track is bad.

Also noted from that video and not built: Sword counts reps and holds
on screen ("Hold 29") rather than showing a score. Worth considering once
there is a real exercise with a defined rep.

### Seeding content without the console

`TheraHOME-WEB/scripts/publish-exercise-reference.mjs` does what the day
editor does — upload clip, store track, publish — from the command line
with the service-role key. The console is how the team should do it; the
script is for seeding the first day, re-publishing a corrected track across
several days, and the twenty repetitions an engineer does while tuning.

**The demonstration can come out of the day's own YouTube video.** Day 1's
video (`zDl7nDuLb6o`) is 33 minutes of a guided session, and the owner asked
on 2026-10-17 for roughly a minute of it. Finding the right minute is the
work, and it is mechanical:

1. `yt-dlp` at 720p — ample for a detector that downsamples to 256×256, and
   a tenth of the 4K original.
2. `ffmpeg`'s scene filter over a 256px-wide copy: 99 cuts, leaving 15
   uncut stretches of 25s or more.
3. A contact sheet of the midpoint of each: most are a talking head or an
   intro, two are the exercise itself.
4. `pose-track.py` on the chosen window. Scene detection cannot see a slow
   push-in, so this is still the check that matters.

Day 1 now carries **five movements cut from five places in its own
video**, 114 seconds in total with the specialist's voice:

| | source | movement |
|---|---|---|
| 1 | 11:30–11:50 | nằm yên trên máy để làm quen |
| 2 | 18:50–19:14 | trượt nhịp nhàng trên máy |
| 3 | 19:38–19:58 | kết hợp cùng chân và hông |
| 4 | 21:40–22:00 | nâng chân |
| 5 | 23:12–23:42 | chống tay kết hợp trượt cổ |

1710 samples, body found in 1710/1710, no camera movement flagged in any
of the five. The clip is 6.4 MB with audio; the track is 788 KB of JSON,
198 kB stored and 136 KB over the wire.

(It started as one 60-second range — 18:46–19:46 — which was a mistake
worth recording: a session video demonstrates one movement after another,
and taking a single minute of it shows the customer one movement looping.)

The earlier choice (the standalone warm-up clip, front view, 7.8s) was
replaced by it. It was only ever a stand-in: the owner's three standalone
clips are all edited with camera push-ins — clip 1 at 5.1s and 10.9s, clip
2 at 2.9s and 6.1s — so each yields four to seven seconds of usable
single-shot material, where the day's own video yields a continuous minute.

**`MAX_SECONDS` went from 25 to 90** at the same time. Twenty-five assumed
a demonstration is a short loop; a minute of real guided movement is a
session to follow, which is better. The ceiling still exists because the
track travels with the row.

### Sound, and more than one movement (2026-10-17)

Two changes the owner asked for after seeing the first minute-long
reference, both of which came from the same misreading on my part — that a
demonstration is a short silent loop of ONE movement.

**Sound is on.** `instance.muted` is false in `app/train/[dayId].tsx`. Day
1's reference is the specialist talking the customer through the movements;
muting it threw away half of what she teaches. iOS still honours the silent
switch, which is the right way round — the screen has to work without
sound, never only with it.

**`pose-track.py --segments` joins several ranges into one reference.** A
session video demonstrates one movement after another, so a reference built
from a single range shows one movement looping. `--segments
690-710,1130-1154,…` processes each range in turn, offsets its sample times
onto one continuous output timeline, and — the point of doing it this way
rather than cutting the video first and analysing the result — checks each
range for camera movement ON ITS OWN, so the deliberate joins between them
are not reported as cuts.

Two details that are easy to get wrong and are commented where they live:
each range gets a landmarker of its own (VIDEO mode tracks a body between
frames, and that state must not cross a join), and `--clip-out` cuts the
video with ffmpeg rather than OpenCV because the clip now carries audio.

### Fourteen videos, twenty-eight days (2026-10-17)

The roadmap's 28 days are built from **14 videos** — days 15-28 repeat days
1-14 — so a demonstration is published to two day rows at once and the clip
is uploaded once, under the first day's id (`--day a,b` in
`publish-exercise-reference.mjs`).

**`scripts/pick-segments.py` proposes the ranges.** Assembling day 1 by
hand — scene-detect, contact sheet, look — works and does not scale to
fourteen 30-minute videos, and most of what the eye does there is
mechanical. It samples each candidate window a couple of frames a second
with the LITE model and measures four things: how often the whole body is
visible (kills close-ups, which crop the legs and make the detector invent
them), whether the camera holds still, how much the joint angles move, and
the posture. It proposes; a human still looks at the frames before anything
is built, because which movements a customer is taught is a judgement.

Three things it got wrong first, each worth keeping:

- **It chose the specialist sitting and talking.** Two of its first five
  picks had a torso 1-2° off vertical. Every TheraNECK exercise is done
  lying down — the device goes under the neck — so `--min-tilt` now
  requires the torso to be 55° or more off upright. For a programme with
  seated exercises that flag goes to 0, and the operator checks what comes
  back.
- **It measured whole uncut stretches.** Day 1 has an 87-second stretch
  holding three different movements; its average is a posture that occurs
  in none of them and its middle straddles two. It now slides a window of
  the length it intends to take, so every candidate is measured as the
  piece it would become.
- **It threw away a leg raise as a duplicate of a flat slide.** Both are
  "lying, legs straight, moving a lot". What separates them is the hip —
  about 90° with a leg in the air, about 170° with it on the floor — which
  is now part of the distinctness test.

(It also had to move from VIDEO to IMAGE mode: windows overlap, so the
timestamps a VIDEO landmarker demands would have to run backwards.)

**Size, for 28 days of this.** Three changes took day 1 from 788 KB of
track and a 6.4 MB clip to **596 KB and 3.8 MB**: points below
`POSE_HIDDEN` are dropped (the app neither draws nor measures them, so
storing them was paying to send what nothing reads), coordinates are
rounded to three decimals (a thousandth of the frame — about a pixel and a
half, well under the detector's own wobble), and the clip is encoded at 960
wide rather than 720p, since the pane is a few hundred points across on a
phone.

**All 28 days carry a reference as of 2026-10-17.** 14 videos, 5-6 movements
each, 102-114 seconds, and the body was found in **every sampled frame of
every one** — 22,000-odd samples with no gaps and no camera movement
flagged. 2.4 MB of tracks in Postgres and 54 MB of clips in the bucket for
the whole roadmap.

Two things worth knowing for the next product:

- **The later days are quadruped, not supine.** From roughly day 8 the
  programme moves to bird-dog — hands and knees, opposite arm and leg
  extended. `--min-tilt 55` admits it (the torso sits around 73°) while
  still rejecting the specialist sitting and talking, which is the balance
  that flag is for.
- **Day 13's video would only download at 480p**, where the others gave
  720p. The clip encoder now uses `scale='min(960,iw)'` so a smaller source
  is never upscaled — spending bytes inventing pixels is worse than a
  slightly softer clip.

### Trying it without a build

`scripts/pose-preview/` serves the REAL comparison engine — `poseCompare.ts`
transpiled, not reimplemented — against a webcam in a browser, with a real
reference track. Two commands and no device:

```
node scripts/pose-preview/build.mjs --track <track.json> --clip <clip.mp4>
python3 -m http.server 8777 --directory scripts/pose-preview/dist
```

It exists because the thing that needs trying over and over is whether the
THRESHOLDS feel right — whether a limb goes red when a person would say it
is wrong — and a native rebuild per attempt is far too slow for that. It
says nothing about the native detectors or about performance on a phone.

It earned its keep immediately. Run against the day-1 track with one arm
deliberately out of place, the score came back **88** while the arm was
painted red: one angle out of eight moves the mean by an eighth. A screen
showing a red limb and a reassuring number teaches people to ignore the
colour. The score now blends the mean with the WORST angle (`worstWeight`,
0.25), which puts that same body at 66 — and `tests/pose-compare.test.cjs`
gained a case so it cannot drift back.

### Still open

- **Head rotation (yaw) is the weak point.** No body-pose model has a face,
  so `headTurn` is a guess from how the nose sits between the ears. Its
  thresholds are deliberately loose; a neck-rotation exercise should be
  scored on something else until face landmarks exist.
- **Drawing is plain SVG at ~12fps.** If a Galaxy A12 hitches, the escape
  hatch is to draw the skeleton natively inside the same view.
- **No build has run yet** (owner: build only when told), so the fps figures
  the design assumes — ≥10 on an A12, ≥20 on an iPhone — are targets, not
  measurements. `app/dev-pose.tsx` (`therahome://dev-pose`, dev or review
  accounts) exists to take them.


## App Review could not find the in-app purchases (2026-10-17)

Apple rejected build 45 under **Guideline 2.1(b)**: "In-app purchase
products associated with the app version submitted for review, such as
Premium Plus, Premium, and Premium Lifetime, could not be found in the
submitted binary."

**They could not be found because we hid them.** `active_plan_code()` had
returned the top tier for `account_type = 'review'` since the tiers
shipped — one honest reading of the owner's rule that a review account
bypasses every gate. But a review account that already HOLDS Premium Trọn
Đời is a review account that sees no upgrade card on Home (`UpgradeCard`
hides itself from anyone who already pays, and that card is the only
entrance to the paywall outside Hồ sơ) and finds the top plan marked "đang
dùng" with its buy button disabled. The reviewer looked for a purchase and
there wasn't one.

The fix separates two questions that were never the same thing:

| question | answer | who asks |
|---|---|---|
| which plan did they BUY | `active_plan_code()` | anything that shows a price |
| may they USE paid features | `has_paid_access()` (new) | every feature gate |

`has_paid_access()` is "a live purchase OR `account_type = 'review'`". The
owner's rule is unchanged in substance — App Review still reaches every
feature without buying — but it is no longer told it owns a subscription it
never bought, which was both the cause of the rejection and, read plainly,
untrue.

Only three callers needed moving: `suggested_reminder_hour()` and the two
`exercise-reference` read policies on the server, and `LiveFormCard` in the
app (`usePaidAccess`). Everything else that gated a FEATURE already tested
`account_type = 'review'` explicitly — the call, chat, form-review and xu
allowances all have their own review branch — and everything else that
reads `active_plan_code()` is store UI, which is exactly what should now
see the truth.

**The other half is not in this repo.** "Could not be found in the
submitted binary" is also what Apple says when the IAP products themselves
are not attached to the version, or are sitting in Rejected / Developer
Action Needed / Ready to Submit. The app only ever shows a buy button for a
product StoreKit actually returned (`canBuy` in `useSubscription.ts` needs
the store to have returned the product), so an unattached product is a
button that reads "Sắp mở" forever. That has to be checked in App Store
Connect → Monetization, and the products resubmitted alongside the next
binary.


## The first device build: three bugs, none of them native (2026-10-17)

Both halves of `modules/therahome-pose` compiled first time — Swift clean,
`:therahome-pose:compileDebugKotlin` BUILD SUCCESSFUL — which was better
than expected for 600 lines of native code no compiler had ever seen. The
bugs were elsewhere.

**1. The app was killed the instant the camera produced a frame.** It
looked exactly like a native camera crash. It was this:

```
Unhandled JS Exception: TypeError: Cannot read property 'filter' of undefined
    at DevPoseScreen
```

A view made with `requireNativeView` delivers events the React Native way —
`{ nativeEvent: payload }` — and every Expo package unwraps that before
handing the payload on (`expo-image`'s `onLoad` is the reference). This code
read the event as if it were already the payload, so `points` was
`undefined`, the screen called `.filter` on it, and the unhandled error
took the app down.

The unwrapping now happens once, in `components/pose/PoseCamera.tsx`, which
accepts BOTH shapes and drops any event without a `points` array. Being
wrong about which shape arrives costs a device build to discover, and a
camera screen in a health app should not be killable by a malformed event.

**The lesson is about diagnosis, not about the bug.** Four plausible native
causes were ruled in and out by reading code and none was right. What
settled it in one line was
`xcrun devicectl device process launch --console --device <udid> <bundle>`,
which attaches to the app on the device and prints the JS exception with
its component stack. Reach for that before theorising.

**2. Connection properties were read mid-configuration.** `configure()` set
`videoOrientation` and `isVideoMirrored` between `beginConfiguration()` and
`commitConfiguration()`, where a connection is still half-built. Nobody saw
the effect because the app died first; it would have been a skeleton lying
at ninety degrees to the body. The commit now happens before the
connections are touched.

**3. `expo run:ios` does not run prebuild when `ios/` already exists**, so
the rewritten `NSCameraUsageDescription` — the one that tells App Review
the camera is used for form checking, not just video calls — never reached
the installed binary. `npx expo prebuild --platform ios` fixed it, and in
doing so reset `CURRENT_PROJECT_VERSION` to 1. `CFBundleVersion` (the number
Apple actually reads) comes from app.json and stayed at 45, but `ios/` is
generated and gitignored, so the pbxproj value will reset again on the next
prebuild. A config plugin would make that permanent.

**Still unmeasured:** frames per second on a real device, and whether the
skeleton lands on the body. Those need the screen to run, which it now can.

## Android, and a stale login that looked like four other bugs (2026-10-19)

The motion tracking screen ran on a real Android phone for the first time.
It worked: the skeleton lands on the body, with the right side on the right
side. What the device then found was mostly in the JavaScript, and one of
it was not in this app at all.

**Four things the screen was sure about.** All the same mistake wearing
different clothes — treating "we do not know yet" as "the answer is no". A
joint took the screen-wide fallback level (`'ok'` while a session runs), so
every dot stayed green while the bones around it went red. The score
printed `0` when the camera could not see anybody, which is a mark out of a
hundred for a measurement never taken. `tracking: 'partial'` — half the
body out of shot — had no message at all. And `UpgradePromptModal` decided
once per launch whether to advertise, with a subscription query still in
flight reading as "no subscription", so paying customers were sold their
own plan on every launch, on both platforms.

**The stop button sat under Android's navigation bar.** `edges={['top']}`
with no bottom inset, on the one control somebody mid-exercise has to be
able to hit. Every other screen was checked: the tab screens are correct
because the tab bar applies `useTabBarInset()` itself.

**Debug builds crash on the SM-A125F.** `SIGSEGV` in `libreactnative.so`,
inside Fabric's first mount, seconds after the dev client connects. The
release build on the same phone is fine, so on-device Android testing means
`--variant release`. Before that it ANRs on "Bundling 99%" — the phone is
slow enough that Android thinks it has hung.

**The emulator's camera is unusable here.** Three modes, three different
failures on this Apple Silicon Mac: `webcam0` leaves even the stock Camera
app saying "isn't responding", `virtualscene` is rejected for the front
camera, `imagefile` delivers solid magenta. Verifying anything visual on
Android means a real device.

### The one that cost the afternoon

Calls had been working — 77 of them, averaging 17 seconds — and then every
call from one phone ended `connection_failed` after a second or two, while
the same call from another phone worked.

The evidence pointed four ways and three of them were wrong:

- LiveKit's own dashboard showed only the CSKH joining the room; the
  customer never appeared. **Not** a quota problem: 104 participant minutes
  against nothing worth calling a limit.
- `livekit-token` and `dispatch-voip-push` were answering 401 for that
  device and 200 for the other, interleaved within the same second.
- `auth.getUser()` said **"Auth session missing!"**, which reads exactly
  like the unpinned `@supabase/supabase-js@2` having changed under us.

It had not. A probe was added inside the function that logged the token's
CLAIMS — never the token — and it reported `role: authenticated`,
`expired: false`, a correct issuer. Replacing `getUser()` with the plain
HTTP request it is supposed to make gave the real answer:

    403 {"error_code":"session_not_found",
         "msg":"Session from session_id claim in JWT does not exist"}

The device held a correctly signed, unexpired token whose **session row had
been deleted**. PostgREST checks only signature and expiry, so the app went
on loading days, charts and the roadmap with the same token every Edge
Function refused — a zombie login that looks healthy from inside the app.
Signing out and back in fixed it, and three calls in a row ended `hangup`.

Two conclusions that were stated confidently and were wrong are recorded
here on purpose: that the library had broken ten functions (the same code
answered 200 throughout for every healthy session), and that LiveKit had
run out of quota. Both were reasonable readings of a misleading error
message, and both cost hours. The lesson is the one the probe taught:
make the thing under test say which version of itself is answering before
drawing conclusions from its output.

**What changed because of it.** `src/lib/invokeFunction.ts` now wraps every
Edge Function call: it retries once after a refresh on 401/403, signs out
only when the refresh proves the session is gone (`isAuthRetryableFetchError`
keeps a tunnel from logging anyone out), and logs the status and body with
`console.error` — which survives a release build, unlike the
`if (error && __DEV__)` that hid all of this. The purchase verifications go
through it too: the money has already left the customer's account by then.
`dispatch-voip-push` and `livekit-token` read the caller with one fetch to
`/auth/v1/user` and log what it answered.

**Not a bug:** the specialist's phone showing a call screen *and* a push
notification at once. Two channels are sent deliberately — PushKit is the
only thing that rings a locked iPhone, Expo covers Android and a
backgrounded app — and both are cancelled when the call resolves. Removing
the duplicate would mean losing the fallback.

## 2026-10-19 — The call survives leaving the app (Android)

Reported from the device: *"tôi muốn khi đang trong cuộc gọi mà thoát ra
ngoài app thì vẫn phải thấy thanh nổi."*

`<OngoingCallBar>` already kept a minimised call visible, but only inside
the app — it is a React view, and the moment the user pressed Home there
was nothing on screen to say a call was still connected, still billing and
still carrying someone's voice. The in-app bar and this are the same idea
one step apart.

**Picture-in-picture, not a floating overlay.** A bar genuinely drawn over
other apps is `SYSTEM_ALERT_WINDOW` — a permission the user has to find in
a Settings page, and one Play reviews against its own policy.
`app.json` deliberately keeps it in `blockedPermissions`, and it still can:
PiP needs no permission at all, the system draws and moves the window, and
tapping it is the way back into the call. This is what every other calling
app does.

**Three native hooks, because two of them are Activity callbacks.**
`modules/therahome-callwindow` holds the module; MainActivity is generated
by `expo prebuild`, so `plugins/withAndroidPictureInPicture.js` injects the
callbacks and they call into `CallWindow`:

| way out of the app | what catches it |
|---|---|
| Home / Recents, Android 12+ | `setAutoEnterEnabled` — the system does it, with no frame of full-screen app on the way out |
| Home / Recents, Android 8–11 | `onUserLeaveHint()`, the only place those versions accept `enterPictureInPictureMode()` from — from `onPause` it is ignored |
| Back on the last screen | a line inside React Native's own `invokeDefaultOnBackPressed`. Back never reaches `onUserLeaveHint`: RN answers it with `moveTaskToBack`, documented not to call that callback |

That last one is **edited into** RN's existing override rather than added
beside it — two overrides of one method do not compile — and the plugin
throws if the method is ever renamed upstream, rather than shipping a build
where Back quietly loses the call.

**The app is the window.** PiP shrinks this view tree; it does not get one
of its own. A full call screen at an inch tall is a name clipped to two
letters and a hangup button too small to hit, so `<OngoingCallBar>` swaps
itself for `<CallWindowView>` — who, how long, still running, and nothing
else. Nothing interactive either: a PiP window receives no touches, so a
button drawn there would be a button that cannot be pressed.

**Armed only during a call.** An app that shrinks itself into a corner
every time you press Home is a bug. `armCallWindow(false)` runs on every
way out — call over, sign-out, reload — and `exitCallWindow()` closes a
window left floating over someone's screen showing a call that has ended.

iOS is untouched: CallKit already keeps a call visible there, and there is
no app-level equivalent to reach for. `requireOptionalNativeModule` returns
null and every function in `src/lib/callWindow.ts` becomes a no-op, so an
older binary is unaffected too.

## 2026-10-19 — R8 is on, and the DEX is 61% smaller

Play Console had reported **"Tối ưu hoá mã DEX: Thấp"** on every bundle this
app has ever uploaded: 1% obfuscated, no R8 configuration, 55 MB of DEX.
The cause was one line of Expo's template —
`android.enableMinifyInReleaseBuilds=false`.

| | versionCode 23 (no R8) | now |
|---|---|---|
| uncompressed DEX | 62.4 MB | **24.4 MB** |

**The flag was the easy half.** R8 deletes and renames anything it cannot
see being used, and it cannot see JNI, a class named as a string in a
manifest, or a reflective lookup. Those failures do not fail the build,
do not appear in a debug build, and land on a customer's phone. So the
keep rules in `plugins/android-keep-rules.pro` are the actual work, and
every block in it names the thing that breaks without it. Two libraries
turned out to ship **no consumer rules at all**, which is why they are
first in the file:

- **LiveKit's WebRTC** (`livekit.org.webrtc`) — the .aar has an empty
  classes.jar and no proguard.txt. libwebrtc is C++ calling back into Java
  by name; without the rule there are no calls.
- **MediaPipe** (`tasks-vision`, `tasks-core`) — same, plus protobuf
  fields read reflectively, so `GeneratedMessageLite` field names have to
  survive even where the class is kept.

Also kept whole: Nitro (`com.margelo.nitro.**`, which is what
react-native-iap is now — the one path where a failure costs a customer
money), CallKeep, and our own three modules under `ai.therahome.**`.

**R8 does not fit in the daemon Expo configures.** The first release build
died in `minifyReleaseWithR8` with "the JVM garbage collector is thrashing
and after running out of JVM Metaspace" — 2 GB heap, 512 MB metaspace. It
reads like a broken keep rule and is not one. `plugins/withAndroidR8.js`
raises it to 6 GB / 2 GB, so the next person to build on a different
machine does not lose an hour to it.

**Resource shrinking is deliberately still off.** The warning is about
DEX, and resource shrinking is the half that strips drawables and assets
referenced by name — including `pose_landmarker_lite.task`. Verified
present in the output APK, along with the JS bundle.

**Two rules were missing, and only the device found them.** The build was
green, lint was green, and the DEX contained everything the first check
looked for. Then:

1. The app **crashed on launch** —
   `ClassNotFoundException: livekit.org.jni_zero.JniInit`, then
   `Fatal signal 5 (SIGTRAP)`. jni_zero registers every WebRTC native
   method and lives in a SIBLING package to `livekit.org.webrtc`, which
   was all the first rule covered. Redrawn one level up at
   `livekit.org.**`.
2. The app then launched cleanly but logged, every time,
   `ClassNotFoundException:
   expo.modules.adapters.react.apploader.RNHeadlessAppLoader`. **Not
   fatal, which is what makes it the worse of the two**: it does not
   crash, it just means no background task ever starts again — on this
   app, the push that rings an Android phone for a call while the app is
   killed. Confirmed against versionCode 23: the class is in that DEX,
   and `usage.txt` lists R8 removing it from this one. It is reached by
   `Class.forName` on a string read from `<meta-data android:value>`;
   AGP auto-keeps `android:name`, and has no way to know a `value` is a
   class name.

The lesson is the cheap one to state and the expensive one to learn:
**a release build with R8 has to be run on a phone before it is trusted.**
Neither failure was visible from the build, the lint, or the DEX contents.

**What was verified**, by reading the DEX of the built APK rather than
trusting the rules: `livekit.org.webrtc.PeerConnection`,
`PoseLandmarker`, all three `ai.therahome` modules,
`VoiceConnectionService`, `com.margelo.nitro.iap`, `BillingClient`,
`WebRTCModule`, Reanimated, Firebase Messaging, Google Sign-In and
expo-notifications all survive with their original names.
`com.facebook.react.ReactActivity` is renamed to `com.facebook.react.p` —
obfuscation working, not a class gone missing. `expo.modules.updates` is
absent because expo-updates is not a dependency; the manifest meta-data
keys are template leftovers.

**Upload the AAB, never a bare APK.** Obfuscated stack traces are only
readable because `mapping.txt` rides inside the bundle for Play to
de-obfuscate with. The universal APK built for this check is 252 MB
because it carries all four ABIs at once; the AAB splits them and is not
comparable.

And on the device, from logcat with the R8'd build installed:
`Successfully loaded NitroIap C++ library`, the bridgeless ReactHost
creating its instance and attaching a surface, and
`NativeLibrary: Loading native library: lkjingle_peerconnection_so`
followed by `PeerConnectionFactory ... initialized` — the exact path that
had crashed. No FATAL, no ClassNotFoundException.

**Not verified by machine:** everything behind the lock screen. The test
handset takes a pattern, so the call, purchase and motion-tracking flows
are the owner's to run.

**Not done:** Play also suggests AGP 9.0. Expo SDK 57 pins AGP 8.12, so
that is an Expo upgrade, not a setting.

## 2026-10-21 — The app can say "you are too old" (shipped off)

Owner's question: *"người dùng vẫn phải cập nhật thủ công à, hay không nhận
được thông báo gì?"*

Neither store notifies anybody. iOS has no such notification at all; both
stores lean on the phone's own auto-update setting — on by default, but it
runs overnight, on Wi-Fi, while charging. So a release reaches most people
within a day or two and reaches the rest **never**: someone who switched
auto-update off keeps the build they installed in September for as long as
they own the phone.

Survivable until the server moves. Edge functions, RPCs and the schema go
on changing; an old binary eventually calls something that is not there any
more, and the customer hits a failure nobody can reproduce.

**Two thresholds, per platform, in `app_config`** — the shape every other
app uses:

| key | effect |
|---|---|
| `ios_latest_version` / `android_latest_version` | a card with a "Để sau" |
| `ios_min_version` / `android_min_version` | a wall with no way past it |

Per platform because the stores release on their own clock: Apple approves
in about a day, Play rolls out over several. One shared threshold raised the
moment Apple approves would block every Android customer whose update has
not been offered to them yet.

**All four ship empty, and empty means off.** Nothing appears until somebody
sets a value in WEB Admin → "Nội dung ứng dụng".

**Everything fails open, and that is the design.** `decideUpdate()` treats a
blank row, a missing row, an unparseable string and an unknown installed
version as "no update needed". `tests/app-update.test.cjs` (`npm run
test:update`, 8 tests) exists for exactly one reason: these values are typed
by a person into a web form, read by every install on the next launch, and
the `required` verdict has no way past it. A gate that failed closed would
take every customer's app away over a typo — and the person who made the
typo would be the only one who could undo it.

**The nudge asks once per build.** Dismissing records the installed version;
the next release makes that record stale and the card returns by itself.
There is no dismissing a required update, which is what required means.

**The trap worth writing down**, and it is in the admin help text too: never
set `min_version` to a build that is still **in review**. App Review runs
the older binary, would hit the wall, and would reject the app. Raise it
only after the new build is live.

Where it lives: `src/lib/appUpdate.ts` (the decision, pure and tested),
`src/components/UpdateGate.tsx` (the two shapes), mounted last in
`app/_layout.tsx` so a required update covers the call bar, the incoming-call
sheet and onboarding alike. The store button opens `itms-apps://` /
`market://` and falls back to the https page.

**Not done:** no `expo-updates`, so this is still store updates only — the
gate tells people to go to the store, it cannot deliver JavaScript over the
air. That remains a separate decision.

## 2026-10-23 — Home v3: the photo-backed home screen

`app/(tabs)/home.tsx` is now a translation of **`TheraHOME Home v3.html`**
(`home-oura.jsx`) from the Claude Design project. It replaces the light
card-stack Home: a full-bleed photograph, glass panels over it, and a hero
that scrolls away under a darkening scrim.

**Only Home changed.** Roadmap, Store and Community keep the shared white tab
bar and the light theme; the owner is still designing those (2026-10-23).

### Reading the design again

`DesignSync` refused every call until `/design-login` was run once from an
interactive terminal — headless sessions cannot start that flow, and the
error says so. It is a one-off per machine; after it, `get_file` on project
`d030fe5f-…` works normally. **The upstream files for this screen are
`home-oura.jsx`, `ios-frame.jsx`, `image-slot.js` and `TheraHOME Home
v3.html`.** They were deliberately NOT frozen into `.design-reference/`:
hand-transcribing 13KB of JSX would have produced a diff baseline nobody
could trust. Re-pull them with `DesignSync.get_file` instead — that is now
the cheaper and more reliable path.

### What the prototype does that React Native cannot

Three effects were dropped, each noted at the place it would have gone:

- **The blurred second photo.** The prototype stacks a `blur(9px)` copy of
  the hero image masked to the lower 40% of the frame. There is no blur
  without `expo-blur`, which is a native module — a new dev-client build
  before anyone could even look at the screen. The scrim is already 75–95%
  opaque exactly where that copy would show, so the sharp original under the
  scrim is the whole surviving effect.
- **`backdrop-filter` on the glass.** Same reason. What carries the panels is
  the tint and the hairline, which is most of it: the designer had already
  put a near-opaque dark fill (`rgba(20,40,56,0.38)`) under every blur.
- **The scroll mask.** A CSS mask feathers the scroll content's top and
  bottom edges; RN would need a masked view. The header gradient and the
  bottom scrim do the same job.

Gradients are `react-native-svg` (`components/home/VerticalGradient.tsx`),
not `expo-linear-gradient` — same reasoning, and svg was already a dependency.
**No native module was added, so an existing dev client loads this over the
JS bundle with no rebuild.**

### Real data behind the prototype's fixtures

The prototype runs on fixed arrays. Everything here is the hooks Home already
used, unchanged — the data layer was not touched at all:

| Prototype | Now |
|---|---|
| 28 dots, 14 green then 14 red | one dot per `program_days` row, by real status (`GlassRoadmapCard`) |
| `PAIN_SETS[7\|14]` | `usePainLogs`, windowed, labelled with the real day number |
| `cups` in component state | `useWaterLog` / `useSetWaterLog` |
| `NGÀY 10/14` | `useAccessibleProgress` — still excludes IAP-locked phases |
| "Giai đoạn 2" | the position of today's `phaseId` in the programme |
| a hardcoded article | the pinned official post, same one Community pins |

Two additions the prototype has no concept of, both of which a real customer
hits on day one: the discomfort chart has an **empty state** (nobody has
logged anything yet), and the hero keeps all four of its old branches —
roadmap-not-published, still-resolving-locks, has-a-day, and
not-yet-activated.

**"Luyện tập 30p" is a fixed string.** Nothing records how long a session
took. The owner asked (2026-10-23) to keep the design's figure rather than
drop the metric or compute a substitute. Swap it the day a session logs its
duration — `app/(tabs)/home.tsx`, search for `value="30p"`.

### The bottom bar

The design's bar is a translucent pill over the photograph; the shared one in
`(tabs)/_layout.tsx` is an opaque strip under it. So `CustomTabBar` returns
`null` while `home` is the focused route and Home paints `HomeGlassNav`
itself. The assistant is the *same* `AssistantBubble` component with two new
props (`placement="inline"`, `appearance="glass"`) — the AI/specialist picker
sheet is shared, not duplicated.

When the other three tabs get their own v3 designs, the per-route opt-out is
what should collapse back into one bar.

### Two deliberate losses, and one thing left alone

- **The product dropdown is gone from Home.** v3 puts the device name in the
  header instead. Switching devices still works from the Roadmap tab, which
  is where Home's dropdown was mirrored from in the first place.
- **`PainChart.tsx` and `WaterCard.tsx` are now unused.** Kept, not deleted:
  the other three tabs are mid-redesign and a light-theme chart or water card
  may well land in one of them. Delete them if that turns out false.
- **`UpgradeCard` has no v3 design**, so it still renders with its own light
  card chrome in the middle of the glass stack. It was kept rather than
  dropped because dropping it would silently remove an upsell — but it is the
  one thing on the screen that does not match. Needs a design.

### Tokens

No hex was hardcoded. The screen's palette is `homeGlassColors` in
`src/theme/colors.ts`, sitting beside `painScaleColors`/`poseColors` for the
same reason those do: it is read on a photograph under a scrim, so it does
not flip with the light/dark setting. `Inter_200ExtraLight` was added to the
font load for the 72pt day numeral — an asset from the already-installed
`@expo-google-fonts/inter`, so a download, not a build.

## 2026-10-23 (later) — Home v3, second pass: the blur, the raised edge, SF Pro

The owner sent a screen recording of the prototype and asked for the scroll
effect and a 100% match. Three things were wrong or missing in the first pass.

### The raised edge was flattened into a border

Every Home v3 surface is built in the prototype from a 145° sheen plus **two
opposing inset shadows**:

```
background: linear-gradient(145deg, rgba(255,255,255,0.07), transparent 55%)
box-shadow: inset  1.5px  1.5px 1px rgba(255,255,255,0.16),
            inset -2px   -2px  4px rgba(0,20,40,0.18)
```

The first pass collapsed all of that into one flat `borderColor`, which is
exactly why it read bezel-less beside the design. `components/home/
NeumorphicSurface.tsx` now paints it with `react-native-svg`: the fill carries
the 145° sheen, and the stroke runs light → neutral → dark along the same
diagonal, which is what two opposing inset shadows amount to. It measures its
own box via `onLayout` because the rim is stroked ON the rect edge and
react-native-svg has no `calc()`.

Used by the metric discs, the cards, the nav pill, the two header buttons,
the start pill, the water steppers and the assistant button. The flat
`borderWidth`s were removed from `glass.ts` at the same time — leaving both
cancels the effect out.

### The blur

The prototype runs `filter: blur()` over the hero as it scrolls. React Native
cannot blur a live view, so this took two mechanisms:

- **The photograph** — two stacked copies, sharp and `blurRadius={18}`,
  cross-faded on scroll. `blurRadius` is RN core; no dependency.
- **The text, gauge and button** — `expo-blur`'s `BlurView`, which blurs
  whatever was painted beneath it, clipped to its own bounds. It is the LAST
  child inside the hero block, so it catches the hero's own content, and it
  scrolls with that block rather than sitting on a fixed region of the screen
  — otherwise a card scrolling up into that region would blur too, which the
  recording clearly shows does not happen.

  Held at a fixed `intensity` and faded in by **opacity**, deliberately:
  animating `intensity` would drop the whole thing off the native driver.

**This added `expo-blur`, the first native dependency this screen needed.**
Until then every change here reached the phone by re-bundling JS into an
existing binary; from this commit on, Home v3 needs a dev client built after
2026-10-23. The owner approved the rebuild.

### SF Pro

The prototype asks for `"SF Pro Display", "SF Pro Text", -apple-system`, and
the hero's proportions are tuned to it — the 72pt hairline numeral especially.
So this screen, and only this screen, steps outside the app's Inter:
`heroFont()` in `components/home/glass.ts` returns the system face on iOS
(which IS SF Pro) and keeps Inter at the matching weight on Android, which has
no SF Pro and would otherwise fall back to Roboto at a weight Inter would have
rendered differently.

### Also fixed, from the owner's side-by-side

- **The photo was framed wrong.** `resizeMode="cover"` was left to size itself
  from `left`/`right`/`height`, and it put the figure off the right edge. It
  also cannot express the prototype's `object-position: 50% 0%`. The cover
  maths is now done by hand in `home.tsx` — scale to cover, centre
  horizontally, hang the extra height off the bottom.
- **The header showed `Thiết bị hỗ trợ cổ · Th…`** — the catalogue name is a
  sentence. `deviceWordmark()` takes whatever follows the last `·` and
  uppercases it, giving `THERANECK+`.
- Store icon: bag → **cart**. Training metric: clock → **stopwatch**.
  Assistant: the brand avatar → the **robot glyph** in a glass disc, as the
  design draws it. `bot`, `shopping-cart` and `timer` added to `Icon.tsx`.
- **"Hướng dẫn nhanh" was removed.** The first pass added it to preserve the
  old Home's quick-guide button; the recording confirms the design has no such
  link. The day's video is still reachable through "Bắt đầu hôm nay" → the day
  screen, so no feature was lost.

### One bug the device caught that nothing else did

The first device run crashed instantly with `Property 'R' doesn't exist`.
`ArcGauge` called a module-scope `'worklet'` helper from inside another
worklet; serialised to the UI thread, that helper arrives **without its own
closure**, so the geometry constants simply do not exist there. Typecheck,
lint and `expo export` all passed. The maths is now inlined into the worklet
that needs it, where the babel plugin captures the constants properly, and
`pointAt` is a plain function used only to build the static path.

**The rule**: do not call a module-scope worklet from another worklet. Inline
it, or pass what it needs as arguments.

## 2026-10-24 — Why the Debug configuration could not be built, and the fix

Debug had been unbuildable on this machine for at least a week, and it failed
in a way that looked like something else entirely: the 2026-10-17 Debug build
in DerivedData was a *partially written* `.app`, and installing it gave

```
dyld: Library not loaded: @rpath/TheraHOME.debug.dylib
```

which reads as a packaging bug. It was not. The build had failed and left the
`.app` behind. Two separate faults, stacked:

### 1. Xcode 16's debug-dylib split + SwiftUICore

With `ENABLE_DEBUG_DYLIB` on (Xcode 16's default for Debug), the app's own
code links into a separate `TheraHOME.debug.dylib`. That link step fails here:

```
cannot link directly with 'SwiftUICore' because product being built
is not an allowed client of it
```

`plugins/withIosNoDebugDylib.js` sets `ENABLE_DEBUG_DYLIB = NO` for every
Debug configuration, putting the code back in the main binary where it lived
before Xcode 16. Release never used the split, which is why Release always
worked.

### 2. The prebuilt React core was always the Release flavour

With that out of the way, the link failed again:

```
Undefined symbol: _OBJC_CLASS_$_RCTPackagerConnection
referenced from libexpo-dev-launcher.a
```

React Native ships its core, its C++ dependencies and Hermes as prebuilt
xcframeworks (`RCT_USE_PREBUILT_RNCORE`, on unless
`ios.buildReactNativeFromSource` is set). A script phase swaps in the
Debug-flavoured artifact, and its test is:

```sh
CONFIG="Release"
if echo $GCC_PREPROCESSOR_DEFINITIONS | grep -q "DEBUG=1"; then CONFIG="Debug"; fi
```

**CocoaPods never puts `DEBUG=1` on a pod target** — `React-Core-prebuilt`'s
Debug xcconfig is just `$(inherited) COCOAPODS=1`. So the test never fired and
every Debug build linked the Release core, which has no dev-support classes in
it. `plugins/withIosPrebuiltDebugArtifacts.js` adds `DEBUG=1` to the Debug
configuration of `React-Core-prebuilt`, `ReactNativeDependencies` and
`hermes-engine` through a Podfile `post_install` hook. All three swap together
on purpose: a Debug core against a Release Hermes is not a combination anybody
tests.

### 3. A stale marker, which needed clearing once by hand

`replace-rncore-version.js` keeps `React-Core-prebuilt/.last_build_configuration`
and skips the swap when it already matches — plus:

```js
// Assumption: if there is no stored last build, we assume that it was build for debug.
if (!fileExists && configuration === 'Debug') return false;
```

Those two rules had left the marker saying `Debug` while the extracted
artifact was Release. Writing `Release` into the three markers
(`Pods/`, `Pods/React-Core-prebuilt/`, `Pods/ReactNativeDependencies/`) made
the next Debug build notice the mismatch and extract properly. **If Debug ever
starts failing on a missing React symbol again, check those markers against
what is actually extracted before anything else.**

### A measurement trap worth remembering

While chasing this I "confirmed" twice that the prebuilt core had no
dev-support symbols, using `nm -g`. That was wrong: `nm -g` reports nothing
useful for this framework — even `_OBJC_CLASS_$_RCTBridge` comes back as zero.
`nm -a` finds 85 symbols mentioning `RCTPackagerConnection`. The conclusion
happened to point the right way, but the evidence for it was junk.

### Where this leaves the loop

Debug builds and installs again, so `npx expo run:ios --device <udid>` gives
live reload over Metro. The Release path still works and is what the fast
"re-bundle JS into an existing binary, re-sign, install" loop uses (~1 min, no
native compile) when the native side has not changed.

## 2026-10-24 — The arc gauge sat at zero on day 14

Reported as "why is the bright dot at 0 when it is day 14". Not an animation
fault — the gauge was being handed provisional numbers and chasing them.

`console.log` on the gauge's inputs, read off Metro, gave the whole story in
four lines per launch:

```
[ArcGauge] value 0,  max 1   target 0
[ArcGauge] value 0,  max 14  target 0
[ArcGauge] value 14, max 28  target 0.5
[ArcGauge] value 14, max 14  target 1
```

`useAccessibleProgress` reports **provisional** values until the phase-lock and
purchase queries settle — 28 reachable days before, 14 after — and says so
through `isReady`. The hero copy already gates on that flag; the gauge, which
renders above it, did not. So every launch restarted a 1.2s fill from whatever
the head had reached, three times over: the head crawled near zero, jumped to
half, then to full. Screenshot it early enough and it reads as stuck at 0.

`ArcGauge` now takes `ready` and holds empty until the numbers are real, then
fills once. **Anything else that animates off `useAccessibleProgress` needs the
same gate.**

### Two wrong turns on the way, both from testing badly

- Blamed `MaskedView` for freezing UI-thread animation in its subtree. Reading
  `RNCMaskedView.m` settled it: the component sets `self.maskView` and nothing
  else — no rasterisation, no snapshot. It was never implicated.
- Before that, the same gauge really had been broken by `<Filter>` /
  `<FeGaussianBlur>`: they compile and typecheck, but on iOS the filtered paths
  do not draw at all, which left only the one unfiltered head dot on screen.
  The bloom is concentric strokes now. **Do not use react-native-svg filter
  primitives in this app.**

Both times the fix only arrived after measuring instead of reasoning from the
screenshot.

## 2026-10-24 — Water is an instrument dial now, not a tumbler

The photographed glass is gone: `WaterGlass.tsx` and `assets/water/` were
deleted, and `src/components/home/WaterDial.tsx` took its place in Home's card
stack. The owner's reference is a dark panel with a bezelled dial, a blue band
running clockwise from twelve o'clock, eight tick marks, and a needle. The two
knobs either side step the count. The needle is red and stops well inside the
ticks: the first pass had it blue and reaching the band, which read as the
pointer fouling its own scale (owner, same day).

### The radii are measured, not chosen

The reference image was sampled in polar coordinates around the dial's centre —
counting white and blue pixels by radius — which gave the band at 229–258px,
the ticks at 224–249, the rim at 263–271 and the drop glyph at 97–134, on a
dial 271px in radius. Everything in the component is those numbers scaled by
98/271 into a 200-unit viewBox. The first pass was eyeballed from a screenshot
instead and had the band half again too thick and the glyph nearly three times
too big; a 20-line histogram settled it in one go.

### How it moves

One shared value, `turn`, drives both the arc and the needle, so the pointer can
never disagree with the band: the arc's `d` is rebuilt from it in a worklet, and
the needle is a separate `Animated.View` that is simply rotated. `turn` is capped at 0.9999 — a 360° arc has its start and
end at the same point and draws nothing at all. It stays at zero until the
section scrolls into view, then springs to today's count.

Pressing a knob writes a local `shown` first and calls `onSet` second, the same
optimistic trick the glass needed: waiting for the mutation and the query cache
to come back round is what made the old buttons feel slow.

The panel itself is a plain `GlassCard`, like every other card in the stack —
the reference's own near-black panel was the one thing that had to go, because
on this screen it was the only opaque card among translucent ones and the stack
stopped reading as one material. The dial's face keeps the dark, but tinted to
the screen's blue-black and kept darker than the card, so it reads as sunk in.

## 2026-10-24 (later) — The card stack lost its cards

Home's scrolling stack is flat now: `glassCard` paints nothing, `GlassCard` no
longer wraps its children in a `NeumorphicSurface` rim, and the panels'
drop shadows are gone. Content sits straight on the screen's own background,
which is what the owner asked for. What replaced the card edge:

- `GLASS_CARD_GAP` 10 → 28. The gap is the only thing separating two blocks
  now, so it has to be big enough to read as a break.
- `GLASS_CARD_PADDING` 16 → 8, applied horizontally only, which lines the
  stack up with the hero instead of insetting it twice.
- `UpgradeCard` was redrawn in `homeGlassColors`. It renders on exactly one
  screen, and it was the last light-themed card left; flat, on a dark scrim,
  it would have been the only sheet of white paper on the screen. Its pill
  keeps a fill, because that is the part you press.

Each block still fades and lifts into view through `ScrollFade` — with no card
outline, that entrance is now the main thing that tells one block from the next
as you scroll.

## 2026-10-24 (later still) — Three things the launch video showed

The owner recorded a cold launch and a scroll. Most of what is visible in it
is the dev client: the "Downloading 0%…100%" banner is Metro handing over a
19MB debug bundle, and nothing in a release build does that. Underneath it
were three real faults.

### A scroll gesture re-rendered the whole screen

`lookAt` — where the mascot is looking — was `useState` on HomeScreen, written
from `onTouchStart` on the root view. The first touch of every drag therefore
re-rendered Home entire: hero, chart, dial, roadmap, article card. It now
lives in `src/components/home/glanceStore.ts`, a module-level store read
through `useSyncExternalStore` by `HomeMascot` and by nothing else, so a
glance costs one small subtree instead of the screen.

Still re-rendering Home once mid-scroll: `setWaterActive`, when the dial
reaches the middle of the screen. Once per session, by design — if that single
hitch is visible it can move to the same store.

### The white flash was the app shell

`app/_layout.tsx` wraps everything in a `bgApp` (#EEF3FB) view. It is visible
for exactly one handoff — the frames between the splash coming down and the
first screen painting — and for a signed-in boot that screen is Home, which is
dark. It now uses `homeGlassColors.sky[4]` while `inApp`, so the gap matches
what lands in it instead of flashing near-white.

### The hero's placeholders were a missing warm-up

`useHomeWarmup` deliberately skipped `program_days`, which is the longest part
of the chain: phases, then days, two serial round trips behind the programme
list. So the splash came down and the hero sat in placeholders for over a
second. It now warms the first activated programme's days and waits for them
to settle (success or error, not merely "not loading" — there is a render
between the two queries where nothing is in flight). The cap went 2500 → 3000
ms, which on a release build is 1.2s past the splash's own 1820ms minimum.

It warms the FIRST programme rather than re-deriving Home's choice of one.
That rule reads the persisted selection, the default product, the publish flag
and the review-account exemption; a second copy of it here would drift.

## 2026-10-24 (evening) — Measuring the scroll instead of arguing about it

The owner filmed a scroll that still stuttered. Rather than guess again, the
recording was measured: each frame's vertical displacement was recovered by
correlating a 40×800 column of it against the frame before (row-averaged to
1-D first, searched over ±40px). Through the hero's fade the series reads

    -16 +4 -17 +4 -8 0 -10 0 -6 +2 -4 0 ...

— **one frame in four does not move at all**, and the next one jumps double.
On a 30fps capture that is the app rendering in the low twenties. A fling
later in the same recording runs `-12 -12 -40 -37 -29 -5 -9 -32 -9`: the
velocity swings sixfold between frames. That pattern is GPU-bound compositing,
not JS — which matters, because it means a release build would not have fixed
it.

What was stacked in that one window: a live full-screen blur, a full-screen
mask, two cross-fading photographs, and five `react-native-svg` views being
scaled. Three changes:

- **The hero's live BlurView is gone.** A `UIVisualEffectView` re-blurs its
  backdrop every frame; it covered most of the screen, was alive for the first
  450px of scroll, and sat *inside* the MaskedView, so it ran inside that
  mask's offscreen pass. The photograph still cross-fades into a blurred copy
  of itself — the part of the effect you actually see — and the hero's content
  now fades and shrinks instead of blurring. One commented block in home.tsx
  restores it.
- **Vector content is cached, not redrawn.** iOS re-rasterises SVG when a
  layer's scale changes, and both the hero (1 → 0.9) and every card
  (0.94 → 1) are scaled by the scroll. The metrics row, the gauge (once its
  arc has finished filling) and the two still cards now set
  `shouldRasterizeIOS`; Fabric sets `rasterizationScale` to the display scale,
  so the cache stays sharp. The dial is pointedly NOT cached — its needle
  animates, and the cache would be invalid every frame.
- **The last mid-scroll `setState` is gone.** `waterActive` moved to
  `waterArrival.ts`, the same store pattern as the glance point, so the dial
  learns it has arrived without re-rendering Home.

The MaskedView stays. It is the cheaper of the two offscreen passes, and it is
there because the owner asked twice for content to disappear under the header
rather than be dimmed by a scrim.

## 2026-10-24 (night) — The skeleton was the network, so the network left the path

Warming `program_days` under the splash only started the chain earlier; it
still had to run. Session, products, programmes, phases, days — five round
trips before the hero can show a day number, and on a slow one the warm-up's
cap expires and hands over placeholders anyway. The owner saw them a third
time.

`src/lib/queryPersistence.ts` keeps a disk copy of the eight slow-moving
queries the hero is built from (`products`, `user_programs`, `program_phases`,
`user_program_days`, the two phase-lock ones, and the product defaults), read
into the cache in `_layout.tsx` before the boot gate opens and mirrored back
on a 1.5s debounce. From the second launch on, Home paints from what it knew
last time and revalidates underneath; the warm-up then returns true on its
first call instead of waiting for anything.

Three details that matter:

- `setQueryData` counts as an update, so `isFetched` is true for a hydrated
  query — which is exactly what `useAccessibleProgress.isReady` and the hero
  gate on.
- A hydrated entry never overwrites one that is already newer. The disk read
  cannot lose that race in practice (tens of ms against a round trip), but a
  bug that only appears when it does is one nobody would ever reproduce.
- The whitelist is short on purpose. Posts, notifications and anything counted
  per-day are cheaper to refetch than to reason about when stale.

First launch after an install still walks the chain. Nothing can fix that one
but a faster chain.

## 2026-10-24 (night) — The mask is gone; the edges moved into the blocks

The owner chose smoothness over the look of it (asked directly). `MaskedView`
is out of `app/(tabs)/home.tsx`: a mask makes iOS render the layer it covers
into its own buffer on every frame, and what it covered was the entire
scrolling screen.

Each block now enforces the same two edges itself, from its measured geometry.
`ScrollFade` builds opacity as the product of two guards — one keyed to the
block's bottom clearing the nav, one to its top meeting the header — both
plain interpolations of the same `scrollY`, so everything stays on the native
driver and the composite is `Animated.multiply`.

Two things the geometry forced:

- **The ramps scale with the room a block has.** The dial is 420pt tall in a
  640pt band; with fixed 170/130 ramps it would have begun leaving before it
  finished arriving and never been fully opaque. Each ramp is now capped at a
  fraction of the slack, which leaves every block a plateau (chart 75px of
  scroll, dial 45, article 170).
- **A hero row cannot fade before it reaches the header — it starts there.**
  The metrics row rests exactly on the header's lower edge, so the strict rule
  would have rendered it invisible at rest. The hero's three rows use a
  height-anchored guard instead: full while just below the header, gone by the
  time their bottom edge has passed under it. They dissolve one after another
  — metrics over the first 62px of scroll, the gauge 78→181, the copy
  300→438 — which is close to what the mask did to them anyway.

What is lost: the mask dissolved a block gradually across itself, top edge
first with the bottom still crisp. A block now dims as a whole. Nothing is
drawn under the fixed furniture either way, which was the owner's actual
requirement.

`@react-native-masked-view/masked-view` is still a dependency and nothing
imports it. Left installed deliberately: removing it means a pod change and a
native build, for no gain.

### The same cache crashed the screen an hour later

`undefined is not a function`, from `useAccessibleProgress`'s
`requirements.has(d.phaseId)`.

`phase_promos_lock` and `phase_purchases` both resolve to a **Map**, and
`JSON.stringify(new Map(...))` is `{}` — no error, no warning, just an empty
object. Hydrating that put something with no `.has()` where every caller
expects a Map. The round trip was the whole mechanism and I never checked what
it could carry.

The persister now tags Maps and Sets on the way out (`{__map: [...]}`) and
rebuilds them on the way in, and the storage key moved to v2 so nothing ever
reads what v1 wrote; v1's key is deleted on the next launch. Dates are
deliberately NOT handled — nothing persisted here holds one (programme rows
keep `activatedAt` as Supabase's ISO string) and a reviver guessing at
date-shaped strings would cause more trouble than it solves.

Rule for anything added to that whitelist: if the query's data is not plain
JSON, it does not go in without a tag here.

## 2026-10-24 (late) — What "smooth like the design" actually meant

The owner sent the design recording back with "closer, but not as smooth as
the design". Measured the same way as the app clip — per-frame displacement
from a 40×800 column — the prototype runs at **5% frozen frames** against the
app's 25% before any of this week's work, with a velocity series that climbs
and decays evenly (`-6 -7 -9 -4 -4 -6 -3 -4 -3 -6 -2 -7 -9 ...`). That is the
number to beat.

But the frames say something the number does not. Stepping through the
prototype's scroll: **no card ever dims**. They stay fully crisp all the way
up the screen and vanish only in a thin band at the header, because the CSS
mask cuts them there. The replacement guards were fading a card from the
middle of the screen onward — a 130pt ramp on a 290pt card means it starts
dimming while it is still the main thing you are looking at. That is the
difference the owner could see, and it is a look, not a frame rate.

`LEAVE_RAMP` is now 48pt: a block holds full strength until its top edge is
within 48pt of the header, then goes in about a twentieth of a second. Each
block is now fully opaque across most of its travel (chart 194px of scroll,
article 314px, the 420pt-tall dial 75px — tall blocks in a 640pt band cannot
do better without a mask).

Also: `photoOpacity` now ends at 0 rather than 0.15. Fifteen percent of a
photograph under a 75% scrim is about four percent of a photograph — nothing
anyone can see, and two full-screen layers for iOS to composite on every frame
of the rest of the scroll.

Still unmeasured: all of the app numbers come from a debug build, and the
prototype's come from a browser at 60fps. Until the same clip is taken from a
release build, "how far from the design" is not actually known.

## 2026-10-25 — Activity rings replace the dot grid, and prebuild bites

Home's roadmap dot grid is gone (the Roadmap tab still has it). In its place,
`src/components/home/GlassHealthCard.tsx` draws today's three Apple Activity
rings and the step count, read through `@kingstinct/react-native-healthkit`
(16.2.0 — it builds on `react-native-nitro-modules`, which this project
already had).

The goals come from `HKActivitySummary`, so they are the user's OWN Move,
Exercise and Stand targets rather than numbers we invented; the defaults
(400 kcal / 30 min / 12 h) only stand in when Health has never been set up.

### HealthKit will not tell you whether it said yes

Read permission status is deliberately unreadable — an app must not be able
to infer a condition from a refusal. So the hook can only remember that it
asked, run the queries, and treat "nothing came back" as its own state. Hence
three real states: a connect button before asking, the rings when there is
data, and a plain "nothing recorded today" with a route into Settings when
there is not. A card full of zeroes would be a lie.

The card renders nothing on Android and on any device with no Health app —
Health Connect is a separate library and a separate Play declaration, and the
owner chose one platform first.

### The fade model was wrong for tall blocks

Keyed to one edge and a fixed 48pt ramp, a 290pt chart hit zero opacity the
moment its top edge met the header — with all 290pt of it still on screen, in
the middle of an otherwise empty screen (owner's screenshot). Both fades are
now anchored to the block's own two edges: full strength while it is entirely
inside the band, fading in proportion to how much has left it, zero only once
it has genuinely gone. A tall block therefore dissolves slowly and a short one
quickly, which is what reads as "it went under" rather than "it switched off".

### Two build traps, both self-inflicted

- `expo prebuild` regenerates `ios/` from scratch, and `DEVELOPMENT_TEAM`
  lives in `project.pbxproj`. It had survived only because nobody had
  regenerated the project since setting it by hand in Xcode. The first
  prebuild lost it and the build died in signing.
  `plugins/withIosDevelopmentTeam.js` now writes it every time.
- The build command was written as `xcodebuild … ; echo "exit=$?"; tail …`,
  so the status the harness saw came from `tail`. It reported success while
  the log said `** BUILD FAILED **`. Only checking the `.app`'s timestamp
  caught it. **Never let anything run after a build command whose exit code
  matters.**

## 2026-10-25 (later) — The unit of a reveal is a row, not a card

Third attempt at Home's edges, and the first one that is not a compromise
between two things that cannot both be true of a card.

A card is 290–420pt tall. Ask it to be gone before its top meets the header
and it vanishes while all of it is still on screen; let it fade in proportion
to how much has crossed and its top sits under the header at 90% opacity,
which is the one thing the header exists to prevent. Both were shipped, both
were reported, and they are the same mistake: an edge effect applied to a unit
far larger than the edge.

`ScrollFade.tsx` now exports three things and the unit is the ROW:

- `ScrollFadeProvider` carries the scroll offset and the two screen edges, so
  nothing has to be drilled through three levels of card.
- `FadeGroup` measures itself and publishes its absolute position downward
  without touching how it looks. `onLayout` reports a child's position
  relative to its PARENT, so each level adds its own offset — which is what
  lets a legend row inside a card inside the stack know where it really is.
- `Reveal` fades one row, keyed to its own two edges.

Leaving is front-loaded on purpose (`[0, .15, .35, .6, 1] → [1, .6, .25, .05,
0]` of the row's own height): a straight ramp left readable text under the
header. Arriving is slower and in three steps so a block of rows comes up one
after another — which is what the owner asked for, and which falls out of the
geometry rather than needing a stagger timer.

Rows now revealed individually: the hero's three, the chart's legend / plot /
empty state, the dial's title / dial / sentence / rule, the health card's
header and body, the articles header and card.

## 2026-10-25 — A phone with no Apple Watch has no rings

The rings came back 0/400, 0/30, 0/12 — my own default goals, which meant
`queryActivitySummary` had returned nothing at all. Exercise and Stand are the
Watch's measurements; without one, iOS has no activity summary to give.

So `HealthActivity.rings` is nullable, and when it is null the card shows what
an iPhone CAN count on its own: steps against 10,000, distance, flights
climbed — one ring instead of three, and a line saying why. Three rings of
zero against goals nobody set would have been theatre.

The card's body is also centred now rather than pinned left: with no card
background behind it, a left-hugging group left a visibly dead right half.

### The offsets were adding up, and one view did not play along

All three of the owner's screenshots — rows showing through the nav at rest,
rows gone the instant a scroll started, the health card absent entirely —
were one bug. `Reveal` built its absolute position by adding each level's
`onLayout` offset to its parent's, and `GlassCard` sits between the stack and
every row inside a card without participating. So every row believed it was a
few points below the top of the stack: rows whose real position was near the
nav were computed to be mid-screen (visible at rest), and rows further down
got a negative "already past the header" offset and could never be drawn at
all.

Positions now come from `measureLayout` against the scroll content view,
which cannot drift however many plain views sit in between. The content view
also counts its own height changes into `version`, because a row's `onLayout`
does NOT fire when a card above it grows — its position inside its own parent
did not change.

The owner also asked for the UI rules to be written down rather than
rediscovered: `docs/home-ui-rules.md`.

## 2026-10-25 (evening) — The mask comes back, because nothing else can do it

The owner sent the design's own spec: the scroller is cut by a vertical
`mask-image`, transparent for the first 96px and opaque by 122. And the thing
they kept asking for — "the chart's top half fades while its bottom half has
not" — is only possible by pixel. A row's opacity takes the whole row at once,
which is why both attempts at it failed in opposite directions.

So `MaskedView` is back, with the dissolve band sitting just above the
header's lower edge (62pt, longer than the design's 26 because the owner asked
for gradual) and a 44pt band before the nav. `Reveal` kept only its entrance;
the hero went back to being one block, as the design describes it. Two more
things from that spec landed with it: the header's backdrop gradient, which is
transparent at rest and darkens with `heroK`, and the hero's scale, which is
1 → 0.94 rather than the 0.9 that had been guessed.

The cost is an offscreen pass per frame, which is exactly why it was removed
on 2026-10-24 — but it shared that frame with a live full-screen blur, which
is gone now, and with un-cached vector content, which is cached now. Measure
before concluding anything.

### Why the health card said there was no data

`queryStatisticsForQuantity` on a type that was never authorised does not
return empty — it throws. Distance and flights were added to the read set
after the owner had already granted access to steps, so those two threw, the
`Promise.all` rejected, and the card reported "nothing recorded today" on a
phone that had counted 672 steps an hour earlier.

Each read now fails on its own, the stored "we asked" key moved to v2 so the
new types get an authorisation sheet, and the empty state has a Try again
button — iOS only shows the sheet for types it has not already decided, so
asking again is cheap.

## 2026-10-25 (night) — The design's curve, a water switch, and copy

- **`Reveal` now uses the design's own thresholds** — an element's centre at
  1.02 → 0.76 of the viewport to come in, 0.34 → 0.06 to go. Centre-based is
  what makes the fade start well below the header, which is what the owner
  was pointing at; the mask still does the per-pixel dissolve at the edge.
  Last threshold is 0.06 rather than the design's 0.10 so nothing reaches
  zero while standing in open space.
- **The hero is cached as one bitmap** (`FadeGroup rasterize`) once its arc
  has filled, instead of three separate caches. It is scaled and translated
  on every frame of the scroll, and everything in it is vector.
- **Water reminders**: five local notifications a day (09:00, 11:00, 14:00,
  16:30, 20:00) behind a switch on the card, persisted in `useAppStore`.
  Deliberately not routed through `scheduleReminder` — that tags its
  notifications so the inbox listener writes a `notifications` row for them,
  and a nudge to drink a glass is not something to find again a week later.
  The switch corrects itself if the permission prompt is refused.
- **Copy rewritten.** The owner's note was that it read as AI: "Lấy số liệu
  vận động hôm nay từ ứng dụng Sức khoẻ của bạn" became "Nối với app Sức
  khoẻ để xem hôm nay bạn đi được bao nhiêu", and the em-dash explanation of
  the missing rings became a plain sentence. Rule 25 in home-ui-rules.md.

## 2026-10-25 (late) — The judder was a number I chose, and measured wrong

The owner's recording showed the content jerking BACKWARDS, and this time the
measurement was unambiguous: correlating a column of the frame against the one
before it gives a clear single minimum each time, and the series reads
`-7 -6 -6 +6 -5 -3 -3 +3` — three frames up, one frame back, forever. Not an
estimator tie: the SAD curve at the jumping frames is monotonic to its
minimum, with no second candidate.

The period is four frames at 58fps ≈ 68ms. `scrollEventThrottle` was 64.

The comment above it claimed the throttle "only governs the JS listener,
because the parallax, the fades and the mask run on the native driver". That
is wrong on iOS: the native animated driver is fed by the same dispatched
scroll events, so throttling them to 64ms updated every scroll-linked
transform four times more slowly than the scroll itself — and the mismatch
between a 60fps scroll and 15fps transforms is what reads as kicking
backwards. It is now 16.

### The prototype's scroll, read rather than remembered

`home-oura.jsx` from the design project, for the parts that govern scrolling:

- `ScrollFade` keys on each element's CENTRE as a fraction of the viewport —
  `inK = (1.02 - c) / 0.26`, `outK = (c - 0.1) / 0.24`, `k = min(inK, outK)` —
  and applies `opacity: k`, `translateY((1-inK)*36 - (1-outK)*24)`,
  `scale(0.94 + 0.06k)` and `blur((1-k)*6px)`. Ours now matches all of it
  except the blur, which React Native cannot do to a live view.
- The scroller's mask is `transparent 0 → 96px, #000 122px, #000 (100%-130px),
  transparent (100%-70px)`. On its 874pt frame that top ramp ends exactly at
  the header's lower edge and the bottom one straddles the nav's top edge,
  which is what ours does.
- The hero block: `opacity max(0, 1 - heroK*1.15)`, `translateY(sy*0.45)`,
  `scale(1 - heroK*0.06)`, origin `50% 30%`. Ours matches but for the origin.
- The photograph's blurred copy is masked to the lower 55–62% rather than
  cross-faded. Ours cross-fades; left alone deliberately — the owner asked
  for the scroll only.

## 2026-10-25 (night) — Home's scroll animation moved to Reanimated

The judder is gone; what was left was a frame of lag. Measuring the owner's
side-by-side recording did not show a systematic delay (at the onset of a
scroll, the app's scrim responds on the same frame the content moves, while
the prototype's takes two) — but there is a structural one that a 30fps
recording cannot see, and it is worth removing on its own terms.

RN's `Animated` with `useNativeDriver` updates its nodes from the scroll event
in `RCTNativeAnimatedModule`'s own display-link pass, which runs after the
scroll view has already drawn that frame; every scroll-linked transform
therefore trails the content it belongs to by one frame. Reanimated runs the
worklet inside the UI thread's event handler and applies the style in the same
frame.

So Home's scroll is now one `useSharedValue` driven by
`useAnimatedScrollHandler`, and every scroll-linked style — the photograph and
its blurred copy, the parallax, the scrim, the hero block, the header backdrop
and every `Reveal` — is a `useAnimatedStyle`. `Animated` from react-native is
no longer imported by this screen.

Two things fell out of it:

- The water dial's arrival threshold is checked inside the scroll worklet and
  calls `markWaterArrived` through `runOnJS` once, instead of a JS listener
  attached to every scroll event.
- `waterTop` and `waterArmed` became shared values, because the worklet reads
  them.

Also: the "HÔM NAY" caption under the water card is gone. It read as a label
for whatever came next rather than as a divider; the hairline stays.

## 2026-10-25 — Lộ trình goes dark, and the bar floats higher

Four things, from the owner's own design (their image) rather than from the
Claude Design project.

### The day list

`PathNode` was rewritten for the dark palette: a 44pt node, a connector that
is solid blue below a finished day and a column of dots below everything
else, the title and status to its right, and a 38pt action circle at the far
right — chevron for a finished day, play for today, lock for a shut one.

Today's row is marked by a surface and a thin accent rim, NOT by the design's
red ring and glow: "nhìn hơi loè loẹt". The accent is the blue the rest of
the app already uses for "this is the thing to tap".

`PhaseFooter`'s three states (locked, available, answered) were given the
same geometry as a day row, so the survey reads as the last stop of a phase
rather than a card bolted underneath it. `ProductDropdown` gained a `glass`
appearance — a chip, not a field — and its menu now right-aligns to the chip
so it cannot run off the screen.

**No logic changed.** Every gate, every query, the review-account exemptions,
the IAP rules and the survey prompt are exactly as they were.

### Still light, deliberately

`PhaseUnlockPromo`, `RoadmapComingSoonCard` and `ProductActivateCard` are
untouched and will look out of place on the dark screen. They are three
states this account does not normally reach (unpublished roadmap, device not
yet activated, next phase to buy) and converting them half-way is worse than
leaving them for their own pass.

### The bar

The floating nav's bottom offset moved from `max(14, inset - 8)` to
`max(22, inset + 6)` — about 14pt higher on the owner's phone — after they
compared it with Shopify's. It is one exported function now
(`navBottomOffset`), because Home's scroll mask and bottom padding have to
agree with it. Lộ trình carries the same bar, so the shared white strip now
stands down for two routes rather than one.

### The day screen

The xu cards (`DayCoinCard`, `StreakCoinBanner`) and the send-a-clip-to-a-
specialist card (`FormReviewCard`) are off it. The live posture check stays.

## 2026-10-25 (evening) — Lộ trình, second pass

- **The rail no longer crosses the nodes.** It ran centre-to-centre, and
  since a node's fill is translucent the line showed straight through the
  circle and across the tick. It now spans only the 18pt gap between two
  circles, 3pt wide, in `accentStrong`.
- **Ticks are the brighter blue** (`accentStrong`, stroke 3) rather than the
  pale `accent`, and both the node and the action circle carry a
  `NeumorphicSurface` rim — the raised edge every other circle in the app
  has.
- **The three light cards were converted**: `PhaseUnlockPromo`,
  `RoadmapComingSoonCard` and `ProductActivateCard` now read the glass
  palette. One mapping, applied mechanically: `bgCard` → `surface`,
  `textPrimary` → `text`, `primary` → `accentStrong`, and so on.
- **The blue assistant bubble is gone from this tab** — the mascot already
  sits in its own bar, so there were two assistant buttons on one screen.
- **The list fades out before the nav**, through the same MaskedView rule
  Home uses; nothing shows through the bar any more.
- The title is `t('roadmap')` ("Lộ trình"), not `recoveryRoadmap` ("Lộ trình
  tập luyện").
- The bar came back down ~4pt: `max(22, inset + 6)` → `max(18, inset + 2)`.

### The owner's test account was rolled back to day 10

`khanha1k59@gmail.com` (program `24ada829…`, neck-plus) was at day 15 with
days 1–14 all `done`, so no row on the roadmap was ever "today" and the focus
treatment could not be seen. Rolled back in production, at their request:

- `user_programs.activated_at` → `now() - 9 days`, `current_day` → 10.
- `user_program_days.status` reset from `done` to `locked` for days 10–14
  (5 rows), so day 10 derives as `current`.

**Not done:** the discomfort logs for days 10–14 are still there — the delete
was refused by the sandbox's classifier, which is the right default for a
destructive statement against production. Home's chart will therefore still
plot up to day 14. Say the word and I will ask for that permission.

## 2026-10-25 (late) — The bar's own colour, and today goes red again

- **`surfaceNav` is a dark tint now**, `rgba(18,27,38,0.88)` instead of
  `rgba(255,255,255,0.08)`. A white film picks up whatever is behind it; on
  this app's blue-black that read as silver ("hơi bạc"). The active pill came
  down from 0.14 to 0.10 to match. The bar also dropped another 2pt.
- **Today's row is red again** — `#FF453A` rim, red play button, red status
  line, over a 7% red wash. Three passes to get here: the design's neon ring
  ("loè loẹt"), then blue (which lost the point), now the design's colour at
  the design's weight but without the glow.
- **The phase chevron sits in the same 38pt column as the day rows' action
  buttons** rather than hugging the screen edge, and it is a real tap target.
- **Expanding a phase cascades from its own first row.** The stagger was
  keyed to the index in the whole list, so expanding phase 2 waited out the
  delay of every row in phase 1 before it started. Collapsing fades out.
- **The specialist's clip shows a frame before you press Bắt đầu.** The
  player was created, muted and left alone until the session started, so the
  pane was black. It now loads muted, steps one frame forward, and a spinner
  covers the pane until `statusChange` reports `readyToPlay`. Sound is
  switched back on when the session actually starts.

## 2026-10-25 (night) — Dark neumorphism: shadow, not silver

`NeumorphicSurface` gained a third tone, `dark`. The two it had both carry a
bright light rim — 0.62 and 0.44 at the top-left — which is what made every
circle on the roadmap look chrome-plated against a near-black screen ("trắng
bạc"). The dark tone almost removes that edge (0.13), leans the opposite one
hard into `edgeShade` (0.8), and lets a real black drop shadow under the
control carry the depth. That is how the kit the owner sent does it: elements
the same colour as their background, raised by shadow alone.

Using it: the roadmap's day nodes and their action buttons, the survey row's
two circles, the floating bar and the assistant button, each with the shared
`darkKnob` shadow.

Also:

- `surfaceNav` went darker again, `rgba(12,19,27,0.94)`, with a heavier
  shadow under the bar (0.55 at 18pt).
- The focus red was softened from iOS systemRed `#FF453A` to `#E5484D`, and
  the row's wash from 7% to 6% — same signal, less glare.

## 2026-10-25 — Cộng đồng goes dark, and the bubble leaves every tab

### The circles

`NeumorphicSurface`'s dark tone now runs its gradients straight down rather
than along the 145° diagonal: in the owner's reference crops the light sits on
the TOP edge of a circle and the shadow on the bottom, which is what makes it
read as a dome rather than a lit sphere. The top sheen went 0.05 → 0.09, the
bottom shade 0.18 → 0.24, the light rim 0.13 → 0.17.

### The assistant bubble

Gone from every tab. Home and Lộ trình seat the mascot in their own floating
bar; the owner asked for it off Cửa hàng and Cộng đồng too, so
`app/(tabs)/_layout.tsx` no longer renders it at all. The chat entrances live
in the mascot's sheet and in Hồ sơ.

### Cộng đồng

Converted to the same dark shell as Home and Lộ trình: its own sky gradient,
the floating glass bar, and a MaskedView so the feed fades out before that bar.
The composer is a card with the image button on its right, as the owner's
reference has it, rather than a pill. The palette mapping was applied to the
feed, the post detail, the create screen, the article and profile screens, and
every component under `src/components/community/`.

`ScreenContainer` and `BackBar` gained a `tone="glass"`, because converting a
screen's contents without converting the container it sits in paints dark text
on a near-white background — which is exactly what the first run of this
produced.

**Not done, and not attempted:** the reference's purple accent (this app is
blue and red — adopting a third would need the owner's word), and the voice
note recorder in their second screenshot. That one is not a restyle: nothing
in the app records or stores audio posts.

## 2026-10-25 — Violet for Cộng đồng, glass for Cửa hàng, a deeper tick

- **Cộng đồng is violet.** The owner said to take the reference's accent, so
  `purple` / `purpleStrong` / `purpleSoft` and a `purpleSky` gradient are now
  that tab's own, and every `accent`/`accentStrong` under it was swapped. It
  stays that tab's: Home is blue, the roadmap's today is red. `ScreenContainer`
  and `BackBar` gained a `violet` tone so everything the feed opens stands on
  the same ground.
- **Cửa hàng got the same dark shell** — its own sky, the floating bar, the
  mask before the bar, the palette mapping. That was the last light tab.
- **The shared white strip is gone.** With all four tabs painting their own
  bar, `CustomTabBar`, `TabBarButton`, their styles and the per-route opt-outs
  came out of `app/(tabs)/_layout.tsx`; the navigator gets a `NoTabBar`.
- **The roadmap's tick is a deeper blue** (`tick: #2E7FF0`), and a finished
  day's circle no longer carries a pale blue ring: the rim is the dark one
  `NeumorphicSurface` paints plus the black shadow under it, which is what the
  owner's crops show.

Not done, by their word: the voice note recorder.

## 2026-10-25 — Cộng đồng, built to the reference rather than recoloured

The first pass only swapped the palette. This one follows the structure.

**The composer** is a card: the prompt row (avatar, placeholder, image
button) with four chips under it — Ảnh, Video, Tiến trình, Bài tập, each in
the reference's own colour, each opening the composer with that kind already
selected (`/community/create?type=…`). They are the four kinds this app
actually posts, which is why they are not the reference's Photo/Video/Poll/
Feeling: nothing here runs a poll or attaches a feeling.

**The post card**: a two-line header (name and badge, then the timestamp
under it) beside a 44pt avatar, the photo running edge to edge inside the
card's padding, 20pt corners.

**The action row** was rebuilt (`PostActionBar`): one row, counts beside the
icons, saving on the right — replacing the stats row plus three labelled
buttons. The reference's third count is shares; nothing here counts those, so
the share button carries no number rather than an invented one, and it opens
the OS share sheet with the post's own text.

**The create screen**: close on the left, title centred, a filled violet
"Chia sẻ" pill on the right that replaced the full-width button at the
bottom, and a row of outline icons where the type chips used to be. The
icons are only the ones that do something here — photo, video, progress,
roadmap, guidelines.

Still not done, by the owner's word: the voice note recorder.

## 2026-10-25 — One feed, a slimmer arc, and a capped photo

- **The selected tab reads as selected again**: `surfaceNavActive` back to
  0.14 from the 0.10 it was dropped to.
- **The hero's arc is slimmer and fades toward its tail.** The sweep went
  4.2pt → 3pt, the bloom from 11/7.5/5.5 to 8/5.5/4 at lower opacities, and
  the stroke is painted with a horizontal gradient (0.3 → 1): the arc runs
  left to right and fills from the left, so that gradient IS a tail-to-head
  fade.
- **The bell carries its count** (9+ past nine) instead of a dot.
- **Cộng đồng is one feed.** The Tất cả / Từ TheraHOME chips are gone, and
  with them the rule that kept every official post except the pinned one out
  of the main feed. A TheraHOME post is now a post like any other: same card,
  same surface, inline. The separate pinned `ArticleCard` went with it — it
  would have shown the same post twice.
- **The action row** lost its share button (the owner will not build
  sharing), and both counts show even at zero, as the reference does.
- **A tall photo is capped at 4:5 and cropped**, which is what the video
  player already did. A 9:16 phone photo was taking a whole screen to itself
  in the feed; tapping still opens the full frame.

## 2026-10-25 — Menus that cover what is under them, and a tidier bar

- **The post menu is opaque.** It was painted on `surface`
  (`rgba(20,40,56,0.38)`), so the post's own text read straight through it.
  Menus and sheets now use `homeGlassColors.menu` (`#1C1A26`, opaque) with a
  real shadow.
- **The violet ground is lighter** — `purpleSky` from `#241B3D/#150F26/#0B0814`
  to `#1A1529/#120F1E/#0A0912`. A hint of violet, not a violet screen.
- **Counts sit against their own icon**: 5pt inside a pair, 26pt between
  pairs. The spacing is the only thing saying which number belongs to which.
- **The selected tab is its own 54×40 marker** rather than the whole flex
  cell, which had been drawing a wide slab with the bar's rim showing through
  its corners.
- **The two header buttons lost their drop shadow and went 46 → 50pt.** On a
  photograph a shadow under a translucent chip reads as grime. The bell's
  badge now sits half outside the circle (the button had `overflow: hidden`,
  which would have clipped it).
- **The composer is a `fullScreenModal`**, its close button is a 44pt target,
  its icon row is spread rather than bunched, and the community guidelines
  are a text link under it.

### Seeded like counts

`likes_count` on the eight approved posts was raised to a stable 24–43
(`greatest(current, 18 + hash(id) % 43)`), at the owner's request, so the feed
does not read as deserted. Safe to do: `bump_post_likes` increments and
decrements rather than recomputing, so a real reaction adds to this base
instead of wiping it.

`comments_count` was deliberately left alone. It has a list behind it — the
post detail shows the actual comments — and a card promising 24 comments
above a thread of three is a lie the next tap exposes.

### 2026-10-26 — Cộng đồng: counts, spacing, the save that re-ranked the feed

Owner pass on the installed build.

- **The "..." menus on the post detail were still see-through.** The feed's
  menus were made opaque the day before; `app/community/[postId].tsx` has
  its own post menu, comment menu, report sheet and emoji bar, and all four
  were still on the translucent `surface`, so the post read through them.
  All four are `homeGlassColors.menu` now, with the deeper shadow. Same for
  `ReactionPicker`'s tray, which floats directly over a post.
  *The lesson: `surface` is a tint, not a background. Anything that FLOATS
  over content needs `menu`.*
- **Only the heart carries a number** (owner). The count moved INSIDE the
  heart's own `ReactionButton` via its `label` prop: a 44pt box around a
  21pt icon put ~16pt of air between the icon and its number, which is more
  than the gap to the next pair — so the number stopped reading as that
  heart's number. Inside one target it is 5pt, and the number is tappable
  too. `hitLabelled` now hugs its content instead of `flex: 1` (nothing was
  using the labelled variant).
- **The card was spending screen on nothing.** `postCard` keeps 14pt
  everywhere but the bottom, now 3pt, and `PostActionBar`'s `marginTop`
  went 12 → 2. The 44pt targets contribute ~11pt of their own padding at
  each edge; that was being paid twice.
- **"Xem thêm" is muted grey, not purple** — on a violet ground next to a
  violet tick and a violet bookmark it read as one more accent.
- **Saving a post sent it to the top of the feed.** `rankCommunityPosts`
  derives per-author affinity from the viewer's own reactions and saves.
  Reading those through refs stopped a tap from re-ranking directly, but
  `useTogglePostSave` invalidates `POSTS_KEY`, the refetch produced a new
  `posts` array, the memo re-ran — and by then the refs held the new save.
  Now the ranker only runs when the SET of post ids changes; a refetch that
  returns the same ids keeps the order already on screen.
- **The composer header sat on the clock.** Inside the `fullScreenModal`
  the safe-area context reported `insets.top === 0`, so the title and the
  Chia sẻ pill were drawn across the status bar. `ScreenContainer` no
  longer pads the top (the modal must run edge to edge) and the header pads
  itself by `Math.max(insets.top, initialWindowMetrics?.insets.top ?? 0) + 10`
  — `initialWindowMetrics` is read from the window at launch, outside any
  provider, so it still knows how tall this phone's status bar is.

### 2026-10-26 (later) — readability and touch targets

- Tab-bar icons 23 → 26, marker 54×40 → 56×42.
- **"Xem thêm" now toggles back to "Thu gọn"** (`seeLess` already existed in
  i18n). Expanding was one-way, so a long post could not be put back.
- `PostActionBar`'s `marginTop` is **-4**. The targets stay 44pt — the
  negative margin cancels the ~11pt of air a 21pt icon centred in a 44pt
  box carries at its top edge, which is the gap that was actually visible.
- **The composer's four chips scroll instead of sharing the width.** They
  were `flex: 1`, so each got a quarter whether its word fitted or not and
  "Tiến trình"/"Bài tập" came out clipped. Sized to their own labels the
  four need ~340pt and a 375pt phone has 319 inside the card's padding, so
  wrapping would cost a second line — a horizontal ScrollView costs
  nothing when they fit, which is the usual case.
- **Roadmap middle column up a step**: day title 16 → 17.5, status 14 →
  14.5 (`styles.status`, `numberOfLines={1}`), quiz row to match, phase
  header 12.5 → 13.5 with `flex: 1` + clamp so a long phase name can never
  crowd the 38pt chevron out of its column.
- **Back/close targets**: `BackBar` 36 → 42pt, icon 20 → 23, hitSlop 12 and
  an immediate pressed state (nothing answered the tap before the next
  screen appeared). Both full-screen media viewers' close button 42 → 46
  with the same press feedback. The composer's four tool icons are 27pt
  inside 44pt buttons.
- `store` is **"Sản phẩm"** (the tab label and the screen title read from
  the same key). `viewCommunityGuidelines` is **"Quy định cộng đồng"**.
- **The dark-mode row is gone from the profile.** `useAppStore.darkMode`
  and `ThemeProvider` are untouched — only the control was removed, since
  the app is being redesigned dark and the switch had less and less to act
  on.

### 2026-10-26 — the community strip, and a new read-only RPC

Owner's reference: a row of ringed avatars above the composer, "ưu tiên
chọn những người có tập luyện chăm chỉ nhất và có avatar".

**`get_community_highlights(p_limit)` — new, on production, owner agreed
first.** It had to be server-side: `profiles` RLS returns only your own row
by design ("no public user directory"), so no client can rank members, and
the feed only knows the 4 people who have ever posted. The function is
`stable security definer`, `set search_path to ''`, execute granted to
`authenticated` only (revoked from `anon`/`public`), and it projects just
`full_name`, `avatar_url`, `current_streak`, `completed_days` — the same
fields `get_community_profile` already returns for any user id. It requires
an avatar, requires at least one completed day, excludes deleted/locked
profiles and `admin`/`cskh`/`tester` accounts, orders by completed days then
streak, and clamps the limit to 30. 16 members currently qualify.

Client: `useCommunityHighlights` (30-minute `staleTime` — the ranking moves
once a day at most and the strip is the first thing drawn), filtered against
the viewer's blocked list and against themselves, since they are the first
circle.

`CommunityStories` draws the ring as an SVG circle with a gradient stroke
(no `expo-linear-gradient` in this project). Ring colours are assigned by
POSITION, not by a hash of the user, so the top member always gets the same
ring. It is not a stories feature: nothing expires, the first circle opens
the composer and the rest open profiles.

The header above it is the reference's too — title left, inbox bell with its
unread badge and a violet compose button right. The viewer's own avatar left
the header; it is the first circle now.

Also: `store` → "Sản Phẩm" and `community` → "Cộng Đồng" (owner's
capitalisation), the composer chip `exercise` → "Bài tập", and `glassNav`'s
shadow pulled from {0,10}/18/0.55 to {0,3}/12/0.4 — offset that far down on
an almost-black ground read as a grey stripe parked under the bar rather
than as depth.

### 2026-10-26 (tối) — thanh tab phẳng, và bảng vinh danh

- **The nav bar's silver streak.** It was the `NeumorphicSurface tone="dark"`
  rim: its gradient ends on `edgeShade` `#001428`, which is darker than the
  BAR but bluer — and therefore lighter — than the near-black violet behind
  it, so along the bottom curve it drew a grey-blue line. The bar now has no
  painted rim and no drop shadow at all: `surfaceNav` dropped to 0.72 alpha
  with one even `rgba(255,255,255,0.07)` hairline. "Chỉ cần tạo độ trong
  suốt nhẹ thôi" (owner).
- **`MemberStreakSheet`** — tapping a circle in the strip opens consistency
  (streak / days trained / rank), NOT the community profile. The owner was
  explicit that these are different things: the profile is about what
  someone posted, the strip is about what they have done.

**Blocked, needs the owner's approval:** the daily check-in the owner
designed (the "+" on the strip). It needs a production migration and the
tool refused it as a production deploy. Planned, unchanged, for when it is
allowed:
1. `daily_check_ins` (user_id, check_in_date, mood easy|normal|hard,
   day_number, shared, post_id), unique per user per LOCAL day
   (Asia/Ho_Chi_Minh — at UTC the day rolls at 07:00 local), RLS: read your
   own, no direct writes.
2. `community_posts_post_type_check` extended with `'checkin'`.
3. `submit_daily_check_in(p_mood, p_share)` — upserts the check-in, and when
   shared inserts the feed post itself. **It would insert `status =
   'approved'`**, bypassing moderation, because the text is generated from
   the roadmap, not typed. That is a policy call and is called out to the
   owner rather than assumed.
4. `get_community_highlights` to also return `checked_in_today`,
   `today_mood` and `missed_days`, and to put today's check-ins first.

### 2026-10-26 — "Điểm danh hôm nay" shipped (owner approved the migrations)

**Database** (production, in this order):
1. `daily_check_ins` — one row per user per LOCAL day (Asia/Ho_Chi_Minh),
   mood `easy|normal|hard`, `day_number`, `shared`, `post_id`. RLS: read your
   own; no write policy at all, writes go through the RPC.
2. `community_posts.post_type` now allows `'checkin'`.
3. `submit_daily_check_in(p_mood, p_share)` — upserts the check-in and owns
   the feed post: inserts it when sharing is on, rewrites its text when the
   mood changes, **deletes it when sharing is turned back off**.
4. `get_my_check_in_today()` — always returns a row: `checked_in` plus the
   roadmap's own `day_number`, so the sheet's "Đã hoàn thành ngày N" and the
   text the write generates can never disagree, and the client never does
   local-date or day-count arithmetic.
5. `get_community_highlights` → also `missed_days`, `checked_in_today`,
   `today_mood`; today's check-ins sort first; default limit 20 (owner),
   capped at 40.
6. `set_post_moderation_status()` now approves `post_type = 'checkin'`.

**Two traps, both found by running the thing before shipping it:**
- The function's OUT parameters (`check_in_date`, `mood`, …) share their
  names with the table's columns, so an unqualified `check_in_date` in the
  body raised `42702 ambiguous` on the very first call. Every reference is
  table-qualified now and the upsert names its constraint
  (`daily_check_ins_user_id_check_in_date_key`) instead of a column list.
- `trg_post_moderation_status` **overwrites** whatever status an insert asks
  for. The RPC inserting `'approved'` would have been silently flipped back
  to `'pending'`, i.e. the owner's "bài sẽ hiện ở new feed" would quietly not
  happen. The exemption had to go in the trigger.
  Verified end to end inside a transaction and rolled back: check in → post
  approved with author info filled by `set_author_info`, mood change →
  rewritten, unshare → deleted, highlights → `checked_in_today`.

**Client**: `useMyCheckInToday` / `useSubmitCheckIn`, `CheckInSheet` (mood,
progress line, share switch), the strip's ring thickens and glows with a ✓
for anyone who checked in today, and a check-in post in the feed carries its
own 👏 Cổ vũ button (the existing `celebrate` reaction — no new storage).

**The tab bar got its neumorphism back**, in black: `NeumorphicSurface` now
takes a `shade` prop. The default `edgeShade` (#001428) is darker than the
bar but BLUER — and so lighter — than the violet-black behind it, which is
what drew the silver line along the bottom curve, twice. Anything floating
on a near-black ground passes `shade="#000000"`. The selected tab is a
raised key now, same light, same shade.

**Note**: `src/types/database.ts` was hand-extended for these three
functions and the new table rather than regenerated. Regenerate on the next
schema change.

### 2026-10-26 (khuya) — neumorphism done properly, and a fixed media box

- **`NeumorphicBox`** (new). Neumorphism the way the kits build it: the
  surface is the same colour as the ground and the shape comes from two
  opposite shadows — light up-left, shade down-right — with nothing drawn on
  the edge. `NeumorphicSurface` paints its rim with an SVG gradient, and on
  the near-black violet behind the tab bar the dark end of that gradient was
  LIGHTER than the ground, which is what drew the silver line the owner
  reported three times in three different shapes. A shadow cannot do that.
  `surfaceNav` is opaque `#12121A` now: through a translucent surface the
  two shadow layers show through each other and the effect collapses.
  The selected tab is a pressed-in key (light and shade swapped).
- **Fixed media box**, `FEED_MEDIA_RATIO = 4/5` in
  `src/components/community/feedMedia.ts`. Every post's media occupies it
  whatever is inside: 1 → the box, 2 → columns, 3 → one tall + two stacked,
  4+ → 2×2 with "+N". Photos `cover` it; a LANDSCAPE video is letterboxed
  (`contain`) instead, because cropping a landscape video to a portrait box
  throws away the picture rather than the margins. The per-photo measuring
  in `CommunityPostImage` is gone.
- Honour sheet: rank is back as the third tile, each tile carries its own
  glyph and tint (flame / dumbbell / crown), and "Không bỏ ngày nào" is a
  badge under the name rather than a tick where a number should be.
- Composer card gets `marginBottom: 12` — it was the one card in the feed
  touching its neighbour.
- Cộng đồng's bell is a COMMUNITY inbox: `isCommunityNotification()` in
  `useNotifications.ts` is the list (reactions, comments, replies,
  moderation, `blog`), the badge counts only those, and it opens
  `/notifications?scope=community`, which filters the same way. Water and
  "đến giờ tập" stay on Home's bell.
- The compose button is drawn at 40pt against the bell's 44: a solid disc
  reads bigger than an outlined one of the same size.

**Why the English article showed on a Vietnamese UI.** Not a bug: content
follows `profiles.country`, the UI follows `profiles.language`, and the
owner's test account is `country = 'US'`, `language = 'vi'`. The English
article is `target_markets ['US']`, so the feed was right to show it to a US
account. Added the Vietnamese twin (`target_markets ['VN']`, pinned for VN),
with `notify_official_post_inbox` disabled inside the insert's own
transaction so it sent no notification, as the owner asked. The owner's
account country was left alone — two of their accounts are US, which looks
deliberate.

### 2026-10-26 (đêm) — the viewer bug, the bar again, and a notification check

- **The image viewer was laying out wrong, and had been for a while.** Each
  page in `CommunityMediaViewer`'s pager was `<View style={{ width }}>` with
  no height, so the image's `height: '82%'` had no parent height to resolve
  against: the photo came out pinned to the top with a black slab under it
  and the close button sitting on the picture. The page is a full-height
  centring box now, padded clear of the close button. `ChatMediaViewer` was
  never affected — there the image is a direct child of the centred backdrop.
- **Tab bar, to the owner's reference crop.** `surfaceNav` `#1A2130` (a
  raised slab, clearly lighter than the #060D14/#0A0912 grounds — the
  shadows need something to sit against), deeper light/shade on the pill,
  and the selected tab is a PRESSED key: `NeumorphicBox` gained `inset`,
  which swaps where the light and the shade fall, the well is darker than
  the bar (`surfaceNavActive` `#151B28`) and its icon is white with a soft
  bloom.
- The checked-in ring no longer glows — just a thicker ring and the tick.
  "Tôi chỉ cần cái vòng xung quanh là được rồi."
- `ArcGauge`: three beads, not five, placed RADIALLY (`R + 16`) instead of
  straight up. Offsetting straight up only clears the stroke near the apex,
  so the outer beads sat on the arc and were swallowed by it — which is why
  only two were ever visible.
- `ShareStoryModal` was still a white `bgCard` sheet opening on the
  near-black Cộng đồng, with the light-grey secondary `Button` inside it.
  Dark palette now, with its own two buttons.
- Owner's account `country` → VN (`language` was already `vi`). The write
  needs `request.jwt.claims` set to the service role: `profiles` has a
  `protect_privileged_profile_columns` trigger that only lets the owner
  change their own country while `country_confirmed` is still false.

**Community notifications verified, not assumed** — reaction and comment
both, inside a transaction, rolled back:
`post_reaction` → "… đã bày tỏ cảm xúc về bài viết của bạn", `post_comment`
→ "Khanh đã bình luận về bài viết của bạn", both addressed to the post's
author. Two things found while checking:
- The notification rows go to the OTHER user, so they are invisible to the
  reacting account under RLS — a check that queries them as the actor will
  always come back empty and look broken. Query them as the service role.
- `post_comments` has an INSERT policy that subqueries `post_comments`, so a
  direct insert raises `42P17 infinite recursion`. The app never hits it (it
  posts through `create_community_comment`, SECURITY DEFINER), but anything
  that inserts a comment directly will fail. Left alone for now — noted here
  because it will look like a comment bug when it surfaces.

### 2026-10-26 — dark neumorphism, to the owner's written spec

`NeumorphicBox` rewritten as the ONE material the chrome is made of — the
tab bar, the selected tab's well, the assistant disc and Home's "Bắt đầu
hôm nay" are now the same stuff, lit from the same side.

- Outer shade (5, 7) / blur 16 / black 0.40; outer light (-3, -3) / blur 10
  / `#708CAA` 0.10. Two sibling layers behind the content, each filled with
  the base colour, because React Native allows one shadow per view.
- Surface gradient `#29394B` → `#192432` (top-left → bottom-right) painted
  with `react-native-svg`, plus a top-edge highlight that is brightest in
  the middle and gone at both ends — a lit edge, never an outline. No
  bordered version of this bar ever survived contact with the near-black
  ground.
- `well` replaces the inset shadow React Native does not have: a dark
  gradient pooling at the top-left and a pale one at the bottom-right,
  clipped to the corner radius. That is what an inner shadow amounts to.
- Palette: `navGround #111B28`, `surfaceNav #202D3D`, `surfaceNavActive
  #1B2838`, `navIcon #A5AFBC`, `navIconActive #F3F6FA`.
- The ground behind the bar is blended in with a `VerticalGradient` that
  extends well past it on every side (a shadow must not be clipped by the
  thing that blends the ground behind it) — not a coloured rectangle, and
  nothing else on the screen changes colour.
- `NavTab` is its own component so each tab owns its animation: the well
  fades in over 200ms, the lit icon crosses over the quiet one in the same
  200ms, and a press scales to 0.97 without moving the layout. The tab is
  still 50pt tall inside the pill's 5pt padding — the 60pt every screen's
  scroll mask is measured against.
- The assistant disc lost its painted rim and its own drop shadow; the
  material casts both now. Its picker sheet was still a white `bgCard`
  panel opening on a near-black screen — dark palette now, like
  `ShareStoryModal` before it.

### 2026-10-26 — a little more depth in the dark neumorphism

The owner wanted the dark chrome closer to the reference kits without
changing the layout. `NeumorphicBox` now casts a slightly wider, stronger
black shade down-right and a clearer blue-grey light up-left. The face
gradient has more separation, the pressed tab well has deeper inner shade
and light, and the short top highlight is a touch brighter. The assistant
disc now carries that highlight too, so the tab bar, selected tab, assistant
and Home CTA still read as one material. No borders or silver outline were
added.

### 2026-10-26 — reference arc and clearer depth on device

- `ArcGauge` keeps the real `0` and programme total but now matches the new
  reference: four tiny round beads sit fully above the curve, the completed
  stroke is slimmer and fades from quiet to bright, and the oversized glowing
  head is gone. The old beads were not triangles — they crossed the SVG's top
  edge, which clipped two into wedges and hid the middle one completely.
- The shared dark chrome gets a second, deliberate depth increase after the
  owner reviewed it on the Release build: a darker down-right shadow, clearer
  blue-grey up-left light, stronger face gradient and deeper selected-tab
  well. The treatment still has no enclosing border, so it reads as dark
  neumorphism rather than a silver outline.

### 2026-10-26 — blue icon strokes and a true hairline arc

- Bottom-nav icon strokes now belong to Home's existing blue palette: muted
  blue at rest and `accent` blue when selected. The bar itself is a deeper
  blue-black, while its inset well picks up a restrained blue reflected edge.
- "Bắt đầu hôm nay" gets its own surface one step lighter than the tab bar.
  Its Play outline uses the same selected blue; the label stays white so the
  action remains legible rather than turning into a neon badge.
- The progress arc is now a real 1.4pt hairline. All three bloom strokes were
  removed, its quiet track is 0.75pt, and the live stroke fades strongly from
  0.08 opacity at the left tail to 0.94 by the current 11/14 area, matching
  the reference's fine dim-to-bright sweep.

### 2026-10-26 — quieter nav edges and the roadmap's charcoal knobs

- The nav no longer gives every destination equal blue weight: resting icons
  are cool grey and only the selected icon is blue. The bar and mascot also
  lost their painted top highlight and use only 0.08 outer-light opacity, so
  their depth comes from the black down-right shade instead of a glowing rim.
- Every circular control in Roadmap day and survey rows now uses the reference
  treatment: opaque charcoal face, restrained top bevel, black lower edge and
  a close down-right shadow. Completed checks keep a saturated blue; neutral
  chevrons use slate; today's play keeps the existing red state signal.
- The arc remains bloom-free and keeps its exact dim-to-bright gradient, but
  its live hairline moves from 1.4pt to 1.65pt after the on-device review.

### 2026-10-26 — severity colour, split chart reveal and neutral Roadmap

- Home's discomfort chart uses a severity ramp across its curve, area and
  point rings; the final palette is recorded in the review below.
- The graph and its `N8…N14` axis labels are separate `Reveal` rows. The plot
  arrives first; the text baseline follows on its own scroll geometry instead
  of the entire 200pt chart fading as one raster.
- Roadmap moves from saturated navy to neutral blue-charcoal. Its circular
  controls no longer use `NeumorphicSurface`'s painted rim: the new shared
  `RoadmapKnob` uses an opaque near-black face plus a quiet upper-left light
  and close black lower-right shade, matching the supplied reference.
- The hero arc keeps the same fade and no bloom, with its stroke increased
  one final small step from 1.65pt to 1.85pt.

### 2026-10-26 — score-level colour and the restored 14-day swipe

- Pain scores now have eleven colour steps rather than three flat swatches.
  Scores 0–3 rise through blue, 4–7 through violet and 8–10 through red,
  matching the owner's dark power-ring reference. The curve, area and point
  rings all read from the same mapping.
- The detached 8/9/10 sample rings were removed. For this design review only,
  one point in the plotted data is raised to 9 in memory; the customer's
  stored health history is untouched.
- The 14-day chart restores the previous 48pt-per-day horizontal viewport,
  opens on the newest days and keeps every day label/value in the scroll
  content. The Y axis and X baseline remain fixed while the data moves, with
  enough side/top/bottom padding to preserve 0, N1/N14 and point values.
  Seven days retain the current fitted layout.
- The area under the curve uses five broad blended stops instead of one stop
  per integer score. Red-pink, violet, indigo and blue now interpolate over
  wider spans while opacity eases from 0.40 to 0.08, preserving severity
  without visible horizontal tiers.
- The 7/14-day picker is a transparent full-screen modal. Its menu is still
  anchored under the trigger, but every point outside the menu now dismisses
  it, including the area beyond the chart card.
- Store now uses Roadmap's exact graphite background gradient. The shared nav
  and mascot use a darker, more neutral face and a quieter upper-left light,
  reducing the blue glare without changing layout or active-state semantics.
- Store purchase buttons now use Roadmap's completed-day blue.
- The hero arc keeps its existing fade and rises from 1.85pt to 3.4pt after
  the smaller increases were still imperceptible on device.

### 2026-10-26 — the language stayed behind after sign-out

Owner made a test account, picked **Malaysia** in `country.tsx`, signed out,
and the app — login screen included — stayed in Malay.

`useAppStore` is persisted per DEVICE, but `language`, `languageAutoDetected`
and `market` had been set by one ACCOUNT's onboarding: `country.tsx` calls
`setLanguage('ms')`, which also pins `languageAutoDetected = false`, so the
device-locale re-check in `onRehydrateStorage` stops running. Signing out
cleared the session and nothing else, so the phone kept the language — and
would have handed it to whoever signed in next, until their own profile's
`language_explicit` overrode it.

`clearAccountPreferences()` resets `language` to `detectDeviceLanguage()`,
`languageAutoDetected` back to true, `market` to null and `selectedProductId`
to null. Called from the root layout's `onAuthStateChange` on `SIGNED_OUT`
(so it covers a revoked session, a deleted account and a locked one, not just
the button) and again from the profile screen's own sign-out, because that
event is Supabase's to emit and the button is the path people actually take.

Hooked to the EVENT, not to `session == null`: that is also true for the whole
of a cold start before the stored session is read, and resetting there would
wipe the language on every launch.

**Onboarding answers deliberately survive** — "Tài khoản của bạn đã được tạo.
Bạn có thể đăng nhập lại để tiếp tục bất cứ lúc nào" is a promise that a
half-finished questionnaire is still there after signing back in.

### 2026-10-27 — cinematic first onboarding question

- Question 1 now uses the supplied full-screen shoulder-discomfort photograph
  as its fixed cinematic ground. The old white illustration panel, explanatory
  subtitle and four answer illustrations are absent from this screen.
- Answers are deliberately text-only. Their graphite surfaces use a restrained
  top-left light and deeper lower-right shade; selection adds a blue rim and a
  simple check without bringing the former pictograms back.
- The photograph renders independently and first. Progress chrome fades in,
  the question rises next, each answer rises in sequence, then Continue enters
  last. Reduce Motion still resolves directly to the finished state.
- The first-question preload batch now contains only the cinematic photograph;
  remaining onboarding art continues warming in the background.
- On-device review exposed that the first two background layers still fell
  through to the near-black backup ground. A clean export proved the PNG was
  present and matched the supplied source byte-for-byte. The actual fault was
  `ios-device-reload.sh`: Expo exported the file below
  `assets/assets/onboarding/`, then the script copied that tree into the app's
  `assets/assets/`, creating `assets/assets/assets/onboarding/`. Old artwork
  appeared only because it was already embedded at the correct path in the
  base Xcode build; every newly-added asset was silently unreachable. The
  script now copies into the app's `assets/` root. Question 1 also uses the
  same native `ImageBackground` path as the working auth screens and keeps
  only a 5% neutral wash above the photograph.
- Neumorphic answer faces are translucent graphite/blue glass rather than
  opaque slabs. Their diagonal face, subtle top highlight, cool upper-left
  reflection and black lower-right shade remain separate layers, so the
  photograph is visible through the material without flattening its depth.

### 2026-10-27 — cinematic second onboarding question

- Priority-zone question 2 now shares question 1's cinematic composition and
  staggered entrance: fixed photograph first, then progress/title, each answer
  in order, and Continue last. Its former explanatory subtitle, leading icons
  and answer illustrations are not rendered on this screen.
- The supplied bedroom photograph is bundled as a 1440×2160 JPEG, large
  enough for the target phone while avoiding the roughly 80 MB decoded cost
  of the original 3730×5595 frame.
- A cool slate wash and cyan-blue glass palette follow the photograph's shirt,
  headboard and bedding. Inactive answers stay translucent graphite; the
  selected answer and Continue use restrained cyan rather than question 1's
  stronger electric blue.
- Verified on the physical iPhone through iPhone Mirroring after the release
  reload's 77-asset byte comparison completed successfully.

### 2026-10-27 — cinematic third onboarding question

- Home-care-reason question 3 now uses the supplied meditation photograph as
  its full-screen background. The former explanatory subtitle, leading icons
  and answer illustrations are absent; the three multi-select answers retain
  only their labels and simple check controls.
- It shares the first two questions' staged entrance: the photograph is
  visible first, followed by the chrome and rising title, each answer in
  sequence, then Continue. The original multi-select behavior is unchanged.
- Translucent graphite-teal neumorphic surfaces pick up the photograph's cool
  wall and clothing, while a restrained sea-glass accent marks selected
  answers and the enabled CTA.
- The primary photograph is now scaled down slightly over a softened copy of
  itself, preserving more of the supplied composition without introducing
  empty bands around the narrower phone viewport.

### 2026-10-27 — cinematic fourth onboarding question

- Tension-level question 4 now uses the supplied neck-discomfort photograph
  as its full-screen ground and shares the staged entrance of questions 1–3.
  Its former answer icons and character illustrations are not rendered.
- Four text-only graphite glass answers retain the original single-selection
  behavior. A dusty rose accent drawn from the photograph's nail colour marks
  the chosen answer, progress and enabled Continue button.

### 2026-10-27 — calendar roadmap, free form check, and a health-data leak

**The roadmap is a month now** (owner's reference). `RoadmapCalendar` +
`TodayCard` replace the fourteen-row `PathNode` list; the survey row and the
promo cards stay. A day's DATE is derived, never stored — day 1 is the
activation date and day N is N-1 days later, which is the same arithmetic
`useProgramDays` already runs in reverse (`daysSinceLocal(activatedAt) + 1`)
to decide which day is today. Change one without the other and the tick
lands on the wrong square. Tapping a square runs the same `requestDay` gate
the list ran.

A locked (unpurchased) phase keeps a visible tappable row, one per phase
rather than one per day: before the roadmap is finished it is the only path
into the paywall, and it is the path App Review uses to find the IAP without
playing through fourteen days. `dayBoughtWaiting` and `currentPhaseId` went
with the list; `dayBoughtOpen` stays because `dayBlocked` is built on it.
Label is "Tiến trình", not "Tiến trình lộ trình" (owner).

**A new account inherited the previous one's health data.** The HealthKit
permission flag was one key for the whole DEVICE, so signing in a brand-new
account on a phone that had already agreed went straight to reading it: the
activity card was filled in with someone else's steps before the new account
had agreed to anything. Keyed per account now (`…-v3:<userId>`), and
`useHealthActivity(userId)` reads nothing without one. iOS never shows its
own sheet twice for types it has already decided, so a returning account
pays nothing for this — the question being asked again is ours, not
HealthKit's.

**"Tập cùng chuyên viên" is free** (owner). The card no longer calls the
plan gate. **The two policies that actually enforced it are NOT changed
yet** — see below.

**Calls are hidden for customers**: `CUSTOMER_CALLS_ENABLED = false` in
`features.ts` removes `CallButton` from `app/chat/human.tsx`. The staff
console keeps its own, which is how a soft launch runs.

**BLOCKED, needs the owner's approval.** Freeing the live form check needs
two RLS changes on production and the tool refused them as "Modify Shared
Resources":

```sql
drop policy if exists "read published exercise references with a plan" on public.exercise_references;
create policy "read published exercise references" on public.exercise_references
  for select to authenticated
  using (published or ('admin' = any (current_web_roles())) or ('cskh' = any (current_web_roles())));

drop policy if exists "read exercise clips with a plan" on storage.objects;
create policy "read exercise clips" on storage.objects
  for select to authenticated using (bucket_id = 'exercise-reference');
```

Until those run, a free account can open the card and will be told the day
has no reference — `createSignedUrl` on the private bucket is refused
without `has_paid_access()`. Also worth the owner's attention: the
subscription copy still sells this feature, and `features.ts` lists
`has_paid_access()` as an enforced paid benefit. Freeing it makes that line
false.

### 2026-10-27 (sau) — the roadmap above the fold

"Bắt đầu buổi chăm sóc" has to be reachable without a scroll (owner):

- The tagline is gone.
- **The calendar draws this month and nothing else.** It used to pad a fixed
  six-row grid with the neighbouring months' dates, which added a whole row
  of numbers belonging to nothing and pushed the CTA below the fold. Rows
  are now `ceil((lead + daysInMonth) / 7)` — four to six, blanks for the
  lead — and cells are 32pt instead of 34.
- The today card's headline is just "Ngày N". It used to run the phase on
  behind it ("Ngày 1 · Giai đoạn 1 · Giảm khó chịu & làm quen"); the chip
  under it now says "Giai đoạn 1" alone, taken as everything before the "·"
  in the phase name. The "Thư giãn cổ vai gáy cùng …" line is gone.

**Still blocked, and worth being precise about.** The owner said the live
form check already works for users. It works for HIM: `has_paid_access()`
is `active_plan_code() is not null or account_type = 'review'`, and his
account is one of only **4** with an active subscription — out of 362
profiles. For the other 358 the card now opens and the screen reports no
reference, because the clip's bucket policy and `exercise_references`' RLS
still demand a plan. The two statements are in the previous entry.

### 2026-10-27 (tối) — the calendar, read off the reference properly

- **The neighbouring months' dates are back, dimmed.** Removing them left
  half-empty rows that read as a mistake. What stays removed is the fixed
  six-row grid: the row count follows the month (four to six), which is the
  part that was pushing the CTA off the screen, not the dimmed dates
  themselves. October 2026 needs five rows either way.
- The today card's headline is "Ngày 5 · Giảm khó chịu & làm quen": the
  phase name splits on "·", the chip takes "Giai đoạn 1" and the headline
  takes what the phase is FOR. Both behind the day number was the thing
  nobody read to the end.
- The phase chip is glass — translucent fill, shadow doing the lifting —
  and the duration beside it has no frame at all. Two framed pills in a row
  read as two buttons, and only one of them is even a label.

### 2026-10-28 — a mark for the days that were missed, and the list is back

- **"Chưa hoàn thành" had no mark.** The calendar drew a past-and-not-done
  day with the same faint dot as a day that has not arrived — so the one
  thing a person most needs to see on this screen was invisible. A missed
  day is a hollow ring in `dotMissed` now (outlined and empty, which is what
  it is), upcoming dots moved from `textFaint` to `textMuted`, and the
  legend has four entries.
- **The vertical day list is back, below the today card.** The calendar
  answers "where am I" and the card answers "what do I do now"; the list
  answers "what does the whole thing look like", which is a question people
  only ask by scrolling. Phase headers, collapse, `PathNode`, and the greyed
  locked-phase header are all as they were — so the separate
  `lockedPhaseRows` block went away, and with it the risk of showing a
  locked phase twice. `currentPhaseId`, `collapsedOverrides` and
  `dayBoughtWaiting` came back with it.
- Today's phase still shows its survey under the start button; the other
  phases keep theirs at the end of their own phase, so nothing is drawn
  twice.

### 2026-10-28 (sau) — nothing above the fold may grow

The owner read the roadmap as having wider calendar rows. It did not — the
grid is the same 80pt per row it was. What grew was the LEGEND: the fourth
entry ("Chưa hoàn thành") wrapped it onto a second line and took ~25pt of
the pre-scroll screen, which pushed the start button down towards the tab
bar. The legend is one line again — `flexWrap` off, tighter gaps, 11pt
labels that shrink to fit on a narrow phone.

The rule this is an instance of: **anything added to this screen has to pay
for itself out of the part you have to scroll to.** The calendar and the
start button are the pre-scroll budget.

The phase survey moved back to the end of its own phase, today's included.
"Đánh giá sau Ngày 7" means after day 7, not pinned above it — and pinning
it under the start button cost the pre-scroll screen another row.

### 2026-10-28 — the fold is measured, and a pass for small screens

**The fold.** A strip of the next section (the phase header) still showed
above the tab bar. A fixed margin cannot fix that — it leaves a strip on a
tall screen and a hole on a short one. The spacer between the today card and
the day list is computed: the scroll view's visible height
(`windowHeight − insets.top − (navBottomOffset + 72)`) minus where the card
actually ends. Two measurements, because the card reports a `y` relative to
its own parent, not to the scroll view: the wrapper reports its own `y`
inside the content and the card reports its bottom inside the wrapper.

**Small screens.** Audited the layouts rather than one screenshot. The app
is flex-based nearly everywhere — store action buttons are `flex: 1`, card
bodies are `flex: 1` columns whose text wraps, `BackBar` titles are
`flex: 1, minWidth: 0` with a clamp, feed author names and composer chips
are clamped or scroll. The real gap was the roadmap header: a screen title
and the product pill in a `space-between` row, **neither of which could
shrink**, so a longer product name than "TheraNECK+" would push the title
off a narrow phone instead of truncating itself. Both shrink now
(`flexShrink: 1, minWidth: 0`), the pill is capped at 62% of the row, and
its label is `numberOfLines={1}`.

The calendar legend got `adjustsFontSizeToFit` with `minimumFontScale`
in the same pass — four Vietnamese labels on one line is the tightest row
in the app, and it is the one that has to hold at 320pt.

Not verified by rendering at 320pt — there is no simulator build on this
machine, only the device one. Offered to the owner as a next step.

### 2026-10-28 — sign-up screen

- **The username field is gone.** `signUpAccount`'s `username` is optional
  now and the key is simply left out of the sign-up metadata, so
  `handle_new_user` writes `profiles.username` null and the account carries
  no name until its owner sets one. Display fallbacks say **"Người dùng"**
  (`defaultUserName`, three languages) on the profile and the composer —
  `t('you')` is how the app ADDRESSES someone, not what they are called.
  The community feed keeps its own "Ẩn danh" fallback; that one means an
  author the row cannot name, which is a different thing.
- **"Nhập lại mật khẩu" added.** The match is checked in the shell: the
  button stays disabled until the two agree, and the hint line under the
  field turns into "Mật khẩu nhập lại chưa khớp" — but only once something
  has been typed into it. Nobody wants to be told they got it wrong before
  they have finished getting it right.
- **Apple and Google did nothing on this screen.** They were drawn
  (`showApple={Platform.OS === 'ios'}`) but no `onApple`/`onGoogle` was ever
  passed, so both were dead buttons. Wired to the same calls the login
  screen makes — signing in with either creates the account when it is new —
  plus the same `AppleAuthentication.isAvailableAsync()` check, so the Apple
  button no longer shows on an iOS device that cannot do it.
- **A fresh install opens on sign-up.** `everSignedIn` is a persisted device
  fact latched the first time a session exists and never cleared (notably
  NOT by `clearAccountPreferences` — someone who signs out wants the login
  screen back). `login.tsx` returns `<Redirect href="/create-account" />`
  while it is false, so the login form never paints a frame on the way past.

### 2026-10-28 — the auth entry, without the double background

The `<Redirect>` added this morning worked but looked wrong: it still MOUNTS
the login route, whose bare background painted for a beat before the sign-up
screen slid in over it ("thấy màn nền lặp lại rồi mới thấy màn tạo tài
khoản"). A redirect is a navigation, and a navigation is visible.

The form moved into `CreateAccountForm`, so `login.tsx` renders it directly
when the device has never held a session — one mount, no navigation, nothing
to see on the way past. `/create-account` is still a real route and still
renders the same component.

The catch this creates, and its answer: the sign-up screen's "Đăng nhập"
link used to push `/login`, which on a first-run device now renders sign-up
again. The link passes `force=1`, which is the only thing that makes that
route show the sign-in form while `everSignedIn` is false.

The confirm-password field got its own eye. Not the first field's — they are
two separate things to check, and people check the second precisely because
they cannot see it.

### 2026-10-30 — legend, "Apple Health", and the in-app order question

- Calendar legend is three states: the filled red circle under today's date
  already says "hôm nay", so that entry was explaining a thing nobody needed
  explained. The other three get their 12pt labels and their spacing back.
- `healthConnect` / `healthConnectHint` say **Apple Health** in all three
  languages. Referential use of an Apple product name in body copy is
  allowed — what is not is putting it in the app's own name or icon, or
  implying Apple endorses this app. Neither applies here.
- **Selling the pillow through an in-app form instead of a Shopify link
  does not break Apple's rules — it is the rule.** Guideline 3.1.5(a):
  physical goods consumed outside the app MUST use a payment method other
  than in-app purchase. The risk is not the sale; it is what the form
  collects. Name, phone and address are Contact Info and have to be declared
  in App Store Connect's privacy questionnaire and covered by the privacy
  policy, and card numbers must never be typed into a form of ours.

### 2026-10-30 — QA pass (two auditors), and what was fixed

Two review agents, one on UI, one on logic. Both reports are summarised in
the chat; what matters here is what changed and what is still open.

**Fixed in the client:**
- `queryClient.clear()` on `SIGNED_OUT` (`app/_layout.tsx`). The TanStack
  cache lives on the device while its contents belong to one account, and a
  few keys carried no user id at all — `['exercise_reference', programDayId]`
  held a **signed URL into the paid clips bucket**, fresh for five minutes.
  The next account to sign in read them out of cache before anything
  refetched. `useExerciseReference` also takes the viewer's id now.
- The questionnaire is attributed to an account
  (`onboardingOwnerId` + `claimOnboardingFor`). `clearAccountPreferences`
  deliberately kept the answers so a half-finished questionnaire survives a
  sign-out — but a DIFFERENT account signing in resumed them and the consent
  step wrote that person's `treatment_area`/`goal` onto the new profile.
  Same shape as the HealthKit leak fixed on 2026-10-27: device-scoped state
  holding account-scoped data.
- Six light-palette sheets converted to the dark palette: `PainScaleModal`
  (the gate before opening any day), `ReminderPopup` (the first thing a new
  user sees), `SurveyPromptModal`, `UpgradePromptModal`,
  `ExternalLinkModal`, `IncomingCallSheet`. `darkMode` has been permanently
  false since the toggle was removed, so `theme.colors` is always the light
  palette — these were white cards on a near-black app.
  *Trap hit while doing it:* `theme.colors.bgCard` is a prefix of
  `theme.colors.bgCardAlt`, so a naive ordered replace produced `menuAlt`.
- `GlassPainCard`'s legend ran over the 7/14-day button: `flexShrink`
  defaults to **0** in React Native, so five unclamped labels never gave way.
- Community toast was `homeGlassColors.text` (#FFF) with `surface` text (38%
  navy) ≈ 2.2:1 — every error this tab reports was unreadable.
- Calendar header printed "10 2026" in en/ms: the string is `{month} {year}`
  and it was being passed a number. Vietnamese numbers its months; English
  and Malay name them.
- `app/call/[callId]` is a fullScreenModal and had no top inset — the same
  `insets.top === 0` trap as `community/create`.

**Confirmed by query, NOT fixed — needs the owner, because it is production
SQL:** two UPDATE policies whose `with_check` is null, so the check falls
back to USING, which only proves ownership:
- `community_posts` "authors update own posts": `authenticated` holds UPDATE
  on `status`, `is_official`, `pinned`, `likes_count`, `comments_count`,
  `saves_count`, `target_markets`, and `trg_post_moderation_status` is
  BEFORE **INSERT** only. A member can approve their own rejected post and
  flag it as an official TheraHOME post.
- `user_program_days` "own user_program_days update": UPDATE on `status`
  and `completed_at`. Marking a day `done` makes `dayBlocked` return false
  for a phase that has not been bought (`day.status !== 'done'`), and
  `claim_day_coins` only checks for `done`.

### 2026-10-30 — language coverage closed on the client

Owner's answers to the four open items: phase 3 content does not exist and
plans are not being sold (both already off on the web), calls are not being
released — so `total_days`, `sales_enabled` and the call FEATURE all stay as
they are. Languages, though: "đảm bảo làm đủ".

Done on the client:
- **44 new keys × 3 languages** for the call UI, which was entirely
  hardcoded Vietnamese across `IncomingCallSheet`, `OngoingCallBar` and
  `app/call/[callId]`. Those first two mount at the ROOT for every account,
  so a Malaysian customer receiving a support call saw a Vietnamese screen —
  the one thing `CUSTOMER_CALLS_ENABLED = false` does NOT cover, because it
  only hides the outgoing button. Translated even though calls are not
  released: the strings are what ship, not the switch.
- The store's quantity stepper labels (VoiceOver read them in Vietnamese).
- Re-ran the dictionary check: **861 keys, identical across vi/en/ms**, zero
  missing, zero extra. Zero Vietnamese literals left in the three call files.

**Still blocked on the owner — the tool refused both as production writes:**
1. `format_community_notification` takes no language at all and holds its
   copy as literals, so every community notification is Vietnamese for the
   36 profiles reading the app in en/ms. The rewrite is ready: language
   first, matching `notification_copy(p_language, …)`; the three calling
   triggers already resolve the recipient's language for the image
   placeholder, so they have it to hand.
2. `submit_daily_check_in` compares `v_lang = 'malay'` while
   `profiles.language` stores `'ms'` — my own bug from 2026-10-26. The
   branch never matches, so a Malaysian member's shared check-in post is
   written in Vietnamese.

### 2026-10-30 — the two database language fixes ran (owner approved)

- `format_community_notification` takes the language first now, like
  `notification_copy` does, and carries vi/en/ms for all four kinds plus the
  grouping ("and 2 others" / "dan 2 yang lain") and the missing-name
  fallback ("Someone" / "Seseorang").
- **The three callers were rewritten by the database, not by hand.** Each
  definition was read back out of the catalogue with `pg_get_functiondef`,
  the call sites replaced in place, and the result executed — two hundred
  lines of trigger body retyped by a model is two hundred chances to drop a
  character. Each replacement is checked and raises if the pattern is not
  found, because a body still calling the old 5-argument signature would not
  fail at migration time: it would fail at runtime, on somebody's next like.
  Verified afterwards: all three pass a language, none still has the old
  call.
- `submit_daily_check_in` compared `v_lang = 'malay'` while
  `profiles.language` stores `'ms'` — 'MALAY' is the MARKET code. The branch
  never matched, so a Malaysian member's shared check-in was written in
  Vietnamese. Same replace-and-verify method.
- Official posts seeded to at least 20 likes (owner): 25, 42, 43, 43. Safe
  because `bump_post_likes` adds and subtracts rather than recomputing, so
  real likes land on top of the seed.

Tested in a rolled-back transaction: a reaction and a comment on a
Vietnamese reader's post still produce Vietnamese; the formatter returns
correct English and Malay for every kind, group size and null-actor case.

### 2026-10-30 — the two write holes are closed (owner approved)

Both were UPDATE policies with a null `with_check`, so Postgres reused the
USING clause, which only ever proved "this row is yours" — never "this
column is yours to change".

1. **`community_posts`** — `trg_protect_privileged_post_columns` (BEFORE
   UPDATE) puts `status`, `is_official`, `pinned`, `pinned_markets`,
   `target_markets`, the three counters and the author fields back to their
   OLD values. Staff (`current_web_roles()`) and `service_role` pass
   through, and so does anything at `pg_trigger_depth() > 1` — that last one
   matters: `bump_post_likes` and `bump_post_comments` keep the counters by
   updating this table from their own triggers, and freezing the counters
   unconditionally would have silently stopped every count in the app.
2. **`user_program_days`** — the client UPDATE policy is gone. The app only
   ever READS this table; days are completed through `mark_day_watched`,
   which owns the unlock rules. It is now the only writer.

**A test that lied, and why.** The first attempt ran as the owner's own
account and the attack appeared to succeed. That account holds
`current_web_roles() = {admin, cskh}`, so the trigger was correctly letting
it through. Re-run as a plain member: `status` stayed `approved` against an
attempt to set `rejected`, `is_official`/`pinned` stayed false,
`likes_count` stayed 31 against 99999, `target_markets` stayed null — while
the legitimate `{ text }` edit the app actually sends went through.
**Worth remembering: the owner's account bypasses these guards, so testing
moderation by hand from his own phone will not show what a customer sees.**

Also verified after the change: `mark_day_watched` still completes a day,
and a shared check-in still lands in the feed `approved` — the owner asked
for check-ins to stay unmoderated and they do, because that exemption lives
in `set_post_moderation_status` on INSERT, which this did not touch.

## 2026-10-30 — Chương trình tặng xu ra khỏi app (phần server vẫn còn)

Chủ sở hữu bỏ phần xu khỏi app. Đã xoá toàn bộ mặt client:

- `app/coins.tsx` (màn "Xu của bạn": số dư, quà, thể lệ, lịch sử) —
  xoá; `src/hooks/useCoins.ts` (`coin_overview`, `claim_day_coins`,
  `claim_streak_coins`, `claim_coin_gift`, `coin_entries`) — xoá;
  `src/components/day/DayCoinCard.tsx` — xoá, và nó **đã là code chết từ
  trước**: `DayCoinCard`/`StreakCoinBanner` không được import ở đâu cả, nên
  trên thực tế chưa bao giờ có nút nhận xu trong màn Ngày.
- Lối vào: dòng "Xu & quà tặng" trong menu Hồ sơ, `<Stack.Screen
  name="coins" />` trong `app/_layout.tsx`, và nhánh
  `destination === 'coins'` trong `app/notifications.tsx`.
- 24 khoá dịch `coin*` (8 dòng × vi/en/ms) trong `src/lib/i18n.ts`, và lần
  `invalidateQueries(['coin_overview'])` trong `useMarkDayWatched`.

**Phần Postgres giữ nguyên** (`coin_entries`, `coin_gift_claims`,
`coin_settings`, các RPC `coin_*`/`claim_*`, trigger `notify_coin_threshold`
và `notify_coin_gift_sent`, và màn Xu trong WEB Admin) — nhưng nay không ai
chạm tới được: xu chỉ sinh ra qua `claim_day_coins`/`claim_streak_coins`, và
hai RPC đó chỉ có app gọi. Nên sau thay đổi này không thể có thêm
`coin_entries` nào, hai trigger thông báo không bao giờ kích được nữa (đã
kiểm: 0 dòng `notifications` có `destination = 'coins'` từ trước tới giờ, 0
`coin_gift_claims`), và 6 dòng `coin_entries` cũ nằm im.

Còn một chỗ hứa suông: `subscription_plans.features` của `premium_plus` và
`premium_lifetime` vẫn có dòng "Tham gia chương trình tích xu khi tập luyện
đều đặn". Hai gói đang `active = false` nên không hiện, nhưng nếu bật bán
lại thì paywall sẽ hứa một tính năng không còn trong app — sửa ở WEB Admin →
"Gói đăng ký". Cùng lý do, `coin_settings.plan_codes` đã được bỏ khỏi danh
sách quyền lợi "code có thực thi" trong `src/lib/features.ts`.

## 2026-10-30 — "Tập cùng chuyên viên": khung hình đầu đen trên iPhone

Chủ sở hữu: vào màn này trên Android thấy preview chuyên viên ngay, trên
iPhone thì quay vòng "Đang tải..." xong là một ô đen.

Lần sửa 2026-10-25 đã đặt `instance.play(); instance.pause();` trong callback
`setup` của `useVideoPlayer` để ép ra khung hình đầu. Chỗ đó **chạy quá
sớm**: `setup` gọi ngay lúc tạo player, khi clip chưa tải được gì để giải mã,
nên play/pause không làm dịch chuyển hình nào. Sau đó không có gì nhắc lại
lần nữa. Android không lộ lỗi vì ExoPlayer tự vẽ frame 0 khi item prepared
xong; AVPlayer của iOS để trống layer cho tới khi có ai đó bảo nó di chuyển —
và `clipReady` lại bật theo `status === 'readyToPlay'`, nên spinner biến mất,
nhường chỗ cho đúng ô đen.

Nay cú nhích nằm trong listener `statusChange`, lúc clip đã thật sự sẵn sàng:
`play()` → `pause()` → `currentTime = 0.05`. Seek **0.05 chứ không phải 0**
là cố ý — player đang ở 0, mà seek về đúng chỗ đang đứng có thể bị bỏ qua,
đúng vào cái layer trống cần sửa. Lúc đếm ngược bắt đầu buổi tập thì
`currentTime = 0` đưa về đầu như cũ.

Hai chốt chặn đi kèm: chỉ nhích **một lần mỗi player** và **chỉ khi chưa ai
bấm Bắt đầu** (`statusChange` còn bắn lại mỗi lần clip hồi từ buffering — tắt
tiếng và pause giữa buổi tập đang chạy còn tệ hơn ô đen); và nếu clip đã sẵn
sàng trước khi effect kịp gắn listener thì gọi thẳng, vì sự kiện đó đã qua.

**Bổ sung cùng ngày — cú nhích không đủ, phải dùng ảnh tĩnh.** Chủ sở hữu
thử lại: vẫn đen. Nên màn này không còn trông chờ player vẽ được gì nữa —
nó tự lấy một ảnh tĩnh của chuyên viên và phủ lên trên player cho tới khi
clip thật sự chạy (`phase` là `intro` hoặc `countdown`), rồi nhường chỗ.
`contentFit="contain"` giống hệt `VideoView` nên ảnh và video trùng khít.

Hai bộ sinh ảnh, thử lần lượt, vì chúng hỏng vì lý do khác nhau:
`player.generateThumbnailsAsync([0.1])` hỏi chính player này (không tải lại
clip, và chạy được trên signed URL đang mở sẵn); nếu trượt thì
`VideoThumbnails.getThumbnailAsync(clipUrl, { time: 100 })` tự mở URL bằng
decoder riêng. Trượt cả hai thì quay về đúng hiện trạng cũ, không hỏng thêm.

`posterDone` nghĩa là "đã thử xong", không phải "đã có ảnh" — spinner chờ
lần thử, không chờ kết quả, nếu không thì một clip không bộ nào lấy được ảnh
sẽ quay vòng mãi mãi. Cú nhích play/pause/seek vẫn giữ: trên Android nó vốn
đủ, và nếu iOS vẽ được thì tốt, ảnh tĩnh chỉ là lớp phủ.

## 2026-10-30 — "Tập cùng chuyên viên" bị khoá sau gói trả phí (lỗi thật, nặng hơn ô đen)

Chủ sở hữu nói lần thứ ba rằng màn này **không cần mua gói**. Cờ
`MOTION_TRACKING_ENABLED` đã bật và thẻ vào màn đã hiện cho mọi người — nhưng
hai cái cổng quyết định **có gì để phát hay không** vẫn đứng nguyên trên
`has_paid_access()`:

- `public.exercise_references` — policy `read published exercise references
  with a plan`
- `storage.objects` — policy `read exercise clips with a plan` (bucket
  `exercise-reference`)

Hậu quả: khách không có gói mở màn ra và được báo "chưa có bài mẫu", vì
`createSignedUrl` bị policy từ chối nên `clipUrl` là null và `body` rơi vào
`no-reference`. Chủ sở hữu không bao giờ thấy, vì tài khoản của ông là admin
và admin đi lọt **cả hai** policy theo vai trò — nên trên máy ông clip vẫn
tải, và lỗi ông thấy là ô đen, một lỗi hoàn toàn khác.

Migration `exercise_reference_no_plan_required` bỏ `has_paid_access()` khỏi cả
hai. `published` vẫn bắt buộc, nên bản nháp vẫn chỉ nội bộ đọc được; cái mất
đi chỉ là yêu cầu có gói. Đã kiểm bằng một tài khoản thật không có gói
(`has_paid_access()` = false): đọc được 28 bản mẫu đã xuất bản và 14 clip,
trước đó là 0 và 0.

**Bài học cho mọi cờ tính năng sau này:** bật cờ trong app chỉ mở *đường vào*.
Nếu nội dung của tính năng nằm sau RLS hay storage policy thì phải mở cả ở
đó — và không được nghiệm thu bằng tài khoản admin, vì admin đi lọt mọi
policy theo vai trò và sẽ không bao giờ nhìn thấy cái cổng còn đóng.

**Đã dựng được vòng kiểm thử tại chỗ** (2026-10-30): build simulator rồi tự
vào app bằng tài khoản thật. Hai cái bẫy đã gặp:
1. `xcodebuild ... CODE_SIGNING_ALLOWED=NO` tạo ra bản **không có entitlement
   keychain**, nên `expo-secure-store` ném `ERR_KEY_CHAIN` và app báo "Không
   thể kết nối" ở mọi màn đăng nhập/đăng ký — trông y như lỗi mạng. Dùng
   `CODE_SIGN_IDENTITY="-" CODE_SIGNING_REQUIRED=NO` thay cho nó.
2. Bàn phím simulator đang ở Telex: gõ email qua `simctl` bị bỏ dấu
   ("thera" → "thẻa", "example" → "ẽample"). Chọn chuỗi không có s/f/r/x/j
   sau nguyên âm, hoặc kiểm lại bằng ảnh chụp trước khi bấm gửi.

## 2026-10-31 — Viền sáng kiểu Siri: ba thứ làm nó "chưa mượt"

`src/components/motion/SiriEdgeGlow.tsx`. Chủ đưa video Apple Intelligence
glow thật và nói bản đang có "chưa mượt chưa mềm mại huyền bí". Đối chiếu
từng khung hình video với mã, ba nguyên nhân, không cái nào là "thêm blur":

1. **Bảng màu sai họ.** Bản cũ có `#3D8DFF` và `#34DFFF` — xanh dương và
   xanh ngọc nguyên chất. Cả sáu màu Apple dùng thật (đọc từ
   jacobamobin/AppleIntelligenceGlowEffect, MIT) đều là màu phấn:
   `BC82F3 F5B9EA 8D9FFF FF6778 FFBA71 C686FF`. Một màu nguyên chất đứng
   cạnh màu phấn luôn thắng mắt, nên viền đọc ra như thanh trạng thái.
2. **Quầng sáng bị cắt cụt, và có sọc.** 12 vòng tròn đồng tâm cùng một
   `strokeOpacity` thì độ đậm giảm theo đúng 12 bậc nhìn thấy được, rồi tới
   mép trong là cắt phụt. Cách chữa là giải ngược: với đường cong mong muốn
   `A(d) = peak·exp(-(d/σ)^falloff)`, mỗi vòng lấy
   `a_k = 1 − (1−A(d_{k−1}))/(1−A(d_k))`, và đặt các vòng dày đặc ở sát mép
   (`d_i = W·(i/N)^1.55`) nơi đường cong dốc nhất. Tổng hợp lại đúng bằng
   một vệt nhoè Gauss, không tốn bộ lọc nào — xem `buildRings()`.
3. **Nó nháy chứ không thở.** Lớp cũ dao động độ sáng ±20% ở ~1,5 Hz trên
   toàn bộ overlay; mắt đọc ra là chớp. Giờ hai lớp thở ngược pha trong
   7,3 s: quầng ngoài sáng lên thì dải trong dịu xuống.

**Hai giới hạn của react-native-svg phải lách:**
- **Không có `spreadMethod`.** Một gradient tuyến tính trải một lần ngang
  màn hình chỉ cho thấy hai đầu của nó ở hai cạnh đối diện — đó là lý do
  khung chỉ có một màu. Phải tự viết lặp vòng màu ra các `<Stop>`
  (`wheelStops()`, `CYCLES = 2`). Trình duyệt hỗ trợ `spreadMethod`, nên
  thử trên web sẽ đẹp mà lên máy thì hỏng.
- **Không nên dùng bộ lọc `FeGaussianBlur`.** Gradient đổi mỗi khung hình
  nên bộ lọc phải chạy lại mỗi khung; trên Android yếu (máy test A12) là
  giật. Chồng vòng ở trên rẻ hơn nhiều.

Apple làm chuyển động bằng cách cho vị trí các `<Stop>` trôi ngẫu nhiên mỗi
0,5 s. SVG ở đây không animate `<Stop>` được (có thể crash iOS — xem ghi chú
trong file), nên thay bằng hai trục gradient quay quanh tâm màn hình với chu
kỳ khác nhau (17 s và 11 s, ngược chiều).

**Cách kiểm nhanh**: dựng lại đúng công thức bằng HTML/SVG rồi mở trên trình
duyệt (`?v=old|new|zoomnew`, tham số qua URL, `?t=` để đóng băng thời gian).
Dò xong thông số mới build một lần duy nhất. Build lại native cho mỗi lần
chỉnh một hằng số là quá đắt.

## 2026-10-31 — Viền sáng chỉ còn ở lối vào, và trợ lý đổi thành nurse

**Viền sáng.** Chủ chốt: chỉ cần lúc bấm "Tập cùng chuyên viên" rồi chuyển
màn, bấm "Bắt đầu" là không cần nữa — trong lúc giữ tư thế mà còn một thứ
chuyển động quanh màn hình thì chỉ tổ phân tán. Bỏ effect bật lại ở
`countdown`/`running` trong `app/train/[dayId].tsx`, thay bằng: rời khỏi
`intro` là tắt (để bấm Bắt đầu sớm thì ánh sáng tắt luôn chứ không cháy hết
2,8 giây sau lưng màn đếm ngược). Kéo theo trạng thái `active` trong
`useEdgeGlowTransition` không còn ai gọi nữa nên bỏ luôn; `SiriEdgeGlow` giờ
chỉ còn `idle | ignite | settle`.

**Trợ lý ảo.** Nhân vật cũ ("kamran") đổi thành nurse. Điểm đáng ghi: trợ lý
**không phải ảnh tĩnh** — `src/components/home/MascotFace.tsx` lái hai tấm
sprite 3×3 để nó quay đầu theo chỗ người dùng chạm và đổi biểu cảm theo việc
thật trong app. Hai tấm chủ đưa khớp đúng lưới đó, kể cả vị trí từng ô, nên
chỉ thay file, không sửa logic:
`assets/mascot/nurse-directions.webp` + `nurse-reactions.webp` (648×648, nền
trong suốt sẵn). Ảnh tĩnh `assets/ai-assistant.png` (đầu khung chat, trang
trợ giúp, nút nổi bản không kính) dựng lại từ ô chính giữa tấm directions,
đặt trên đĩa xanh thương hiệu lấy màu từ ảnh cũ; 1,29 MB → 171 KB.

**Phải kiểm trước khi thay sprite — không có gì báo nếu sai:** chiều quay
đầu. Một tấm vẽ đúng bố cục nhưng bị lật sẽ làm đầu ngoái *ngược* hướng
chạm — app vẫn chạy, vẫn mượt, không log, không lỗi kiểu. Cách kiểm: cắt
hàng giữa của tấm cũ và tấm mới đặt cạnh nhau, cột 0 phải quay mặt sang trái
khung hình. Đã ghi lại thành chú thích ngay trên hai dòng `require`.

Vệt bóng trắng nướng sẵn dưới vai trong sprite gốc: trên nền trắng thì vô
hình, trên đĩa xanh thì thành vết bẩn. Xử lý bằng cắt bớt đáy rồi làm tan
dần alpha ở 70px cuối, không phải tách nền.

## 2026-11-01 — Roadmap calendar height, store panel, order notifications

Four owner reports in one pass, plus one trap that had been quietly
poisoning every JS-only install.

**The month grid could push the day's button off the screen.**
`RoadmapCalendar` sized its grid by the month: four to six rows. November
2026 needs six, which grew the card by a full row and pushed "Bắt đầu buổi
chăm sóc" below the fold — the opposite of what the measured `listSpacer`
in `roadmap.tsx` is for. The owner asked for "chỉ hiện 5 hàng". Rendering
five rows of dates would hide real days (in November 2026 the sixth row
holds both the 1st and the 30th), so instead the grid is always five rows
TALL: a six-row month compresses its rows to fit, a four-row month is
padded with a dimmed trailing week, and the card's height never changes.
The date circle shrinks with the row (`circleSize`), and every marker now
lives in a fixed-height `marker` box so a row's height never depends on
what is in it.

**Store panel.** `ai-assistant.png` had been replaced with the nurse, which
made the two rows of the chat picker — AI and human support — the same
character; it is the robot again, and `MascotFace`'s animated FAB stays the
nurse. The member line reads "Ưu đãi thành viên giảm {percent}%"
(`storeDiscountOffer`) instead of a title, a middle dot and a minus sign.
The buy button's `marginTop: 'auto'` gives no gap once the copy fills the
panel, so the copy now lives in a `ScrollView` that shrinks and the button
owns its own row; the hero also went from 33% to 28% of the screen, which
is enough for the tallest product (two-line name + description + member
card) to fit with no scrolling at all. The "SẢN PHẨM" title came out of the
header: the tab bar already says which tab this is.

**An order now announces itself.** `place-app-order` wrote the order into
the customer's support thread and left everything else to the client, which
fired `dispatch-push` AFTER the call returned — an order placed on a phone
that was then backgrounded, killed or out of signal reached nobody. All
three alerts moved server-side:
  - the staff alert the chat-message trigger raises is retitled
    "Đơn hàng mới · <product>" with the reference, quantity, total, name
    and phone in the body (retitled, not duplicated, so a specialist's
    reply still closes it);
  - the buyer gets a `notifications` row — nothing inserts into that table
    on its own, so an order used to leave no trace the customer could see;
  - the staff push is sent by the function, with `alert: 'order'` giving
    `dispatch-push` the title "Đơn hàng mới" instead of "Tin nhắn hỗ trợ
    mới".
The reply carries `staffNotified`. The app pushes only when that is false,
so an app talking to an older deployment still pushes and a new app talking
to the new one does not push twice.

Both functions are deployed (`dispatch-push` v50, `place-app-order` v4) and
the chain was tested end to end with two real orders against the catalog's
cheapest VN item, placed as the `uitester@thera.local` fixture account. The
first one found a FOURTH notification path nobody had listed: the
`notify_chat_message_inbox` trigger writes every incoming message into
`notifications` for staff as "Tin nhắn hỗ trợ mới", so an order sat under
that generic title in the staff app while the push and the console both
said "Đơn hàng mới". Same remedy as the staff alert — retitle the row the
trigger just wrote, scoped by the message's own `created_at` so earlier
unread messages in the same thread are left alone. The second order
confirmed it: both staff accounts got "Đơn hàng mới · <product>" with the
compact summary, the buyer got the receipt, and the first order's rows were
provably untouched.

Four paths exist in total, and anything that changes how an order announces
itself has to account for all four: `staff_alerts` (console), the staff
`notifications` rows (staff app inbox), the buyer's `notifications` row,
and the Expo push.

**The trap: a stale Metro cache serves old modules silently.**
`npx expo export:embed` produced a bundle that crashed at startup with
`ReferenceError: Property 'useAnimatedProps' doesn't exist` — a symbol that
is imported correctly in `RoadmapReadyTimeline.tsx`. The transform cache
had gone bad: some modules were old, some new. It also explains a header
label that was in the source but had never appeared on a phone. `rm -rf
"${TMPDIR}metro-cache" node_modules/.cache` before bundling, and treat any
"Property 'X' doesn't exist" for a correctly-imported symbol as a cache
problem rather than a code one.

## 2026-11-01 (chiều) — Thanh trạng thái và tờ đặt hàng

**A screen that declares no status bar inherits the one underneath it.**
React Native's `StatusBar` is a stack: each mounted `<StatusBar>` pushes an
entry and the last one in mount order wins, so the screen a user pushes
from Home does not get a fresh default — it keeps Home's `style="light"`
until something else pushes an entry. In light mode (the app's default,
`useAppStore.darkMode` starts `false`) that painted white text on the white
Thông báo screen: no clock, no battery. Profile, the chat screens, the day
and train screens, Kích hoạt, the paywall and every profile sub-screen had
exactly the same hole — fifteen-odd screens, all of them light.

The fix is one component, not fifteen screens: `ScreenContainer` now pushes
its own entry, derived from its `tone` (`app` follows the theme, `glass`
and `violet` are dark skies and stay `light`). Because that entry is
rendered *before* `children`, it is pushed first, so a screen that declares
its own `<StatusBar>` inside still wins — `quiz`, `consent` and `questions`
keep their overrides untouched. Verified on the simulator in light mode:
Thông báo and Hồ sơ now draw a dark status bar, Home and a violet community
post still draw a light one, and going back restores Home's.

**The order sheet could not be submitted on a tall screen.**
`OrderFormModal`'s sheet is `maxHeight: '92%'` with `overflow: 'hidden'`,
and the `ScrollView` inside carried no height of its own. A ScrollView in
an auto-height parent measures to its *content*, so the sheet clamped at
92% and simply clipped it: "Đặt hàng" sat below the screen with nothing to
scroll to it, on an iPhone 17 Pro with every field filled. `flexShrink: 1`
on the ScrollView lets the clamp reach it. The component is new and
uncommitted, so this never shipped.

**…and `flexShrink` alone did not do it: the scrim was eating the drag.**
With the clamp reaching the ScrollView the sheet still would not move. A
control test ruled out the tooling — the community feed scrolled with the
identical swipe — and the real cause turned out to be the shape of the
modal, not its sizing: the dimming `Pressable` was the sheet's *parent*,
with a second `Pressable` (the `stopPropagation` wrapper) directly around
the `ScrollView`. A Pressable ancestor claims the touch responder on move,
so the ScrollView never saw the gesture. The scrim is now a sibling
rendered *behind* the sheet (`StyleSheet.absoluteFill` inside a plain
`View` root) and the sheet itself is a `View`; tapping outside still closes
it, and the form scrolls.

**Three other modals share that shape — only one of them actually shares
the bug.** `StoreCartModal` has the full pattern (Pressable scrim →
Pressable sheet → ScrollView) and was restructured the same way, though it
is latent today: the cart holds one row per catalogue product and four rows
never reach the sheet's `maxHeight`. The two time pickers
(`app/profile/notifications-settings.tsx`, `src/components/ReminderPopup.tsx`)
only *look* like the same thing — their sheet is a plain `View`, and a
Pressable scrim with no Pressable between it and the ScrollView does not
steal the gesture. Checked on the simulator against the shipped build:
the 48-option list scrolls fine. Both files were left alone.

The distinguishing detail, for the next modal: it is a `Pressable` wrapping
the scrollable area that breaks scrolling, not the scrim itself.

## 2026-11-01 (tối) — Một vòng kiểm tra Trang chủ trên máy ảo

Chạy hết các nút trên Home bằng máy ảo "TheraHOME 11 Pro Max" (bản Debug,
JS lấy từ Metro nên là mã hiện tại trong máy). Hai điều đáng ghi lại.

**Nút kính trên Expo dev client ăn chạm, không phải lỗi của app.** Nửa trên
vòng "Uống nước" ở hàng chỉ số không nhận chạm: bấm ở y≈146 không lên cốc
nào, bấm ở y≈155 trở xuống thì lên. Cùng một triệu chứng với công tắc
"Nhắc tôi uống nước". Thủ phạm là **nút bánh răng nổi của Expo dev client**
(dev menu → Tools button) đè lên góc trên bên phải; tắt nó đi thì vòng nước
nhận chạm ngay ở y=140. Bản Release không có nút đó, nên **không có lỗi nào
để sửa** — nhưng khi kiểm tra UI bằng máy ảo dev client thì phải tắt Tools
button trước, nếu không sẽ đi báo một lỗi không tồn tại. Hai giả thuyết đã
thử và loại trừ bằng thực nghiệm: `pointerEvents` trên `headerBackdrop` và
trên `<Svg>` của `VerticalGradient` — cả hai đều không phải nguyên nhân.

Cũng lưu ý: `simctl` bấm quá nhanh nên `<Switch>` của React Native (UISwitch
nằm trong UIScrollView, `delaysContentTouches`) không đổi trạng thái khi
"tap" — phải kéo ngang mới bật tắt được. Ngón tay thật không gặp chuyện này.

**Trùng key React trong ô soạn bài Cộng Đồng (lỗi thật, đã sửa).**
`COMPOSER_CHIPS` có hai mục cùng `type: 'image'` — "Ảnh" và "Video" cố ý mở
chung một kiểu bài vì không có kiểu `video` riêng — nhưng danh sách lại
`key={chip.type}`, nên React cảnh báo `Encountered two children with the
same key, '.$image'` mỗi lần vẽ feed. Đổi sang `key={chip.label}`. Bản
Release im lặng, nhưng key trùng thì React vẫn có quyền dùng lại nhầm
component, nên đây là lỗi thật chứ không chỉ là cảnh báo của dev.

Những thứ đã chạy đúng: vòng nước +1, thẻ nước +/− (nút − tự mờ ở 0), biểu
đồ đau N8–N14, "Bắt đầu hôm nay" → Ngày 14, "Xem tất cả" → Cộng Đồng kèm bộ
lọc bài TheraHOME, thẻ bài viết → trang bài, chuông → Thông báo (12 mới),
ảnh đại diện → Hồ sơ, bốn tab + mascot → bảng chọn người trò chuyện. "Kết
nối Apple Health" mở đúng bảng xin quyền; khi bấm Từ chối, thẻ Vận động
chuyển sang "Hôm nay chưa ghi được gì" kèm đường dẫn Cài đặt và nút Thử
lại — xử lý từ chối đã đầy đủ.

Một điểm lệch chưa kết luận: màn Ngày 14 ghi "Đã hoàn thành", còn Lộ trình
vẫn hiện thẻ hôm nay với nút "Bắt đầu buổi chăm sóc" và tiến trình 12/14.

## 2026-11-01 (tối) — Lộ trình: lịch vẽ cả giai đoạn chưa bán

Giai đoạn 3 của TheraNECK+ (ngày 15–28) đang `sales_enabled = false`, nghĩa
là khoá VÀ không quảng cáo: danh sách ngày cố tình không hiện nó, thanh tiến
trình nói 12/14. Nhưng `RoadmapCalendar` lại được truyền thẳng `days` — cả
28 dòng — nên nó rải giai đoạn chưa bán ra lịch từ ngày kích hoạt + 14 trở
đi. Với tài khoản kích hoạt 16/10, ngày 15 và 16 rơi vào 30 và 31/10, đã
trôi qua, nên lịch vẽ **vòng tròn đỏ "Chưa hoàn thành"** cho hai ngày khách
chưa bao giờ được bán; ngày 17–28 thành chấm "Sắp tới" suốt tháng 11. Ngay
dưới đó thanh tiến trình vẫn ghi 12/14.

Sửa: tách `visibleDays` (lọc `lockedPhaseIds`) thành một memo dùng chung và
truyền nó cho lịch, cả `doneCount` cũng tính trên đó. `currentPhaseId` vốn
tự lọc lại một lần nữa, nay dùng chung memo đó. Lịch giờ khớp đúng 14 ngày
mà danh sách hiển thị.

**Thẻ hôm nay giờ biết ngày đã xong.** `TodayCard` đọc mọi thứ từ `day` TRỪ
trạng thái, nên sau khi tập xong nó vẫn vẽ nút đỏ "Bắt đầu buổi chăm sóc"
trong khi màn ngày ghi "Đã hoàn thành" và nốt ngay bên dưới là dấu tích.
Nay khi `status === 'done'`: chấm ngày đổi sang `tick` (cùng màu dấu tích
của lịch), thêm dòng "✓ Đã hoàn thành", và nút chuyển thành viền mờ với chữ
"Xem lại buổi hôm nay". Ngày đã xong vẫn mở được như trước — chỉ đổi chữ,
không đổi hành vi. Khoá mới: `sessionDone`, `reviewSession`.

Còn lại, KHÔNG phải lỗi (owner xác nhận 2026-11-01): lịch gán ngày theo
`activatedAt + (day.id - 1)` nên Ngày 14 nằm ở 29/10, còn thẻ hôm nay (1/11)
vẫn xưng Ngày 14 vì `program.currentDay` kẹp ở ngày cuối. Đó là vì khách đã
đi quá 14 ngày — lộ trình hết ngày thì ngày cuối ở lại.

## 2026-11-01 (tối) — Cửa hàng: chạy đúng, thiếu hai mô tả

Chạy hết tab Cửa hàng trên máy ảo. Không tìm thấy lỗi mã nguồn nào.

Đã kiểm: băng chuyền 4 sản phẩm (huy hiệu giảm giá đổi theo từng sản phẩm:
−50% cho Combo và TheraNECK+, −10% cho gối và miếng dán), giỏ hàng rỗng và
giỏ có hàng, nút thùng rác xoá từng món, chạm nền để đóng giỏ (đúng chỗ đã
sửa chiều nay — scrim là anh em của tấm, không phải cha), "Mua ngay" vừa lưu
vào giỏ vừa mở tờ đặt hàng, **tờ đặt hàng cuộn được** (xác nhận bản vá chiều
nay chạy trên máy), tên và số điện thoại tự điền từ hồ sơ, bộ đếm số lượng
(3 × 198.000 = 594.000đ đúng), và chặn gửi khi thiếu địa chỉ — báo đỏ "Vui
lòng điền đủ họ tên, số điện thoại và địa chỉ nhận hàng", không tạo đơn.

**Thiếu nội dung, không phải lỗi:** hai sản phẩm thị trường VN chưa có mô tả
trong `store_items.description` — `item-1789442043284-vn` (Combo Phục hồi
toàn diện) và `neck-plus` (Máy trị liệu cổ TheraNECK+). Hai món còn lại có,
và bản US/Malay của TheraNECK+ cũng có mô tả riêng — chỉ bản tiếng Việt
trống. Trên màn hình nó để lại một khoảng trống giữa dòng giá và thẻ ưu đãi.
Sửa bằng WEB Admin, không cần build.

Một điểm nhỏ về chữ: tóm tắt đơn ghi "Giá niêm yết" theo đơn giá (220.000đ)
trong khi "Tổng cộng" đã nhân số lượng (594.000đ). Đọc kỹ thì đúng, nhưng
hai dòng cạnh nhau dễ gây hiểu nhầm khi số lượng > 1.

## 2026-11-01 (tối) — Cộng Đồng: tim và lưu bài trong feed không vẽ lại

Lỗi nặng nhất tìm được trong cả buổi QA hôm nay, và nó im lặng tuyệt đối.

**Triệu chứng.** Bấm tim hoặc bấm lưu trên một thẻ bài trong feed: **thẻ
không đổi gì cả** — không tim, không số, không dấu lưu. Nhưng máy chủ thì
đổi thật. Kiểm chứng bằng SQL trên production: tap lúc 21:29:55 ghi đúng một
dòng `post_likes` reaction `heart` (`likes_count` lên 26) trong khi thẻ vẫn
vẽ `♡ 25`; tap lưu lúc 21:31:24 ghi một dòng `post_saves` trong khi dấu
trang vẫn rỗng.

**Và đây mới là chỗ tệ.** Vì thẻ giữ nguyên trạng thái cũ, lần bấm thứ hai
gửi lại ĐÚNG hành động cũ thay vì hành động ngược lại: `onSavePress` truyền
`saved: savedByMe` đọc từ `savedSet` đã cũ, nên upsert thêm một lần nữa.
Nghĩa là từ feed, khách **thích được nhưng không bỏ thích được, lưu được
nhưng không bỏ lưu được** — bấm bao nhiêu lần cũng vậy. Kéo xuống làm mới
mới đồng bộ lại; sau đó bấm một cái là bỏ được ngay (đã thử cả hai chiều).

Màn chi tiết bài viết KHÔNG dính: bấm tim ở đó đổi ngay lập tức. Khác biệt
duy nhất là feed dùng `FlatList`.

**Nguyên nhân.** Trạng thái "đã thích / đã lưu" nằm NGOÀI `data` của
`FlatList` — trong hai map `myReactions` và `savedSet`, mỗi cái một query
riêng — mà danh sách lại không có `extraData`. `VirtualizedList` không có
lý do gì để vẽ lại ô, nên ô giữ nguyên. Thêm
`extraData={listExtraData}` (memo của hai map đó) là xong: thử lại ngay trên
máy, tim và dấu lưu đổi tức thì, số đếm cũng đổi theo.

Cách chẩn đoán đáng ghi lại: đọc code không ra. Thứ chốt được vấn đề là đối
chiếu từng thao tác với `post_likes` / `post_saves` trên production — màn
hình nói một đằng, cơ sở dữ liệu nói một nẻo, và chính khoảng cách đó chỉ ra
rằng tay thì chạy, chỉ có mắt là không thấy.

Đã kiểm và chạy đúng: feed và cảnh báo trùng key đã im (bản vá chiều nay),
vòng tròn story mở thẻ thành viên (14 ngày liên tiếp, #3 chăm chỉ nhất),
menu "..." của bài official hiện đúng ba mục Lưu / Ẩn / Báo cáo và không
hiện "Chặn" (đúng, không chặn được trang chính thức), nút "+" mở màn Tạo bài
viết với lời chào theo tên và nút Chia sẻ mờ khi chưa có nội dung, chuông
của Cộng Đồng chỉ đếm thông báo cộng đồng (1) chứ không phải 12 của chuông
Trang chủ, ô soạn bài mở ShareStoryModal, mở bài → màn chi tiết + ô bình
luận.

## 2026-11-01 (tối) — Ngày, Hồ sơ, Thông báo sang nền tối

Ba màn cuối còn sáng trong luồng chính đã chuyển sang bảng màu
`homeGlassColors`, theo yêu cầu của owner. Đi từ Cộng Đồng sang Thông báo
trước đó là chói mắt.

- `app/notifications.tsx`, `app/profile/index.tsx`, `app/day/[dayId].tsx`,
  cộng `src/components/day/LiveFormCard.tsx` (thẻ "Tập cùng chuyên viên"
  nằm trong màn Ngày). `ScreenContainer`/`BackBar` nhận `tone`, nên thanh
  trạng thái tự chuyển sang chữ sáng.
- **Thông báo đổi nền theo nơi mở nó** (quy tắc 31: mỗi mặt có nền riêng).
  Mở từ chuông Cộng Đồng (`scope=community`) thì nền tím và nhấn tím; mở từ
  chuông Trang chủ thì nền xanh và nhấn `tick`.
- Các màu theo loại thông báo vốn là hex rời (hổ phách, xanh lá, tím) đọc
  thành bùn trên nền gần đen, nay lấy từ bảng kính. Vòng tròn chữ cái bỏ nền
  màu, chỉ còn `surfaceRaised` — thứ duy nhất có màu trong mỗi dòng là cái
  huy hiệu nhỏ, đủ để phân biệt trái tim với tờ lịch.
- Huy hiệu đó vẽ icon bằng **màu nền màn hình**, không phải trắng: trắng
  trên `link`/`accent`/`dotDone` gần như mất hút, nhìn ra thành vòng tròn
  rỗng.
- `theme.shadows.card` bỏ hết, thay bằng viền `hairline`: bóng đổ trên nền
  gần đen là vô hình, thẻ mất cạnh.
- `errorTint` (hồng nhạt vẽ cho trang trắng) ở nút Đăng xuất đổi thành
  `surfaceRaised` + chữ `dotMissed`.
- `SkeletonBlock`/`SkeletonRow`/`SkeletonCard` nhận `tone="glass"`, nếu
  không màn Thông báo và Hồ sơ nháy hai vạch xám sáng trước khi vẽ lần đầu.

**Còn sáng, chưa đụng tới** (owner chỉ nêu ba màn): `profile/edit`,
`profile/account`, `profile/help`, `profile/notifications-settings`,
`subscription`, `chat/ai`, `chat/human`. Hai màn chat đáng kể nhất — mascot
trên cả bốn tab tối đều mở thẳng vào đó.

## 2026-11-01 (tối) — Nốt phần còn lại sang nền tối

Chín màn còn sáng trong luồng khách hàng đã chuyển nốt: `profile/edit`,
`profile/account`, `profile/help`, `profile/notifications-settings`,
`profile/legal/[doc]`, `profile/delete-account`, `subscription`, `chat/ai`,
`chat/human` — cùng các thành phần dùng chung mà chúng kéo theo
(`LegalDocBody`, `DeleteAccountModal`, `OptionChip`).

**`tone` chứ không đổi thẳng, ở ba chỗ dùng chung với màn hình nội bộ.**
`Button`, `ChatMessageBubble` và `ChatComposer` cũng được console nhân viên
(`app/chat/admin-thread`, `(staff)/*`) dùng; đổi thẳng là kéo luôn console
sang tối mà chẳng ai yêu cầu. Nay cả ba nhận `tone?: 'app' | 'glass'`, mặc
định `'app'`, hai màn chat của khách truyền `"glass"`. `OptionChip` thì đổi
thẳng — chỉ Chỉnh sửa hồ sơ dùng nó.

Mấy chỗ phải xem ảnh mới thấy:
- Thanh soạn tin trong chat lấy `theme.colors.bgApp`, thành **một dải trắng
  vắt ngang chân màn hình tối**. Nó nằm TRÊN cuộc trò chuyện nên phải lấy
  nền của chính màn hình (`sky[4]`).
- Bong bóng tin của chuyên viên là `bgCardAlt` — trắng, chữ đen, chói trên
  nền đen. Nay là `surfaceRaised`.
- `OptionChip` để nguyên thì vẽ **bốn viên thuốc trắng chữ đen**, và tệ hơn:
  viên đang chọn trông y hệt ba viên kia.
- Hộp chọn giờ và hộp xoá tài khoản ban đầu dùng `surface` — vốn trong mờ,
  nên nhìn xuyên thấy trang bên dưới, đục như sương. Đổi sang `sky[3]`: đục
  hẳn và vẫn đúng tông xanh của màn hình.
- `<BackBar` viết nhiều dòng ở `subscription.tsx` lọt lưới lần đổi hàng
  loạt, để lại nút quay lại trắng và tiêu đề xám trên nền đen.

**Vẫn còn sáng, CỐ Ý, chưa ai yêu cầu:** `train/[dayId]` (Tập cùng chuyên
viên — mở từ màn Ngày đã tối), `quiz/[phaseId]` (khảo sát giai đoạn — mở từ
Lộ trình đã tối), `activate` (nằm giữa luồng onboarding vẫn sáng),
`paywall/[phaseId]` và `call/[callId]` (cả hai sau cờ đang tắt), ba màn
onboarding `consent`/`country`/`questions`, và toàn bộ `(staff)` +
`chat/admin-thread` (console nội bộ, để nguyên là đúng).

## 2026-11-01 (tối) — Tập cùng chuyên viên và Khảo sát giai đoạn sang tối

Hai màn cuối mà khách thật sự bấm trúng từ một màn đã tối.

- `app/train/[dayId].tsx`: khung video mẫu vốn đã đen, phần còn lại (ô
  camera, các lớp phủ hướng dẫn, đồng hồ đếm ngược, thẻ điểm, nút Bắt đầu)
  chuyển sang bảng kính. `poseColors` giữ nguyên — đó là thang điểm tư thế,
  không phải màu giao diện, và nó vốn đã hợp trên nền tối.
- `app/quiz/[phaseId].tsx`: **chỉ nhánh bộ câu hỏi.** Nhánh còn lại là màn
  "Gợi ý từ TheraHOME" dựng trên ảnh wellness sáng do owner cung cấp, có
  `<StatusBar style="dark" />` riêng và dấu X màu navy cố định — cố ý sáng,
  để nguyên.
- `Card` nhận `tone` như `Button`: màn Kích hoạt vẫn sáng và cũng dùng nó.

**Chưa xem được bằng mắt, chỉ qua typecheck:** nhánh bộ câu hỏi của khảo sát.
Tài khoản thử đã trả lời cả hai khảo sát có câu hỏi (`user_quiz_attempts` có
1 dòng cho mỗi giai đoạn), mà giai đoạn 3 thì không có câu hỏi nào — nên
nhánh đó không mở được nếu không xoá dữ liệu thật, và việc đó thì không làm.

## 2026-11-02 — `place-app-order` lên bản có ghi đơn

Bản đang chạy trước đó là bản cũ: nó viết đơn vào thread CSKH, gắn nhãn cho
alert, gửi push — nhưng **không ghi dòng nào vào `app_orders`**. Nên trang Đơn
hàng của console (vừa deploy cùng ngày) chỉ có đúng dòng `TEST0001` chèn tay
hôm 01/11.

Đã deploy **version 5** = đúng file trong `supabase/functions/place-app-order/`
(đối chiếu từng dòng với bản trên server sau khi deploy, khớp cả chuỗi tiếng
Việt và 16 cột của câu `insert`). Trước khi deploy có soi lại
`information_schema.columns` của `app_orders`: tên và kiểu của cả 16 cột đều
khớp, nên lần đặt đơn thật đầu tiên không chết ở bước ghi.

Kiểm chứng mà không ghi gì: POST với publishable key →
`{"error":"unauthorized"}` 401. Đó là **đúng cái JSON hàm tự trả về**
(`json({ error: 'unauthorized' }, 401)`), không phải lỗi của gateway — tức là
code mới đã chạy tới chỗ kiểm tra người gọi.

**Vẫn chưa thử được từ đầu đến cuối**, và không phải vì server: phần client gọi
hàm này (giỏ hàng + form đặt đơn trong tab Cửa hàng) nằm trong JS chưa được
build. Bản app đang cài trên máy không có đường nào gọi tới nó. Đặt một đơn
thật là việc làm được ngay sau khi có build mới.

## 2026-11-03 — Câu hỏi onboarding nuốt cú chạm đầu tiên, và đuôi cung tròn ghi "1"

Hai lỗi chủ tài khoản báo sau khi tạo tài khoản thử test11 trên bản 1.0.3 (48).

**Chạm lần đầu vào đáp án không ăn.** `selectAnswer` trong
`app/(onboarding)/questions.tsx` chặn trên `isTransitioning`, mà cờ đó chỉ
được hạ trong callback `finished` của *toàn bộ* hoạt ảnh vào màn. Với các màn
"cinematic" (gần như tất cả: mục tiêu, vùng ưu tiên, lý do tại nhà, mức căng,
thời điểm căng, độ tuổi, hai câu lối sống) hoạt ảnh đó dài khoảng 1,5 giây —
370ms chờ, rồi các đáp án lần lượt hiện cách nhau 96ms, rồi nút Tiếp tục. Suốt
chừng đó thời gian màn hình trông đã xong nhưng mọi cú chạm đều rơi vào hư
không, nên người dùng phải chạm lần thứ hai. Câu 1 không dính vì không có màn
nào đi ra trước nó.

Cờ `isTransitioning` sinh ra để chặn cú chạm rơi vào câu **đang đi ra**, và
câu đó đã biến mất từ lâu trước khi hoạt ảnh vào kết thúc. Giờ cờ được hạ
đúng lúc đáp án cuối cùng *bắt đầu* hiện (`optionsLiveAt()`, tính từ cùng bộ
hằng số mà hoạt ảnh đọc, nên hai bên không lệch nhau được): khoảng 560ms cho
màn 3 đáp án thay vì 1490ms. Kiểm trên simulator theo cả hai chiều — bấm Tiếp
tục rồi chạm ngay đáp án cuối của câu 8, và bấm Quay lại rồi chạm ngay đáp án
thứ ba của câu 7 — cả hai lần cú chạm đầu đều ăn.

**Đuôi cung tròn ở Trang chủ ghi "1".** `ArcGauge` nhận `max={heroTotalDays || 1}`.
Trước khi kích hoạt thì không có lộ trình nào để hỏi, `heroTotalDays` bằng 0,
nên nhãn rơi về 1 — và vì nhãn xoay theo tiếp tuyến của cung, chữ "1" nghiêng
gần 40° đọc ra thành "7". Nay lấy số ngày của sản phẩm mà phần còn lại của
hero vốn đã bám vào (`chartProduct.totalDays`, TheraNECK+ = 14). Bảng
`products` có RLS "public read … using (true)" nên tài khoản chưa kích hoạt
vẫn đọc được. Khi vẫn chưa biết số ngày, `ArcGauge` không vẽ nhãn nào cả thay
vì vẽ "0" đối với hư không — theo quy tắc 10 trong `docs/home-ui-rules.md`.

## 2026-11-03 — Nút "Bắt đầu hôm nay" chết sau khi cuộn một đoạn

Chủ báo: ở Trang chủ, cuộn lên một chút là nút "Bắt đầu hôm nay" bấm không
ăn nữa, dù nút vẫn hiện rõ. Tái hiện trên simulator: ở vị trí cuộn 0 nút mở
thang đau bình thường; cuộn ~150pt thì mọi cú chạm rơi vào hư không.

Không phải nút hỏng. Khối thẻ (`styles.cards`) mở đầu bằng `paddingTop: 140`
— 140pt trong suốt, không vẽ gì, nhưng vẫn là một view nhận chạm. Khối thẻ
cuộn đúng tốc độ ngón tay, còn hero trượt chậm lại theo `HERO_SHIFT_RATE =
0.45`, nên mỗi 100pt cuộn, mép trên của khối thẻ bò lên đè thêm 45pt vào
hero. Nút nằm ở đáy hero, nên chỉ cần hơn ~100pt là nó nằm trọn dưới tấm
padding vô hình kia. Người dùng nhìn thấy nút vì nút vẫn được vẽ (khối thẻ
trong suốt ở đoạn đó), nhưng `hitTest` trả về khối thẻ.

Sửa: `FadeGroup` nhận thêm prop `pointerEvents`, và khối thẻ ở Trang chủ
dùng `pointerEvents="box-none"` — bản thân nó không bao giờ là đích của cú
chạm, các thẻ con vẫn nhận chạm như cũ. Đã kiểm hai chiều trên simulator:
cuộn rồi chạm nút → thang đau mở ra; cuộn tiếp tới thẻ nước rồi bấm "+" →
0/8 thành 1/8 cốc.

Quy tắc rút ra, đã ghi vào `docs/home-ui-rules.md` (số 33): một nhóm có hộp
lớn hơn phần nó vẽ thì phải đặt `box-none`.

## 2026-11-03 — Hero vừa vặn theo màn hình, và bỏ `previewHighScore`

Hai việc trong cùng một lần, cả hai đều ở Trang chủ.

**`previewHighScore` đã bị gỡ.** It was a design-review flag on
`GlassPainCard`: when nothing in the visible window scored 8 or more, it
redrew one point — day 11, or the middle one — as a 9, so the chart's red
band had something to show on a demo account. It never wrote to `pain_logs`,
but it meant a customer whose worst day was a 5 saw a 9 on their own health
history. The prop, its `useMemo` and the `plotted` array are gone; the chart
plots `windowed`, which is what the person actually logged.

**The hero's vertical rhythm is now solved per device, not written down.**
The symptom the owner reported was that the Start button still did not take
taps on an iPhone 15 Pro after yesterday's `box-none` fix. It does — the
simulator he was looking at had a JS bundle from the day before. But the
screenshot showed a real second defect underneath: on that phone the button
was *already dissolving at rest*.

The arithmetic. Everything above the day block is a fixed size (a 64pt disc
+ 8 + 17, and the gauge's 80pt band), and the gap below it was the constant
`marginTop: 172`, measured on the owner's iPhone 11 Pro Max. The photograph
is not fixed: it covers `windowHeight + 60`, so the figure rides up and down
with the screen. A 15 Pro is 44pt shorter and carries 15pt MORE top inset,
so the same 172 lands the numeral 38pt lower against the picture — and put
the button's bottom 14pt inside the bottom mask's 44pt dissolve band.

Now: `DAY_BLOCK_RATIO = 499/956` is where the numeral belongs on the photo
box (the approved 11 Pro Max layout, reproduced exactly on that phone), one
`heroGap` absorbs the screen height and the inset, and it splits between the
gauge gap and the day block in the design's 44:172. A second term caps it at
what still leaves the button above the dissolve — needed on an iPhone SE,
where the fixed rows plus the copy nearly fill the band between header and
nav and the picture's own answer is 120pt the screen does not have.

Measured, three simulators, all on the same bundle:

| phone | gap before | gap now | button clear of the mask |
|---|---|---|---|
| 11 Pro Max (owner) | 216 | 216 | 45 → 45 |
| 15 Pro | 216 | 178 | **−14** → 24 |
| 17e | 216 | ~187 | 5 → 34 |
| SE (3rd gen) | 216 | 48 | −142 → 3 |

The SE pays for it: the numeral sits over the figure's thigh instead of
below her. That is the deliberate trade in rule 35.

Verified on the 15 Pro by scrolling ~75pt and tapping the button — the
"Ngày 12 · Mức độ khó chịu hôm nay" gate opened, which is yesterday's
`box-none` fix doing its job on a bundle that actually contains it.

## 2026-11-03 — Phản hồi xúc giác khi chuyển tab, uống nước, nối Apple Health

A fourth preset in `src/lib/haptics.ts`, `hapticSelect()`, and three call
sites. One short tick per *change*: the tab you are already on, `−` on an
empty glass and `+` on a full one all stay silent, because the press changed
nothing and a buzz for a screen that does not move is noise.

- **Tab bar** — in `HomeGlassNav`'s `NavTab`, guarded on `item.key !== active`.
  All four tabs render the same bar, so this is one place, not four.
- **Water** — the knobs on `WaterDial` already ticked (`hapticHoverTick`,
  a `Light` impact); they now use `hapticSelect` for the reason below. The
  hero's own "Uống nước" metric circle is a second `+1` control and had no
  feedback at all; it does now, with the same silence at 8/8.
- **Apple Health** — a tick on "Kết nối", and `hapticConfirm()` when Health
  actually answers with data. Only a `ready` counts: a denial and an empty
  Health app both land on `empty`, and congratulating somebody for saying no
  is worse than saying nothing.

**Why two different native calls.** The owner asked for the device's own
haptic setting to be respected, and on Android `impactAsync` /
`selectionAsync` do not: expo-haptics routes them to `Vibrator.vibrate`,
which buzzes whatever is set under Sounds → Touch feedback (and wants the
`VIBRATE` permission). `performAndroidHapticsAsync` goes through
`View.performHapticFeedback`, which the system silences when haptics are
off. On iOS `UISelectionFeedbackGenerator` already obeys System Haptics, so
`hapticSelect()` branches on `Platform.OS` and nothing else does.

Not verifiable here: the iOS Simulator has no Taptic Engine. Checked on the
15 Pro that the paths run and nothing throws; the feel itself needs a phone.

## 2026-11-03 — Vòng lặp Realtime đốt 96% băng thông của dự án

Supabase egress hit **4,96 / 5 GB with twelve days of the cycle left**, and
the free plan restricts rather than bills. The cause was not images, video or
storage — storage is 143 MB and barely read. It was **630.182 requests in 24
hours**, of which four endpoints were 96%:

| path | reqs/24h | devices |
|---|---|---|
| `/rest/v1/notifications` | 181.842 | 41 |
| `/rest/v1/calls` | 181.205 | 40 |
| `/rest/v1/chat_messages` | 120.867 | **2** |
| `/rest/v1/chat_message_reactions` | 120.828 | **2** |

Every response was 0–2 bytes — empty arrays. The bandwidth was the HTTP and
TLS overhead of the requests themselves, roughly 1,5 KB each, flat around the
clock including the middle of the night.

**The loop, in `useRealtimeSync`.** `connect()` opened with `teardown()`,
and `teardown()` calls `supabase.removeChannel(channel)` — which makes the
channel being discarded report `CLOSED` to the callback registered for the
PREVIOUS attempt. That callback then scheduled another `connect()`, which
tore down again, which reported `CLOSED` again. It fed itself. And because
`attempt = 0` ran on every successful join, the backoff never climbed off its
1000 ms floor, so the cycle sat at exactly one refetch per second for ever —
each one calling `onSync()`, which invalidates the query the channel feeds.

Proof it could not be real data: the looping chat thread holds four messages
that never changed, and the whole project's Realtime message count for the
month is 5.412. Nothing was being delivered. The refetches came from the
rejoins.

**Measured on an idle iPhone 15 Pro simulator, signed in, sitting on Home:**

| | requests/minute |
|---|---|
| before | **177** (`calls` 59 + `notifications` 118 — two mounts of the bell) |
| after | **0** |

A cold start still makes its ~135 real requests, and opening Lộ trình still
fetches its 19 — the app asks for what a screen needs and nothing else.

**Two changes:**

1. `useRealtimeSync` tags each attempt with a generation and ignores the
   status callbacks of superseded channels, so the ghost `CLOSED` can no
   longer schedule anything. The backoff now resets only after the channel
   has held for 30 seconds, so a channel that joins and immediately drops is
   treated as the failure it is. `onSync()` fires on a REJOIN only — the
   first join happens while the query is already fetching on mount.
2. `useIncomingCall` lost its `refetchInterval: 5000`. It is mounted in the
   root layout for every signed-in customer on every screen, so that was
   17.280 requests a day per phone for a feature that is not released
   (`CUSTOMER_CALLS_ENABLED` is false; only a specialist can start a call).
   The `calls` Realtime channel still rings the phone.

**Not verified:** an actual incoming call after removing the poll. The ring
now rests on Realtime plus the VoIP push, both of which were already the
primary path. And the fix reaches nobody until a new build ships — the phones
in the field keep burning until then.

## 2026-11-03 — Bỏ nút "Xem trên Youtube" ở màn ngày tập

The embed stays exactly as it is — the owner asked only for the button to go
(2026-11-03). It was the one thing on this screen that actually left the app:
a full-width primary `Pressable` calling `WebBrowser.openBrowserAsync`, under
a frame that already plays the lesson inline.

Gone with it: `openVideoBrowser`, and the copy that pointed at it. The tip no
longer tells people to watch on YouTube and cast to a TV, and
`watchToCompleteHint` no longer names a button that does not exist. Four
translation keys nothing reads any more were deleted in all three locales —
`watchVideo`, `openVideoTitle`, `openVideoMessage`, `videoUnavailableTitle`.

The fallback link for an embed that genuinely cannot play is untouched: it is
the only way to watch when the player errors.

Checked on the simulator: the frame plays in place (0:01 / 32:41, YouTube's
own controls), and the day flipped to "Đã hoàn thành" **after one second of
playback** — the completion rule is still `state === 'playing'`, unchanged
and still worth revisiting.

## 2026-11-03 — Ảnh cộng đồng: một đề xuất bị rút lại, một trần cho video

Two image-bandwidth ideas were raised; measuring them killed the first.

**Serving the 480px thumbnail in the feed — NOT done.** The feed draws a
single image FULL WIDTH (`MediaGrid`, `uris.length === 1`), which is ~390pt,
i.e. 1170 real pixels on a 3x phone. The 1280px `feed` rendition is the
right size for that; 480px would be visibly soft. The 480px `thumbnail` is
right for grid cells — and `app/community/profile/[userId].tsx` already uses
it there. The main feed's grid path, meanwhile, is never reached: of 11
posts, 4 carry one image and **none carry two or more**. The change would
have blurred the feed and saved nothing.

Worth recording because the measurements behind it are the useful part:
community images are **99,7% cache HITs** (355 of 356 requests in 24h), and
Supabase meters cached egress against its own separate 5 GB, which sits at
41%. They barely touch the uncached meter that reached 99%.

**A ceiling on video uploads — done.** `uploadCommunityImage` compresses
stills into three renditions but uploads video exactly as it came off the
phone; one clip landed at 23 MB on 2026-09-11 and is 59% of everything in
`community-images`. Real compression needs a native module this app does not
carry, and `videoQuality` in expo-image-picker is documented for RECORDED
video, so it cannot be relied on for a clip picked from the library. Both
community pickers now refuse a video over **12 MB** and say why.

## 2026-11-04 — App Store listing: a Vietnamese page, and the languages field

**The listing now has two localizations.** `en-US` keeps the name "TheraHOME";
`vi` had to be named **"TheraHOME Chăm sóc cổ vai gáy"** because Apple refuses
the bare name in that locale — `POST /v1/appStoreVersionLocalizations` returns
`409 STATE_ERROR.DUPLICATE_NAME.DIFFERENT_ACCOUNT`, another developer holds it.
The owner picked that name from three candidates. Subtitle: "Lộ trình 14 ngày
tại nhà". Each localization carries its own six screenshots, display type
`APP_IPHONE_61` at **1206 × 2622** (Apple's current required "Dynamic Island
medium" size), opaque PNG. The older `APP_IPHONE_65` / `APP_IPHONE_67` sets
were deleted.

Creating an `appInfoLocalization` **auto-creates** the matching
`appStoreVersionLocalization`, so the second one must be PATCHed, not POSTed.

**The store page's "Languages" field comes from the binary, not the listing.**
Build 50 shipped `CFBundleDevelopmentRegion = en` and no
`CFBundleLocalizations`, so the page read "NGÔN NGỮ: EN" even though the app
opens in Vietnamese — the vi/en/ms switching is JS-level i18n in
`src/lib/i18n.ts` (76 keys each, all three complete) and Apple cannot see it.

`CFBundleLocalizations: ["vi", "en", "ms"]` is now declared in **both**
`app.json` (`expo.ios.infoPlist`) and `ios/TheraHOME/Info.plist`. `/ios` is
gitignored, so `app.json` is the tracked source of truth and prebuild
regenerates the plist from it — but a local `xcodebuild` against the existing
`ios/` folder skips prebuild entirely, so the plist was edited directly too.
Whichever path the next build takes, it carries the key.
**It needs a new build to take effect** and is deliberately NOT in build 50:
the owner chose on 2026-11-04 to let 1.0.3 ship first, since that build carries
the Realtime-loop egress fix that every App Store customer is waiting on. The
languages field lands in 1.0.4.

The page will read "VI · + 2 ngôn ngữ", not the "+30" of a comparable app —
three is what the app actually translates, and declaring more than ships is the
kind of mismatch Guideline 2.3 is about. Apple orders the list by the viewer's
device language, so "VI" leads for a Vietnamese viewer without any ordering
work on our side.


## 2026-11-04 — Android: quyền gọi điện bị hỏi quá sớm, và lề thanh nav

**The call permission is no longer asked at sign-in.**
`useCallKeepBridge` called `setupCallKeep()` the moment the bridge armed,
which is seconds after sign-in. On Android that registers the app's calling
account with Telecom, and registering asks for `CALL_PHONE` — "Allow
TheraHOME to make and manage phone calls?" — before the person has seen a
single screen. While `CUSTOMER_CALLS_ENABLED` is false nobody can place or
receive a call, so the prompt buys nothing and costs the most alarming
permission a wellness app can ask for. It is also the telephony permission
that made Play infer a SIM requirement and hide the app from 4.452 devices
(`plugins/withAndroidOptionalHardware.js`).

Deferring it loses nothing: `displayIncomingCall` calls `setupCallKeep()`
itself, so if a specialist ever does ring an Android phone the account
registers at that moment — the one moment the permission is worth asking
for. Until then `<IncomingCallSheet>` is the in-app fallback, which is what
a phone without the account gets anyway. iOS is untouched; CallKit's setup
asks for nothing.

Verified on a clean install of the release APK (versionCode 28), on the
emulator and on the owner's SM-A125F:

```
CALL_PHONE        granted=false
READ_PHONE_STATE  granted=false
MANAGE_OWN_CALLS  granted=true   (install-time, never prompts)
```

**The tab bar overlapping the three navigation buttons is an emulator fault,
not an app one.** The owner reported the bottom of the screen overlapping on
the `therahome_cskh` AVD in three-button mode. Measured on both:

| | AVD (Android 14) | SM-A125F (Android 11) |
|---|---|---|
| nav bar drawn | 48dp (`fillx126` window, y 2274–2400) | `navigation_bar_height = 90px` = 48dp |
| inset reported to the app | **63px = 24dp** | `InsetsSource NAVIGATION_BAR frame=[0,1510][720,1600]` = **48dp** |

The app honours the reported inset to the pixel — `navBottomOffset()` is
`Math.max(16, bottomInset)` — so on the AVD it lands 24dp from the bottom
and cuts through buttons that sit 48dp high. The AVD reports the same 63px
in gesture mode and three-button mode and keeps reporting it across two
reboots, so it is not a leftover of the `cmd overlay enable` switch. Nothing
was changed: raising the floor would break the gesture-nav gap the owner
tuned by eye on 2026-10-25. Android 15+ in three-button mode is still
unmeasured — that is where edge-to-edge is enforced, and no device here runs
it.

**Two adb traps worth knowing, both cost time today.** The phone's 1.0.2 was
installed from Play (`installerPackageName=com.android.vending`), so Play's
signing key does not match the local upload key and `adb install -r` fails
with `INSTALL_FAILED_UPDATE_INCOMPATIBLE`; the Play build has to be
uninstalled first. And a phone that has not been unlocked since boot is in
Direct Boot (`dumpsys user` → `State: RUNNING_LOCKED`), where only
`directBootAware` components exist: `am start` answers `Activity class
{...MainActivity} does not exist` for our app, for Chrome and for Samsung's
own launcher alike. It is not a broken APK — check the unlock state before
believing that message.

## 2026-11-04 — "Bạn đang theo rất sát" trên một khung hình đen

Found while exercising "Tập cùng chuyên viên" on the Android emulator, which
has only a back camera: CameraX fails with *"No available camera can be
found. Cams:1 Id:10 Lens:1"* when the screen asks for the front one. The
screen then showed a black rectangle, `— điểm`, and the footer line **"Bạn
đang theo rất sát"**.

Two separate faults, both in `app/train/[dayId].tsx`, neither specific to the
emulator:

**The footer praised a measurement that was never taken.** The score itself
was careful — it prints `—` rather than `0` when `verdict === null`, with a
comment explaining why — but the sentence under it fell through to the last
branch of its chain, which is `trainOnTrack`. `verdict` is null for the first
frames of *every* session on *every* device, so the app congratulated the
customer each time before the camera had produced anything, and for the whole
of any session whose camera never opened. Now `verdict === null` says
`trainGetReady` ("Vào tư thế nhé").

**A camera that cannot open looked exactly like one that is slow.** The native
side does report it — `PoseCameraView.kt` emits `unavailable` when
`ProcessCameraProvider` or `bindToLifecycle` throws — but the overlay only
handled `denied`, so the status was received and dropped. Both states now draw
the overlay, with a new string `trainCameraUnavailable` in all three locales:
"Không mở được camera trên máy này. Bạn vẫn xem được bài mẫu ở khung trên."

Verified on a rebuilt release APK on the emulator: the overlay appears and the
footer reads "Vào tư thế nhé". 60/60 tests, typecheck and lint clean.

Worth noting what was checked and was NOT wrong: all three locales carry the
same 821 keys. An earlier count in this session said `en` was missing four —
that was a regex that only matched single-quoted values, and `trainOnTrack` in
`en` is `"You're following closely"`.

**MediaPipe on Android: proven to run, 2026-11-04.** Never exercised on
Android before (the AVD had no camera, see the memory note). With
`hw.camera.front=emulated` the emulator feeds real frames to
`PoseCameraView`, MediaPipe loads and infers, finds no person and the footer
says so: *"Chưa thấy bạn trong khung hình — lùi ra xa một chút"*. That also
exercises all three footer states the fix above introduced — no frames yet,
frames but nobody in them, camera dead.

Detecting an actual person is still unproven on Android. Pointing the AVD at
the Mac's webcam (`hw.camera.front=webcam0`) opens the camera — `dumpsys
media.camera` shows `Device 10 is open. Client package: ai.therahome` — but
no frames arrive, and macOS appears never to have granted the camera to the
emulator process: it is launched in the background, so the one-time
permission dialog has nobody to click it. Grant it under System Settings →
Privacy & Security → Camera, or use a real Android phone.

## 2026-11-04 — App Review 2.5.1: HealthKit chưa được nêu tên trong UI

Apple từ chối 1.0.3 (50) theo Guideline 2.5.1 (Submission ID
`6fecb666-7296-49a0-a4a8-4f4b13464ce6`): binary liên kết HealthKit nhưng
reviewer không tìm thấy chỗ nào trong UI nói rõ chức năng HealthKit.

**Vì sao reviewer không thấy gì.** Máy duyệt là **iPad Air 11-inch (M3)**.
`app.json` đặt `supportsTablet: false`, nên app chạy ở chế độ tương thích
iPhone trên iPad — và iPadOS **không có** ứng dụng Sức khoẻ, nên
`isHealthDataAvailable()` trả về `false`, `useHealthActivity` trả `status =
'unsupported'`, và `GlassHealthCard` `return null` (đúng theo quy tắc 10 của
`home-ui-rules.md`: cái gì không có nội dung thì không vẽ gì). Trên iPad,
toàn bộ dấu vết HealthKit trong app là… không có gì. Đó chính là lỗi.

Thêm một điểm nữa: ngay cả trên iPhone, chữ "Apple Health" chỉ xuất hiện ở
đúng một trạng thái — nút "Kết nối Apple Health" khi chưa cấp quyền. Sau khi
đã kết nối, thẻ chỉ còn tiêu đề "Vận động" và các con số, không còn nói số
liệu đến từ đâu.

**Hai chỗ sửa.**

1. `GlassHealthCard` — tiêu đề giờ có dòng thứ hai, hiện ở **mọi** trạng
   thái: trái tim nhỏ + "Đọc từ Apple Health" (`healthSource`). Header đổi
   sang `alignItems: 'flex-start'` để chữ "Hôm nay" vẫn ngang hàng với dòng
   tiêu đề thứ nhất.

2. `app/profile/apple-health.tsx` (mới) + một dòng mới trong `MENU` của
   `app/profile/index.tsx`, **chỉ iOS nhưng cố tình KHÔNG kiểm tra
   `isHealthDataAvailable()`**. Một màn hình tự ẩn đi trên đúng cái máy App
   Review dùng chính là toàn bộ vấn đề. Màn hình nêu tên Apple Health, liệt
   kê đúng bốn loại dữ liệu được đọc (bước chân, quãng đường, số tầng, vòng
   vận động), nói rõ app **chỉ đọc, không ghi gì**, nói dữ liệu ở lại trên
   máy, và chỉ chỗ xem trong app. Trên iPad nó hiện tình trạng "Máy này không
   có ứng dụng Sức khoẻ" kèm câu giải thích Apple Health chỉ có trên iPhone —
   nghĩa là reviewer vẫn **thấy** HealthKit được nêu tên ở nơi họ sẽ tìm.

23 khoá i18n mới cho cả ba ngôn ngữ. `buildNumber` 50 → 51 (app.json +
`CURRENT_PROJECT_VERSION` ở hai nơi trong pbxproj). Typecheck và lint sạch.

**Lưu ý khi trả lời Apple.** Thư của họ cho hai đường: (a) trả lời rằng bản
này là bug fix và xin được duyệt ngay, rồi sửa ở bản sau; hoặc (b) nộp lại
bản đã sửa. Nếu nộp lại, nhớ dán đường dẫn đến màn hình (Hồ sơ → Apple
Health) vào App Review Information → Notes, và kèm screen recording **trên
máy thật** như họ yêu cầu — iPad không quay được thẻ "Vận động" vì trên iPad
nó không tồn tại.

**Android 16 three-button nav: measured, the app is fine.** Created AVD
`therahome_a16` (API 36, google_apis arm64, 1080×2400 @420) and switched it
with `cmd overlay enable com.android.internal.systemui.navbar.threebutton`:

| | bar drawn | inset reported to apps |
|---|---|---|
| AVD Android 14 | 126px (48dp) | **63px (24dp)** |
| AVD Android 16, three buttons | 126px, `frame=[0,2274][1080,2400]` | **126px**, `mInsetsHint bottom=126` |
| SM-A125F, Android 11, three buttons | 90px (48dp) | 90px |

Android 16 — where edge-to-edge is enforced for targetSdk 35+ — reports what
it draws. Only the Android 14 AVD halves it. `navBottomOffset` stays as it
is. The release APK installs and runs on API 36 with no crash, and content
ends above the buttons.

## 2026-11-05 — Android QA: nút mua bị thanh nav ăn mất, và lời tổng kết đổ lỗi

Một lượt QA toàn app trên emulator `therahome_a16` (Android 16, API 36,
1080×2400 @420, ba nút điều hướng), APK release 1.0.3 (28), tài khoản
`uitester@thera.local`. Hai lỗi, cả hai đều không phải của riêng Android nhưng
chỉ Android mới thấy.

**Nút "Mua ngay" nằm dưới thanh nav 6dp.** Màn Cửa hàng chừa chỗ cho thanh
bằng `TAB_BAR_BODY_HEIGHT - 10`, mà hằng số đó thuộc thanh tab của khu nhân
viên (`src/hooks/useTabBarInset.ts`): 64 trên Android, 84 trên iOS. Thanh nổi
của Home v3 cao 60 (50pt hàng tab + 5pt đệm mỗi bên). Thành ra iOS thừa 14pt,
còn Android thiếu đúng 6pt — và 6pt đó là phần đáy nút bị nuốt, trên **mọi**
máy Android, vì sai số này không phụ thuộc inset.

`HomeGlassNav` giờ xuất `NAV_BODY_HEIGHT = 60` kèm lời giải thích vì sao nó
không phải `TAB_BAR_BODY_HEIGHT`; Cửa hàng dùng
`navBottomOffset(inset) + NAV_BODY_HEIGHT + 14`, giữ nguyên khoảng hở 14pt mà
iOS vẫn có nên iOS không đổi một pixel nào. Home, Lộ trình và Cộng đồng vốn
viết thẳng số 60 — nay đọc hằng số, đúng tinh thần quy tắc 30 trong
`docs/home-ui-rules.md`.

**"Đúng động tác 0% thời gian" nói với người mà máy chưa từng nhìn thấy.**
`summary.frames` chỉ đếm những khung hình thực sự đo được một cơ thể, nên
`frames === 0` nghĩa là camera chưa thấy ai: camera hỏng, điện thoại quay lên
trần, hoặc người đứng ngoài khung suốt buổi. Màn hình vẫn kết luận 0% — đúng
cái lỗi hôm qua vừa sửa (khen ngợi trên một khung hình đen), chỉ là lật
ngược. Giờ `frames === 0` cho ra `trainSummaryNone` ("Chưa ghi nhận được động
tác nào"), và dòng "chỗ nên chú ý" cũng im luôn vì không có gì để chú ý.

**Và chỗ chừa thêm 20dp làm lộ một lỗi thứ ba.** Ô chữ trong panel Cửa hàng
(`copyScroll`) chỉ cuộn khi chữ dài hơn chỗ trống; chừa thêm chỗ cho nút là
đủ để nó cuộn được — và nó mở ra ở vị trí đã cuộn sẵn, cắt mất nửa trên dòng
tên sản phẩm. Kéo xuống thì tên hiện đủ, tức bố cục không sai, chỉ cái
offset. Ô chữ giờ có `ref` và được đưa về đầu mỗi khi vào tab hoặc đổi sản
phẩm. Lỗi này vốn đã nằm sẵn ở đó cho bất kỳ sản phẩm nào có tên hai dòng,
trên cả iOS.

Kiểm lại trên APK release dựng lại: tên sản phẩm hiện đủ, nút "Mua ngay" nằm
trên thanh nav, vuốt sang sản phẩm thứ hai vẫn đúng, và một buổi tập mà
camera không thấy ai kết thúc bằng "Chưa ghi nhận được động tác nào".

**Những thứ đã kiểm và không sai**, cũng trên bản release đó:

- Đăng nhập xong **không** còn hỏi quyền gọi điện: `CALL_PHONE` và
  `READ_PHONE_STATE` vẫn `granted=false`, chỉ `POST_NOTIFICATIONS` được hỏi
  (bản sửa 2026-11-04).
- Hồ sơ trên Android **không** có dòng "Apple Health" — cổng `Platform.OS`
  chạy đúng.
- Camera, MediaPipe và ba trạng thái chân trang: emulator cấp camera, màn
  "Tập cùng chuyên viên" chạy và nói "Chưa thấy bạn trong khung hình".
- Home, Lộ trình, Cộng đồng, Hồ sơ, chọn người trò chuyện và rào AI đều dựng
  đúng ở chế độ tối, thanh nav không đè lên ba nút hệ thống.
- Bàn phím Telex của emulator (khi đặt `persist.sys.locale=vi-VN`) biến
  "thera" thành "thẻa" lúc gõ bằng `adb shell input text`. Tắt IME
  (`adb shell ime disable …LatinIME`) thì chữ vào thẳng ô nhập.

**Chấm động tác trên người thật: xong, 05/11/2026.** Đây là thứ từ tháng 10
tới giờ chưa chứng minh được trên Android.

Mấu chốt là **ai mở emulator**. Mở từ shell của agent (`nohup … -camera-front
webcam0`) thì macOS chặn camera không một lời nào và máy ảo treo luôn:
`dumpsys` không trả lời, `screencap` ra tệp 0 byte — đúng hiện tượng của lần
thử trước. Mở đúng câu lệnh đó từ **terminal của chủ máy** thì khung hình
webcam vào thẳng `PoseCameraView`:

```
~/Library/Android/sdk/emulator/emulator -avd therahome_a16 -camera-front webcam0 -no-snapshot-save
```

(`emulator -webcam-list` liệt kê `webcam0` = FaceTime HD, `webcam1` =
Continuity Camera của iPhone.)

Chạy ngày 14 với người thật ngồi trước máy, lần lượt thấy đủ bốn trạng thái:

| thấy gì trong khung | màn hình nói |
|---|---|
| chỉ khuôn mặt | `— điểm`, "Chưa thấy bạn trong khung hình" — đúng: không có vai lẫn hông thì `push()` trả `LOST` ngay dòng đầu |
| đầu + vai + tay | **79 điểm**, xương vẽ trên người, cạnh đo được tô xanh |
| tay sai hẳn so với bài mẫu | **0 điểm**, cánh tay trái tô **đỏ**, các cạnh không đo được để xám |
| suốt buổi chỉ thấy nửa người | "Chưa thấy hết người — lùi ra để lọt cả vai và chân" |
| kết thúc | **"Đúng động tác 18% thời gian · Chỗ nên chú ý lần sau: tay phải"** |

Tức là toàn bộ chuỗi — MediaPipe → `poseCompare` → điểm, màu khớp, câu nhắc,
bảng tổng kết — chạy đúng trên Android với người thật, không chỉ trên hình
test màu xanh của emulator. Emulator đã tắt sau khi xong.

## 2026-11-05 (lượt 2) — QA sâu Android: hai chỗ tiếng Việt lọt sang tiếng Anh

Lượt QA thứ hai đi vào các luồng lượt đầu chưa đụng tới, vẫn trên
`therahome_a16` với APK release. **Không đặt đơn, không đăng bài** — đây là
dữ liệu thật, nên chỉ mở tới bước cuối rồi thoát.

**Nhãn thứ trong lịch Lộ trình là tiếng Việt ở cả ba ngôn ngữ.** Một máy chạy
tiếng Anh đọc `T2 T3 T4 T5 T6 T7 CN` trên đầu lịch —
`RoadmapCalendar.tsx` có một hằng số `WEEKDAY_KEYS` viết thẳng. Giờ là bảy
khoá i18n (`weekdayMon`…`weekdaySun`): vi giữ T2…CN, en Mon…Sun, ms
Isn…Ahd, vẫn bắt đầu từ thứ Hai.

**Vòng "Luyện tập" ở Home đọc "30p" trong mọi ngôn ngữ**, mà "p" là *phút*.
Con số 30 là cố định có chủ ý (chủ máy chốt 2026-10-23, không có gì ghi lại
thời lượng buổi tập), nhưng cái đuôi thì phải dịch: thêm `minuteShort`
(vi `p`, en/ms `m`). Tiếng Anh giờ đọc "30m".

Kiểm lại trên APK dựng lại: lịch tiếng Anh hiện Mon…Sun, vòng hiện 30m; đổi
về tiếng Việt thì T2…CN và 30p trở lại.

**Đi qua và không thấy lỗi:** form đặt hàng (mở từ "Mua ngay", tự điền tên từ
hồ sơ, bàn phím số đẩy ô nhập lên, bỏ trống thì báo "Vui lòng điền đủ họ
tên, số điện thoại và địa chỉ nhận hàng" và **không** tạo đơn); soạn bài
Cộng đồng (nút Chia sẻ mờ khi trống, đếm 14/3000, hỏi "Bỏ bài viết đang
soạn?" khi thoát); hộp thư thông báo (nhóm Mới/Trước đó, nút xoá từng cái);
màn Thông báo trong Hồ sơ với bộ chọn giờ **tối màu tự vẽ**, không phải hộp
thoại hệ thống; Cài đặt tài khoản; chạm vòng Nước trên Home ghi thêm một cốc
(0/8 → 1/8).

**Một chỗ chưa đẹp, chưa sửa:** hộp thoại xác nhận bỏ bài viết là
`Alert` của Android nên hiện **nền trắng** giữa một app nền tối. Muốn tối
phải đụng tới theme Android của app, ảnh hưởng cả splash và các hộp thoại
khác — để chủ máy quyết.

## 2026-11-05 (lượt 3) — Luồng người dùng mới trên Android, và hai lời báo sai

Đi nốt mảng chưa ai chạm tới: đăng xuất, form tạo tài khoản, đăng nhập bằng
tài khoản `tester` (hành xử y hệt khách thật), kích hoạt thiết bị, khoá ngày.

**Trước hết, hai lỗi về cách app nói với người dùng.** Cả hai cùng một họ:
tài khoản không còn dùng được thì bị báo như gõ sai mật khẩu.

1. **Tài khoản bị ban đọc ra "Email hoặc mật khẩu không chính xác."**
   `supabase/functions/auth-sign-in/index.ts:83` gộp mọi lỗi không phải
   `email_not_confirmed` thành `invalid_credentials`, nên mã `user_banned`
   của Supabase biến mất trước khi tới app. Khách sẽ đi đổi mật khẩu, đổi
   xong vẫn không vào được, rồi đổi tiếp.
2. **Tài khoản đã xoá thì không nhận được gì cả.** Đăng nhập chạy đúng tới
   cùng (`auth.users.last_sign_in_at` nhảy lên thật), app tải profile, thấy
   `deleted_at` và tự đăng xuất ngay (`app/_layout.tsx:357`) — form tự
   trắng, không một dòng chữ. Đúng về bảo mật, câm về giao tiếp.

   Cả hai đều chưa sửa: sửa (1) phải deploy lại edge function.

**Tài khoản QA `qatester@thera.local` hoá ra đã bị xoá từ 13/09** — ai đó
dùng chính nó để thử luồng "Xoá tài khoản" (ban lúc 07:40, `deleted_at` lúc
07:49, không đăng nhập lại lần nào). Chủ máy cho phép hồi sinh: bỏ
`banned_until`, xoá `deleted_at`. Không đụng gì khác.

**Rồi luồng chạy trơn, đúng như khách thật:**

| bước | kết quả |
|---|---|
| Đăng xuất | về thẳng màn đăng nhập |
| Form tạo tài khoản | hai mật khẩu khác nhau → "Mật khẩu nhập lại chưa khớp", nút Đăng ký mờ, không gọi server |
| Đăng nhập `tester` | vào Home ở trạng thái **chưa kích hoạt**: "Mở khoá lộ trình của bạn", Mức đau và Giai đoạn đều là `—` |
| Ô nhập kích hoạt | tự chuyển từ chế độ điện thoại (+84) sang email khi thấy ký tự `@` |
| Kích hoạt bằng `qatester@thera.local` | **mở khoá thật**: Ngày 1/14, Giai đoạn 1, một thông báo mới |
| Lộ trình | hôm nay là Ngày 1 "Giảm khó chịu & làm quen", 0/14, các ngày 6–18/11 chấm xám "Sắp tới" |
| Bấm vào một ngày tương lai | **không có phản hồi nào** — `roadmap.tsx:476` `if (dayBlocked(d)) return;`. Đúng thiết kế, nhưng người dùng chạm vào mà màn hình im thì không biết vì sao |
| Bắt đầu buổi chăm sóc | hiện đúng cổng "Ngày 1 · Mức độ khó chịu hôm nay" trước khi mở ngày |
| Sau khi chấm điểm | mở Ngày 1 với đúng video "Ngày 1: Làm quen & Bắt đầu" |

**Mẹo cho lần sau, đã mất gần một tiếng vì nó:** bàn phím Telex của emulator
biến `thera` thành `thẻa` mỗi lần gõ bằng `adb shell input text`, và
`ime disable` không trụ được qua một lần mở lại app. Cách ăn chắc: đặt
`persist.sys.locale=en-US` rồi `stop; start` — bàn phím thành tiếng Anh,
trong khi app vẫn tiếng Việt vì nó có cài đặt ngôn ngữ riêng. Ngoài ra ô
kích hoạt đổi chế độ giữa chừng nên gõ cả email một phát sẽ rụng vài ký tự;
gõ tách `qatester@` rồi nghỉ 3 giây rồi gõ phần còn lại.

## 2026-11-05 (lượt 4) — Nói đúng chuyện khi tài khoản không còn dùng được

Sửa hai lỗi tìm ra ở lượt 3. Cả hai cùng một gốc: tài khoản hỏng theo kiểu
nào cũng bị báo như gõ sai mật khẩu, nên người ta đi đổi mật khẩu — thứ
không hề sai — rồi đổi mãi.

**Bị khoá (banned).** `supabase/functions/auth-sign-in/index.ts` cho mã
`user_banned` của Supabase đi xuyên qua, thay vì gộp vào
`invalid_credentials`. Phía app có thêm mã lỗi `account_banned`
(`src/lib/authAccount.ts`: kiểu, `classify()`, nhánh đọc payload, và
`authErrorKey`) và câu `errAccountBanned` ở cả ba ngôn ngữ.

**Đã xoá.** `app/_layout.tsx` vẫn đăng xuất như cũ, nhưng đặt
`blockedReason = 'deleted'` trước, nên màn hình chặn sẵn có (vốn chỉ biết
`locked` và `expired`) hiện câu `accountDeleted` thay vì để người dùng rơi
về form trắng không một lời nào.

**Chưa kiểm được trên máy, và lý do:**

- Bản sửa *banned* cần **deploy lại edge function** — bộ phân loại an toàn
  chặn lệnh deploy lên production. Cho tới khi deploy, app vẫn nhận
  `invalid_credentials` nên vẫn hiện câu cũ. Code hai phía đã khớp sẵn.
- Bản sửa *deleted* cần đánh dấu tạm một tài khoản là đã xoá để xem màn
  hình — thao tác ghi vào production cũng bị chặn, và đó là chặn đúng.

Đã kiểm: typecheck, lint, 68/68 test, và APK release dựng lại vẫn đăng nhập
bình thường (đường đi thành công không bị ảnh hưởng bởi nhánh lỗi mới).

**Cập nhật cùng ngày: edge function đã deploy** (`auth-sign-in` version 18,
chủ máy mở quyền). Gọi thẳng endpoint để chắc không hỏng gì:

| gọi với | trả về |
|---|---|
| sai mật khẩu | `401 invalid_credentials` |
| email không tồn tại | `401 invalid_credentials` (giống hệt — vẫn không lộ ai có tài khoản) |
| đúng mật khẩu | `200` kèm session |

Riêng đường `user_banned` vẫn chưa nhìn thấy tận mắt: muốn thấy thì phải ban
tạm một tài khoản, mà ghi vào `auth.users` vẫn bị bộ phân loại chặn. Chủ máy
ban một tài khoản QA trên dashboard (Authentication → Users → Ban user) là
kiểm được trong vài giây.

## 2026-11-06 — Nhắc tại chỗ trên Android: đo tận nơi, và một cái bấm đi lạc

Câu hỏi của chủ máy: Android có nhắc tập hằng ngày như iOS không. Code thì
chung một đường (`src/lib/pushNotifications.ts`, không có nhánh `Platform`
nào trong phần hẹn giờ), nhưng chưa ai ngồi xem nó nổ thật. Lần này chạy
trên AVD `therahome_a16` (Android 16), bản APK release đang có, không dựng
lại gì.

**Nổ thật, đúng kênh.** Hẹn 21:00, nổ **21:00:36**, trên kênh `default-v2`
với chuông `ting`, rung `[0,250,180,250]`, importance 5 — tức là *không*
rơi vào kênh "Khác" như con bug 2026-09-06. Bấm vào mở đúng Lộ trình.

**Nhắc uống nước cũng chạy.** Bật công tắc trên thẻ nước ở Trang chủ (không
phải màn hình cài đặt thông báo) hẹn đủ 5 mốc 09:00, 11:00, 14:00, 16:30,
20:00. Đẩy đồng hồ máy tới 08:59:40, thông báo nổ lúc 09:03:39.

**Khởi động lại máy: đạt.** `adb reboot`, không mở app — sau **10 giây** cả
hai báo thức đã quay lại đúng giờ, logcat ghi `TaskService: Handling intent
'android.intent.action.BOOT_COMPLETED'`. `RECEIVE_BOOT_COMPLETED` làm đúng
việc của nó.

**Bị bắt buộc dừng: mất, và không sửa được từ app.** Sau `am force-stop`
app có 0 báo thức và chỉ hẹn lại khi có người mở app (`app/_layout.tsx:296`
gọi `scheduleDailyReminder` khi profile về). Android không gửi tín hiệu nào
sau force-stop. Đây mới là thứ giết thông báo trên máy Xiaomi/Oppo/Vivo,
không phải Doze.

**Doze sâu giữ thông báo lại hẳn.** App không khai `SCHEDULE_EXACT_ALARM`
nên mọi báo thức là `RTC_WAKEUP` **inexact, `window=+1h`**. Tắt màn hình,
rút sạc, ép Doze sâu: tới giờ **không nổ**; 10 phút sau `dumpsys alarm` vẫn
thấy nó quá hạn mà treo; mở cửa sổ bảo trì thì **cả hai nổ cùng lúc**, trễ
11 phút. Trên máy thật để qua đêm, con số này là vài chục phút hoặc tới lúc
chủ máy cầm điện thoại lên. Đừng hứa nhắc đúng phút.

**Lỗi tìm ra và đã sửa — bấm nhắc uống nước mở sai tab.** Chuỗi `if/else`
xử lý tap trong `app/(tabs)/_layout.tsx` không có nhánh nào cho
`type: 'water'` (lẫn `type: 'schedule'`), nên cả hai rơi xuống `else` cuối
→ `/roadmap`. Nhắc tập đi Lộ trình nên *trông* như đúng; nhắc uống nước ghi
sẵn `destination: 'home'` mà không ai đọc, nên cốc nước ở Trang chủ lại mở
ra Lộ trình.

Sửa: tách bản đồ `destination → tab` thành `tabFor(destination, fallback)`
ở đầu file — trước đó nó được viết thẳng trong nhánh `type: 'ad'` và chỉ
nhánh đó dùng — rồi cho `'schedule' | 'water'` dùng chung, fallback
`/roadmap`; nhánh `'ad'` giữ fallback `/store` như cũ.

Đã kiểm: typecheck, lint, 68/68 test sạch, **và đã nhìn thấy bản sửa chạy**
— dựng lại APK release, cài lên AVD `therahome_a16`, để app ở tab Lộ trình
rồi cho nhắc nước nổ: bấm vào thì app nhảy sang Trang chủ. Nhắc tập vẫn về
Lộ trình như cũ.

Một điều học được khi kiểm: khi cả hai nhắc cùng nằm trong **cụm gộp** của
Android, bấm vào dòng nào cũng mở ý định của một cái trong cụm, không phải
đúng dòng mình chạm — lần thử đầu em tưởng bản sửa hỏng chỉ vì thế. Muốn
kiểm đúng một loại thì chọn mốc giờ chỉ có loại đó (16:30 chỉ có nhắc
nước), hoặc xoá sạch bóng thông báo trước.

Ảnh chụp: `previews/android-daily-reminder-2026-11-05.png`,
`android-water-reminder-2026-11-05.png`,
`android-doze-delay-2026-11-05.png`,
`android-water-reminder-opens-home-2026-11-06.png`.

## 2026-11-06 (lượt 2) — Năm chỗ lệch tìm được khi soi giao diện Android

Soi bố cục trên AVD `therahome_a16` theo yêu cầu của chủ máy. **Thanh điều
khiển của app không sai chỗ nào**: ở chế độ ba nút máy chừa 126px và mép
dưới thanh app dừng ở 2270; ở chế độ cử chỉ máy chừa 63px và thanh dừng ở
2332 — tôn đúng inset trong cả hai. (Con số 63px sai của AVD Android 14 là
lỗi của riêng máy ảo đó, xem mục 2026-11-04.) Năm chỗ lệch dưới đây là thứ
tìm được khi đi tiếp vào các màn trong.

**1. Ô số điện thoại mở bàn phím chữ.** `FieldRow` trong
`app/profile/edit.tsx` dùng chung cho cả tên lẫn số điện thoại và không
nhận `keyboardType`, nên gõ số phải đi qua nút "?123". Giờ nó nhận
`keyboardType`, `autoCapitalize`, `autoComplete`; tên dùng `words`/`name`,
số điện thoại dùng `phone-pad`/`tel` — cả hai giá trị đều nằm trong danh
sách dùng chung của RN, iOS ánh xạ sang `textContentType`.

Kèm theo, vì `phone-pad` **trên iOS không có phím return**, `ScrollView`
của màn này nhận thêm `keyboardDismissMode="on-drag"` (kéo là đóng bàn
phím) và `keyboardShouldPersistTaps="handled"` — mặc định "never" khiến cú
chạm đầu tiên vào "Lưu thay đổi" chỉ đóng bàn phím, phải chạm hai lần.

**2. "Nâng cấp gói" dẫn vào phòng trống — và KHÔNG được ẩn đi.** Dòng này
đứng đầu hồ sơ, bấm vào ra `app/subscription.tsx` chỉ nói "Chưa có gói
nào", vì WEB Admin đã tắt hết gói từ 10/2026. Bản sửa đầu tiên là ẩn dòng
đó đi; **đối chiếu iOS thì phải lùi lại**:

- `app/subscription.tsx` là nơi duy nhất có nút **"Khôi phục"**, và ghi chú
  ngay tại đó nói rõ Apple đòi đường khôi phục phải tồn tại — người cài lại
  app trên máy mới cần nó đúng lúc app tưởng họ không sở hữu gì.
- `UpgradeCard` trên Trang chủ **đã** tự ẩn khi danh sách gói rỗng. Ẩn nốt
  dòng trong hồ sơ là không còn lối nào tới màn đó nữa, trên cả hai nền.
- Đúng kiểu biến mất ấy từng làm **bản 45 bị Apple từ chối** vì in-app
  purchase "could not be found" (xem đầu `src/components/UpgradeCard.tsx`).

Bản sửa thứ hai là đổi nhãn thành "Gói & khôi phục giao dịch" khi không
còn gói nào bán. **Cũng đã lùi nốt** (chủ máy, 06/11): bản iOS đang public
hiển thị đúng chữ "Nâng cấp gói" ở dòng này, và bản public ấy là mốc để
Android bám theo — một cái nhãn do mình tự nghĩ ra làm hai nền đọc khác
nhau mà chẳng sửa được lỗi nào. Dòng giữ nguyên như đã phát hành; chỗ duy
nhất thay đổi là một ghi chú ngay trên `MENU` dặn đừng ẩn nó đi.

Bài học ghi lại cho rõ: **IAP đã tắt hẳn từ 10/2026**, nên bề mặt này không
phải chỗ để đi dọn dẹp; và khi phân vân Android nên trông thế nào, câu trả
lời nằm ở bản iOS đang chạy ngoài App Store chứ không ở suy luận.

**3. Hai màn cùng tên "Thông báo".** Hộp thư (chuông) và màn cài đặt nhắc
mang y hệt một tiêu đề. Màn cài đặt đổi thành **"Cài đặt thông báo"** (khoá
mới `notificationSettingsTitle`, đủ ba ngôn ngữ).

**4. Nhắc uống nước không có trong màn cài đặt thông báo.** Nó chỉ sống ở
thẻ nước trên Trang chủ, nên ai đi tìm trong màn cài đặt sẽ kết luận app
không có. Nay có thêm một hàng trong nhóm THÔNG BÁO, cùng công tắc ấy, phụ
đề đọc thẳng từ `WATER_TIMES` (nay `export`) nên giờ giấc không thể lệch
khỏi lịch thật. Cờ này nằm ở zustand đã persist chứ không ở server, nên
hàng này không gọi `updateProfile`; bật ở đâu thì chỗ kia cũng đổi theo.

**5. Nút quay lại ở hai màn chat là mũi tên trơn.** Mọi màn khác dùng
`BackBar` với đĩa 42pt có trạng thái nhấn — thứ chủ máy chỉnh tay
26/10/2026 vì "bấm mà không thấy gì đáp lại". Hai header chat tự vẽ (có
avatar + hai dòng chữ) nên không thể thay bằng `BackBar`, giờ dùng lại
đúng đĩa 42pt ấy.

**Ngoài ra, sửa một chỗ CLAUDE.md viết sai**: nó nói badge "Đang hoạt động"
của đội hỗ trợ phản ánh presence thật và đang đúng là offline. Thực tế
`useSpecialistPresence()` trả thẳng `true` theo quyết định sản phẩm. Đã ghi
rõ kèm lời dặn đừng "sửa" nó về presence thật.

**Đối chiếu iOS cho bốn chỗ còn lại:** không chỗ nào thêm nhánh
`Platform.OS`, tất cả nằm trong mã dùng chung nên iOS được sửa y hệt —
hàng nhắc nước (cùng cờ zustand đã persist, cùng `scheduleWaterReminders`),
tiêu đề màn cài đặt, đĩa 42pt ở header chat (cao hơn header cũ đúng 4pt vì
avatar đã 38pt), và nhánh `tabFor` cho thông báo. Chưa dựng bản iOS để
nhìn tận mắt.

Đã kiểm trên máy sau khi dựng lại APK release: hồ sơ giữ nguyên dòng "Nâng
cấp gói" đúng như bản iOS đang public; ô số điện thoại ra bàn phím số; chạm một lần vào chip trong lúc
bàn phím đang bật là chip ăn ngay (`keyboardShouldPersistTaps`); màn cài đặt mang tên mới và có
hàng nhắc nước liệt kê 09:00 · 11:00 · 14:00 · 16:30 · 20:00; bật nó lên
thì `dumpsys alarm` đếm đủ 7 báo thức (5 nước + 2 tập) và công tắc trên
Trang chủ cũng bật theo; tắt lại còn 2. Nút quay lại ở Trợ lý AI đã thành
đĩa tròn. Typecheck, lint, 68/68 test sạch.

Ảnh: `previews/android-phone-keypad-2026-11-06.png`,
`android-notif-settings-water-2026-11-06.png`.

## 2026-11-06 (lượt 3) — Nút Back của Android làm người dùng văng khỏi onboarding

Soi màn onboarding trên emulator Android 16, cả hai chế độ điều hướng. Phần
nhìn thì sạch: nút "Tiếp tục" hở 36px trên thanh ba nút (thanh bắt đầu ở
y=2274, nút kết thúc ở ~2238) và hở 35px trên vạch vuốt (vạch ở y=2337, nút
kết thúc ~2302). Thẻ chọn một và chọn nhiều đều ăn tay, nút Tiếp tục mờ cho
tới khi có lựa chọn, thanh tiến trình chạy đúng 1/8 → 8/8.

Lỗi nằm ở chỗ không nhìn thấy: **nút Back của máy (cả phím lẫn vuốt mép
trái) thoát thẳng ra khỏi app** thay vì lùi một câu. Tám câu hỏi là tám
bước state bên trong MỘT route, không phải tám trang trong stack, nên hệ
thống không có gì để pop và rơi xuống hành vi mặc định. App chỉ bị đưa
xuống nền chứ không chết — mở lại vẫn đúng câu đang dở — nhưng với người
dùng Android thì nó giống như app biến mất. iOS không có nút này nên bên đó
không bao giờ lộ.

Sửa trong `app/(onboarding)/questions.tsx`: bắt `hardwareBackPress` bằng
`BackHandler` trong `useFocusEffect` và gọi đúng hàm `onBack` mà nút tròn
trên màn hình đang dùng, luôn trả về `true`. Nhờ đi chung một đường nên câu
1 vẫn hỏi "Thoát thiết lập?" trước khi đăng xuất, và `isTransitioning` vẫn
chặn bấm kép giữa animation. Dùng ref giữ `onBack` thay vì để nó trong
dependency list, vì hàm này được tạo lại mỗi lần render.

`app/(onboarding)/consent.tsx` không cần sửa: nó là một route đẩy vào stack
thật, `handleBackToQuestions` cũng chỉ gọi `router.back()`, nên Back của hệ
thống đã làm đúng việc.

Đã kiểm sau khi dựng lại APK: Back lùi 8/8 → 7/8 → ... → 1/8 mà không rời
app, tới câu 1 thì hiện hộp thoại "Thoát thiết lập?" y như nút tròn; vuốt
mép trái ở chế độ vuốt cho kết quả giống hệt. Logcat sạch. Tài khoản QA
(`qatester@thera.local`) được bật lại cờ `onboarding_completed` để vào màn
này và app tự đặt về `true` khi làm xong — đã đối chiếu lại trong CSDL.

Một điểm đã xem và KHÔNG phải lỗi: ở màn kết quả, đoạn miễn trừ y khoa nằm
dưới tầm nhìn đầu tiên và dòng cuối bị cắt ở mép vùng cuộn. Nút "Lấy lộ
trình của tôi" là anh em nằm DƯỚI `ScrollView` chứ không đè lên, cuộn nhẹ
là đọc hết.

## 2026-11-07 — Mỗi lần mở lại app, mọi query realtime bị gọi hai lần

Chủ app hỏi ba mục tối ưu egress: (1) hỏi theo con trỏ `updated_at` thay vì
lấy cả danh sách khi rejoin, (2) gộp bốn hook cùng rejoin khi vào lại
foreground, (3) `refetch-on-join` trong `useRealtimeSync`. Chỉ mục 3 được
làm, và chỉ phần an toàn của nó.

**Mục 1 không làm được như mô tả, và có bẫy.** Không bảng nào trong bốn bảng
đi qua hook này (`notifications`, `chat_messages`, `form_reviews`, `calls`)
có cột `updated_at`; thêm cột + trigger là một migration vào production, mà
mình không có staging. Nặng hơn: con trỏ chỉ trả dòng mới và dòng sửa, không
bao giờ báo dòng nào đã XOÁ. `notifications` có xoá thật
(`useDeleteNotification`) và có cả bộ lọc hết hạn `gte(created_at, cutoff)`,
nên một thông báo vừa xoá hoặc vừa quá hạn sẽ nằm lại trên màn hình tới khi
tắt app. `chat_messages` thì là `useInfiniteQuery` nhiều trang — nhét delta
vào cache phân trang là nơi đẻ ra lỗi thứ tự và tin trùng.

**Mục 2 không tiết kiệm gì.** Bốn hook đó hỏi bốn bảng khác nhau, bốn query
key khác nhau, nên TanStack không gộp được; muốn một request thì phải viết
RPC tổng hợp mới (thêm bề mặt server + RLS). Còn giãn chúng ra cho khỏi bắn
cùng lúc thì **số lượng** request không đổi, mà egress tính theo số request.

**Mục 3 — cái đã sửa.** `app/_layout.tsx:660` đã nối `focusManager` của
TanStack với `AppState` từ 2026-09-05. Nghĩa là mỗi lần app trở lại
foreground, TanStack đã refetch toàn bộ query đang hiển thị. Ngay sau đó
`useRealtimeSync` rejoin và gọi `onSync` → invalidate → **fetch lần thứ hai
y hệt**. Một máy CSKH có bốn channel đang mở thì mỗi lần chuyển app là bốn
request thừa.

Sửa: đánh dấu `foregroundRejoin` trong listener `AppState` và bỏ `onSync`
cho đúng lần join đó. Ba điều kiện khiến nó an toàn, và cả ba đều phải giữ:

1. **Mọi query đi qua hook này đang để `staleTime` mặc định là 0** — đã
   kiểm từng cái: `useChatMessages`, `useAdminChatThreads`,
   `useMyFormReviews`, `usePendingFormReviews`, `useNotifications`,
   `useCall`, `useIncomingCall`. Đó là thứ khiến focus refetch chạy vô điều
   kiện. Ai nối một query có `staleTime` vào hook này là phá nó: focus sẽ bỏ
   qua query còn tươi, mà chỗ này cũng bỏ qua, thế là khe realtime hở.
2. **Cờ bị xoá ngay khi một lần thử join thất bại.** Focus refetch chỉ phủ
   tới đúng thời điểm nó chạy; một lần join thành công sau vài nhịp backoff
   là khe hở hàng chục giây chứ không phải vài trăm mili-giây, nên lần đó
   phải sync như mọi rejoin khác.
3. **Cờ được đặt kể cả khi đã có một `connect()` đang dở** (một retry timer
   rã đông cùng lúc với app). Lần nào chạm `SUBSCRIBED` cũng là lần mà
   foreground này đã phủ.

Không đụng tới nhánh socket còn sống: nếu channel vẫn `joined` thì vốn đã
không rejoin, không sync, chỉ có đúng một focus refetch.

**Chưa đo trên máy thật.** Đã typecheck + eslint sạch; không có OTA nên muốn
thấy tác dụng phải dựng bản mới. Cách chứng minh sau khi có bản: mở app,
chuyển ra ngoài rồi vào lại vài lần, đếm `/rest/v1/notifications` trong
`edge_logs` theo `user_agent` của bản đó.

**Và đây không phải chỗ tốn nhất.** Đo log 24h ngày 2026-11-07: một chiếc
iPhone build 46 (bản TRƯỚC khi vá vòng lặp reconnect) một mình ăn ~4.950
request (`form_reviews` 2.303 + `calls` 1.484 + `notifications` 1.164),
trong khi tất cả máy build 51 cộng lại chỉ ~150. Cron
`dispatch-upsell-campaigns` chạy **mỗi phút** tiêu thêm 2.864 request/ngày
để hỏi một bảng gần như luôn rỗng — hạ xuống 5 phút là bớt ~2.300
request/ngày mà không ai thấy khác biệt. Hai thứ đó lớn hơn mục 3 nhiều lần.

## 2026-11-07 (lượt 2) — Cron Upsale chạy mỗi phút để hỏi một bảng rỗng

Chủ app duyệt hạ `dispatch-upsell-campaigns` từ `* * * * *` xuống
`*/5 * * * *`. Migration mới:
`supabase/migrations/202611071000_upsell_dispatch_every_5_minutes.sql`, đã áp
thẳng lên production (một project dùng chung, không có staging).

**Vì sao đáng làm.** Mỗi lần chạy, hàm này bắn hai request vô điều kiện vào
`upsell_campaigns` — một UPDATE gỡ các bản ghi kẹt ở `processing` quá 15
phút, rồi một SELECT lấy chiến dịch tới hạn — bất kể có việc hay không. Mỗi
phút một lần là ~2.880 request/ngày; đo 24h tới 2026-11-07 ra đúng **2.864**,
lớn thứ hai trong cả project, chỉ sau một chiếc iPhone chưa cập nhật.

**Và nó chẳng làm gì cả.** `upsell_campaigns` có đúng **hai dòng kể từ
2026-09-03**, cả hai đã `sent`. Job này đã hỏi một bảng rỗng khoảng **187.000
lần**.

**Năm phút vốn là thiết kế gốc** — header của chính hàm vẫn ghi "for example
every five minutes". Nhịp mỗi phút lọt vào ngày 2026-09-03 như tác dụng phụ
của việc đổi tên job trong lúc sửa lỗi 401 UNAUTHORIZED_NO_AUTH_HEADER (xem
`202609031600_schedule_upsell_dispatch.sql`); nhịp chạy không phải là mục
đích của thay đổi hôm đó.

**Cái đánh đổi, nói rõ:** một chiến dịch giờ đi ra chậm **tối đa 5 phút** sau
`scheduled_for` thay vì tối đa 1 phút. Đây là push marketing chọn tay trong
WEB Admin, không phải thứ cần đúng giờ. Nếu sau này có loại chiến dịch cần
đúng phút thì trả về `* * * * *`, đừng chế một giá trị ở giữa. Cơ chế gỡ kẹt
15 phút trong hàm không bị ảnh hưởng: nhịp 5 phút vẫn phát hiện một chiến
dịch mắc kẹt trong vòng 20 phút.

**Hai job mỗi phút còn lại — cố ý giữ nguyên, chưa ai duyệt đụng vào:**
`expire-stale-calls` (jobid 11, phải chạy dày vì nó là thứ tắt chuông cuộc
gọi quá hạn) và `crm-outbox-every-minute` (jobid 12, ~1.421 request/ngày qua
`rpc/claim_outbox`). Cái thứ hai là ứng viên tiếp theo nếu cần cắt thêm,
nhưng nó đồng bộ đơn hàng thật nên độ trễ có giá, khác hẳn Upsale.

**Cách kiểm cho đúng (bẫy đã cắn project này một lần).** `cron.job_run_details`
ghi `succeeded` khi pg_net **xếp hàng** được request HTTP, KHÔNG phải khi
request đó thành công — chính vì vậy mà hồi 2026-09-03 job báo chạy ngon
trong khi hàm trả 401 suốt. Muốn biết thật thì xem `function_edge_logs`. Đã
xác nhận ngày 2026-11-07: chạy mỗi phút tới 10:00:01 UTC, nghỉ, rồi chạy lại
lúc **10:05:01 UTC với HTTP 200** — đúng nhịp mới, và hàm thật sự chạy.

## 2026-11-07 (lượt 3) — Phần cuộc gọi: một đính chính và một cái lọc

Chủ app bảo "cái gì liên quan đến cuộc gọi thì bỏ đi", và chọn mức **chỉ tắt
phần tốn egress, giữ nguyên code**. Đào ra thì phần lớn thứ tưởng là tốn
lại không tốn.

**Đính chính: `expire-stale-calls` KHÔNG tốn egress.** Lượt trước ghi nó
chung danh sách với cron Upsale là sai. Lệnh của job là
`select public.expire_stale_calls()` — SQL thuần qua pg_cron, không có
`net.http_post`, nên nó không bao giờ đi qua cổng HTTP đếm request và không
xuất hiện một dòng nào trong `edge_logs`. Chạy mỗi phút cũng là 0 request.
Khác hẳn cron Upsale, cái đó gọi Edge Function qua pg_net.

Và cũng **không nên gỡ nó**: `start_call` đã gọi `expire_stale_calls()`
trước khi giành line (`202610122200_...sql:69`), nên dù có bỏ cron thì line
cũng không bao giờ kẹt — lần gọi kế tiếp tự quét. Cái cron bù vào đúng một
ca: người gọi bị kill giữa chừng nên không chạy được đồng hồ ring của chính
nó. Bỏ nó thì dòng "cuộc gọi nhỡ" trong thread chỉ bị ghi muộn, tới lần
`start_call` sau. Không đáng đổi lấy 0 đồng.

**Phần tốn thật là `/rest/v1/calls`: 3.924 request/ngày, nhiều nhất
project.** Nhưng chia theo `user_agent` thì ~2.750 trong số đó đến từ các
máy build 46 — bản TRƯỚC khi vá vòng lặp reconnect, riêng một chiếc iPhone
đã 1.484. Máy đang chạy code cũ; không sửa gì hôm nay với tới được chúng.

**Không tắt được cái listener mà vẫn giữ tính năng.** `useIncomingCall`
mount ở root layout cho mọi máy đăng nhập, và nó chính là đường foreground:
push (Expo cho Android, PushKit/CallKit cho iOS) chỉ lo máy đang khoá hoặc
chạy nền — xem comment ở `useStartCall`, "Realtime covers a foreground CSKH
app on its own; this is the other case". Tắt nó đi là mất chuông khi khách
đang mở app, tức là tắt tính năng (mức 2), không phải mức chủ app chọn.
Cũng không đặt `staleTime` cho query này được: mục 3 của `useRealtimeSync`
hôm nay dựa đúng vào việc mọi query qua hook đó để `staleTime` 0.

**Cái sửa được, và đã sửa:** channel `incoming_call_*` trước đây nghe
`{ event: '*', table: 'calls' }` **không lọc**, nên mỗi lần một cuộc gọi đổi
trạng thái là mọi máy đang đăng nhập đều bị đánh thức và refetch một dòng mà
chúng không bao giờ được xem — query bên dưới chỉ trả cuộc gọi gửi cho chính
người đó. Với 174 lượt cài thì đó là một trận giẫm đạp cho mỗi cuộc gọi.
Thêm `filter: callee_id=eq.<userId>` cho phía khách. Phía nhân viên giữ
nguyên không lọc: cuộc gọi tới line của họ có `callee_id is null`, thứ
postgres_changes không diễn đạt được, và số máy nhân viên chỉ đếm trên đầu
ngón tay.

Hôm nay gần như không tiết kiệm được gì vì **cuộc gọi cuối cùng là
2026-10-20** (tổng 130 cuộc, toàn bộ trong đợt thử 15–20/10, 18 ngày nay
không có cuộc nào). Nó là cái chặn trước cho lúc tính năng được dùng thật.

## 2026-11-07 (lượt 4) — Quét nốt egress: sửa một chỗ, và cố ý không sửa hai chỗ

Chủ app bảo "còn gì tối ưu được thì làm". Đo lại toàn bộ 24h
(~23.400 request) rồi chia theo nguồn:

| Nguồn | Request/24h | Máy | Mỗi máy |
|---|---|---|---|
| iOS build cũ (46/21) | **7.963** | 9 | **885** |
| Android | 6.213 | 44 | 141 |
| CRM / server (UA rỗng + Deno) | 6.344 | — | — |
| iOS build 51 | 2.440 | 21 | 116 |
| Web | 425 | 2 | — |

**Kết luận lớn nhất: code hiện tại đã lành.** Trên build 51, không đường nào
vượt 13 request/máy/ngày — đúng tầm một lần mở app nạp một màn, không có
vòng lặp nào. Chín chiếc iPhone build cũ ở mức 885/máy/ngày vẫn là nguồn lớn
nhất của cả project, và **không dòng code nào hôm nay với tới chúng được**;
chỉ có người dùng bấm cập nhật mới hết.

**Đã sửa: `system_notification_templates`, 490 → ~122 request/ngày.**
Mỗi lần khởi động nguội, app bắn **bốn** request vào bảng này — một từ
`scheduleDailyReminder`, một từ `scheduleEveningReminder`, hai từ
`backfillTodaysReminders` — mỗi cái lọc đúng MỘT `template_key`, và hai cái
sau hỏi lại đúng những dòng hai cái trước vừa đọc. Cả bảng có 27 dòng / 3 KB
cho 9 key và 3 ngôn ngữ, nên một lần đọc không lọc còn rẻ hơn bất kỳ cái nào
trong bốn cái đó mà phục vụ được tất cả. Giờ nạp một lần, nhớ trong bộ nhớ
suốt đời tiến trình.

Hai chi tiết khiến nó an toàn: (1) **không cache lần thất bại** — mỗi chỗ gọi
đều có bản chữ cứng dự phòng, và lần mở app sau phải được thử lại chứ không
mắc kẹt vì một request rớt mạng; (2) **có map in-flight**, vì hai bộ hẹn giờ
sáng/tối được bắn song song bằng `void`, thiếu nó thì cả hai cùng trượt cache
rỗng và cùng đi nạp. Admin sửa chữ thì máy nhận ở lần mở nguội kế tiếp —
đúng bằng lúc nó nhận trước đây.

**Cố ý KHÔNG sửa — `crm-outbox-every-minute`, 1.420 request/ngày.** Nhìn thì
giống hệt cron Upsale: hàng đợi `crm.outbox` có đúng 9 dòng trong đời, lần
cuối 2026-10-29. Nhưng ba loại việc của nó là `vtp_create`, `vtp_cancel`,
`shopify_fulfill` — tức là **nhân viên bấm tạo vận đơn rồi ngồi đợi mã vận
đơn Viettel Post**. Cả 9 dòng đều xong trong 35–57 giây, nghĩa là ngay nhịp
cron kế tiếp. Hạ xuống 5 phút là bắt nhân viên đợi 5 phút trước màn hình.
Khác hẳn Upsale (push marketing, chậm 5 phút không ai biết). 1.420
request/ngày là cái giá của việc vận hành đơn hàng mượt — giữ nguyên.

**Cố ý KHÔNG sửa — staleTime của dữ liệu lộ trình.** `products`,
`primary_products`, `program_phases` đã có `staleTime` 5 phút sẵn.
`catalog_program_days` thì không, nhưng nó trộn cả tiến độ từng ngày của
người dùng, và `focusManager` được nối vào AppState từ 2026-09-05 chính là để
admin xoá một giai đoạn thì máy đang mở thấy ngay. Thêm staleTime ở đó là đi
ngược quyết định cũ để đổi lấy vài trăm request — không đáng.

**Tổng cộng hôm nay** (cả lượt 1–3): Upsale −2.304, templates −368, cộng
phần trùng lặp foreground của `useRealtimeSync` (có thật nhưng chưa đo được,
phải có bản mới mới đo). Khoảng **11%** tổng lưu lượng, và phần app phải chờ
dựng bản mới mới có tác dụng.

## 2026-11-09 — iPad: một cột canh giữa, không phải "bật cờ là xong"

`ios.supportsTablet` vẫn là `false` từ đầu, nên App Store xếp app là
iPhone-only và iPad chạy nó trong khung iPhone thu nhỏ. Bật cờ lên chỉ đổi
một chuyện: app được cấp trọn 820–1032pt bề ngang, và **không có chỗ nào
trong code biết làm gì với nó**. Toàn bộ layout vẽ cho ~390pt.

Cách đã chọn: **nền tràn máy, nội dung giữ trong một cột**
(`src/lib/tablet.ts`). Màn rộng ≥ `TABLET_MIN_WIDTH` (700) thì nội dung rộng
tối đa `CONTENT_MAX_WIDTH` (600) và canh giữa; dưới ngưỡng đó `contentWidth`
chính là bề ngang cửa sổ và `gutter` bằng 0, nên **mọi style trên điện thoại
cho ra đúng giá trị cũ** — không cần kiểm tra lại máy nhỏ.

Lý do chọn cột thay vì dựng lại hai cột: các luật trong
`docs/home-ui-rules.md` (mask dissolve theo pixel, đường cong mờ theo tâm
hàng, stack 14pt, thanh kính nổi) đều là tỉ lệ đo trên một màn điện thoại.
Trong cột 600pt chúng vẫn đo trên đúng những con số đó. Trải ra 820pt thì
chúng không hỏng — chúng mất ý nghĩa.

Áp ở đâu:
- `ScreenContainer` — một chỗ sửa, hơn 20 màn ngoài tabs (Hồ sơ, Thông báo,
  Chat, Onboarding, Day, Quiz…) có cột. Điện thoại không sinh thêm view nào.
- Home — ảnh hero + gradient trời vẫn full-bleed; chỉ stack cuộn và header
  vào cột (header là `position:absolute left/right 0`, nên nó cộng `gutter`
  vào `paddingHorizontal` chứ không đổi cha).
- `HomeGlassNav` — `left/right: 14 + gutter`, nếu không 5 tab nằm cách nhau
  cả gang tay.
- Cửa hàng — pager và ảnh giữ full-bleed, chỉ panel chữ cộng `gutter` vào
  padding.
- Lộ trình, Cộng đồng — `columnStyle` trên `contentContainerStyle`.

**Ba chỗ `Dimensions.get('window')` ở cấp module** (`app/chat/human.tsx`,
`app/chat/admin-thread/[threadId].tsx`, `app/(tabs)/community/index.tsx`) đã
chuyển sang `useWindowDimensions`. Giá trị cấp module chốt một lần lúc app
khởi động: trên điện thoại không ai thấy, trên iPad xoay máy hoặc vào Split
View là nó sai vĩnh viễn tới khi kill app. `maskStops` của Cộng đồng vì thế
phải thêm `WINDOW_HEIGHT` vào deps.

`requireFullScreen: true` đi kèm `supportsTablet`: app vẫn khoá dọc, nên
phải từ chối multitasking, nếu không iPad bắt buộc hỗ trợ cả 4 hướng. **Cho
xoay ngang là một quyết định riêng chưa làm** — nó kéo theo thiết kế trạng
thái ngang cho từng màn, và Split View thì cửa sổ có thể hẹp hơn cả iPhone.

Kiểm trên **iPad Air 11-inch (M3)** — đúng máy App Review dùng khi từ chối
1.0.3 (50) ngày 2026-11-04 — bản Release simulator: Home, Lộ trình, Cửa hàng,
Cộng đồng, Hồ sơ, và Hồ sơ → Apple Health.

**Màn Apple Health hiện đầy đủ trên iPad**, nêu tên HealthKit, liệt kê 4 mục
đọc, nói rõ app không ghi gì — tức là thứ đã làm bản 1.0.3 (50) bị từ chối
giờ reviewer nhìn thấy được. Nhưng **simulator iPad không tái hiện đúng cảnh
của reviewer**: ở đó `isHealthDataAvailable()` trả về `true`, nên trạng thái
hiện "Đã kết nối, hôm nay chưa có số liệu", trong khi iPad thật không có app
Sức khoẻ và sẽ ra `unsupported`. Nhánh `unsupported` chỉ kiểm được trên máy
thật hoặc bằng cách tạm ép `supported = false` trong `useHealthActivity`.

Android cũng cần đúng việc này nhưng chưa làm — tablet Android cài được từ
trước nên nó đang hỏng sẵn, chỉ là chưa ai dùng.

**Hai chỗ phải sửa sau khi nhìn bản thật trên iPad** (cùng ngày, owner xem
màn hình):

1. *Trang chủ, chữ đè lên người.* Không phải chữ sai chỗ — là kiểu cắt ảnh
   đổi hành vi. Ảnh hero 941×1672 (tỉ lệ 0,563) rộng hơn mọi tỉ lệ điện
   thoại, nên trên điện thoại `Math.max` luôn chọn cạnh CHIỀU CAO: ảnh cao
   đúng bằng khung, khung hình y hệt thiết kế. iPad 820×1180 đủ rộng để
   chiều NGANG thắng, ảnh cao hơn khung ~217pt, và toàn bộ phần dư treo
   xuống dưới vì `styles.photo` neo `top: -60` — đẩy người mẫu xuống đúng
   chỗ "NGÀY n/N" ngồi. Sửa: chia đôi phần dư (`top: -60 - overflow / 2`),
   tức `object-position: 50% 50%` thay cho `50% 0%`. Trên mọi điện thoại
   `overflow` bằng 0 nên biểu thức cho ra đúng -60 như cũ.

2. *Lộ trình, hố trống bằng bàn tay.* Chính là `listSpacer` — khoảng đệm cố
   ý đẩy danh sách ngày xuống dưới nếp gấp (2026-10-28). Phép đo "phần còn
   lại của vùng nhìn thấy sau lịch và thẻ hôm nay" ngầm giả định nội dung
   rộng bằng màn hình; trên tablet cột vẫn rộng như điện thoại còn màn hình
   thì không, nên phần còn lại phình ra ~314pt. Sửa: **chỉ trên tablet**
   chặn khoảng đệm ở `TABLET_LIST_GAP` (16pt). Luật nếp gấp trên điện thoại
   không đổi. Hệ quả có chủ ý: trên iPad tiêu đề giai đoạn đầu ló ra — đúng
   thứ luật 2026-10-28 cấm, nhưng owner yêu cầu lấp chỗ trống và trên màn
   này cái ló ra chính là lời mời cuộn mà cái hố đã không làm được.

**Ba chỉnh dọc nữa trên Home, chỉ cho tablet** (owner xem bản thật, cùng
ngày). Đặt tên hằng số ngay cạnh các số đo hero trong `app/(tabs)/home.tsx`:

- `TABLET_HEADER_DROP = 16` (hàng header rời mép) và `TABLET_HEADER_EXTRA =
  40` (cộng vào `headerHeight`, tức khoảng hở header ↔ hàng 4 ô tròn rộng
  thêm 24). **Nguyên nhân gốc:** thanh trạng thái iPad cao 24pt còn iPhone
  đời mới ~60, nên mọi thứ ở trên bị dồn sát mép. Lưu ý `heroGapWanted` trừ
  đi `headerHeight`, nên tăng nó KHÔNG đẩy khối ngày xuống — khối ngày neo
  theo tỉ lệ bức ảnh.
- `TABLET_COPY_DROP = 40` cộng vào `heroCopyTop`: "NGÀY n/N" vẫn chạm bàn
  chân người mẫu sau khi sửa khung ảnh, vì ảnh trên iPad cắt theo cạnh ngang
  nên tỉ lệ `DAY_BLOCK_RATIO` không còn đặt số vào đúng chỗ nó từng đặt.
- `TABLET_CARDS_EXTRA = 100` cộng vào `styles.cards.paddingTop`. Con số 140
  cũ được chọn năm 2026-10-24 để thẻ đầu tiên **không ló lên trên mask đáy
  khi đứng yên**; trên iPad `heroGapWanted` (384) nhỏ hơn `heroGapRoom`
  (534) nên hero dừng sớm ~150pt và phần chú thích biểu đồ đau ló ra. Cộng
  lại chỗ thiếu thì iPad hành xử như điện thoại.

**Vùng chạm: đã rà, không phải nâng gì.** Nút header 50×50, MetricCircle 64
(Pressable 72), nút "Bắt đầu" ~46, tab nav cao 50 × rộng ~126, núm nước
`hitSlop` 10, nút đổi khoảng ngày `minHeight: 40` + `hitSlop` 8 = 56 — đều
≥ 44pt. Những thứ nhỏ hơn (logo 22, tick 15 trên `GlassArticleCard`) là hình
trang trí. Và 1pt trên iPad bằng 1pt trên iPhone về kích thước vật lý: vì
cột giữ tỉ lệ điện thoại nên nút trên iPad to đúng bằng trên iPhone, chỉ
trông nhỏ hơn vì màn hình quanh nó rộng.

**Quét các màn còn lại trên iPad, và lỗ hổng của `ScreenContainer`.** Đi hết
Thông báo, Chỉnh sửa hồ sơ, Cài đặt thông báo, Chi tiết ngày, Chat AI, Chi
tiết bài viết — đều nằm đúng trong cột. Nhưng bảng chọn "Bạn muốn trò chuyện
với ai?" trải hết 820pt trong khi màn phía sau rộng 600pt.

**Vì sao:** `<Modal>` của React Native vẽ ở gốc cây ứng dụng, **bên ngoài**
cột mà `ScreenContainer` dựng. Nên mọi bảng trượt trong Modal đều thoát khỏi
cột, không riêng cái này. Rà cả repo thấy 7 chỗ: `AssistantBubble`,
`StoreCartModal`, `OrderFormModal`, `IncomingCallSheet` (màn cuộc gọi đến),
`CheckInSheet`, `MemberStreakSheet`, bảng thao tác trong
`app/community/[postId].tsx`.

**Sửa:** `modalSheet` trong `src/lib/tablet.ts` — `width: '100%'`,
`maxWidth: CONTENT_MAX_WIDTH`, `alignSelf: 'center'` — spread vào style của
từng bảng. Không bọc `isTablet`: trên điện thoại `maxWidth` rộng hơn mọi màn
nên nó không bao giờ ràng buộc, và như thế thì chỗ nào thêm bảng trượt mới
cũng chỉ cần spread một dòng. Đã kiểm lại bảng chọn trợ lý và giỏ hàng trên
iPad Air 11-inch (M3): cả hai giờ rộng 600pt, canh giữa, thẳng hàng với cột.

**Chưa kiểm được bằng mắt:** `IncomingCallSheet` (phải có cuộc gọi thật) và
màn tập cùng chuyên viên (camera chấm động tác không chạy trên simulator).

**`TABLET_CARDS_EXTRA = 100` là một hằng số sai, và nó đã lọt qua bài kiểm
bằng mắt.** Con số đó do đo trên đúng một máy (iPad Air 11-inch) rồi chọn;
tính lại cho từng cỡ thì phần hở hero phải bù là 87pt ở iPad mini, 110 ở Air
11, 124 ở Pro 11, 199 ở Air 13, 203 ở Pro 13 — **lớn dần theo màn hình**, vì
`heroGapWanted` neo theo tỉ lệ bức ảnh còn `heroGapRoom` lớn theo chiều cao
máy. 100 chỉ đủ cho mini. Ngay trên chính máy đã kiểm nó cũng thiếu 10pt,
nhưng dải mask đáy che mất nên ảnh chụp trông vẫn đúng — **ảnh chụp không
chứng minh được một con số**.

Thay bằng đo trực tiếp:
`cardsTop = CARDS_TOP + max(0, heroGapRoom - heroGap - TABLET_COPY_DROP)`.
Mọi iPad giờ cho đúng 140pt hở dưới vạch mask, bằng quan hệ mà thiết kế điện
thoại vốn có, và nhánh điện thoại vẫn ra đúng 140 như cũ. Đã dựng và chụp
thật trên **iPad Pro 13-inch (M5)** và **iPad mini (A17 Pro)** — hai đầu biên
— ngoài iPad Air 11-inch (M3). Bài học: hằng số nào phụ thuộc chiều cao màn
hình thì phải tính, không được đo một máy rồi chốt.

## 2026-11-10 — Màn splash dựng lại theo design v4 (mực loang, quả cầu AI)

> **Đã thay 2026-11-11:** mực loang bị gỡ hẳn, quả cầu và cái đĩa làm lại —
> xem mục "2026-11-11 — Splash: bỏ mực…" ở cuối file. Phần về mực dưới đây
> chỉ còn giá trị lịch sử; phần hai bản, chữ viết tay, RevealText vẫn đúng.

Nguồn: dự án Claude Design, trang **"TheraHOME Splash Screen v4"**
(`splash-mobile-v5.jsx`). Dự án đã được xuất sang một artifact trên
claude.ai (`https://claude.ai/artifact/4D6nLa9MTnQx67WyDvdkqJ`, bản xuất
2026-11-10) — đọc file bằng `Artifact` + `path` khi `DesignSync` chưa đăng
nhập được. Bản tham chiếu mà chủ sở hữu gửi kèm là màn mở app của Sword
Health: quả cầu → đĩa tròn lật → lời cảm ơn viết tay bay qua.

Code: `src/components/onboarding/AppSplashScreen.tsx` +
`src/components/onboarding/splash/` (timeline, shaders, 4 lớp hình), màu ở
`splashColors` trong `src/theme/colors.ts`, màn xem lại ở
`app/dev/splash.tsx` (`therahome://dev/splash`).

**Hai bản, không phải một.** Design dài 13,8 giây. Chạy ngần ấy mỗi lần mở
app thì không ai chịu nổi, nên (quyết định của chủ sở hữu, 2026-11-10) bản
đầy đủ chỉ chạy **một lần sau khi cài** — cờ `therahome-splash-intro-v1`
trong AsyncStorage — còn từ lần thứ hai là bản rút gọn ~3,6 giây: mực loang
→ quả cầu → logo. Cả hai dùng chung một component; khác nhau đúng một object
`SplashTimeline`, pha nào bị cắt thì đặt cửa sổ thời gian ra ngoài vô cực.
`app/_layout.tsx` giữ app lại cho tới khi splash báo xong (`onFinished`), có
chốt an toàn 17 giây; trong `__DEV__` thì không giữ (xem `SPLASH_HOLDS_BOOT`)
vì một lần mở có Metro là boot hai lượt.

**Mực loang và quả cầu là shader Skia, không phải SVG.** Cả hai đều là
*trường* chứ không phải hình: mực không có đường viền để animate, chất lỏng
trong quả cầu cũng vậy. Design web làm bằng `feDisplacementMap` +
`feTurbulence`; react-native-svg không có filter trên Android, nên viết lại
bằng SkSL (`splash/shaders.ts`).

Điều làm mực ra mực là **nhân trường với nhiễu rồi mới lấy độ đục**, chứ
không phải chỉ đẩy lệch toạ độ: biên thừa hưởng hình phân dạng của nhiễu và
tách thành sợi. Và **không được `smoothstep`** ở bước đó — mực trong nước
không có biên, nó có dốc; ngưỡng hoá biến cả mảng thành vệt sơn. Nhiễu mịn
lấy mẫu bất đẳng hướng (`pw * float2(9.2, 3.4)`) để chi tiết kéo thành vệt
theo chiều rơi.

**Ba cái bẫy đã mất thời gian, ghi lại để khỏi dẫm lại:**

- **`pow()` cơ số âm trong SkSL là không xác định.** `exp(-pow(br.x/0.95,
  4.0))` với `br.x` có dấu vẽ ra một hình tam giác cạnh thẳng chắn ngang nửa
  dưới quả cầu. Viết thẳng `bx*bx` ra.
- **react-native-svg bỏ kênh alpha của `stopColor` dạng `rgba()`.**
  `rgba(62,198,255,0.16)` làm cả cái đĩa xanh lơ chói, và lớp wash lúc bay
  xuyên qua thành một mảng tím đặc kín màn. Mọi stop giờ là hex + `stopOpacity`
  riêng (`discSheenOpacity`, `washNearOpacity`, …).
- **Shader Skia không vẽ ra ngoài surface của nó.** Quầng sáng quanh quả cầu
  còn khác 0 ở mép canvas thì bị cắt vuông — nhìn ra ngay một cái hộp quanh
  quả cầu. Quầng phải tắt hẳn trước mép (`smoothstep(1.0, 1.50, r)`), và quả
  cầu chỉ chiếm 2/3 cạnh canvas.

**Chữ viết tay.** Design ghi `"Caveat", "Patrick Hand", cursive`. **Caveat
không có bộ Việt** — không có ổ ỗ ế ậ ư ơ ồ, "Cổ đỡ hơn nhiều rồi" ra một
hàng ô vuông. Dùng `@expo-google-fonts/patrick-hand` (lựa chọn thứ hai của
chính design), đã kiểm từng ký tự của cả 3 ngôn ngữ. Mỗi mẩu giấy vẽ chữ to
gấp đôi rồi thu nhỏ lại bằng transform — view trong React Native được
raster ở cỡ tự nhiên rồi mới phóng, không làm thế thì đúng lúc câu "Bạn đã
làm được rồi!" bay tới gần nhất nó lại nhoè nhất.

Nội dung các mẩu giấy ở `splash/notes.ts`, có cả 3 ngôn ngữ, và cố ý viết
nhạt đi so với design: "ngủ ngon trở lại rồi", không phải "cổ hết đau sau 3
tuần". App không hứa được mốc thời gian đó.

**Hiệu năng.** Mực là shader toàn màn hình duy nhất trong app và nó chạy
đúng lúc máy đang bận khởi động, nên canvas vẽ ở nửa độ phân giải rồi phóng
lên (`DOWNSCALE = 2`) — mực vốn mềm, không mất gì. Các lớp nặng được gắn/gỡ
bằng `setTimeout` theo mốc chứ không `runOnJS` mỗi khung hình.

Đã dựng và quay lại trên **iPhone 17 Pro (iOS 26.5)**, cả hai bản. Chưa chạy
thử trên Android — đĩa tròn dùng `rotateY` + `perspective` của React Native
(không có `preserve-3d`, độ dày là 8 lát xếp chồng tự chiếu bằng tay), chỗ đó
cần nhìn lại trên máy thật.

**Cần build mới**: thêm một package font, không có OTA.

### 2026-11-10 (lượt 2) — mực theo clip thật, bỏ logo lúc mở, chữ hiện từng ký tự

Chủ sở hữu gửi clip tham chiếu mực thật (mực xanh đổ vào nước, nền đen) và
yêu cầu: mở app **không hiện logo**, phun mực ngay, mực **tan mờ dần rồi
biến mất**, sau đó mới hiện quả cầu; chữ đẹp hơn theo kiểu Sword.

- **Không logo ở đâu cả lúc mở.** Bỏ `image`/`imageWidth` khỏi
  `expo-splash-screen` trong app.json (chỉ còn màu nền), bỏ lớp logo chuyển
  tiếp trong splash. **Android 12+ vẫn có thể vẽ icon app ở splash hệ thống**
  — đó là API của Android, phải nhìn trên máy thật sau khi build.
- **Mực = thân mảnh + đầu phình.** Bán kính tăng theo `fi²`. Múi tròn là
  Worley F1 ở hai cỡ, lấy mẫu qua ba lớp domain-warp lồng nhau (warp của
  warp — một lớp chỉ uốn hình, lồng nhau mới cuộn thành bông súp lơ). Khe tối
  giữa các múi: sáng ở đỉnh múi theo khoảng cách Worley + một emboss rẻ (lấy
  mẫu nhiễu hai lần lệch theo hướng sáng).
- **Tan thay vì tụ.** `uGather` (gom về tâm) thành `uDissolve`: mực vẫn cuộn
  và loang rộng ra, mép mềm dần, nhạt về xanh nhạt của nước chứ không về xám,
  rồi tắt. Quả cầu xuất hiện trong nước đã trong — mọi mốc sau mực lùi 500ms;
  bản đầy đủ ~14,3s, bản rút gọn ~3,9s.
- **Chữ:** `splash/RevealText.tsx` — từng ký tự (slogan: từng từ) nổi lên
  vài điểm + mờ dần vào + co nhẹ về cỡ thật, so le; rời đi theo chiều ngược
  lại. Cả cụm logo + chữ phóng tới chậm, tuyến tính, không bao giờ đứng yên —
  đó là thứ làm chữ của Sword trông sống. React Native không có blur từng
  view nên "kéo nét" của design được thay bằng nổi + mờ + co.

## 2026-11-10 — Một tài khoản ở ngày 11, bị nhắc tập 3 phút một lần

Chủ cần một tài khoản QA đang ở ngày 11 của lộ trình và cứ 3 phút lại nhắc
tập một lần, để thử thông báo mà không phải chờ đến 8h sáng hôm sau. Tài
khoản: `test12@therahomeai.com`. Toàn bộ nằm trong
`scripts/qa-day11-account.sql`, kèm công tắc tắt ở PART C.

**"Ngày N" không nằm ở đâu để sửa.** Chỗ dễ sai nhất ở đây: cột
`user_programs.current_day` trông như thứ quyết định ngày hiện tại, nhưng
`useActivatedPrograms` bỏ qua nó hoàn toàn và tự tính
`daysSinceLocal(activated_at) + 1` (`src/hooks/usePrograms.ts:190`). Nên
muốn ngày 11 thì phải **lùi `activated_at` về 10 ngày**, chứ ghi 11 vào
`current_day` sẽ không có tác dụng gì. Script vẫn cập nhật cột đó, nhưng chỉ
để người đọc thẳng vào bảng không bị dẫn sai.

Tương tự, trạng thái từng ngày chỉ có `'done'` là client tin từ database —
`'missed'`, `'upcoming'`, `'current'` đều do `deriveDayStatus` suy ra từ lịch.
Ràng buộc `user_program_days_status_check` cũng chỉ cho ba giá trị
`locked/current/done`.

**Tài khoản mới chưa có lộ trình nào.** Trong `admin-manage-account`, chỉ
loại `review` được `provisionFullCatalog` cấp sẵn chương trình; `admin_issued`
phải qua cửa kích hoạt thiết bị trong app. Tài khoản này tạo ở
`admin_issued`, nên về tới đây là `program_id` null và không đặt vào ngày nào
được. Script tự dựng đúng hai bảng mà `provisionFullCatalog` ghi
(`user_programs` với `order_id` null + 28 dòng `user_program_days`) nếu thiếu.

**Nhắc 3 phút: không sửa app được, nên đi đường server.** Hai cái nhắc tập là
thông báo cục bộ trên máy với trigger kiểu `DAILY`
(`src/lib/pushNotifications.ts:231`) — khoảng 3 phút cần một trigger khác,
tức sửa code, tức một bản build mới vì không có OTA. Thay vào đó một job
pg_cron `*/3 * * * *` bắn thẳng `net.http_post` sang
`https://exp.host/--/api/v2/push/send`, lấy tiêu đề/nội dung từ chính
`system_notification_templates` (`daily_workout`, `vi`) nên tin nhắn y như
bản thật. Đã thử: Expo trả HTTP 200 `{"status":"ok"}` và **không cần
`EXPO_ACCESS_TOKEN`**.

Ba điểm đáng ghi lại:

- **Nó không ăn egress theo kiểu đáng lo.** Khác cron Upsale hôm 07/11 (gọi
  edge function của mình → qua cổng API → bị đếm request), job này gọi
  thẳng ra ngoài, không qua cổng, nên không xuất hiện trong `edge_logs`.
  480 lượt/ngày, mỗi lượt vài trăm byte.
- **Token tra lại mỗi lần chạy**, nên thứ tự không quan trọng: chưa đăng nhập
  thì truy vấn trả 0 dòng và `net.http_post` không hề được gọi.
- **`reminderKind: 'daily'` được giữ trong `data` có chủ ý** — đó là thứ làm
  `registerLocalReminderInboxSync` ghi một dòng vào trung tâm thông báo, nên
  bản push hoạt động giống bản cục bộ, kể cả việc làm đầy hộp thông báo.

Phạm vi: job lọc `push_tokens` theo đúng email đó, nên không máy nào khác
nhận được. Không có thay đổi nào tới hành vi thông báo của app.

## 2026-11-11 — Splash: bỏ mực, quả cầu AI kiểu Siri, đĩa hai mảnh xoay ngược nhau

Chủ sở hữu xem lại bản 2026-11-10 và yêu cầu: **bỏ hẳn mực** (mực viết bằng
code nhìn thô), quả cầu phải ra đúng kiểu "AI voice orb / glowing gradient
ring / Siri-style orb", và các vòng tròn trước khi chữ bay phải **xoay theo
hai hướng** như clip Sword.

- **Mực không còn ở đâu trong cây.** Splash mở bằng chính quả cầu: cùng một
  canvas 280pt bị phóng to quá màn hình và mất nét (màu tràn vào từ mép), co
  lại thành quả cầu sắc nét (gợn sóng lúc đáp của lượt đầu đã bỏ — xem Lượt 2
  bên dưới). Canvas nửa độ phân giải (`DOWNSCALE = 2`) của mực cũng đi theo.
- **Quả cầu là một shader SkSL của mình** (`splash/shaders.ts`), viết sau khi
  đọc bốn bản mã nguồn mở: React Bits `Orb`, `react-native-magic-orb` (MIT),
  SmoothUI `SiriOrb` (MIT), ElevenLabs UI `Orb` (MIT). Lấy *cách làm*, không
  chép nguyên file: lượt đầu là viền rung theo nhiễu, các thuỳ màu chạy ngược
  chiều nhau và quạt màu conic bên trong; Lượt 2 bên dưới viết lại hình dáng
  và chỉ còn giữ cách lấy nhiễu theo hướng. Riêng **hàm nhiễu simplex là hàm
  của react-native-magic-orb** — nguồn và dòng copyright MIT của họ ghi ở đầu
  file (nguyên văn giấy phép MIT thì chưa kèm ở đâu trong app).
- **Đĩa giờ là hai mảnh** (`splash/EngineDisc.tsx`): mâm Ø440 (5 lát) và
  núm Ø204 (9 lát). Chúng quay ngược nhau hai lần: lúc đứng yên, trôi trong
  mặt phẳng (mâm 110°/s thuận, núm 100°/s nghịch — `PLATE_DRIFT`,
  `PUCK_DRIFT`, đơn vị độ/ms); rồi lật quanh cùng một đường chéo theo hai
  chiều ngược nhau. Mâm lao tới thành nền, núm lật qua cạnh sang mặt sau rồi
  phủ kín màn và nhận màu giấy.
- **Thời lượng mới:** bản đầy đủ 13,1s (thành 14,1s ở Lượt 2 bên dưới), bản
  rút gọn 2,95s (số 14,3s / 3,9s và "8 lát" ở mục cũ đã hết đúng). Lớp nặng
  gắn/gỡ theo đồng hồ UI (bitmask pha), không còn `setTimeout`.
- **Hai cái bẫy iOS:** (1) iOS sắp xếp theo chiều sâu và cắt nhau các view
  anh em có transform 3D → mỗi mảnh nằm trong một `View collapsable={false}`
  riêng; (2) Fabric (RN 0.86.3) tái dùng view: view nhận khung toàn số 0 giữ
  bounds của kiếp trước, đĩa lệch (−220, −220)pt sau mỗi lần gắn lại → không
  view nào trong cây này được có khung (0,0,0,0).
- Phần logo-mark biến hình của riêng Sword (2,35–3,4s trong clip) cố ý không
  làm theo.

Đã chạy và quay lại trên simulator **iPhone 17 Pro**, cả hai bản; eslint và
`tsc` sạch. Bản quay: `previews/splash-2026-11-11/`. **Chưa kiểm** trên
Android (phân rã transform 3D, không có sắp xếp chiều sâu) và trên iPad
(splash vẽ kín cửa sổ, kích thước tính từ cửa sổ — mâm phải phóng ≈×30 trên
iPad 13"; bản simulator iPad hiện có là Release ngày 9/11, không nạp được code
này). **Cần build mới** (không có OTA; có package font).

### Lượt 2 (cùng ngày) — quả cầu làm lại theo phim "Meet Phoenix" của Sword

Chủ sở hữu chỉ vào đoạn phim "Meet Phoenix" trên sword.com, gửi kèm một ảnh
cắt quả cầu trong phim và yêu cầu làm **giống hệt**. Quả cầu của lượt đầu
(khối cầu sáng kiểu Siri) không phải thứ trong phim, nên cả phần nhìn lẫn
phần chuyển động đều làm lại. Đĩa, lời cảm ơn và logo phía sau giữ nguyên
hình, chỉ lùi giờ.

- **Trong phim đó là một bong bóng trong mờ, không phải khối cầu được chiếu
  sáng:** một dải xanh mềm quanh lõi nhạt, một thuỳ hồng chạy quanh dải theo
  chiều kim đồng hồ, tím ở hai chỗ hồng gặp xanh. `splash/shaders.ts` viết
  lại theo đó; năm điều làm nên hình dáng ghi ở đầu file (mép ngoài gọn còn
  mép trong là một dải chuyển dài; lõi bầu dục nằm lệch về phía hồng; hai
  đường nối có mật độ riêng; lõi nhạt hơn nền chứ không phải lỗ thủng; màu
  phủ lên nền bằng alpha thường, không cộng sáng). Gợn sóng lúc đáp và các
  uniform `uEcho`/`uSwirl`/`uCyan` không còn.
- **Chuyển động đọc từ phim, từng khung một,** thành các track trong
  `splash/orbLife.ts` (`size`, `inner`, `blue`, `pink`, `seam`, `pinkAt`,
  `pinkArc`, `lean`) — không công thức nào sinh ra chúng. `track()` nội suy
  cubic đơn điệu để giá trị không vọt quá các mốc. Giờ tính từ lúc quả cầu
  đáp (`orbPop[1]`). `PHOENIX_FULL` là hai giây đầu của phim: đáp đậm màu →
  thở ra, co một phần tư và mỏng thành sợi chỉ (0,97s) → đầy lại thành vòng
  mềm (1,44s) → hồng chậm lại ở đáy (2,0s). `PHOENIX_SHORT` gấp đoạn đó vào
  nửa giây cho bản rút gọn.
- **Số đo từ ảnh chủ sở hữu gửi:** hồng rộng ≈150°, tâm ở ≈210° (theo chiều
  kim đồng hồ từ 12 giờ); mật độ xanh 0,33 / hồng 0,41 / đường nối 0,68; lõi
  lệch 0,22 R; mép trong ở 0,665 R. Các track mật độ, `pinkArc` và `lean` kết
  thúc ở đúng những số này.
- **Thời lượng:** bản đầy đủ 13,1s → **14,1s** (mọi mốc từ `orbSettle` trở đi
  lùi 1000ms, để quả cầu có đủ hai giây của nó); bản rút gọn vẫn 2,95s.
- **Lúc trao cho núm:** độ lệch của lõi về 0 khi chỗ ngồi mở được một nửa
  (`centred` trong `AiOrb.tsx`), nếu không núm tựa vào một bên lỗ.
- **Hai chỗ chưa giống phim, để chủ sở hữu quyết:** (1) phim mở bằng quả cầu
  bật ra từ một chấm; app vẫn mở bằng màu tràn vào từ mép màn hình như lượt
  đầu. (2) App lấy quả cầu đi ở mốc 2,0s, lúc hồng còn ở đáy (≈182°); đúng tư
  thế trong ảnh (hồng ở dưới-trái, ≈210°) đến muộn hơn 0,4–0,9s trong phim,
  tức là trôi qua trong lúc quả cầu đang mờ dần. Muốn nó đứng trên màn thì
  bản đầy đủ dài thêm ≈0,5–0,9s.

Đã chạy lại trên simulator **iPhone 17 Pro**, cả hai bản (ảnh tĩnh theo mốc
và quay thời gian thực); eslint và `tsc` sạch. Ba file trong
`previews/splash-2026-11-11/` đã quay lại với quả cầu mới. Phim gốc chỉ xem
trong trình duyệt, không lưu về máy. Vẫn **chưa kiểm** trên Android và iPad;
vẫn **cần build mới**.

### Lượt 3 (cùng ngày) — dòng tagline bị cắt ở bản rút gọn

Chủ sở hữu: ở bản rút gọn, "Vận động trị liệu và hơn cả thế nữa" chưa hiện
hết đã chuyển cảnh. Nguyên nhân nằm ở `RevealText` chế độ `by="word"`: dấu
cách bị tách thành một đơn vị riêng và cũng chiếm một lượt trong stagger,
nên dòng 8 chữ chạy 15 lượt (70ms × 14 = 0,98s, chưa kể 0,52s của chữ cuối)
— bản rút gọn bắt đầu gỡ chữ ở 2,5s khi chữ cuối còn chưa bắt đầu. Bản đầy
đủ cũng dính, nhẹ hơn: chữ "nữa" chưa lên hết đã bị gỡ.

- Mỗi chữ giờ mang theo dấu cách phía sau, không còn đơn vị dấu cách.
- `RevealText` nhận thêm `doneBy`: cho trước thì stagger tự tính để chữ
  cuối đáp xong đúng lúc đó, với mọi độ dài câu (tiếng Anh, tiếng Mã Lai ngắn
  hơn). `taglineIn[1]` nay có nghĩa thật: lúc cả dòng đã lên đủ.
- Bản rút gọn: `taglineIn` [1800, 2700], cả dòng đứng yên 0,6s rồi mới gỡ
  (`brandOut` từ 3300) → dài **3,75s** (trước 2,95s). Bản đầy đủ:
  `taglineIn` [10850, 11850], đủ dòng 0,4s trước khi logo vào giữa; tổng vẫn
  14,1s.

Đã kiểm bằng ảnh tĩnh và quay thời gian thực trên simulator iPhone 17 Pro, cả
hai bản; `tsc` và eslint sạch. Hai video và tấm khung hình trong
`previews/splash-2026-11-11/` đã quay lại. **Cần build mới.**

### Lượt 4 (cùng ngày) — màu của TheraHOME, hai vòng xoay rõ, chữ bay nói về sản phẩm

Chủ sở hữu: màu các vòng tròn đang giống app Sword, đổi sang **xanh như trang
chủ, phối hơi tím như tab Cộng đồng**; hiệu ứng **hai vòng xoay ngược nhau phải
rõ hơn, chuyển mượt hơn**; chữ bay thay bằng **USP của TheraHOME** (AI, cá nhân
hoá lộ trình, vận động trị liệu tại nhà…); "Cảm ơn TheraHOME" thành
**"TheraHOME đồng hành cùng bạn"**.

- **Màu** (`splashColors` trong `src/theme/colors.ts`): quả cầu lấy xanh của
  Home (`homeGlassColors.tick`) làm thân, tím của Cộng đồng
  (`homeGlassColors.purple`) làm thuỳ chạy quanh, chỗ nối là chàm `#5B63E8`.
  Hồng của phim không còn ở đâu. Uniform trong shader vẫn tên `uPink` —
  `orb.pink` giờ là ô của thuỳ, ghi chú ở `colors.ts`. Mâm và núm đổi từ
  hồng/lavender sang xanh nhạt + tím nhạt; khoá `plateFace`/`puckFace` đổi
  tên theo (`violet`/`blue`, `blue`/`light`).
- **Hai vòng** (`EngineDisc.tsx`, `Ring`): mỗi mảnh mang một đường ray trắng
  mờ và một cung sáng 130° chạy trên đó, đuôi mờ dần, đầu có quầng nhỏ — mâm
  xanh chạy thuận chiều kim đồng hồ, núm tím chạy ngược. Các mảng màu
  pastel cũ quá mềm, không nhìn ra cái gì quay chiều nào. Cung vẽ bằng `Path`
  với lệnh `A`, không dùng nét đứt trên `Circle` (chỗ bắt đầu và chiều nét
  của circle tuỳ nền tảng). Vòng của mâm mờ theo `floor` như mép sáng; vòng
  của núm tắt trong 300ms đầu của cú lật.
- **Mượt hơn:** hai mặt không còn quay đủ tốc độ ngay từ khung đầu; chúng
  tăng tốc đều từ đứng yên trong 900ms (`SPIN_UP`, hàm `spun`), góc và tốc độ
  đều liền mạch.
- **Chữ bay** (`notes.ts`): 14 câu ngắn và 9 đoạn dài, ba ngôn ngữ, mỗi câu
  là một việc app làm được hôm nay (AI chấm động tác qua camera, lộ trình
  riêng sau bộ câu hỏi, hỏi TheraAI, nhắc tập, ghi mức đau 0–10, chuyên viên,
  cộng đồng, tập tại nhà). Không hứa khỏi bệnh hay mốc thời gian. Câu cuối
  máy quay dừng lại: "TheraHOME\nđồng hành cùng bạn"; "Bạn đã làm được rồi!"
  giữ nguyên.

**Bẫy QA:** lúc 16:49 simulator iPhone 17 Pro (F011068C…) bị cài đè một bản
Release (build 51, có `main.jsbundle`, nhiều khả năng của phiên song song) —
app trên đó không còn nạp code từ Metro, ảnh chụp ra y nguyên bản cũ mà không
báo lỗi gì. Kiểm tra bằng `ls "$(xcrun simctl get_app_container <udid>
ai.therahome app)"`: có `main.jsbundle` là bản Release, có
`EXDevLauncher.bundle` là dev client. Không cài đè bản đó; đợt này kiểm trên
simulator **iPhone 17** (3F11B456…) với dev client Debug ngày 31/10 trong
DerivedData.

Đã kiểm bằng ảnh tĩnh và quay thời gian thực cả hai bản; `tsc` và eslint
sạch. Ba file trong `previews/splash-2026-11-11/` đã quay lại. **Cần build
mới.**

### Lượt 5 (2026-11-12) — logo cuối: chữ nét hơn, font dễ đọc hơn

Chủ sở hữu: chữ ở cụm logo cuối "hơi mờ, font chưa đẹp chưa dễ nhìn".

- **Mờ vì phóng to liên tục.** Cả cụm logo + chữ nhích lại gần máy quay suốt
  lúc nằm trên màn (`scale` 0,94 → 1,04, không bao giờ dừng). iOS vẽ chữ một
  lần ở đúng cỡ dàn trang; bất kỳ `scale` nào khác 1 là kéo giãn tấm ảnh đó,
  nên chữ không bao giờ sắc. Giờ cụm nhích vào trong lúc chữ đang hiện, rồi
  đứng **đúng 1** từ `taglineIn[1]` cho tới lúc rời đi. Bản logo căn giữa
  dùng cho đoạn trao tay cũng bắt đầu ở 1 (trước là 1,04) để hai bản trùng
  nhau.
- **Chữ "TheraHOME"** đổi sang đúng kiểu của màn đăng nhập ngay sau splash
  (`AuthScreenShell`): font hệ thống nét đậm nhất (`fontWeight: '800'`),
  "Thera" xanh đậm `#174C78`, "HOME" xanh sáng `#078BE4`
  (`splashColors.wordmarkInk` / `wordmarkAccent`). Inter Bold 33pt trông
  mảnh hơn hẳn bên cạnh. Bề rộng chữ giờ đo bằng `onLayout` (font hệ thống
  rộng khác nhau giữa iOS và Android), thay cho số cố định 192.
- **Tagline:** font hệ thống nét vừa (500), 16pt thay vì Inter Regular 15pt,
  màu đậm hơn một bậc (`#34465C`). Màn Reduce Motion đổi theo.

Đã kiểm trên simulator iPhone 17 (ảnh gốc 3x của cụm logo cả hai bản và đoạn
trao tay); `tsc` và eslint sạch; hai video và tấm khung hình đã quay lại.
**Cần build mới.**

## 2026-11-11 — "Tập cùng chuyên viên" đọc được từ chỗ đứng, và phát được lên tivi

Chủ muốn phát màn tập lên tivi, tivi chia hai nửa, hình vẫn quét từ camera
điện thoại. Ba điều tra ra trước khi viết dòng nào:

**1. Tất cả 28 clip mẫu đều là 16:9 ngang** (1280×720, một bản 854×480,
`view = "side"`). Camera trước thì cho khung dọc. Nên "chia hai nửa" trên
tivi 16:9 không khít kiểu nào: chia trên/dưới thì mỗi nửa là 1920×540, clip
vừa cao nhưng người tập bị cắt còn một dải ngang; chia trái/phải 50/50 thì
mỗi nửa 960×1080, clip chỉ chiếm nửa chiều cao. Bố cục khít là **chia dọc
lệch** — clip 1280×720 đúng cỡ gốc bên trái, người tập 640×1080 bên phải,
chỗ trống 1280×360 dưới clip để điểm và câu nhắc. Muốn đúng 50/50 thì phải
quay lại clip theo khung dọc, không phải việc của code.

**2. Bố cục ngang đòi đổi native, không chỉ đổi JSX.**
`modules/therahome-pose/ios/PoseCameraView.swift` ghim
`connection.videoOrientation = .portrait` kèm đúng một dòng chú thích nói
rằng app đang khoá dọc và "nếu điều đó thay đổi, đây là dòng phải sửa". Trên
Android CameraX đọc rotation của *màn hình*, không đọc hướng cửa sổ app —
nên buộc cửa sổ sang ngang khi máy vẫn dựng dọc thì preview ra ảnh nằm
ngang. Kết luận: **không thể giữ máy dọc mà vẽ giao diện ngang.** Muốn ngang
thì phải dựng máy nằm ngang thật, sửa Swift, và chấp nhận trường nhìn dọc
của camera hẹp lại (khó lọt cả vai và đầu gối hơn). Để riêng thành một
quyết định, chưa làm.

**3. Thứ thật sự làm màn này khó theo dõi không phải cái tivi.** Màn này
**luôn** được đọc từ 2–3 m, vì camera phải thấy cả vai và đầu gối — đó là
khoảng cách các clip được đo. Ở khoảng đó thì câu nhắc 16pt là một vệt xám
và đồng hồ đếm 22pt là một cái dấu. Cho nên đợt này sửa cỡ chữ theo *khoảng
cách*, không theo gu: điểm 60pt, câu nhắc 20pt, đếm ngược 88pt, câu hướng
dẫn vào tư thế 20pt, tổng kết 28pt.

Đã làm, trong `app/train/[dayId].tsx`:

- **`allowsExternalPlayback = false` (chỉ iOS).** AVPlayer để mặc định là
  `true` và expo-video truyền thẳng mặc định đó, nên iPhone đang phản chiếu
  màn hình sẽ **bốc riêng clip chuyên viên** lên chiếm cả tivi và để lại
  trên máy dòng "Đang phát trên Apple TV". Cả ý tưởng phát lên tivi chết ở
  đúng chỗ đó. Chặn ở iOS thôi: module Android của expo-video không khai
  báo property này (đã kiểm trong node_modules).
- **Giữ màn hình không tắt** trong lúc tập, qua `setCallScreenAwake` của
  `modules/therahome-proximity` — module đã có, bản build thiếu nó thì chỉ
  chạy với timeout thường chứ không lỗi. Clip dài ~1 phút 50 và lặp, và đây
  là màn **không ai chạm vào** trong lúc nó đang chạy: khách đứng cách 2–3 m,
  hai tay trên cổ mình. Idle timer của iOS có thể đặt 30 giây. Trước đợt này
  màn hình tự tắt giữa buổi, clip dừng, điểm dừng, khách đi về thấy máy khoá
  đòi mật mã. Phản chiếu lên tivi thì tivi đen theo. Không giữ ở phase
  `intro`: màn ai mở ra rồi bỏ đi thì không có buổi tập nào để giữ.
- **Hai nửa đều có tên.** Nửa camera trước giờ không có nhãn nào; trên tivi
  hai người cạnh nhau mà một nửa không tên thì phải đoán. Thêm nhãn "Bạn",
  và nâng nhãn "Chuyên viên" từ 14pt lên 16pt.
- **Điểm nằm cạnh câu nhắc, không nằm trên.** Đổi sang hàng ngang không tốn
  thêm chiều cao — con số đủ cao để chứa ba dòng chữ bên cạnh — nên nửa
  camera **không bị nhỏ đi**, và đó là điều kiện: `paneAspect` là số
  comparator chia cho, còn pane thấp và rộng thì cover cắt mất chân và đổ
  thêm cảnh báo "chưa thấy hết người".
- **Hàng điểm vẽ luôn từ lúc đếm ngược**, hiện dấu gạch. Trước đó nó xuất
  hiện đúng lúc `running` bắt đầu, nghĩa là pane đổi cỡ đúng khoảnh khắc bắt
  đầu chấm — `paneAspect` đo trễ một frame. Và `readoutRow` có **chiều cao
  cố định 84**, để pane trên nó giữ nguyên hình dạng cả buổi; trước đây nó
  phình ra một dòng mỗi lần câu nhắc dài hơn, làm nhảy cái khung mà khách
  đang cố giữ tư thế trước.
- **Bảng "Phát lên tivi cho dễ xem"**, chỉ hiện ở `intro` và `done` (giữa
  buổi khách ở bên kia phòng, thêm một dòng để đọc là thêm nhiễu). Hướng dẫn
  theo nền tảng, và một câu nói rõ hình đi thẳng từ điện thoại sang tivi
  nhà mình chứ không qua máy chủ TheraHOME — vì ngay trên màn này app vừa
  hứa camera không rời khỏi máy, và "bật lên tivi" đọc như một câu tự mâu
  thuẫn đến khi có ai giải thích. Bảng vẽ **phủ cả màn**, không phủ riêng
  pane camera: năm đoạn chữ không lọt vào pane bị kẹp giữa clip và footer, mà
  `cameraPane` có `overflow: hidden` — phần bị cắt sẽ đúng là cái nút đóng.

Chưa làm, và biết là chưa: bố cục ngang (điểm 2 ở trên), và đường
Chromecast/LiveKit (cần sửa chính sách quyền riêng tư, và ăn vào đúng hạn
mức phút LiveKit mà tính năng gọi chuyên viên đang dùng).

## 2026-11-11 (chiều) — Chế độ tivi: màn tập chia đôi khi máy nằm ngang

Chủ sở hữu muốn tivi chia làm hai nửa bằng nhau, chuyên viên bên trái, hình
camera bên phải. Gương màn hình là cách duy nhất chở được cả hai nửa — Cast
kiểu YouTube chỉ gửi mã video nên không chở được camera, còn "màn hình thứ
hai" thật thì iOS phải viết một cây view native thứ hai và Android thì
Google đã khai tử `CastRemoteDisplay`. Mà gương là bản sao màn hình điện
thoại, nên muốn tivi chia đôi thì **chính điện thoại phải nằm ngang**.

**Hình học, tính ra rồi mới làm.** Màn iPhone nằm ngang là 2,17:1, nên mỗi
nửa ra 1,08:1 — gần vuông. Clip 16:9 lồng vào vừa đúng chiều rộng, nửa
camera gần vuông thì cắt hai bên là đủ. Chia 50/50 **chỉ đúng khi máy nằm
ngang**; để máy dọc mà chia đôi thì mỗi nửa chỉ còn 249 px trên tivi 1080p,
bé hơn hiện tại. Người trên tivi cao ~870 px thay vì ~440 px.

Quay máy ngang **không** bắt đứng xa hơn: khung dọc cao thật nhưng ô camera
gần vuông đang cắt bỏ 46% chiều cao đó rồi. Tính ra 1,69 m (dọc) so với
1,73 m (ngang) ở khoảng cách 2 m. Cái lợi của khung dọc đang không được dùng.

**Bật bằng tay, không tự xoay.** `tvMode` mặc định tắt, chỉ bật từ bảng
"Phát lên tivi cho dễ xem". Hai lý do: một màn tự xoay theo độ nghiêng sẽ
đổi trải nghiệm của cả những khách không dùng tivi; và phần lớn người dùng
khoá xoay màn hình, nên `orientation: 'all'` sẽ không làm gì cho họ — ép
`'landscape'` mới qua được khoá đó.

**Không thêm thư viện nào.** `react-native-screens` 4.26 đã có sẵn, và
expo-router nối thẳng tuỳ chọn màn hình `orientation` vào `screenOrientation`
của nó (`NativeStackView.native.js`). `app.json` đổi `portrait` → `default`
để Info.plist cho phép bốn hướng, rồi **khoá lại portrait ở `screenOptions`
của Stack gốc** — nếu thiếu dòng đó thì cột iPad và mọi màn hình khác bắt
đầu xoay theo máy.

**Native nhỏ hơn tưởng.** Phép ánh xạ toạ độ hai bên đều đã độc lập với
hướng máy: `viewPoint` trên iOS đọc `cachedSize` sống so với kích thước
buffer sống, Android thì đọc `imageProxy.imageInfo.rotationDegrees` sống.
Chỉ có một chỗ ghim cứng: `connection.videoOrientation = .portrait`. Giờ nó
theo hướng giao diện, đọc ở `layoutSubviews` (chạy trên main, nơi duy nhất
đọc được) và áp trên `sessionQueue` (nơi duy nhất được chạm vào session),
chia nhau qua đúng cái khoá `cachedSize` đang dùng. Mapping
UIInterfaceOrientation → AVCaptureVideoOrientation viết hẳn ra `switch` chứ
không pun qua `rawValue`: hai enum đặt tên landscape ngược chiều nhau nên
`landscapeLeft` bên này đúng là `landscapeRight` bên kia.

**Những thứ cố ý không làm:**

- Không cắt clip cho lấp đầy nửa trái. Cắt 16:9 vào ô 1,08:1 là mất 39%
  chiều ngang, và ở các bài chuyên viên dang tay thì đó là phần mang động
  tác. Chỗ trống trên dưới clip để làm nền, không vẽ thành ô — bản vẽ đầu
  tiên có một khối điểm to ở đó và chủ sở hữu loại ngay: nó là panel thứ ba
  tranh chỗ với hai bức hình.
- Điểm số và câu nhắc đặt **đè lên nửa camera**, có nền đục. Nền sau nó là
  phòng khách nhà khách — tường trắng hoặc cửa sổ — nên chữ nhạt thả trần
  là mất hẳn. Mất một phần mười dưới của hình (cổ chân), nhưng việc chấm
  điểm đọc khung camera chứ không đọc thứ vẽ đè lên, nên không đo khác đi.
- Đếm ngược 10 giây **chỉ trong chế độ tivi** (`COUNTDOWN_TV`). 5 giây là
  cho người đứng ngay cạnh máy; ở đây khách vừa đặt máy xuống sàn và phải đi
  hết 2 mét, xoay nghiêng rồi đứng yên.

**Chưa kiểm được:** chưa build, chưa chạy trên máy thật, chưa thử trên tivi
thật. Simulator không có camera nên kể cả build cũng chỉ xem được bố cục.
Hai cái bẫy mà `modules/therahome-pose/README.md` cảnh báo — lật gương và
toạ độ khung-so-với-view — nằm đúng chỗ vừa sửa.

### Hai thứ chỉ build mới thấy (2026-11-11, simulator iPhone 17 Pro)

**1. Khoá portrait ở Stack gốc không với tới màn đăng nhập.** Build xong, xoay
máy ảo ở màn đăng nhập thì cả màn xoay theo — đúng thứ `orientation:
'portrait'` ở `app/_layout.tsx` lẽ ra phải chặn. Lý do: `(onboarding)` là một
Stack **lồng bên trong**, và hướng màn hình do màn native **trên cùng** trả
lời, nên màn trong trả lời `default` = bốn hướng. Chính file
`app/(onboarding)/_layout.tsx` đã có sẵn dòng ghi chú "Nested stacks do not
inherit the root's screenOptions" từ trước. Sửa: thêm `orientation:
'portrait'` vào `screenOptions` của Stack đó. Build lại, xoay máy ảo, màn
đăng nhập bật thẳng lại — đúng.

`(tabs)` và `(staff)` là Tabs chứ không phải native stack, nên chúng nằm
trong màn `(tabs)` của Stack gốc và đã được khoá sẵn. Chỉ có đúng một chỗ
lồng cần sửa.

**2. Màn splash lúc khởi động vẫn xoay được.** Nó vẽ trước khi navigator kịp
mọc, nên không có màn native nào trả lời hướng và iOS rơi về Info.plist —
giờ cho phép cả bốn hướng. Chỉ khoảng một giây lúc mở app lạnh, và chỉ khi
người dùng đang cầm máy nằm ngang với chế độ xoay đang mở. Chưa sửa: sửa
đúng cách là đụng vào AppDelegate qua config plugin, không đáng cho một
giây.

**3. Bố cục hai nửa: đã soi, và một báo động giả.** Chủ sở hữu đăng nhập
giúp trên máy ảo. Chế độ tivi bật được từ bảng "Phát lên tivi", màn xoay
ngang thật, clip giữ đúng 16:9 nằm giữa nửa trái, nhãn và hai nút nằm trong
khoảng trống quanh clip, "Thoát chế độ tivi" trả màn về dọc. Tất cả đúng.

Nhìn ảnh chụp thì tôi tưởng hai nửa lệch và đã báo là lỗi. Đo lại bằng pixel
thì **không lệch**: hai nửa đúng 437pt mỗi bên, biên đúng giữa 874. Thứ tôi
tưởng là dải đen lệch một bên thật ra là phần chừa an toàn bên kia, đen trên
nền đen nên không thấy — máy ảo không có camera nên nửa phải cũng đen. iOS
báo vùng an toàn **đối xứng** 62pt mỗi bên ở chế độ ngang trên máy có tai
thỏ. **Bài học: trên bố cục chia đôi, đừng đọc biên bằng mắt từ ảnh chụp —
đo.**

Clip rộng 375pt trong nửa 437pt vì vẫn chừa 62pt cho tai thỏ. Giữ nguyên:
người dùng vẫn phải nhìn điện thoại để bấm Bắt đầu, dù bài tập thì xem trên
tivi.

**Vẫn chưa soi được:** camera không chạy trên simulator, nên bấm Bắt đầu ra
thẳng "Không mở được camera trên máy này" và không vào được trạng thái đang
tập. Số điểm, dải câu nhắc và số đếm ngược trong chế độ tivi chưa ai nhìn
thấy.

**4. Câu nhắc bị nói hai lần lúc đếm ngược (sửa 2026-11-11).** Ở bố cục dọc,
hàng điểm được vẽ luôn trong lúc đếm ngược để khung camera không đổi cỡ đúng
lúc bắt đầu chấm. Tôi bê nguyên điều kiện đó sang chế độ tivi — sai, vì ở đây
điểm và dải nhắc đều là lớp phủ tuyệt đối trên một nửa có bề rộng cố định,
không có gì để giữ cỡ. Hậu quả: trong 10 giây đếm ngược, "Vào tư thế nhé"
hiện **hai lần** — một dưới con số to, một ở dải đáy. Đúng lỗi mà chính màn
này đã mắc ngày 2026-10-19 và đã có ghi chú cảnh báo. Giờ hai thứ đó chỉ vẽ
khi `running`.

Tìm ra bằng cách đọc code, không phải bằng mắt: camera không chạy trên
simulator nên lớp "Không mở được camera" che hết, không bao giờ thấy được
trạng thái đếm ngược ở đó.

**5. iPad không bị vạ lây (kiểm 2026-11-11, iPad Pro 13-inch M5, iPadOS 26).**
Đây là rủi ro lớn nhất của việc mở bốn hướng trong `app.json`, vì bản iPad
đang chờ ra cùng bản tới. Xoay máy ảo sang ngang: app **vẫn dựng đứng**, cửa
sổ giữ dạng dọc, cột iPad nguyên vẹn. Khoá ở Stack gốc ăn trên iPad.

Ghi thêm cho lần sau: iPadOS 26 chạy app trong **cửa sổ** có nút đóng/thu nhỏ
chứ không còn toàn màn hình, dù `requireFullScreen` vẫn đang bật —
`UIRequiresFullScreen` bị iPadOS 26 bỏ qua. Không liên quan tới thay đổi này,
nhưng đừng tưởng là lỗi mới khi nhìn thấy.

**Vẫn còn một chỗ cố ý chưa sửa:** màn splash lúc khởi động lạnh xoay được
(mục 2 ở trên). Sửa tử tế thì phải vẽ `<Stack>` nằm dưới rồi phủ splash lên,
tức là đụng vào trình tự khởi động của app — `app/_layout.tsx` đang `return
<AppSplashScreen/>` thay cho navigator. Đổi chỗ đó là mạo hiểm màn trắng hoặc
điều hướng sai lúc mở lạnh, đổi lấy một giây mỹ quan. Để riêng thành việc của
nó nếu chủ sở hữu muốn.

## 2026-11-12 — Tập cùng chuyên viên: bám nhanh hơn, có tiếng báo, điểm có nghĩa

Chủ app xem bản tivi trên iPhone 11 và nêu ba việc: khung xương bám chậm,
đúng/sai không có tiếng gì, và con số điểm "đúng chỗ rồi nhưng người dùng
không hiểu nó để làm gì" — làm theo cách Hinge Health / Sword đang làm.

- **Tốc độ.** `TRACK_FPS` trong `app/train/[dayId].tsx`: 24 trên iOS, 15 trên
  Android (trước là 12 cho cả hai). `targetFps` là prop nên không sửa native.
  `HOLD_FRAMES` đi theo fps để một chi chuyển đỏ sau ~170–200 ms thay vì
  250 ms. `poseCompare.push` tìm cửa sổ mẫu bằng chia đôi thay vì lọc cả
  track mỗi khung.
- **Mượt.** `src/lib/poseSmooth.ts` — bộ lọc One-Euro, CHỈ cho khung xương
  được vẽ. Bộ so sánh vẫn nhận điểm thô: nó đã có EMA riêng, lọc hai lần là
  trễ hai lần.
- **Tiếng.** `src/lib/poseCue.ts` (máy trạng thái thuần, có test) +
  `src/hooks/usePoseCues.ts` + `assets/sounds/pose-good.wav`,
  `pose-adjust.wav` (tự tổng hợp, không vướng bản quyền). "Ting" một lần sau
  1 giây làm đúng liên tục; tiếng trầm sau 1,2 giây cần chỉnh, nhắc lại mỗi
  6 giây; mất dấu thì im. Trạng thái tiếng lấy từ đúng thứ màn hình đang nói
  (`cueStateOf`), để tiếng và chữ không bao giờ cãi nhau. Phiên âm thanh đặt
  `mixWithOthers` để không tắt tiếng clip chuyên viên.
- **Điểm.** Dưới con số có một chữ: Khớp tốt (≥80) / Gần đúng (60–79) / Cần
  chỉnh (<60), cùng ngưỡng với màu. Ô điểm trên tivi có nhãn "Độ khớp với
  chuyên viên". Màn hướng dẫn trước khi tập nói một câu: điểm là gì, từ 80 là
  đúng, hai tiếng nghĩa là gì. Cuối buổi có "Điểm trung bình x/100".

**Chưa kiểm được ngoài máy thật** (simulator không có camera): tiếng báo có
trộn êm với tiếng clip không; 24 fps có làm iPhone 11 nóng sau một buổi dài
không; Android chưa chạy lần nào. Cần build mới — không có OTA.

**"Hình bị ngược" khi phản chiếu:** không phải lỗi ánh xạ camera (khung xương
vẫn nằm đúng trên người). Màn tập cho cả hai chiều ngang; máy nằm phẳng thì
iOS không có trọng lực để chọn chiều, nên giao diện có thể lộn 180° so với
người đang nhìn máy trong khi tivi vẫn thuận. Dựng máy trên cạnh dài là hết.

## 2026-11-12 (chiều) — Nút "Bật chế độ tivi" quay lại màn dọc; Home xoay theo máy

Chủ app báo trên iPhone 11 Pro Max (build 3): bấm "Bật chế độ tivi" thì quay
về màn tập dọc. **Không tái hiện được trên simulator** (vào chế độ tivi bình
thường ở mọi trạng thái đã thử), máy thật lúc đó đang khoá nên không gắn
debugger được. Nguyên nhân dưới đây là giả thuyết hợp lý nhất, chưa chứng minh:
`tvMode` bật nhưng cửa sổ không xoay, nên `tvLayout` (cần ngang hơn dọc) không
bao giờ đúng và người dùng chỉ thấy bảng hướng dẫn đóng lại.

- **`patches/react-native-screens+4.26.2.patch`** (patch-package, tự áp ở
  `postinstall`), hai chỗ:
  - `RNSScreenWindowTraits.mm` — yêu cầu xoay (`requestGeometryUpdate`) gốc
    lấy UIWindowScene ĐẦU TIÊN trong `connectedScenes`, một tập không có thứ
    tự, và nuốt lỗi. Khi đang phản chiếu AirPlay có thể có hơn một scene. Giờ
    lấy scene của key window, và ghi lỗi ra log (`[RNScreens] orientation:`).
  - `RNSScreen.mm` `evaluateOrientation` — một màn KHÔNG khai orientation trả
    về "mọi chiều trừ lộn ngược" thay vì Inherit, nên màn trong `<Tabs>` đè
    mất `orientation: 'portrait'` của Stack gốc. Từ khi `app.json` đổi
    `orientation` thành `default` (cho iPad + chế độ tivi), **Home xoay theo
    máy**. Giờ màn không khai gì thì để màn chứa nó trả lời. Đã kiểm: mở app
    khi simulator nằm ngang, Home và màn tập đều đứng dọc (mask 6).
- **`app/train/[dayId].tsx`** — nếu sau 900 ms cửa sổ vẫn chưa ngang thì xin
  lại, đổi qua lại `landscape` / `landscape_right` (`tvNudge`), tối đa 3 lần;
  hết lượt thì tắt `tvMode` để nút bấm lại được thay vì kẹt cờ.

Đã kiểm trên simulator (iPhone 17 Pro, bản Release có patch): bấm nút → giao
diện ngang (interfaceOrientation 3, mask 24), "Thoát chế độ tivi" → dọc lại
(mask 6). Nâng `react-native-screens` thì phải xem lại patch này.

## 2026-11-12 (tối) — Chế độ Tivi khoá một chiều ngang; chấm điểm có cổng tư thế; bố cục + chữ gọn lại

Thay cho phần "nudge `landscape`/`landscape_right`, mask 24" của mục buổi chiều.

**Chiều xoay.** Chế độ Tivi giờ chỉ có MỘT chiều: `TV_ORIENTATION = 'landscape_right'`
(RNS) = `UIInterfaceOrientationMaskLandscapeRight` trên iOS, `SCREEN_ORIENTATION_LANDSCAPE`
trên Android = đầu camera của máy nằm bên TRÁI. Tên gọi dễ nhầm: "right" là chiều của
giao diện, không phải của camera. Nudge khi iOS không chịu xoay đổi thành
`portrait` ↔ `landscape_right` (`TV_TURN_RETRIES = 4`, nhịp lẻ chờ `TV_TURN_RESET_MS`),
hết lượt thì thoát chế độ Tivi. Kiểm bằng lldb trên simulator: trong Tivi
`interfaceOrientation = 3`, mask `8` (chỉ LandscapeRight); thoát ra `1` / mask `6`.
Chuyên viên nửa trái, người tập nửa phải. Code camera native không đổi — nó đi theo
interface orientation, nên khoá một chiều là đủ để hình không lộn ngược.

**Cổng tư thế (`poseCompare.ts`).** Cả 28 dòng `exercise_references` có `config = {}`,
nên bộ đo mặc định áp dụng và góc thân bị pha loãng giữa các góc khớp: đứng thẳng so
với chuyên viên đang nằm vẫn ra ~67 điểm vì "khung người" giống nhau. Hướng thân
(torso, trên màn hình) giờ là một CỔNG chứ không phải một phép đo trong trung bình:
lệch quá `POSTURE.enter = 35°` thì `verdict.posture = 'off'`, điểm bị chặn ở
`POSTURE.cap = 30`, không gợi ý từng khớp, khung không được tính là đúng; trở lại
khi lệch dưới `POSTURE.leave = 25°` (trễ để khỏi nhấp nháy). Hướng thân được làm mượt
dạng vector. Cổng chạy cả khi `measures` của bài không có torso. Điểm vào là toạ độ
VIEW (đã lật như preview) nên so là "nằm giống trong hình". Màn hình hiện
`trainOffPosture` ("Nằm, ngồi hoặc đứng giống chuyên viên") và phát tiếng "cần chỉnh".
5 test mới; `npm run test:pose` 27/27.

**Bố cục + chữ.** Chân màn dọc: hai nút bằng nhau "Phát lên Tivi" (viền) + "Bắt đầu"
(đặc); khi đang tập còn một nút. Trong Tivi: "Bắt đầu" + "Thoát Tivi" bằng nhau dưới
clip. Bảng hướng dẫn phát: hai nút xếp chồng "Bật chế độ Tivi" / "Đóng". Mọi câu đơn
đi qua `OneLine` (`numberOfLines={1}` + `adjustsFontSizeToFit`, tối thiểu 0.7) nên
không còn câu nào rớt hai dòng; phần mở đầu gom vào `SetupLines`. Chữ rút ngắn ở cả
vi/en/ms (xem các khoá `train*` trong `i18n.ts`).

**Đã kiểm:** simulator iPhone 17 Pro — màn dọc, bảng phát, vào/thoát Tivi, chiều xoay.
**Chưa kiểm được trên simulator:** hình camera (không có camera), cảm giác chấm điểm
với người thật, phản chiếu lên tivi. Android chưa chạy thử.

**Sửa tiếp cùng ngày — hình camera lộn 180° trong chế độ Tivi (thấy trên iPhone thật).**
`PoseCameraView.swift` đổi chéo `landscapeLeft`/`landscapeRight` khi chuyển
`UIInterfaceOrientation` → `AVCaptureVideoOrientation`. Hai enum này đặt tên chiều
ngang GIỐNG nhau (raw value trùng); enum ngược là `UIDeviceOrientation`, không phải
thứ được đọc ở đây. Giờ ánh xạ tên-theo-tên. Android không đổi (CameraX tự đọc
`display.rotation`). Simulator không có camera nên lỗi loại này chỉ máy thật mới lộ.

**Thẻ điểm trong chế độ Tivi thu lại thành một dòng.** Trước là ba hàng (nhãn "Độ khớp
với chuyên viên", số 52pt, chữ nhận xét) che một góc nửa camera. Giờ là một dải ở góc
phải trên: số 34pt + "điểm" + "Khớp tốt / Gần đúng / Cần chỉnh"; bỏ nhãn (khoá
`trainScoreLabel` còn trong i18n, không dùng nữa). Simulator không có camera nên không
vào được trạng thái đang tập — dải này chỉ xem được trên máy thật.

## 2026-11-12 (tối) — Supabase: cron chỉ gọi ra ngoài khi có việc; dọn lịch sử cron

Chủ app hỏi về Log Ingestion 4,54/1 GB và Log Query 320/100 GB. Các chỉ số này
về 0 theo **chu kỳ thanh toán, từ ngày 15 tới ngày 15**, không theo tháng lịch.
Tài liệu Supabase (11/2026) ghi việc tính phí log "chưa áp dụng". Thứ thật sự
đáng lo là egress (5,79/5 GB).

- **Log Query** = số GB log bị *quét khi có người đọc log*: dashboard
  (Logs/Reports) và các lần agent gọi `query_logs`. Không có code app/web/CRM nào
  đọc log. Cách giảm: truy vấn trong khung hẹp (≤6 giờ), một nguồn, không gọi lặp.
- **Log Ingestion**: mỗi request là một dòng log. Hai cron gọi HTTP ở mọi lượt
  chạy dù hàng đợi rỗng: `crm-outbox-every-minute` (1.438 request/ngày; `crm.outbox`
  có 9 dòng từ trước tới nay, dòng cuối ngày 29/10) và upsell 5 phút (576/ngày; 2
  chiến dịch đều đã `sent`). Migration `202611121200_crons_only_call_out_when_there_is_work.sql`
  bọc đúng lệnh `net.http_post` cũ trong `where exists (…)`, với điều kiện giống
  hệt điều kiện worker tự tìm việc. Lịch chạy giữ nguyên, nên vận đơn vẫn được xử
  lý trong 1 phút (lý do ngày 07/11 không dám hạ cron này xuống 5 phút vẫn còn
  nguyên). Đã kiểm: lượt 13:38 UTC trả "0 rows" và không có HTTP. **Chưa thử được
  chiều có việc**, vì phải tạo một vận đơn thật. Nếu worker đổi điều kiện tìm việc
  thì phải sửa cổng ở đây theo.
- **`cron.job_run_details`** chưa từng được dọn: 162.590 dòng, 90 MB. Đã xoá phần
  cũ hơn 7 ngày (chủ app đồng ý) rồi `VACUUM FULL`, còn 9,7 MB; database giảm từ
  143 xuống 63 MB. Migration `202611121210_prune_cron_run_history.sql` thêm job
  `prune-cron-run-history-daily` (04:50 UTC) để bảng không phình lại.

## 2026-11-13 — Đặt lịch gặp chuyên viên (Google Meet)

Chủ app muốn có tính năng đặt lịch giống Hinge Health. Họ không muốn gọi video
trong app vì phải lo hạ tầng, nên mỗi chuyên viên có **một phòng Google Meet cố
định**. App chỉ lo phần đặt lịch, nhắc hẹn và đưa link. Schema và RPC nằm ở
`docs/backend.md` (mục specialists / appointments).

- **App**: `app/appointments/index.tsx` (lịch sắp tới / đã qua, nút "Vào phòng",
  "Huỷ lịch"); `app/appointments/book.tsx` (chủ đề → giờ → ghi chú). Có hai lối vào:
  nút lịch trên đầu `chat/human` và dòng "Lịch hẹn" trong Hồ sơ. Logic nằm ở
  `src/hooks/useAppointments.ts`.
- **Nhắc hẹn** chạy bằng thông báo hẹn giờ trên máy (`appointment-<id>-day`,
  `-soon`). Danh sách này được đối chiếu lại mỗi lần tải lịch hẹn, nên một lịch
  bị huỷ ở console sẽ tự gỡ nhắc lần tới khi app mở. Cách này không tốn request,
  không thêm polling hay realtime (egress là giới hạn của gói free).
- **Link Meet** chỉ được trả qua `appointment_join_url`, từ 10 phút trước giờ hẹn
  tới 30 phút sau khi buổi kết thúc. Phòng cố định vẫn an toàn vì người ngoài phải
  gõ cửa và được chuyên viên duyệt vào.
- **Thông báo cho CSKH**: khi khách đặt hoặc huỷ, một dòng "📅 …" được ghi vào thread
  chat của khách, rồi app gọi `dispatch-push`. Không cần kênh mới.
- **Đã thử trên production** trong transaction có rollback, không để lại dòng nào:
  - mở giờ (4 buổi; mở lại lần hai được 0);
  - đặt lịch, bị chặn đặt lần hai (`already_booked`), chưa tới giờ thì chưa lấy
    được link (`room_not_open_yet`);
  - người khác không xem, không cướp, không huỷ được lịch của khách
    (`slot_taken` / `not_yours`), khách không tự mở giờ được (`staff_only`);
  - xoá giờ đang có người giữ thì không xoá được, giờ trống thì xoá được;
  - huỷ lịch thì giờ đó trống lại;
  - App Review đặt được nhiều lịch, lấy link lúc nào cũng được, và thấy 10 giờ
    tạo sẵn khi chưa ai mở giờ.
- **Chưa thử**:
  - giao diện console (cần đăng nhập Google);
  - giao diện app trên simulator (cần một chuyên viên thật đã mở giờ trên
    production);
  - link Meet trên trình duyệt Android, chưa kiểm khách vào được mà không cần app.
- **Cần một bản build** cho app (không có OTA).

**Bổ sung cùng ngày: giờ trống tự sinh.** Chủ app không muốn tự mở giờ, nên mỗi
chuyên viên có lịch làm việc cố định hằng tuần (`specialist_weekly_hours`). Cron
`fill-appointment-slots-daily` (00:05 VN) sinh giờ trống cho 14 ngày tới, mỗi
ngày chỉ sinh một lần, nên giờ đã rút trong console không bị sinh lại. Bác Long
(tài khoản hoankenny2002) làm 8–12, 13:30–17 và 20–23, từ thứ Hai tới Chủ nhật,
mỗi buổi 20 phút, nghỉ 10 phút, tức 21 giờ trống mỗi ngày. Lần chạy đầu tạo 288
giờ trống, khách thấy 286 (hai giờ còn lại rơi vào trong vòng một tiếng tới). Console
chưa có màn sửa lịch cố định.

**Chạy thử trên simulator (iPhone 17 Pro Max, bản Release).** Đặt lịch T7 14/11
08:00 rồi huỷ bằng một tài khoản khách thường. Các bước đều đúng:
- thẻ "Sắp tới" hiện đúng;
- nút vào phòng mờ, ghi "Phòng mở lúc … 07:50";
- nút "Đặt lịch mới" ẩn khi đang có lịch;
- huỷ xong thì lịch thành "Đã huỷ" và giờ đó trống lại;
- hai dòng 📅 hiện trong chat.

Sửa ba chỗ:
- Màn đặt lịch từng in cả ~300 ô giờ một lúc, đẩy nút xác nhận xuống tít dưới. Giờ
  nó là một hàng ngày lướt ngang, bên dưới là giờ của ngày đang chọn.
- Đặt xong, app quay về danh sách lịch hẹn (`router.dismissTo('/appointments')`)
  thay vì `back()`.
- Mục "Đã qua" đổi thành "Lịch sử", vì một lịch đã huỷ của ngày mai không phải là
  "đã qua".

Hai chỗ sửa sau chưa được xem lại trên simulator.

**Chỉnh thêm cùng ngày (theo yêu cầu chủ app):**
- **Giờ trống mở trước 7 ngày**, không còn 14. Cron gọi `fill_appointment_slots(7)`;
  các giờ trống của ngày 8–14 đã sinh trước đó được thu lại.
- **Màn đặt lịch:**
  - ô chọn ngày có hai dòng: "Hôm nay"/"Ngày mai"/thứ, rồi ngày;
  - giờ chia nhóm Sáng/Chiều/Tối;
  - dòng nhắc "Chọn chủ đề và giờ để đặt lịch." dưới nút xác nhận khi nút còn mờ.

  Đã xem trên simulator.
- **Thông báo đặt lịch** chỉ về khanha1k59: server gửi qua trigger và
  `notify-staff-alert`, không đi qua app nữa. Khách tự huỷ giờ cũng có thông báo,
  trước đây không ai nhận. Đã thử gửi thật bằng lịch thử đã huỷ: server báo `sent: 6`,
  tức sáu máy của tài khoản đó.

**Nhắc chuyên viên, bỏ nhắc khách 24 giờ, tự rà lỗi (cùng ngày).**
- **Nhắc chuyên viên** "⏰ 15 phút nữa có lịch hẹn" tới những người trong
  `appointment_notify_recipients`. Cron chạy mỗi phút bằng SQL thuần; chỉ khi có buổi
  sắp tới mới gọi HTTP, và mỗi buổi chỉ nhắc một lần (`staff_reminded_at`).
- **Khách chỉ được nhắc 15 phút trước.** Bỏ nhắc 24 giờ.
- **Các lỗi tìm được khi tự rà:**
  1. Nút "Vào phòng" không tự sáng khi tới giờ. Giờ nó cập nhật mỗi 20 giây khi màn
     đang mở.
  2. Nhân viên huỷ lịch nhưng máy khách vẫn nhắc. Giờ app hỏi lại server mỗi khi
     được mở lại, nhưng chỉ khi máy có lời nhắc đang chờ.
  3. Bấm thông báo lịch hẹn trên máy nhân viên không đi tới đâu. Giờ nó mở danh
     sách hội thoại.
  4. Giờ của chuyên viên chưa có link Meet vẫn đặt được. Giờ không hiện và cũng
     không đặt được.
  5. `book_appointment` cho đặt giờ chỉ còn vài phút, hoặc giờ của chuyên viên đã
     tắt. Giờ phải đặt trước ≥30 phút, chuyên viên phải đang bật.
- **Bẫy plpgsql:** `if x <= now() + case when … then … end then` báo lỗi cú pháp, vì
  plpgsql coi `then` của `case` là `then` của `if`. Phải tách ra một biến riêng.
- **Thử thật:** đặt rồi huỷ một lịch thử (17e04832). Ba thông báo đặt, nhắc và huỷ
  đều về khanha1k59, mỗi lần `sent: 6`.

### 2026-11-13 — Home shows the specialist visit

The owner, signed in as a customer, found nothing about booking on Home; the
only ways in were Hồ sơ and the chat header. `GlassAppointmentCard`
(`src/components/home/GlassAppointmentCard.tsx`) now sits under the Apple
Health card:

- **No visit booked**: "Gặp chuyên viên", one line on what a visit is, and an
  "Đặt lịch mới" button straight to `/appointments/book`.
- **A visit booked**: "Lịch hẹn sắp tới", "Ngày mai · 16:30", the topic and the
  specialist. Once the room is open (10 minutes before) a "Vào phòng" button
  joins from Home without going through the list.

It follows the stack's rules: no card surface, rows revealed with `Reveal`,
and nothing rendered until `my_appointments` has answered (rule 10). Cost: one
`my_appointments` call per Home mount (cached 60s); the 30s timer only re-reads
the clock and runs only while a visit is booked. `daysFromToday` moved from
the booking screen into `useAppointments.ts`, next to the new `formatDayNear`.

### 2026-11-13 — The room closes 5 minutes after a visit

Every customer joins the same Meet room (one specialist, one link), so the old
30-minute tail let the previous customer knock in the middle of the next
visit. Owner's call: 5 minutes. `appointment_join_url`
(`202611131700_room_closes_five_minutes_after.sql`) and `ROOM_CLOSES_AFTER_MS`
change together; past the window the RPC now raises `room_closed` ("Buổi hẹn
này đã kết thúc…") instead of the misleading `room_not_open_yet`. An older
build still lists the visit as upcoming for 30 minutes after it ends, but the
server is the real gate, so "Vào phòng" fails there with a generic error.

### 2026-11-13 — The slot list uses the same 30-minute lead as booking

`open_appointment_slots` hid every slot starting within the next hour, while
`book_appointment` accepts anything 30 minutes out, so at 15:14 the owner saw
16:30 as the first free time although 16:00 was bookable.
`202611131800_slot_list_matches_booking_lead.sql` makes it 30 minutes in both.
Server-only, no build. Booking that close means the 2-hour cancel cutoff has
already passed; the customer messages the specialist instead.

## 2026-11-14 — Splash rút gọn kết bằng "TheraAI Engine", không còn logo

Chủ app yêu cầu: sau quả cầu AI, bản rút gọn (mọi lần mở từ lần thứ hai)
không hiện logo + "TheraHOME" nữa mà hiện dòng **TheraAI Engine**, bên dưới
là tagline "Vận động trị liệu và hơn cả thế nữa".

- `AppSplashScreen.tsx`: khi `!timeline.cinematic`, khối thương hiệu là
  `styles.brief` — hai `RevealText` xếp dọc, căn giữa quanh `CENTER_Y`. Bản
  đầy đủ (lần mở đầu tiên) **không đổi**, vẫn kết bằng logo TheraHOME, và
  màn tĩnh của Reduce Motion cũng vậy.
- **Màu chữ**: mỗi chữ cái một màu, chạy từ xanh → chàm → tím của chính quả
  cầu (`splashColors.orb.blue/violet/pink`, trộn bằng `mixHex`), nên không
  thêm token mới. Không dùng masked-view gradient vì mask là một tấm ảnh,
  chữ sẽ không hiện lần lượt từng chữ được.
- **Chuyển động**: chữ hiện từng chữ cái (36ms/chữ, trồi 16pt), tagline theo
  từng từ; cả khối tiến nhẹ về phía người xem rồi **đứng yên ở scale 1** (chữ
  giữ ở scale khác 1 bị mờ — bài học 2026-11-12), cuối cùng nhấc lên 10pt và
  tan. Mốc thời gian `BRIEF` giữ nguyên, tổng vẫn 3,75s.
- Xem lại: `therahome://dev/splash?cut=brief`; clip ở
  `previews/splash-2026-11-14/`. **Cần build mới** mới lên máy thật.

**Sửa tiếp cùng ngày (2026-11-14), sau khi chủ app xem trên máy thật:**

- **Màn chờ gốc của iOS vẫn còn logo.** `app.json` đã bỏ `image` của
  `expo-splash-screen` từ 2026-11-10, nhưng thư mục `ios/` (bị gitignore,
  build bằng xcodebuild trực tiếp) chưa prebuild lại nên
  `ios/TheraHOME/SplashScreen.storyboard` vẫn giữ `SplashScreenLogo`. Đã gỡ
  bằng tay imageView + constraints + resource; prebuild lần sau sẽ sinh ra
  đúng như vậy. **Android chưa đụng**: `styles.xml` vẫn trỏ
  `windowSplashScreenAnimatedIcon` vào `splashscreen_logo`.
- **Chữ mờ rồi mới nét.** Do scale: mỗi chữ cái vào từ 0.92 và cả khối từ
  0.94. `RevealText` có prop `crisp` (không scale, chỉ trồi + hiện dần), bản
  rút gọn dùng nó và `briefStyle` chỉ còn `translateY` + opacity.

## 2026-11-28 — Staff trả lời khách ngay trong app khách

Chủ app: hoankenny2002@gmail.com và khanha1k59@gmail.com (cả hai
`account_type='normal'` nhưng có dòng `web_access_contacts` roles
admin+cskh) muốn phần chat trên điện thoại là danh sách hội thoại như trên
console, để trả lời khách mà không phải mở web.

Danh sách (`/chat/admin-conversations`, `AdminThreadsList`) đã có sẵn, nhưng
chỉ linh vật ở Trang chủ dẫn tới nó. Giờ mọi lối vào đều dẫn tới:

- `HomeMascot` tự gọi `useIsStaff`, nên linh vật ở Lộ trình / Cửa hàng /
  Cộng đồng (vốn truyền `isStaff={false}`) cũng hiện "Chat · Danh sách hội
  thoại".
- `app/chat/human.tsx` là cổng: staff bị `Redirect` sang danh sách (chờ
  `current_web_roles` xong rồi mới quyết định, để staff không
  get-or-create một thread của chính mình). Bao luôn Trợ giúp, push `chat`,
  hộp thông báo, ShareStoryModal, nút nhắn chuyên viên ở màn đặt lịch.
- Trợ giúp (`app/profile/help.tsx`) đổi nhãn thành "Chat · Danh sách hội
  thoại" cho staff.

Không cần migration. Trợ lý AI vẫn mở bình thường cho staff.

## 2026-11-28 — Đơn hàng có thông báo riêng cho staff (chưa deploy)

Đơn #A4441FFC lúc 08:15 không thấy trong "Việc đang chờ". Nguyên nhân:
`place-app-order` đổi tiêu đề dòng `staff_alerts` (kind 'chat', dedupe =
thread) mà trigger tin nhắn vừa tạo thành "Đơn hàng mới". Dòng đó dùng chung
với mọi tin nhắn sau của khách: 37 giây sau, `raise_staff_alert` ON CONFLICT
ghi đè title/body thành "<tên> nhắn tin", rồi câu trả lời của chuyên viên
đóng nó (`handled_at`). Đơn trước đó không bị vì khách không nhắn thêm.

Sửa (`supabase/functions/place-app-order/index.ts`): đơn có dòng riêng,
dedupe `order:<orderId>`, không gộp với chat, không tự đóng khi trả lời —
staff tự tích. Dòng chat do chính tin nhắn đơn hàng sinh ra (event_count 1,
created_at ≥ message) bị xoá để không thành hai mục. Push lên điện thoại
vẫn như cũ: `dispatch-push` mode chat `alert: 'order'` gửi tới
`staff_user_ids()` (khanha1k59, hoankenny2002, support@, cskh01) — lúc
01:15:10 UTC nó trả 200.

Push token đi theo máy, không theo tài khoản (`register_push_token` gán lại
cho người đang đăng nhập): iPhone của chủ app đang đăng nhập tài khoản khách
nên token của hoankenny2002 chỉ còn một dòng iOS cũ từ 2026-08-21.

(Đã deploy `place-app-order` v6 ngày 2026-11-28 sau khi chủ app đồng ý.)

## 2026-11-29 — Rà soát trước khi gửi 1.0.4 (53)

Rà mọi thứ thêm từ 1.0.3 (build 51) và chạy thử trên simulator + database
(transaction rollback). Hai lỗi:

- Push lịch hẹn từ `notify-staff-alert` mang `data.type: 'appointment'`,
  giống nhắc 15 phút cục bộ của khách. Người nhận (khanha1k59, hoankenny2002)
  là tài khoản hai vai trò, sống trong shell `(tabs)`, nên bấm push mở
  `/appointments` của chính họ — trống. Giờ phân biệt bằng identifier: nhắc
  cục bộ là `appointment-…`, còn lại là push gửi staff → mở
  `/chat/admin-conversations`.
- Ba icon ở màn tập gắn cứng `#fff` → `homeGlassColors.text`.

`appointment_notify_recipients` có thêm hoankenny2002 (migration
202611291000). Bẫy khi QA: chạm `simctl` tức thời bị ScrollView nuốt ở màn
đặt lịch — giữ 0,15 s thì ăn; ngón tay thật không bị.

## 2026-11-29 — Video mẫu "Tập cùng chuyên viên" lưu trên máy (1.0.5, build 54)

Egress: màn tập tải lại clip mẫu (bucket riêng `exercise-reference`, URL ký)
mỗi lần mở; Android tải hai lần (player + `stagefright` làm ảnh xem trước).
URL ký khác nhau mỗi lần nên CDN không cache được. 28/11: 259 MB riêng clip
trong 24 giờ (21/11: 15 MB, 25/11: 54 MB) — đà đó là 7–8 GB/tháng, quá 5 GB
của gói free.

`src/lib/clipCache.ts`: sau khi ký URL thành công (cổng gói cước giữ nguyên),
`useExerciseReference` tải clip một lần vào `Paths.cache/exercise-clips/`
(tên file mang `updated_at`, tải vào `.part` rồi mới move, xoá bản cũ của
cùng clip) và trả `file://`. Player và ảnh xem trước đọc file. Lỗi gì cũng
rơi về URL ký như trước. Đo trên simulator: lần đầu 1 request 4,2 MB, lần
sau chỉ 2 request ký 395 B.

Bản 1.0.3/1.0.4 vẫn tải như cũ cho tới khi khách cập nhật; Android cần
build riêng mới có bản sửa.

## 2026-11-30 — "Dùng thử miễn phí": phễu cho người tải app mà chưa mua máy

Số liệu ngày 30/11: 225 trên 745 tài khoản khách chưa từng kích hoạt. Chỉ
khoảng 8–50 người cài app trước rồi mới mua. Người chưa kích hoạt vào app
gần như không có gì để dùng. Chủ máy lấy ý từ video "Build to Own" của Sơn
Piaz (đoạn "trang đầu phễu miễn phí"): cho một thứ miễn phí nhưng có giá trị
thật, rồi mới dẫn sang sản phẩm chính.

**Lối vào và hành trình (đã sửa theo góp ý của chủ máy cùng ngày):**
- Nút **"Dùng thử"** nằm ngay dưới "Xác nhận và mở khoá lộ trình" trên thẻ
  khoá ở tab Lộ trình, chỉ với `neck-plus`. Không ghi chữ "miễn phí", vì
  khách có bị bắt đăng ký gì đâu.
- Bấm nút sẽ tạo dòng `trial_progress` (`useStartTrial`). Từ đó tab Lộ trình
  tự hiện `TrialRoadmap` gồm 7 bài tập, **mở hết, tập bài nào trước cũng
  được**. Bên dưới là `ProductActivateCard compact` ("Đã có máy
  TheraNECK+?"), để ai đặt hàng sau vẫn kích hoạt được ngay tại chỗ.
  Thoát ra rồi quay lại vẫn thấy bài tập, không còn rơi về màn nhập số
  điện thoại/email.
- Mỗi bài mở `app/train/[dayId].tsx` với param `trialDay`. Một buổi chỉ tính
  là xong khi camera đo được người (`frames > 0`).
- **Kiểm tra cổ 2 phút** (`/trial/check`) là tuỳ chọn, không phải cổng bắt
  buộc. Lần đầu lấy điểm gốc, các lần sau (`kind=final`) so trước/sau.
  Cách tính điểm ở `src/lib/neckCheck.ts`, test bằng `npm run test:neck`.
- Thẻ giới thiệu máy (`TrialOffer`) chỉ hiện **sau khi khách đã tập ít
  nhất 1 bài**, và ở cuối màn kiểm tra lại. Giá ghi đúng giá phải trả,
  không gạch giá cũ; nút ở dạng phụ. Đơn đi qua `OrderFormModal` +
  `place-app-order` có sẵn. Không giới thiệu trợ lý AI trong luồng này.
- `app/activate.tsx` có thêm link "Chưa có máy? Đặt mua TheraNECK+".

**Camera không cần đổi RLS.** Trên production, `exercise_references` và
bucket `exercise-reference` đã cho mọi tài khoản đăng nhập đọc. Repo vẫn
còn bản policy "with a plan" ở `202610171000`, nhưng production đã được nới
bằng tay sau đó. Lối vào duy nhất trước đây là `LiveFormCard` trên màn ngày,
mà người chưa kích hoạt không vào được.

**Backend (`202612011000_free_trial_funnel.sql`):**
- `trial_progress`: một dòng mỗi người, `day_log` jsonb.
- `app_events`: client chỉ được insert, chỉ staff đọc.
- `baseline_limits()`: 2 → 10 tin chat AI/ngày cho mọi tài khoản chưa có
  gói, kể cả chủ máy.
- `trial_funnel_overview()`: đếm số người ở từng bước, dùng cho thẻ "Phễu
  dùng thử miễn phí" ở Dashboard WEB.
- `dispatch-upsell-campaigns` có thêm target `unactivated` (form Upsale trên
  WEB đã có lựa chọn này), để mời những người cũ.

**Egress:** không polling, không realtime. Mỗi bước chỉ ghi một sự kiện
(`logEvent` khử trùng lặp theo phiên). Clip đã được cache trên máy từ bản
1.0.5.

**Còn chờ:** chủ máy duyệt 7 động tác (`TRIAL_DAYS` trong
`src/hooks/useTrial.ts`, mặc định là ngày 1–7 của TheraNECK+).
Migration và `dispatch-upsell-campaigns` (v32) đã lên production ngày
2026-11-30. App cần build mới (1.0.6) thì khách mới thấy.

## 2026-12-01 — Trợ lý AI được nạp kiến thức thật (hết bịa Bluetooth)

Rà tin nhắn khách cho thấy trợ lý AI đang bịa: "vào mục Thiết bị, ghép
nối Bluetooth", "chọn chế độ Thư giãn cổ", "app hiện màu xanh". App và máy
không có chức năng nào như vậy. Prompt cũ (`ai_prompts`, ngày 2026-08-19)
chỉ có 1.300 ký tự, không có kiến thức nào về máy hay app, nên model tự đoán.

**Prompt mới** nằm ở `supabase/ai/system_prompt_vi.md`. Đây là bản gốc, sửa
file rồi chép vào `ai_prompts.system_prompt` (hoặc sửa ở WEB → AI Prompts).
Bản cũ để ở `system_prompt_vi.before-2026-12-01.md` để khôi phục khi cần.

Nguồn kiến thức:
- **Cách dùng máy:** video hướng dẫn chính thức (youtu.be/IWU8t7Z0Tnk) và
  các câu trả lời trước đây của CSKH trong `chat_messages`:
  - xung điện mức 1–2, tối đa khoảng 3; nhiệt khoảng mức 3; rung tuỳ chọn;
  - máy tự tắt sau khoảng 15 phút;
  - pin yếu thì rung yếu và đèn nháy, không có tiếng bíp.
- **Chỗ bấm trong app:** bản đồ tính năng đọc từ code, nhãn lấy đúng từ
  `src/lib/i18n.ts`.
- **An toàn:** danh sách chống chỉ định xung điện và các dấu hiệu phải dừng.

Quy tắc quan trọng nhất trong prompt: chỉ trả lời theo tài liệu; không chắc
thì nói thật và chỉ khách sang "Đội ngũ hỗ trợ TheraHOME". Nhãn nút đó lấy
đúng từ app, vì nhãn cũ "Chat với Chuyên gia" không tồn tại.

**`chat-ai-reply` (v42):**
- Thêm khối THÔNG TIN NGƯỜI DÙNG: tên, đã kích hoạt chưa, hôm nay là ngày
  mấy, đã tập bao nhiêu ngày, điểm đau gần nhất.
- `temperature: 0.3`.
- Tin báo hết lượt và tin lỗi giờ chỉ đúng nút "Cần hỗ trợ trực tiếp? Chat
  với đội ngũ TheraHOME".

**Đã thử trên simulator (test11):**
- "Đổi lịch nhắc tập" → đúng đường Hồ sơ → "Nhắc nhở tập luyện" → "Giờ
  nhắc nhở".
- Hỏi về nút xung điện và Bluetooth (gõ không dấu) → đúng 3 chế độ, nói rõ
  máy không có Bluetooth.

**Lưu ý:**
- Prompt khoảng 4–5 nghìn token mỗi lượt. Nếu chat AI tăng mạnh, cần xem
  giới hạn token/ngày của Groq.
- Khi bản 1.0.6 có "Dùng thử" lên store, nhớ thêm mục đó vào prompt. Hiện
  đã cố ý bỏ ra để AI không chỉ khách tới nút họ chưa có.

## 2026-12-02 — Mã giới thiệu "Mời bạn bè" (code xong, chưa lên production)

**Luồng:**
- Hồ sơ → **"Mời bạn bè"** (`app/profile/referral.tsx`). Màn này hiện:
  - mã riêng `TH` + 4 ký tự (bỏ 0/O/1/I để đọc qua điện thoại không nhầm), nút "Sao chép" và "Chia sẻ mã" (link App Store và Google Play);
  - số người đã nhập mã / đã đặt hàng / đã nhận hàng;
  - danh sách ưu đãi;
  - ô "Bạn được bạn bè giới thiệu?";
  - thể lệ.
- Form đặt hàng (`OrderFormModal`) có ô "Mã giới thiệu" cho khách mới, và dòng giảm giá trong tổng tiền.

**Quy tắc** (toàn bộ nằm trong database, `202612021000_referral_codes.sql`):
1. Mỗi tài khoản có một mã.
2. Mã chỉ nhập một lần; không nhập mã của chính mình; không nhập ngược mã của người mình đã giới thiệu.
3. Chỉ khách mới được nhập mã: tài khoản tạo dưới 30 ngày, chưa kích hoạt máy, chưa có đơn trong app (tài khoản review được bỏ qua điều kiện này).
4. Người được giới thiệu giảm 50.000đ cho đơn đầu tiên đặt trong app. Mức tiền là `app_config.referral_friend_discount_vnd`.
5. Khi CSKH đổi đơn sang "Đã giao", người giới thiệu nhận voucher 50.000đ (`referral_reward_vnd`):
   - dùng được từ ngày giao + 14 ngày;
   - hạn 180 ngày;
   - tự trừ vào đơn sau, mỗi đơn một ưu đãi.
6. Không thưởng khi:
   - số điện thoại trên đơn trùng số của người giới thiệu;
   - người giới thiệu đã nhận quá 10 voucher trong tháng.
7. Huỷ đơn:
   - đơn huỷ trước khi giao → người được giới thiệu giữ lại ưu đãi của mình;
   - đơn huỷ sau khi giao → voucher của người giới thiệu bị huỷ;
   - đơn có dùng voucher bị huỷ → voucher được trả lại cho chủ.
8. Tiền thưởng/giảm giá hiện chỉ áp dụng cho thị trường VN.

**Kỹ thuật:**
- Giảm giá do `apply_referral_to_order()` quyết định. `place-app-order` gọi hàm này ngay sau khi tạo đơn; hàm khoá dòng nên một voucher không thể bị dùng hai lần.
- Thưởng và huỷ thưởng do trigger `referral_on_order_status` trên `app_orders` xử lý.
- WEB → Đơn hàng hiện thêm các dòng ưu đãi giới thiệu. Trang này đọc cột mới, nên **chỉ deploy WEB sau khi migration đã chạy**.

**Chưa làm:** đơn Shopify (web) chưa gắn được mã giới thiệu; mới áp dụng cho đơn đặt trong app.

### Cập nhật cùng ngày (2026-12-02): link mời, chỉ người chia sẻ được thưởng

Chủ máy đổi ý tưởng: thay vì mã giảm giá cho bạn bè, giờ là link kiểu
affiliate và **người chia sẻ (A)** nhận thưởng. Migration
`202612021400_referral_links_reward_the_sharer.sql` (đã chạy trên production,
đã test toàn bộ luồng trong một transaction rồi rollback).

**Luồng:**
- Hồ sơ → "Mời bạn bè" → "Chia sẻ link". Link có dạng
  `ad.therahomeai.com/moi/<mã>` (TheraHOME-WEB `app/moi/[code]`).
- **Nhận ra B đến từ link của A**, theo thứ tự:
  1. Android: Google Play install referrer (`therahome_ref=<mã>`).
  2. iPhone: trang mời sao chép `TheraHOME <mã>` khi B bấm nút App Store; app đọc clipboard **một lần** với tài khoản mới tạo dưới 1 ngày.
  3. Không có hai cách trên: trùng mạng trong 48 giờ. So bằng SHA-256 của IP, lưu 7 ngày.
  4. B tự nhập mã trong màn "Mời bạn bè".
  - Toàn bộ do `referral_on_signin` xử lý; app gọi một lần mỗi phiên sau khi đăng nhập (`src/lib/referralSignin.ts`).
- **B tạo tài khoản hợp lệ** → A nhận voucher "join": 100.000đ cho combo/máy, hoặc 50.000đ cho gối/miếng dán.
- **B mua hàng** → A được chọn: voucher 200.000đ / 100.000đ, hoặc quà miếng dán + gel. Tính là "mua" khi:
  - đơn đặt trong app của B chuyển sang Đã giao, hoặc
  - B kích hoạt máy (`user_programs` insert), tức là đã mua ở kênh bất kỳ.
  - Chọn quà sẽ tạo một đơn 0đ trong `app_orders` và một staff alert `gift:<id>` cho CSKH.
- Voucher tự trừ vào đơn đặt trong app, mỗi đơn một voucher. Mức trừ tuỳ sản phẩm: danh mục `is_primary` (máy/combo) trừ theo giá máy, còn lại theo giá phụ kiện.
- Bạn bè (B) không còn được giảm giá: `referral_friend_discount_vnd = 0`.

**Chống gian lận:**
- B phải là tài khoản mới dưới 30 ngày và chưa là khách hàng.
- Điện thoại chưa từng đăng nhập TheraHOME (`user_devices`; Android ID / identifierForVendor).
- Tối đa 10 voucher mỗi loại mỗi tháng cho một người.
- Không thưởng khi đơn dùng số điện thoại của A.
- Đơn bị huỷ → huỷ thưởng.

**Các mức tiền** nằm trong `app_config`: `referral_join_*`, `referral_order_*`, `referral_gift_label`.

### Cập nhật lần 3 (2026-12-02): thưởng ngay khi đặt hàng, voucher dùng được luôn

Theo yêu cầu chủ máy. Migration `202612021800_referral_reward_on_order.sql`, sau đó vá thêm `referral_name_fallback_fix` trên production.

**Nhận thưởng:**
- B đặt đơn trong app → A nhận thông báo và được chọn quà **ngay lúc đó**, không chờ đến khi đơn giao (`apply_referral_to_order`).
- Voucher gấp đôi dùng được luôn, không phải chờ 14 ngày.

**Đơn của B bị huỷ:**
- A chưa dùng quà → quà bị thu lại; đơn sau của B sẽ cho A quà lại.
- A đã dùng hoặc đã chọn nhận quà → giữ nguyên, lượt giới thiệu đóng lại.

**Màn đặt hàng** có băng xanh "Bạn có voucher giới thiệu bạn bè, đơn này được giảm thêm …" ngay dưới sản phẩm.

**Lời văn:** viết lại toàn bộ chữ trong luồng mời bạn cho tự nhiên hơn. Tên quà đổi thành "bộ miếng dán nóng + gel".

## 2026-12-03 — Claude writes the AI copy

- **Model:** every AI call goes through `supabase/functions/_shared/claude.ts` (Claude Opus 5.5, effort `low`, `ANTHROPIC_API_KEY` secret set by the owner; $100/month API credit). No key or any failure returns `null` and the caller falls back to its old fixed copy. Each call logs `claude <label>: in= cache_read= out=` so spend can be read from the function logs.
- **chat-ai-reply** (v45): Groq/Llama replaced. Reads up to 3 recent photos from `chat-attachments` (signed URL), never sends name/email/phone. `SEND_PROGRESS_CONTEXT` sends programme day, trial exercises and the last 5 discomfort scores — it was switched on only after privacy policy §5.1 named Anthropic and listed that data.
- **dispatch-weekly-reports** (v3): recipients from `weekly_report_candidates()` (anyone active in 14 days + subscribers + review), 15 customers per Claude request, 60 per run; cron `*/10 1-2 * * 1` with `system_key = weekly_report:<ISO week>` so later runs pick up the rest.
- **send-winback-notifications** (v30): first time in the repo. Personal title/body for candidates with a push token, 20 per request; MILESTONES is the fallback.
- **neck-check-insight** (v1, new): `{kind}` only; answers are read from `trial_progress` and the text is cached in `*_insight` / `*_insight_for`.
- **App (needs a build):** photo button in the AI chat; AI note under the neck check result (fixed tips while loading or on failure); AI consent reworded and versioned (`aiConsentV2Accepted`) so everyone agrees to the new wording once.
- **Privacy:** §5.1 of `src/lib/legalContent.ts` and `TheraHOME-WEB/src/lib/appLegalContent.ts` (kept identical) now describe each feature's data. Any new AI feature that sends new data must be added there first.

## 2026-12-03 — RAG knowledge base for the AI assistant

- **Live prompt** (`ai_prompts`) is now the short core: `supabase/ai/system_prompt_core_vi.md` (4,189 chars): how to answer, accuracy rules, when to look things up, safety, the app map. The old full prompt stays in `system_prompt_vi.md` as the source the split is generated from (`python3 -I scripts/split-ai-prompt.py` writes the core file and `knowledge_seed.sql`). To roll back, put `system_prompt_vi.md` back into `ai_prompts`; the tools do no harm with a full prompt.
- **ai_knowledge**: searched by `search_ai_knowledge(query, limit)` (service role only): accent-insensitive (`ai_norm` = unaccent + đ→d), OR'd prefix full-text plus trigram `word_similarity`. Only `published` rows. Seeded with 20 prompt sections (source `prompt`), FAQs, articles and the VN store items.
- **chat-ai-reply v46** runs a tool loop (`_shared/claude.ts → askClaudeWithTools`, at most 3 rounds, last round `tool_choice: none`). Tools are in `_shared/knowledge.ts`: `search_knowledge` (logged to `ai_reply_sources`) and `report_gap` (→ `ai_knowledge_gaps`).
- **learn-from-support**: Sunday 20:00 UTC cron. Reads support chats since `ai_learning_cursor`, masks emails/phones/long digit runs, and inserts `draft` entries with `review_note` (what the team said). The first run on 2026-12-03 produced 5 drafts from 15 conversations.
- **ai-knowledge-test** (staff only) backs the "Hỏi thử" box in Admin → AI; it saves nothing.
- **Admin → AI** (web `AIKnowledgePanel`): test box, Đã duyệt / Chờ duyệt / Lưu trữ lists with edit/publish/archive, unanswered questions.
- **Vector search (Voyage)** was deliberately deferred: add a vector column + embedding when the knowledge base grows to hundreds of entries or gaps show misses on existing entries. That also needs a privacy policy §5.1 line for the new processor.

## 2026-12-04 — OTA updates installed; day lessons can play from Mux and record how much was watched

**State when written: code done, NOT live.** The migration WAS applied later
the same day (owner's go-ahead; RPC checked in a rolled-back transaction),
no video is on Mux yet (needs the owner's Mux account + the original files),
and none of it is in a build.

- **ORDER MATTERS.** `usePrograms.ts` now selects `mux_playback_id_*` from
  `program_days`. A build made from this code against a database WITHOUT the
  migration fails that query and the Roadmap shows its error state. Apply
  `202612041000_lessons_play_from_mux_and_record_how_much_was_watched.sql`
  BEFORE any build. Old builds are unaffected either way (they name their
  columns).
- **OTA**: see `docs/ota-updates.md`. `expo-updates` is a native module, so
  it only exists from the next store build on. `npx expo prebuild` was run
  for it; that regenerates `ios/` and `android/` from scratch (they are
  git-ignored, so prebuild treats them as disposable): Pods reinstalled,
  pbxproj version numbers put back by hand, `android/local.properties`
  rewritten. The Android manifest's `screenOrientation` went from a stale
  `portrait` to `unspecified`, matching `app.json` since 2026-11-28 — the
  portrait lock is the root Stack's `orientation: 'portrait'`.
- **Mux player**: `src/components/day/MuxLessonPlayer.tsx` (expo-video on an
  HLS stream, native controls, poster from `image.mux.com`). A day uses it
  when `resolveMuxPlaybackId()` (`src/lib/lessonWatch.ts`) returns an id;
  otherwise the YouTube embed, unchanged. A Mux stream that errors falls
  back to the day's YouTube link. Clearing the column is the off switch.
- **Watch tracking**: `day_video_watch`, one row per customer per day —
  10-second slices seen (`buckets`), `watched_sec`, `watched_pct`,
  `last_position_sec` (the player resumes there), `sessions`. Written by
  `record_day_video_watch` on pause / end / app backgrounded / screen closed
  and once a minute while playing (~30 requests for a 28-minute lesson; see
  the egress note of 2026-11-03 before making it chattier). Staff (admin,
  cskh) can read every row. Mux days only; YouTube days record nothing.
  **A day still counts as done on the first second of playback** — that rule
  was not changed; `watched_pct` is what would let it be.
- **Uploading**: `node scripts/mux-upload.mjs neck-plus 1 vn <file>` with the
  token in `.env.mux.local`; it prints the `update program_days …` line.
  Days 1–5 are 8 distinct videos across the three markets (VN 5; US/Malay
  share 3 of their own, and reuse VN for days 1 and 4) — inside the Mux free
  plan's 10.
- **Live data (2026-12-04)**: days 1–5 VN uploaded (Mux environment the
  owner chose, basic quality, 270p–1080p ladders) and `mux_playback_id_vn`
  set for neck-plus days 1–5. US/Malay untouched (owner: VN first). The day 4
  download had five stretches with no video frames (largest 110 s, audio
  intact) and Mux rejected it ("Video packet gap too long"); it was
  re-encoded to H.264 at a constant 30 fps (holds the last frame through the
  gaps) and that copy is what is on Mux. The rejected asset is still listed
  as `errored` in Mux. Checked on the iOS simulator with
  uitester@thera.local: poster, playback, day marked done, 52 s played →
  50 s credited, reopening resumed at 52 s and counted a second session.
- **Not done**: no screen in the web console shows `watched_pct` yet; the
  Admin lesson form has no Mux field (set the column by SQL); the privacy
  policy does not name Mux or Expo as processors.


## 2026-12-04 — Popup "Mời bạn bè" không còn hiện ngay sau khi cài app

Chủ app báo: vừa tải app về đã thấy popup giới thiệu, trong khi phải sau ngày 1 mới hiện.

- **Nguyên nhân:** mốc tính giờ lấy ngày sớm hơn giữa "lần mở đầu tiên trên máy này" và "ngày tạo tài khoản". Vì vậy một tài khoản cũ đăng nhập trên máy mới, hoặc sau khi cài lại app, thấy popup ngay ở màn đầu tiên. Lần mở đầu tiên còn chưa kịp được ghi ở lượt render đầu, nên chỉ còn ngày tạo tài khoản được tính.
- **Quy tắc mới** (`src/components/ReferralIntroPopup.tsx`): popup hiện khi có đủ cả hai điều kiện:
  - đã qua 24 giờ kể từ lần mở đầu tiên **trên lần cài này**;
  - lộ trình đã sang Ngày 2 trở đi.

  Popup vẫn chỉ hiện một lần cho mỗi lần cài app.
- Ngày tạo tài khoản không còn được tính.
- Người cập nhật từ bản chưa có popup: 24 giờ bắt đầu từ lần mở đầu tiên của bản mới.
- Ngày lộ trình lấy từ query `user_programs` đã có sẵn trong cache, nên không tốn thêm request.

## 2026-12-04 — Video Mux xoay ngang được để xem toàn màn hình

Chủ app báo: không xoay ngang được để xem to như với link YouTube. Sau đó báo tiếp: bấm phóng to thì video xoay rồi bật về dọc; xoay máy thì không có gì xảy ra. Họ yêu cầu rà kỹ mọi luồng.

**Cách hoạt động bây giờ** (`src/components/day/MuxLessonPlayer.tsx` + `app/day/[dayId].tsx`):
- Trước lần bấm phát đầu tiên, màn hình giữ dọc.
- Từ lần phát đầu tiên, màn Ngày xoay theo máy, kể cả khi đang tạm dừng.
- Xoay ngang thì video phủ kín màn hình, các phần khác ẩn đi, viền đen hai bên. Dựng dọc thì về trang bình thường, video vẫn chạy.
  - Đây là đổi bố cục bằng style, KHÔNG mở trình toàn màn hình của iOS. Gọi AVKit fullscreen giữa lúc đang xoay thì đến lần thứ hai ra màn hình đen không thoát được; log AVKit ghi "not in its view's window's view controller hierarchy".
- Nút phóng to của trình phát vẫn là toàn màn hình AVKit, tự quay ngang (`orientation: 'landscape'`). Dựng máy dọc thì thoát (`autoExitOnRotate`).
- Sau khi thoát toàn màn hình AVKit, trang bị ép dọc khoảng 0,7 giây, rồi mới xoay theo cách đang cầm máy.
- Coi như đã thoát toàn màn hình khi có `onFullscreenExit`, hoặc khi trang dọc trở lại sau khi đã ngang. Thoát giữa lúc đang xoay có thể làm mất sự kiện.

**Các lỗi đã gặp, kèm cách sửa:**
1. **iOS 16+ không đọc lại quyền xoay khi màn hình nới rộng nó**, nên xoay máy không có tác dụng gì.
   - Upstream `react-native-screens` chỉ gọi `setNeedsUpdateOfSupportedInterfaceOrientations` khi chính nó xoay.
   - Đã vá trong `patches/react-native-screens+4.26.2.patch`. Khi tạo lại patch phải thêm `--exclude '^android/(build|\.cxx)/'`, nếu không nó kéo theo 200k dòng build Android.
2. **Đổi tuỳ chọn orientation trong lúc toàn màn hình**: `enforceDesiredDeviceOrientation` xoay giao diện theo hướng đang cầm máy, nên toàn màn hình bật về dọc. Cách sửa: không đổi orientation trong lúc toàn màn hình.
3. **iPhone nằm ngang (956pt) vượt `TABLET_MIN_WIDTH` (700pt)**: `ScreenContainer` đổi từ "children trần" sang "children trong cột", React dựng lại cả màn hình và trình phát chạy lại từ đầu.
   - Cách sửa: prop `stableColumn`, luôn có lớp bọc, và `fullBleed` để bỏ cột 600pt.
   - Style "full" phải ghi rõ `width: '100%'` và `alignSelf: 'stretch'`.
4. **Khung video ngang chỉ rộng 782pt**: `aspectRatio: undefined` không gỡ được 16:9. Phải đặt hẳn `aspectRatio` bằng tỉ lệ cửa sổ.

**Đã thử trên simulator** (iPhone 17 Pro Max, xoay bằng lệnh):
- Chưa phát mà xoay: giữ dọc.
- Phát rồi xoay ngang: video phủ kín, nằm giữa.
- Dựng dọc: về trang, video chạy tiếp.
- Xoay ngang lần hai: vẫn phủ kín, không đen.
- Tạm dừng khi ngang rồi dựng dọc: đúng.

Chưa thử được trên simulator: nút phóng to, vì cú chạm giả lập không trúng control của AVKit. Nút này thử trên iPhone thật.

Nếu iPhone bật **Khoá hướng dọc**, iOS không báo xoay cho app nào, nên chỉ còn nút phóng to. YouTube cũng vậy.

HLS: cả 5 video có 4 mức chất lượng là 270p (~0,2 Mbps), 480p (~0,5), 720p (~1,0) và 1080p (~2,0). AVPlayer/ExoPlayer tự chọn mức theo tốc độ mạng.

## 2026-12-04 — Mux ngày 6–7 (VN); Supabase Logs Ingest/Query

- **Ngày 6** (`FGkgCtX5ER3bhAPCJyfhw01zixkdrzQIoGTQJx7V4Sbs`, 26,6 phút) và **ngày 7** (`kzYUNnMDm4mfigxyWSXSub5WgGFadiIzW2R00t3oryDo`, 26,5 phút):
  - đã lên Mux, mỗi bài 4 mức 270p–1080p;
  - đã ghi vào `program_days.mux_playback_id_vn` của neck-plus;
  - file gốc không có đoạn mất hình, nên không phải mã hoá lại như ngày 4.
  - Mux hiện có 8/10 video của gói miễn phí, kể cả bản ngày 4 bị lỗi.
- **Logs**, đo trong 24 giờ:
  - `edge_logs` khoảng 14.000 dòng/ngày, mỗi request API một dòng. Đây là phần nặng nhất.
  - `postgres_logs` khoảng 10.000 dòng/ngày, trong đó khoảng 95% là dòng "cron job N starting/completed" của 3 job chạy mỗi phút. `cron.log_statement` là cấu hình cấp server, không tắt được từ SQL.
  - Migration `202612041700_two_janitor_crons_every_5_minutes.sql` chuyển `expire-stale-calls` và `remind-staff-of-visits` sang 5 phút một lần, bớt khoảng 4.600 dòng/ngày. Đã chạy trên production ngày 2026-12-04, sau khi chủ app đồng ý.
- **Logs Query** là lượng log bị quét mỗi lần đọc log (Studio Logs/Reports, MCP `query_logs`). Chỉ đọc trong khung ≤24 giờ, có lọc `source`.

## 2026-12-04 — Bài Mux: xem đủ 5 phút mới tính hoàn thành; trang theo dõi xem bài; chính sách §2.5 + §5.2

**Luật 5 phút (chỉ áp dụng cho ngày phát từ Mux: VN, ngày 1–7):**
- App không gọi `mark_day_watched` lúc bấm phát nữa. Server `record_day_video_watch` tự đánh dấu hoàn thành khi số giây thật sự đã xem (các đoạn 10 giây, cộng dồn qua các lần xem) đạt `lesson_required_watch_sec(độ dài)`: 5 phút, hoặc 90% với bài ngắn hơn 5 phút. Server gọi lại `mark_day_watched`, nên chuỗi ngày, độ tuân thủ và thông báo mốc 7/14 ngày vẫn chạy như cũ.
- Chỉ đánh dấu ngày hôm nay hoặc ngày trước đó, theo đúng luật `canRecordWatch` của app. Xem trước bài ngày mai thì vẫn ghi tiến trình, nhưng không tính hoàn thành.
- RPC giờ trả về `{watched_sec, required_sec, done, completed_now}`. App gửi ngay khi vừa đủ 5 phút, không chờ lượt gửi mỗi phút.
- Màn Ngày hiện dòng "Đã xem 2:10 / 5:00" kèm thanh tiến độ, thay cho câu "nhấn phát là hoàn thành".
- **Không đổi:**
  - các ngày còn dùng YouTube (US/MALAY, ngày 8+);
  - đường dự phòng sang YouTube khi Mux lỗi;
  - các bản build khách đang dùng (vẫn tính hoàn thành khi bấm phát);
  - tài khoản App Review: vẫn hoàn thành khi bấm phát, vì review không bao giờ được gặp rào chắn.
- Test: `tests/lesson-watch.test.cjs` có thêm `requiredWatchSec` và `seed`/`watchedSec`.

**Theo dõi xem bài (WEB Admin → "Theo dõi xem bài"):**
- Ba hàm chỉ dành cho admin/cskh, tính toán trong database: `lesson_watch_overview`, `lesson_watch_dropoff`, `lesson_watch_customers`. Chỉ tính tài khoản khách.
- Trang có bốn phần:
  - thẻ tổng quan;
  - bảng từng ngày (đến hạn → đã mở → đủ 5 phút, trung bình đã xem, tỉ lệ ≥50% / ≥90%, số lượt ngồi trung bình);
  - biểu đồ khách dừng xem ở phút nào;
  - danh sách khách: mỗi ngày một chấm, kèm nhận xét Chăm chỉ / Cần nhắc / Xem lướt / Chưa xem.
- Migration: `202612041800_lesson_counts_after_5_minutes_and_watch_reports.sql`.

**Chính sách quyền riêng tư** (`src/lib/legalContent.ts` ≡ WEB `src/lib/appLegalContent.ts`, đủ vi/en/ms, ngày cập nhật 04/12/2026):
- Mục 2.5: dữ liệu xem video bài tập.
- Mục 5.2: Mux (phát video) và Expo (cập nhật app): mỗi bên nhận gì và không nhận gì.
- Bảng `legal_documents` không có dòng privacy nào, nên bản gắn trong code chính là bản đang hiện cho khách.
- **Đã thử trên iPhone thật** (2026-12-04, Phản chiếu iPhone, bản build có luật 5 phút):
  - **Mux lỗi:** đổi tạm mã ngày 7 thành mã không tồn tại → app tự chuyển sang khung YouTube của ngày đó, dòng hướng dẫn về lại "Xem video để hoàn thành". Đã trả lại mã đúng.
  - **Mạng 3G** (Network Link Conditioner): ảnh bìa hiện "Đang tải video…", sau khoảng 3–7 giây thì bắt đầu phát và chạy liên tục, ở chất lượng thấp hơn. Đã tắt bộ giả lập.
- **Migration `202612041800_…` đã chạy trên production** ngày 2026-12-04, sau khi chủ app đồng ý. Đã kiểm tra trong một giao dịch rồi huỷ, không lưu gì:
  - xem 120 giây → chưa hoàn thành;
  - xem 310 giây → `completed_now: true`, ngày chuyển sang `done`.
  - Các hàm `lesson_watch_*` gọi bằng quyền admin trả về đủ 7 ngày, 548 chương trình của khách. Lượt xem hiện bằng 0 vì khách chưa có bản app mới; tài khoản QA là loại review nên bị loại khỏi thống kê.
- **Kiểm thử luồng trên iPhone thật** (2026-12-04, Phản chiếu iPhone, tài khoản `qatester@thera.local`, loại tester):
  - Ngày 1 (Mux) hiện "Xem đủ 5 phút để hoàn thành · Đã xem 0:00 / 5:00" kèm thanh tiến độ. Bấm phát KHÔNG làm ngày hoàn thành ngay.
  - Số giây xem tăng dần. Xem lại một đoạn đã xem thì không được cộng.
  - Đủ 5:00 thì màn hình tự đổi sang "Đã hoàn thành" ngay khi video còn đang chạy.
  - Database: ngày 1 `done` ở mốc 300 giây, chuỗi ngày 1, độ tuân thủ 7%. Màn Lộ trình có dấu tích, ghi 1/14 ngày. Hồ sơ ghi "2 buổi đã tập".
  - Ngày 8 (YouTube) vẫn hoàn thành khi bấm phát, hướng dẫn giữ câu cũ.
- **Hai lỗi tìm ra khi thử và đã sửa:**
  1. **Nút quay lại không phản hồi** khi Ngày được mở thẳng từ liên kết lúc app đang tắt: ngăn điều hướng chỉ có đúng màn đó, nên `router.back()` không làm gì. Giờ `leaveDay()` đưa về Lộ trình.
  2. **Lượt gửi tiến độ cuối cùng chạy lúc gỡ màn hình**, khi trình phát native có thể đã bị giải phóng (độ dài = 0, nên server bỏ hết các đoạn 10 giây). Giờ:
     - tiến độ được gửi lúc màn hình mất focus (`useFocusEffect`), khi trình phát còn sống;
     - các lần gửi dùng độ dài và vị trí đọc được lần cuối.
     - Đã kiểm chứng: 0:40 trên màn hình bằng `watched_sec` 40 trong database.
- **Chưa kiểm thử được qua Phản chiếu iPhone:** xoay máy thật (công cụ phản chiếu không xoay được; đã thử trên simulator) và tài khoản App Review hoàn thành khi bấm phát (mọi ngày của tài khoản QA đã hoàn thành sẵn).

## 2026-12-04 — Trợ lý AI: nói để hỏi, máy đọc câu trả lời, và làm hộ việc trong app

Chủ app yêu cầu hai mức: (1) hỏi bằng giọng nói, AI đọc to câu trả lời bằng **giọng sẵn của máy**; (2) AI làm hộ thao tác trong app, **không hỏi xác nhận**.

**Trạng thái (cập nhật cùng ngày):** app đã build Release và cài lên iPhone 11 Pro Max của chủ app. Hàm `chat-ai-reply` bản mới **đã deploy: v49** (2026-12-04, sau khi chủ app đồng ý; `verify_jwt` giữ true). Kiểm tra sau deploy: gọi với một `thread_id` không tồn tại → hàm tự trả `404 Thread not found`, tức là đã khởi động và nạp được `_shared/appActions.ts`.
- Bản app cũ không gửi `client` nên vẫn được trả lời như v48.
- **Chưa kiểm chứng:** một lượt gọi Claude thật kèm 5 công cụ thao tác, giọng nói thật (nghe và đọc), và việc chuyển màn hình. App mở được tới `therahome://chat/ai` và hiện màn đồng ý AI (cài mới nên hỏi lại); bước bấm "Đồng ý" qua Phản chiếu iPhone bị bộ kiểm duyệt chặn, nên phần thử còn lại do chủ app làm trên máy.
- Nếu hàm cũ còn chạy (rollback), mức 1 vẫn dùng được: app tự lấy câu trả lời mới nhất trong danh sách để đọc.

**Mức 1 — giọng nói** (`src/lib/voice.ts`, `ChatComposer`, `app/chat/ai.tsx`):
- Hai module native mới: `expo-speech-recognition` (~57.1.1, bản theo SDK 57; `npx expo install` kéo nhầm 58.x) và `expo-speech`. Được nạp có điều kiện theo đúng tên module đăng ký: `ExpoSpeechRecognition`, `ExpoSpeech`. Binary cũ không có thì nút micro không hiện.
- Ô nhập trống → nút gửi thành **nút micro**. Chạm một lần để nghe; chữ hiện dần trong ô; khách ngừng nói (hoặc chạm nút vuông đỏ) thì **gửi luôn**, không có bước duyệt lại bản ghi.
- Chỉ **chữ** đi lên Supabase/Claude, như tin nhắn gõ tay. Âm thanh do bộ nhận dạng của máy xử lý (Apple/Google, có thể trên máy chủ của họ). Không ghi file.
- Câu hỏi bằng giọng nói → câu trả lời được đọc to (`speakReply`, bỏ `**`, emoji, cắt ở cuối câu trong 600 ký tự). Nút loa ở đầu màn hình bật/tắt (`aiSpeakReplies` trong store, mặc định bật). Câu hỏi gõ tay không được đọc.
- iOS: nghe bằng phiên âm thanh `playAndRecord` + mode `default` (mode `measurement` mặc định của thư viện làm tiếng đọc sau đó rất nhỏ); nghe xong trả về `playback` để tắt chấm cam và đọc bằng loa ngoài.
- Dừng đọc khi bấm nút quay lại, KHÔNG dừng lúc unmount: thao tác mở tab làm màn chat unmount, mà câu "Mình mở lộ trình cho bạn nhé" vẫn cần được nghe hết.
- Quyền: `NSSpeechRecognitionUsageDescription` mới; câu micro (3 chỗ trong `app.json`) thêm "và để nói câu hỏi với Trợ lý AI".

**Mức 2 — thao tác** (`_shared/appActions.ts` ⇄ `src/lib/aiActions.ts` ⇄ `src/hooks/useAiActions.ts`):
- Năm công cụ cho Claude: `open_screen` (16 màn hình cố định), `open_day`, `log_discomfort` (0–10, ngày hôm nay, ghi đè nếu đã có), `set_reminder` (sáng/tối, bật/tắt, giờ), `log_water` (cộng thêm / đặt tổng).
- Công cụ **không đụng database**: chỉ ghi lại yêu cầu. Hàm trả `actions` trong response; app chạy bằng chính phiên đăng nhập của khách, qua đúng bảng và hàm mà nút bấm vẫn dùng. RLS là giới hạn.
- App khai báo `client: { actions: 1, voice }` trong body. Bản app cũ không gửi → hàm trả lời y như trước (không công cụ thao tác, không luật giọng nói). Response có thêm `reply`, `answered`, `actions`; app cũ bỏ qua.
- App kiểm tra lại mọi thứ (`parseAiActions`): sai kiểu/ngoài khoảng thì **bỏ**, không ép về khoảng hợp lệ; tối đa 3 thao tác; ghi dữ liệu trước, chỉ một lần chuyển màn hình và để cuối.
- Không xác nhận (quyết định của chủ app) nên danh sách dừng ở việc **hoàn tác được và chỉ đụng dữ liệu của chính khách**. Mua hàng, đăng bài, nhắn nhân viên, xoá tài khoản KHÔNG phải thao tác; muốn thêm phải có bước xác nhận riêng.
- Thao tác thất bại thì báo bằng hộp thoại (AI đã nói "đã làm" trước khi app chạy).
- Câu trả lời về sau khi khách đã rời màn chat: vẫn ghi dữ liệu, không đọc to, không chuyển màn hình.
- `open_day` chỉ đẩy tới `/day/[dayId]`; màn Ngày tự áp luật khoá theo lịch, giai đoạn trả tiền và hỏi mức khó chịu như khi mở từ liên kết.
- Test: `npm run test:ai-actions` (16 ca, gồm cả phía hàm: danh sách màn hình và phiên bản hai bên phải khớp).

**Chính sách quyền riêng tư §5.1** (app + WEB, vi/en/ms): thêm một gạch đầu dòng về giọng nói (Apple/Google xử lý âm thanh, chúng tôi chỉ nhận chữ) và việc trợ lý làm hộ không hỏi lại. Câu chữ do tôi viết, chưa qua luật sư. WEB chưa deploy.

**Còn lại trước khi phát hành:**
- Thử thật trên máy: nói một câu hỏi, và một lệnh như "mở lộ trình", "ghi mức đau 4", "nhắc tôi tập lúc 8 giờ tối".
- Đây là thay đổi native → bản store kế tiếp phải lên **version mới** (`docs/ota-updates.md`); `app.json` vẫn 1.0.5 (56) vì đây chỉ là bản cài thử.
- `ios/` đã bị `expo prebuild` tạo lại: đã `pod install` và đặt lại `CURRENT_PROJECT_VERSION = 56`, `MARKETING_VERSION = 1.0.5`. Android chưa prebuild lại (cần để có `<queries>` cho dịch vụ nhận dạng của Google).
- App Privacy / Data safety: xem có cần khai "Audio Data" không (app không thu, nhưng Apple/Google xử lý).
- Chưa làm: lệnh nhanh không qua Claude, nút loa trên từng bong bóng, hội thoại rảnh tay (mức 3).

### 2026-12-04 (bổ sung) — Giọng đọc: dùng giọng đầy đủ hơn nếu máy đã tải

- Chủ app chê giọng đọc "robot" và hỏi tải giọng khác về có được không. Được, nhưng giọng là của **từng máy**: app không gói giọng theo được, mỗi khách phải tự tải trong Cài đặt → Trợ năng → Nội dung được đọc → Giọng nói → Tiếng Việt.
- Trước đây app chỉ gửi mã ngôn ngữ, nên iOS luôn đọc bằng giọng "compact" có sẵn dù máy đã tải giọng "Nâng cao". Nay `speakReply` (`src/lib/voice.ts`) hỏi danh sách giọng mỗi lần đọc và gọi đích danh giọng tốt nhất đúng ngôn ngữ (`betterVoice` trong `src/lib/aiActions.ts`: premium > enhanced; không có thì để máy tự chọn như cũ). Chỉ áp dụng iOS; Android để nguyên vì hệ thống đã đọc bằng giọng chọn trong cài đặt chuyển văn bản thành giọng nói.
- `stopSpeaking()` và mỗi lần đọc mới tăng một bộ đếm, để câu trả lời đang chờ tra giọng không cất tiếng sau khi khách đã bấm micro.
- **Chưa nghe thử trên máy thật**, và bản đang cài trên iPhone 11 Pro Max chưa có thay đổi này (cần build lại). Muốn giọng như người thật cho mọi khách thì phải dùng dịch vụ đọc qua mạng (tốn tiền, phải bổ sung mục 5.1); chủ app chưa chọn hướng đó.
- Trang admin "Theo dõi xem bài": chỉ sửa câu mô tả cho rõ rằng 5 phút là cộng dồn qua các lần mở, không cần liền mạch. Logic không đổi (chủ app xác nhận 2026-12-04).

### 2026-12-04 (tối) — Nói với trợ lý: quả cầu động, và lệnh nói không vào chat

Chủ app: "làm chỗ ra lệnh bằng giọng nói đẹp hơn, nó kiểu động động như orb"
và "các câu ra lệnh kiểu thực hiện hành động thì ko gửi tin nhắn vào màn chat
mà thực hiện hành động luôn".

- **Quả cầu** (`src/components/chat/VoiceOrb.tsx`): dùng lại shader của splash
  (`ORB_SHADER`), nhưng tự chạy theo trạng thái thay vì theo keyframe: `idle`
  quay chậm (nút micro trong ô nhập), `listening` phồng, dày và quay nhanh theo
  độ to giọng nói (`level` 0–1 lấy từ sự kiện `volumechange` của bộ nhận dạng),
  `thinking` tự quay và "thở". Số của splash không dùng lại được trên nền tối
  (mật độ 0,33 trên nền đen là một vệt xám): ở đây dải màu gần đặc, lõi là
  xanh của app thay vì trắng, có thêm một đĩa mờ phía sau làm quầng sáng. Các
  số này chọn bằng cách vẽ shader ra PNG bằng canvaskit-wasm trên nền tối, chưa
  nhìn trên máy thật.
- **Màn nghe** (`VoiceStage.tsx`): phủ kín màn chat khi đang nghe hoặc đang xử
  lý; lời khách hiện dần phía trên quả cầu; chạm quả cầu = nói xong; X = huỷ
  (khi đang xử lý thì X rút lại lượt nói: không đọc, không làm gì). Ô vuông đỏ
  trong ô nhập không còn được nhìn thấy.
- **Lệnh nói không lưu vào chat.** Lời nói không còn đi qua outbox. Hai đường:
  1. `quickScreenCommand` (`src/lib/aiActions.ts`): câu chỉ là "mở/vào/xem +
     tên màn" (trang chủ, lộ trình, cửa hàng, cộng đồng, hồ sơ, thông báo, lịch
     hẹn, trợ giúp) được nhận ngay trên máy và mở luôn, không gọi AI, không
     tính lượt. Cả câu phải là lệnh; thừa một ý là rơi xuống đường 2.
  2. `requestAIVoiceTurn` gửi lời nói trong trường `text` cho `chat-ai-reply`
     (v50). Hàm quyết định: Claude gọi công cụ thao tác → trả `actions`,
     `stored: false`, **không ghi gì vào `chat_messages`**; không có thao tác
     → hàm tự ghi lời khách rồi câu trả lời như một lượt chat thường
     (`stored: true`). Hết lượt trong ngày → ghi lời khách và thông báo hết
     lượt. Gọi lỗi → lời nói được đặt vào ô nhập để gửi tay.
- **Lệnh vẫn tính lượt AI.** Migration `202612042100`: bảng
  `ai_voice_commands` (chỉ `user_id`, `created_at`, không có nội dung; RLS bật,
  không policy) và `ai_chat_used_today()` cộng thêm số dòng hôm nay. Không có
  nó thì "mở trang chủ, rồi viết cho tôi một bài dài" là cách dùng AI không
  giới hạn. **Đã chạy trên production** và v50 **đã deploy** sau khi chủ app
  đồng ý; hàm khởi động được (thread giả → 404 của chính nó).
- Câu gõ bằng bàn phím không đổi: vẫn hiện trong chat, kể cả khi là lệnh.
- Hệ quả đã chấp nhận: lệnh đã làm không nằm trong lịch sử, nên câu nói sau
  kiểu "tắt nó đi" không có ngữ cảnh; câu vừa lệnh vừa hỏi thì câu trả lời chỉ
  được đọc, không lưu.
- **Chưa kiểm:** chưa có lượt nói thật nào chạy qua v50 (chưa gọi Claude thật),
  chưa nhìn quả cầu trên máy, chưa thử Android. Bản Release đã cài lên iPhone
  11 Pro Max lúc 21:02.

### 2026-12-04 (khuya) — Bỏ hẳn giọng đọc câu trả lời

Chủ app: "thôi bỏ giọng đọc ai đi nghe hơi robot". Trước đó cùng buổi tối đã
yêu cầu lệnh nói thì im lặng; giờ bỏ luôn phần đọc câu trả lời.

- Gỡ `expo-speech` (package + pod), `speakReply`/`stopSpeaking`, chọn giọng
  `betterVoice`, `speechText`, nút loa ở đầu màn chat, cờ `aiSpeakReplies`
  trong store và các chuỗi a11y của nút loa. Mục "giọng đọc tốt hơn" ở trên
  không còn hiệu lực.
- Còn lại: nói để hỏi/ra lệnh (nhận dạng giọng của máy), quả cầu, lệnh nói
  không vào chat. Câu hỏi bằng giọng nói được trả lời bằng chữ trong chat.
- Chính sách quyền riêng tư §5.1 (app + bản web): bỏ câu "câu trả lời được
  đọc to…" ở cả ba ngôn ngữ. Bản web chưa deploy.
- Phía máy chủ (`VOICE_RULE` trong `_shared/appActions.ts`) vẫn nói với Claude
  rằng câu trả lời sẽ được đọc to, nên câu hỏi bằng giọng nói vẫn nhận câu trả
  lời ngắn 1–3 câu, không in đậm. Chưa sửa vì phải deploy lại hàm.
- Cần build mới (bỏ một native module).

### 2026-12-04 (khuya) — Rà lại trước khi nộp 1.0.6 (57)

Chủ app: "kiểm tra lại một lượt các tính năng đi ok không thì build rồi nộp app store còn lỗi thì sửa".

- **Kiểm:** tsc, eslint toàn app, 7 bộ test (120 bài) đều qua. Một agent rà toàn bộ thay đổi chưa commit.
  Simulator iPhone 17 Pro Max (Release, tài khoản test@therahomeai.com): gõ "mở cộng đồng" → Claude gọi
  `open_screen`, app chuyển tab Cộng đồng; gõ "ghi mức đau 3" → Trang chủ đổi Mức đau 2 → 3; bài Mux
  ngày 1 hiện; mở thẳng chat bằng link rồi bấm back → về Trang chủ. Nhận dạng giọng nói KHÔNG chạy trên
  simulator (báo "Chưa dùng được giọng nói") — màn nghe/quả cầu lớn chỉ kiểm được trên máy thật.
- **Sửa từ lượt rà:**
  1. Câu hỏi bằng giọng nói mà AI vừa trả lời vừa mở màn hình thì câu trả lời bị mất (v50 bỏ mọi lượt có
     thao tác). `chat-ai-reply` **v51**: chỉ bỏ khỏi chat khi câu trả lời là xác nhận ngắn
     (`isConfirmationOnly`, ≤120 ký tự); dài hơn (giải thích, khuyên đi khám) thì lưu như chat thường.
     `VOICE_RULE` bỏ câu "sẽ được đọc to", dặn lệnh thuần trả lời dưới 15 chữ. Đã deploy (chủ app đồng ý).
  2. App gặp hàm cũ không có `stored` → coi là lỗi, trả lời nói vào ô nhập thay vì mất.
  3. Lệnh "mở X" nói trên máy chạy cả khi thread chưa tải xong; câu khác khi đó vào ô nhập.
  4. `VoiceOrb` dừng hoạt ảnh đúng khi bật Giảm chuyển động (setActive sau khi biết, không dựa `autostart`).
  - `pain_logs` có policy ALL cho chủ dòng, nên cập nhật điểm bằng AI không bị RLS nuốt.
- **Phiên bản 1.0.6 (57):** `app.json`, Info.plist, pbxproj, `Expo.plist` runtime 1.0.6 (và runtime Android).
  Archive → validate (chỉ cảnh báo 90725 về SDK iOS 27 từ 4/2027) → upload. Phiên bản 1.0.6 tạo trên ASC,
  ghi chú vi/en-US đã điền.
- **Web:** commit 23a4c25 (chính sách §5.1 có đoạn giọng nói, bỏ câu đọc to; câu mô tả 5 phút) đã push
  main. Phần app vẫn CHƯA commit.- **Đã nộp duyệt** 2026-12-04 22:15: build 57 VALID, gắn vào 1.0.6, phát hành sau khi duyệt (AFTER_APPROVAL),
  trạng thái WAITING_FOR_REVIEW. Ghi chú cho App Review thay mục "WHAT IS NEW IN 1.0.4" bằng 1.0.6 (micro +
  nhận dạng giọng nói, các thao tác trợ lý làm hộ, video 5 phút; tài khoản demo không bị giới hạn), giữ mục
  Apple Health. Phần "Quyền riêng tư của ứng dụng" trên ASC không đổi (âm thanh không được thu hay lưu).


## 2026-12-05 — TheraAI: xưng em, gọi anh/chị, nhắn như người; chạy Haiku; mục AI trên console

Chủ tài khoản: trợ lý tên **TheraAI**; đang "xưng mình gọi bạn, trả lời từng khối
rồi xuống dòng ngay ngắn nhìn là biết AI" — muốn xưng em, gọi anh hoặc chị. Rồi:
"dùng model haiku cho rẻ" và "trên web mục chat chỗ 'Chưa đọc' đổi thành AI".

**Chữ "tôi/bạn" khách thấy đến từ app, không phải từ AI.** Câu chào cố định
`aiGreeting` ("Xin chào! Tôi là Trợ lý AI TheraHOME… của bạn") và các câu của màn
nghe giọng nói ("Bạn nói đi, mình đang nghe") nằm trong `src/lib/i18n.ts`. Đã sửa
(vi/en/ms, tên hiện là "TheraAI") nhưng **chỉ tới khách bằng bản build/OTA sau**.

**Phía server (đã lên production, khách thấy ngay):**
- Prompt (`ai_prompts`, nguồn `supabase/ai/system_prompt_vi.md` → `split-ai-prompt.py`):
  tên TheraAI; nói thật là trợ lý tự động nếu khách hỏi; gọi "anh" HOẶC "chị",
  không bao giờ "anh/chị", không "mình/tôi/bạn"; chưa biết thì viết câu không
  gọi khách và hỏi một lần "Cho em hỏi em nên gọi là anh hay chị ạ?"; 1–3 câu,
  hai ý thì cách một dòng trống. Câu mẫu viết lại theo đúng luật đó.
- `chat-ai-reply` v54: model `claude-haiku-5-5` riêng cho chat (`CHAT_MODEL`; các
  hàm Claude khác vẫn Sonnet qua `CLAUDE_MODEL`), không gửi `fallbacks` vì Haiku
  không có. Mỗi đoạn của câu trả lời thành **một tin riêng** (tối đa 3,
  `splitIntoBubbles`, `created_at` tăng dần để giữ thứ tự).
- **Haiku bám luật xưng hô kém**: lần thử đầu nó trả lời khách gõ "tôi" bằng
  "Bạn đừng dùng máy nữa". Nên hàm tự suy ra anh/chị từ lịch sử chat
  (`addressForm`), nhắc lại ở cuối system prompt mỗi lượt (`addressRule`), và
  khi đã biết thì sửa "bạn"/"anh/chị" còn sót (`fixAddress`, chừa "bạn bè").
- Câu hết lượt và câu lỗi kết nối viết lại theo giọng em.
- Thử 5 câu bằng tài khoản test trên simulator: xưng hô đúng sau v54, khuyên
  ngừng máy + đi khám khi tê lan xuống tay, tự nhận là TheraAI khi bị hỏi.
  Log token: ~0,0003–0,0017 USD/câu trả lời (Sonnet trước đây ~0,035).

**Console web (code xong, CHƯA đẩy lên):** nút "Chưa đọc" ở màn Chat thành **"AI"**
— danh sách hội thoại khách với TheraAI, chỉ xem (không ô nhập, không sửa/xoá),
câu của TheraAI nằm phía bên phải như tin của đội. Đọc từ view mới
`ai_chat_thread_overview` (`202612051000`, security_invoker, chỉ admin/cskh thấy
hội thoại của người khác — đã thử bằng claims của admin: 48 hội thoại; khách
thường: 0). Chưa thử giao diện trên localhost vì cần đăng nhập Google.

## 2026-12-06 — Lịch hẹn: gọi video trong app là chính, Google Meet chỉ dự phòng

Chủ app (2026-12-06): "với những ai đặt lịch hẹn thì mới hiện nút gọi video
(ko làm gọi voice nữa), sau khi cuộc gọi với chuyên gia / quá thời gian đã đặt
lịch thì lại ẩn đi, gọi video trong app là chính, link gg meet chỉ dự phòng".
Chất lượng giữ 720p; gói LiveKit miễn phí là đủ cho số lịch hẹn hiện tại.

- **Cửa sổ gọi** = cửa sổ phòng Meet cũ: từ 10 phút trước giờ hẹn đến 5 phút
  sau giờ kết thúc. Nút "Gọi video" (thẻ lịch hẹn, thẻ ở Trang chủ, đầu khung
  chat CSKH) **hiện ngay từ lúc đặt lịch** (chủ app, cùng ngày: "ngay khi đặt
  lịch thì icon nút gọi video phải hiện rồi"); trước cửa sổ, bấm vào chỉ báo
  "Cuộc gọi mở lúc …" (`useLiveVisit`, `useVisitCall.notOpenYet`). Dưới nút chính có link nhỏ "Gọi không
  được? Vào bằng Google Meet" (`appointment_join_url`, không đổi).
- **Chỉ video.** `CallButton` bỏ nút gọi thoại ở cả hai phía; `start_call`
  từ chối khách gọi thoại (`video_only`). Cờ `CUSTOMER_CALLS_ENABLED` bị xoá.
- **Server là cổng** (`202612061000_video_call_is_the_appointment_room.sql`):
  khách chỉ gọi được khi `live_appointment_for` trả về một lịch đang mở
  (`no_live_appointment`), không còn kiểm tra gói/phút. Cuộc gọi lưu
  `calls.appointment_id`; nhân viên gọi lại khách trong giờ hẹn cũng gắn vào lịch.
- **Ẩn sau cuộc gọi:** trigger `complete_appointment_after_call` đánh dấu lịch
  `completed` khi cuộc gọi của lịch đó được nghe máy và kéo dài ≥ 60 giây.
  Lịch chuyển sang "Lịch sử · Đã gặp", cả nút gọi lẫn link Meet đều đóng. Rớt
  mạng trong phút đầu thì không tính, khách gọi lại được. App xoá cache lịch
  hẹn khi cuộc gọi kết thúc (`useCall`).
- App Review (`review`) bỏ qua mọi cổng: luôn có nút, gọi không cần lịch, lịch
  của review không bị tự hoàn thành.
- Android vẫn hoãn đăng ký tài khoản gọi (quyền CALL_PHONE) đến lúc có cuộc gọi
  đến: gọi đi không cần nó.
- Chữ mới/sửa ở vi/en/ms: `apptIntro`, `apptJoin` ("Gọi video"),
  `apptJoinOpensAt`, `apptCallVideo`, `apptJoinMeet`, `apptMeetFallback`,
  `apptMeetTitle`, `apptErrRoomNotOpen`, `apptReminderSoonBody`,
  `homeApptBody`, `callNeedsVisit`, `callLineBusy`, `callBusyHint`.
- Cần build mới mới tới khách. Kiến thức AI (`system_prompt_vi.md` mục "Đặt
  lịch gặp chuyên viên", hiện ghi Google Meet + "Vào phòng") phải sửa cùng lúc
  bản build lên store, không sớm hơn.
- **Chỉ 2 tài khoản admin nghe/gọi** (`202612061100_only_the_two_admins_take_visit_calls.sql`):
  `call_answerer_ids()` = dòng `web_access_contacts` có vai trò `admin`
  (khanha1k59, hoankenny2002). Cuộc gọi của khách chỉ đổ chuông ở 2 máy đó
  (dispatch-push mode call, dispatch-voip-push, dispatch-call-cancel), chỉ
  họ `answer_call` được cuộc gọi tới đường dây, chỉ họ gọi ra cho khách.
  Tài khoản CSKH mật khẩu (support@, cskh01@) vẫn nhận push tin nhắn chat
  (`staff_user_ids` không đổi) nhưng không thấy màn hình cuộc gọi đến
  (`useIsCallAnswerer` trong app/_layout.tsx).
- **Rà soát luồng gọi như Messenger (2026-12-06, chủ app: "kiểm tra kỹ luồng gọi
  khi màn hình khoá…").** Đã sửa:
  - Nghe máy từ màn hình khoá: camera bị iOS chặn khi app ở nền nên không bao
    giờ bật lên. Giờ `callSession.ts` nhớ ý muốn bật camera (`cameraWanted`) và
    bật lại khi app ra trước; trên iOS camera tự tắt khi app ra nền (đầu kia
    thấy "Camera đang tắt" thay vì hình đứng), Android để nguyên vì có PiP.
  - Một admin bấm Từ chối không còn kết thúc cuộc gọi của khách: server chỉ
    ghi `calls.declined_by`, máy admin kia vẫn đổ chuông; khi mọi admin đều từ
    chối mới kết thúc `declined` (`202612061200_…`).
  - Thời gian chờ đầu kia rớt (≈45 s) không còn được tính là nói chuyện khi tự
    đánh dấu lịch "Đã gặp".
  - Admin Android lại được nhắc bật tài khoản gọi điện (`useCallKeepBridge`
    tham số `takesCalls`) — khách thì vẫn không bị hỏi quyền này.
  - Nghe máy khi app vừa khởi động lạnh: `OngoingCallBar` chỉ huỷ cuộc gọi
    khi đăng xuất (`signedIn`), không còn huỷ trong lúc hồ sơ đang tải.
  - Khách được hỏi quyền micro + camera TRƯỚC khi máy chuyên viên đổ chuông.
  - Cuộc gọi của khách không ai nghe: màn hình giữ lại với "Đóng" / "Gọi lại".
  - Khách thấy "Chuyên viên TheraHOME" + ảnh chuyên viên (`SpecialistAvatar`)
    thay "TheraHOME CSKH" + icon tai nghe; chữ quyền micro/camera (app.json,
    Info.plist) không còn "gọi thoại cho nhân viên chăm sóc khách hàng".
  - `livekit-token`: cuộc gọi tới đường dây chỉ cấp token cho người ĐÃ NGHE
    MÁY, không phải mọi tài khoản nhân viên.
  Áp lên production cùng ngày: migration `202612061200_…` (thử bằng khối DO
  rollback: admin 1 từ chối → vẫn `ringing`, `declined_by` có admin 1; admin 2
  từ chối → `declined`; 95 s `peer_timeout` → lịch vẫn `booked`; 70 s
  `hangup` → `completed`), `livekit-token` v19, `dispatch-voip-push` v20,
  `dispatch-push` v53 (thông báo gọi lại cho khách en/ms nói "specialist",
  không còn "support").
  Thêm sau đó trong app: `useIncomingCall` lọc `declined_by` của chính mình,
  nên máy thứ hai của cùng admin (hoặc chính máy đó sau khi mở lại app) không
  reo lại cho cuộc gọi đã từ chối; nhãn "Đổi camera / Loa ngoài / Từ chối /
  Trả lời / Thử lại" trên màn hình gọi và tấm cuộc gọi đến đã qua i18n
  (`callFlipCamera`, `callSpeaker`, `callDecline`, `callAnswer`, `retry`);
  `connectCall` mặc định `video`.
  Còn lại, chưa làm: xem trước camera của mình lúc đang đổ chuông; máy đang
  đổ chuông khi người gọi chết app (cron không gửi push huỷ); Android chưa có
  `showWhenLocked`/VideoProfile nên nghe máy khoá phải mở khoá mới thấy hình;
  khách Android không có tài khoản gọi nên admin gọi lại thì máy khoá chỉ hiện
  thông báo; một admin đăng nhập 2 máy, nghe ở máy này thì máy kia (đang khoá,
  app tắt) vẫn reo vì push huỷ không gửi về chính người đã nghe.

## 2026-12-07 — "Tập cùng chuyên viên" làm lại theo kiểu Hinge Health: hai hình tràn màn, mọi thứ khác nổi lên trên

Chủ app gửi ảnh màn tập của Hinge Health đặt cạnh màn của mình: "chưa tối ưu
hết không gian, giao diện chưa chuyên nghiệp, tracking motion chưa đẹp, làm
lại giống Hinge Health". Làm ở `app/train/[dayId].tsx`, các mảnh nổi nằm ở
`src/components/train/TrainChrome.tsx`.

**Vì sao bố cục cũ sai chứ không chỉ xấu.** Trên iPhone 11 Pro Max (414×896)
thanh tiêu đề + chân màn ăn 320pt, nửa camera chỉ còn 414×341. Khung camera
trước là 9:16; lấp một ô rộng-và-thấp như vậy thì `resizeAspectFill` **cắt
bỏ 54% chiều cao khung hình** — trên một màn mà câu đầu tiên là "Camera cần
thấy cả người bạn". Bố cục mới cho ô camera 414×619, chỉ cắt 16%.

**Bố cục dọc mới** (không còn `ScreenContainer`, `BackBar`, footer):

- Dải đen cao bằng `insets.top` cho đồng hồ/pin, rồi clip chuyên viên đúng
  tỉ lệ 16:9 (`contain` — không cắt để lấp, vì hai mép clip là chỗ tay chân
  vươn ra). Nút **X** tròn ở góc TRÁI trên clip; góc phải là của clip: cả 28
  clip đều có đồng hồ của bài học in sẵn ở đó.
- Ô camera chạy từ đáy clip tới đáy kính, kể cả vùng home indicator.
- **Đang tập:** câu nhắc trong một viên thuốc tối ở ĐỈNH ô camera (có chấm
  màu theo điểm). Đáy ô chia hai nửa đối xứng, mỗi nửa một con số và một
  viên bên dưới: **trái** là điểm (số trắng 68pt + "điểm", dưới là viên màu
  Khớp tốt / Gần đúng / Cần chỉnh); **phải** là **thời gian còn lại** đếm
  ngược `m:ss` (`TimeLeft`), dưới là nút "Dừng lại". Dưới cùng là **cung
  tiến độ** (`SessionArc`): núm chạy dần sang phải, về phía cái đồng hồ đang
  đếm về 0:00. Bản đầu chỉ có cái cung, và chủ app hỏi đúng: "cái đường cong
  ở dưới cùng là để làm gì, phải có ý nghĩa mới đưa vào" — một cái núm trượt
  trên một đường không nói gì cả; đặt đồng hồ đếm ngược ở đầu bên phải thì
  nó thành "còn bao nhiêu nữa là xong bài". Cả hai tự đọc
  `player.currentTime` bằng timer riêng và tự giữ state, để không kéo cả màn
  render lại. Dưới các thứ đó là một dải tối dần (`PaneScrim`), không phải
  một băng — băng là footer cũ. Chưa có điểm thì hiện "– –" mờ, không phải 0.
- **Trước khi tập:** camera vẫn tắt; ô camera là một tấm nền tối với sơ đồ
  điện thoại ··· 2 m ··· người, tiêu đề, và một thẻ ba dòng có biểu tượng
  (từ 80 điểm là đúng / hai tiếng báo / hình không rời máy). Hai nút bằng
  nhau "Phát lên Tivi" + "Bắt đầu" ở đáy.
- **Đếm ngược:** số 104pt trong đĩa tối giữa ô camera, camera đã bật phía sau.
- **Tổng kết:** vòng điểm trung bình (`ScoreRing`), "Đúng động tác x% thời
  gian", chỗ nên chú ý; hai nút "Phát lên Tivi" + "Tập lại".
- iPad: vẫn giữ cột 600pt (`useTabletLayout`) — ô camera rộng bằng cả iPad
  lại thành rộng-và-thấp và cắt chân như bố cục cũ.

**Khung xương** (`PoseSkeleton`, `POSE_STYLE`) — vẽ lại hai lần trong ngày.
Ban đầu: chấm 3pt, nét 1,5pt, tất cả một màu. Lần một: khớp to 7pt viền đen,
xương là nét trắng liền 2,8pt. Chủ app xem trên máy: "rất cứng và không
giống thực tế, làm như ảnh Hinge" — hai thanh trắng liền chạy dọc người đọc
như một cái khung bắt vít vào. Lần hai, bản đang dùng:

- **Xương là một hàng hạt trắng**, không phải một nét (mỗi xương là MỘT
  `Line` nét đứt, dash dài 0,1 + đầu tròn = một hạt; dừng trước hai khớp,
  giãn cách cho vừa khít hai đầu). Thân người hiện qua giữa các hạt.
- **Nhìn nghiêng thì là MỘT thân người.** Cả 28 clip quay nghiêng, vai trái
  và vai phải (hông, thường cả gối) gần như chồng lên nhau; vẽ cả hai ra
  hai thanh song song cách nhau vài pt — một cái thang. Khớp trái/phải gần
  nhau trên màn hình (< 1,6 bán kính khớp) được vẽ thành một, và tách dần
  ra tới 4,2 bán kính (`mergeNear`/`mergeFar`), nên không có lúc nào một
  chấm bật thành hai. Chỉ là cách VẼ; chấm điểm không đọc toạ độ này.
- **Viền khớp là chính màu của khớp, đậm hơn** (`poseColors.rim`), không
  phải đen.
- Màu: hạt **trắng** khi chi đó ổn, chỉ nhuộm cam/đỏ khi chi đó cần chỉnh;
  khớp mang màu xanh/cam/đỏ. Người tập đúng = khớp xanh trên hạt trắng. **Bỏ khung xương vẽ trên clip chuyên viên** ở cả
màn dọc lẫn chế độ Tivi — trên máy nó đọc như nét nguệch ngoạc đè lên bài
mẫu. Track vẫn là thứ để chấm điểm, chỉ không vẽ ra nữa.
`scripts/pose-track.py` giữ nét mảnh cũ cho bản QC (nó vẽ lên clip để soát
track, khớp to sẽ che mất chỗ cần soát).

**Clip chạy một lượt rồi tự kết thúc** (`loop = false`, nghe `playToEnd`, có
lưới đỡ trong đồng hồ 15Hz sau 2 giây đầu). Trước đây clip lặp vô hạn và
khách phải đi lại máy bấm "Dừng lại" mới biết kết quả. `stop()` giờ tự chặn
gọi trùng bằng `phaseRef` (nút, `playToEnd` và lưới đỡ có thể gọi cùng lúc —
gọi hai lần là ghi ngày dùng thử hai lần).

**Việc nhỏ làm kèm:** nút X và các lối thoát dùng `leaveTraining()` (không
có lịch sử thì về `/roadmap` — cùng cái bẫy "nút lùi chết" của màn ngày);
chế độ Tivi không còn để lại khung xương đông cứng sau buổi tập; màn hình
thấp (< 440pt ô camera) thì bỏ sơ đồ và thu nhỏ vòng điểm để không đè lên
hàng nút.

**Bẫy gặp trên máy:** (1) `OneLine` (`adjustsFontSizeToFit`) co chữ còn vài
pt ở những dòng vốn đã vừa — lần build đầu là câu dưới tiêu đề hướng dẫn,
lần sau là chữ "Bật chế độ Tivi" trên nút. Dòng nào bị thì đổi theo từng
bản build, nên **màn dọc và bảng "Phát lên Tivi" không dùng `OneLine` nữa**:
nhãn nút là một dòng thường, câu thì được phép hai dòng. (Chiều cùng ngày
chế độ Tivi cũng bỏ nốt, `OneLine` và `SetupLines` đã xoá khỏi file.) (2) Video đang dừng thì iOS gắn nút Live Text vào góc —
`allowsVideoFrameAnalysis={false}`. (3) Gạch "—" ở cỡ 68pt là một thanh
trắng.

**Hai lỗi có sẵn, lộ ra khi soát lại màn này:**

- **"Chưa thấy hết người, lùi ra thêm" hiện gần như suốt buổi, kể cả khi
  đang 100 điểm** (`poseCompare.ts`). `tracking` là `'partial'` mỗi khi có
  một góc không chấm được — bất kể thiếu ở phía khách hay phía clip. Cả 28
  clip quay nghiêng, tay và chân phía xa của chuyên viên bị khuất gần hết
  bài, nên góc đó thiếu ngay trong TRACK và mọi khách đều bị `'partial'`:
  bị bảo lùi ra, không có chữ Khớp tốt/Gần đúng, không có tiếng "ting" (cả
  hai chỉ chạy khi `'ok'`). Giờ chỉ tính góc mà **clip có nhưng khách không
  có** (`unseen`). Thêm 1 test; `npm run test:pose` 28/28.
- **Đã từ chối quyền camera thì nút "Bắt đầu" không làm gì cả.** `begin()`
  thoát lặng lẽ khi `requestCameraPermission()` trả `false` (iOS chỉ hỏi một
  lần). Giờ hiện Alert `trainCameraDenied` + "Mở Cài đặt", giống màn gọi.
- **Tiếng "ting" đầu tiên làm clip chuyên viên đứng hình.** expo-audio tự
  tắt audio session của CẢ APP 0,1 giây sau khi một player của nó phát xong
  (`AudioModule.swift`, `onPlaybackComplete → deactivateSession`), trừ khi
  player được tạo với `keepAudioSessionActive`. Clip đang phát qua chính
  session đó trong expo-video, nên iOS dừng clip: khoảng 2 giây vào buổi tập
  là chuyên viên đứng im, điểm vẫn chạy. Lỗi này nằm im cả tháng vì tiếng
  báo gần như không bao giờ phát — nó chờ `tracking === 'ok'`, mà lỗi
  `'partial'` ở trên chặn mất. Sửa `'partial'` xong là nó lộ ra ngay.
  `usePoseCues` giờ tạo hai player với `keepAudioSessionActive: true`.
  Thêm một lưới đỡ trong đồng hồ clip: đang tập mà clip dừng không phải vì
  hết bài (cuộc gọi tới, Siri, app ra nền rồi quay lại) thì mỗi giây gọi
  `player.play()` một lần, thay vì để buổi tập chạy trên một khung hình chết.

**Nguồn "người giả" để QA** (`src/lib/poseDemoFeed.ts`): simulator không có
camera, và **Phản chiếu iPhone tắt camera của iPhone** trong lúc Mac điều
khiển ("Camera của iPhone không khả dụng từ máy Mac") — nên trước giờ điểm,
câu nhắc, chi đỏ và màn tổng kết đều được dựng mà không ai nhìn thấy. Build
với `EXPO_PUBLIC_POSE_DEMO=1` trong `.env.local` (đã gitignore) thì màn tập
nhận một cơ thể đi theo track của chuyên viên, trễ 250ms, và cố tình sai theo
chu kỳ 24 giây: 0–12s theo sát, 12–17s lệch cẳng tay, 17–21s mất nửa người,
21–24s không có ai. Nó đi vào qua `onPose` như camera thật. Không có biến đó
thì hằng `POSE_DEMO_FEED` là `false` ngay lúc đóng gói — bản phát hành không
có đường nào bật nó. Đổi biến môi trường xong phải xoá cache Metro
(`rm -rf "$TMPDIR"/metro-*`) rồi build lại, không thì bundle cũ còn dính.

**Đã kiểm trên iPhone 11 Pro Max (qua Phản chiếu iPhone, 2026-12-07):** bản
QA có "người giả" — màn trước khi tập, đếm ngược, đang tập ở cả bốn trạng
thái (khớp tốt 100 / lệch tay 65–66 có khớp đỏ + câu nhắc / mất nửa người /
không thấy ai), clip chạy không đứng hình sau tiếng "ting", clip hết thì tự
sang tổng kết, "Dừng lại" giữa chừng, "Tập lại", bảng "Phát lên Tivi", vào
và thoát chế độ Tivi, chạy và dừng một buổi trong chế độ Tivi. Bản thật
(không có `.env.local`, đã xoá cache Metro) — vào màn, đếm ngược, đang tập
không có người ("Chưa thấy bạn", "– –", đồng hồ chạy), "Dừng lại" → "Chưa
ghi nhận được động tác nào", nút X → về Lộ trình. Typecheck sạch, lint 0
lỗi, `test:pose` 28/28, `test:calls` 50/50.

**CHƯA kiểm được, phải có người đứng trước máy:** hình camera thật dưới
khung xương mới (Phản chiếu iPhone tắt camera); khung xương hạt + gộp
trái/phải trông thế nào trên một người thật đang cử động; tiếng báo trộn với
tiếng clip; dải tối và chữ trắng trên nền phòng sáng. Android chưa chạy lần
nào với bản này (nét đứt đầu tròn của react-native-svg, `tabular-nums`).
Chế độ Tivi: xem mục ngay dưới (làm lại chiều cùng ngày).

## 2026-12-07 (chiều) — Chế độ Tivi vẽ lại theo màn dọc mới

Chủ app: "làm lại bố cục chế độ Tivi luôn đi". Sáng cùng ngày màn dọc đã làm
lại (mục trên) còn chế độ Tivi vẫn là bản 11/11: nền xanh xám, một dải trống
ở mỗi bên, thẻ "Chuyên viên" / "Bạn", dải điểm 34pt ở góc, băng chữ đục dưới
đáy, và mọi câu đi qua `OneLine`.

**Bố cục** (`app/train/[dayId].tsx`, nhánh `tvLayout`):

- **Nửa trái là một tấm nền tối của app** (`SheetGround`, đúng tấm mà hai
  tấm hướng dẫn / tổng kết đang vẽ lên), phủ cả dải tai thỏ. Trước và sau
  buổi tập, cả màn hình là MỘT mặt phẳng: clip một bên, chữ một bên. Bản đầu
  trong ngày để nửa trái đen như dải trạng thái của màn dọc: đặt cạnh tấm
  hướng dẫn thì lộ một đường nối đen/xanh ngay giữa màn hình, và trên tivi
  dải lùi của tai thỏ thành một thanh đen vô nghĩa. Hỏi chủ app có muốn cho
  clip tràn xuống dưới tai thỏ để lấp thanh đó không, trả lời: "làm thế nào
  cho đẹp là được" — nên giữ clip nguyên vẹn và đổi NỀN.
- **Hai nửa vẫn bằng nhau, đường chia đúng giữa màn hình** — hai `flex: 1`
  trong một hàng KHÔNG padding, nên bằng nhau do cách dựng chứ không do
  phép tính. Chỉ NỘI DUNG nửa trái lùi vào khỏi tai thỏ
  (`paddingLeft: insets.left`); nửa camera chạy tới mép phải. Trước đây cả
  hai bên cùng lùi 44pt cho "cân" — tức là một dải trống ở bên không có tai
  thỏ. iPhone 11 Pro Max: clip 404×227 (như cũ), camera 448×414 (trước là
  404×414).
- **Clip không chui xuống dưới tai thỏ.** Đã tính: 12/28 track có cổ tay
  chuyên viên vào tới 7% mép trái khung hình, đúng dải tai thỏ che. Trên
  tivi thì không sao, nhưng trên chính cái điện thoại là mất một bàn tay.
- **Nửa trái:** clip 16:9 và một hàng điều khiển cao 86pt
  (`TV_DECK_HEIGHT` = hàng 50 + cung 36) là MỘT khối nằm giữa nửa trái:
  khung clip chỉ được cao hơn clip 32pt (`TV_STAGE_SLACK`, 16 trên 16 dưới),
  phần thừa chia đều trên và dưới cả khối. Trên 11 Pro Max: 40pt phía trên
  clip, 45pt dưới hàng nút. Bản đầu đặt hàng nút sát đáy kính, hở 75pt giữa
  clip và nút. Không vẽ khung quanh hàng điều khiển.
  - Trước và sau buổi tập: hai nút bằng nhau "Thoát Tivi" (viền) +
    "Bắt đầu" / "Tập lại" (đặc, bên phải như màn dọc).
  - Đếm ngược và đang tập: "Dừng lại" bên trái, đồng hồ thời gian còn lại
    bên phải, dưới là cung tiến độ (`SessionArc`, thêm prop `pad`). Hàng
    này hiện từ lúc đếm ngược: đồng hồ ghi cả thời lượng bài
    (`TimeLeft whole`), cung rỗng, và "Dừng lại" lúc đó là huỷ đếm ngược,
    quay về màn trước khi tập.
  - Đồng hồ **32pt, màu `textSoft`**, không phải 46pt trắng như màn dọc. Nó
    kết thúc cách con số điểm một gang tay, bên kia đường chia; bản đầu để
    44pt trắng thì hai số đọc liền thành "0:38 100".
- **Nửa phải (camera):** đúng những thứ màn dọc vẽ trên ô camera — viên câu
  nhắc ở đỉnh, điểm 68pt + viên Khớp tốt / Gần đúng / Cần chỉnh ở góc trái
  dưới (sát đường chia: chỗ gần mắt nhất từ cả hai hình; đáy khối điểm tựa
  cùng đường với đáy hàng điều khiển bên trái, `tvBase`), đĩa đếm ngược, tấm
  hướng dẫn, tấm tổng kết có vòng điểm. Bỏ băng đục dưới đáy, bỏ hai thẻ tên
  (màn dọc đã bỏ; không ai nhầm mình với chuyên viên).
- Hai tấm trên nửa camera không có nút (nút nằm dưới clip) nên có ngưỡng
  "đủ chỗ" riêng: `TV_ROOMY_HEIGHT = 400`. 11 Pro Max nằm ngang (414) có sơ
  đồ 2 m và vòng 152; máy cao 360pt thì bỏ sơ đồ, vòng 112.
- iPad dùng đúng cơ chế đó: khối clip + hàng điều khiển nằm giữa nửa trái,
  không để nút rơi xuống đáy cách clip cả gang tay.

**Một bản dùng cho cả hai bố cục.** Viên câu nhắc, khối điểm, nút Dừng lại,
đĩa đếm ngược, lớp clip, lớp camera, thân tấm hướng dẫn, thân tấm tổng kết
giờ mỗi thứ viết MỘT lần (`clipLayers`, `cameraLayers`, `hintPill`,
`scoreBlock`, `stopPill`, `countdownCover`, `setupBody()`, `summaryBody()`)
rồi đặt ở hai nơi. Trước đó mỗi thứ viết hai lần, và đó chính là lý do bản
Tivi tụt lại khi màn dọc đổi. `OneLine` và `SetupLines` xoá hẳn; hai khoá
i18n `trainSpecialist`, `trainYou` không còn nơi nào dùng (vẫn để trong
`i18n.ts`).

**Bẫy gặp khi soát:**

1. **Yoga giữ flex-basis cũ khi React tái dùng một view.** Hàng "Dừng lại +
   đồng hồ" và hàng hai nút nằm cùng một chỗ trong cây, cùng là
   `View > Pressable`, nên không có `key` thì React biến nút "Dừng lại"
   thành nút "Thoát Tivi" tại chỗ. Nút đó giữ bề rộng của viên "Dừng lại"
   làm flex-basis: ra 224pt cạnh nút "Tập lại" 135pt. Yoga chỉ tính lại
   basis xác định cho node chưa có basis nào trong bộ nhớ đệm, mà một view
   từng co theo nội dung thì có. Hai nhánh giờ có `key` riêng. Chiều ngược
   lại (nút `flex: 1` thành viên co theo nội dung) không bị.
2. **Tua clip về đầu ngay trong hàm bấm "Tập lại" làm ô clip đen một nhịp**
   (ảnh chụp trên simulator: tấm tổng kết còn đó, ô clip đen). Giờ tua sau
   khi đếm ngược bắt đầu 0,6 giây (`REWIND_AFTER_MS`), lúc tấm ảnh tĩnh đã
   che kín trình phát. Tua sớm là để buổi tập lại không mở đầu bằng "0:00"
   và cung đầy trong lúc lệnh tua chưa kịp tới.
3. **Phản chiếu iPhone không nối được khi iPhone đang mở khoá** ("iPhone
   đang được sử dụng… Hãy khoá iPhone"). Lần này máy đang có người dùng, nên
   phần soát có "người giả" làm trên simulator "TheraHOME 11 Pro Max" (cùng
   414×896, cùng tai thỏ), phiên đăng nhập chép từ simulator 17 Pro Max
   bằng cách chép thư mục Keychains.

**Việc nhỏ làm kèm:** nút "về thử thách" của ngày dùng thử vẫn chỉ có ở màn
dọc, như trước (trong Tivi: Thoát Tivi rồi mới thấy). Bảng "Phát lên Tivi"
trên iPad kéo hai nút ra hết bề ngang iPad — có từ trước, chưa đụng.

**Đã kiểm (simulator, bản có "người giả", 2026-12-07):** iPhone 11 Pro Max —
vào Tivi từ bảng "Phát lên Tivi"; màn trước khi tập; hộp xin quyền camera;
đếm ngược 10 giây (đồng hồ ghi 1:50, cung rỗng); đang tập ở ba trạng thái
(Khớp tốt 100, Gần đúng 64–79 có khớp cam/đỏ + câu nhắc, thiếu nửa người);
clip hết thì tự sang tổng kết; "Dừng lại" giữa buổi; "Tập lại" (đồng hồ về
1:50, cung về 0, không thấy khung đen); "Dừng lại" trong lúc đếm ngược về
lại màn trước khi tập; "Thoát Tivi" về màn dọc; màn dọc sau khi gom code
dùng chung (trước khi tập, đếm ngược, đang tập) không đổi. iPad Pro 13" —
màn trước khi tập và đang tập trong Tivi: khối clip + hàng điều khiển nằm
giữa nửa trái. (iPadOS 26 không xoay máy mà thu app vào một cửa sổ ngang —
hành vi của hệ điều hành, có từ trước.) Typecheck sạch, lint 0 lỗi,
`test:pose` 28/28, `test:calls` 50/50. Bản thật (không có `.env.local`, đã
xoá cache Metro) cài lên iPhone 11 Pro Max sau cùng.

Vòng hai (nền tối + gom khối) soát lại trên simulator 11 Pro Max: trước khi
tập, đếm ngược, đang tập (100 và 66 điểm), tổng kết. iPad chưa soát lại sau
vòng hai.

**Simulator tốn bao nhiêu Supabase** (chủ app hỏi, đo bằng `edge_logs`
16:30–17:15): cả buổi soát đầu — 5 lần mở app trên hai máy giả lập trong 13
phút — là **118 request** (103 đã đăng nhập, 11 trước khi có phiên, 4 ảnh),
cộng tối đa 3 lần tải clip ~3,9 MB. Tổng dưới ~14 MB, khoảng 0,3% hạn mức 5
GB/tháng; cùng lúc đó iPhone thật của chủ app làm 119 request. Tách được máy
giả lập khỏi máy thật bằng user-agent: simulator mang phiên bản Darwin của
MÁY MAC (`Darwin/25.5.0`), iPhone thật mang của iOS (`Darwin/27.2.0`). Thứ
đốt egress không phải lúc soát mà là để máy giả lập bật qua đêm.

**CHƯA kiểm:** trên iPhone thật (máy đang có người dùng nên Phản chiếu không
nối được) — nên chưa thấy hình camera thật trong nửa phải, cũng chưa thấy
dải tối dưới điểm số trên nền phòng sáng; phản chiếu lên một cái tivi thật;
Android (tai thỏ/nốt ruồi bên trái, thanh điều hướng bên phải); máy có
Dynamic Island (inset 59–62pt, chỉ tính trên giấy).


## 2026-12-08 — Quà Tết trong tab Cửa hàng: giá Tết + popup mỗi lần vào tab

Chủ app: "tạo ưu đãi làm quà tặng Tết, đơn máy lẻ giá còn 790k, combo là
1190k, mỗi lần khách vào tab cửa hàng là hiện banner popup". Bố cục và chữ
do tôi đặt.

**Giá, ở đâu.** Bảng mới `store_campaigns` (migration
`202612081300_store_campaigns_tet_prices.sql`): mỗi dòng là một chiến dịch
cho một thị trường, có `starts_at`/`ends_at`, `price_label` ("Giá Tết"),
`items` (jsonb: `item_id`, `price`, `label` ngắn cho popup, `tag` dải ruy băng)
và chữ của popup. Dòng đầu: `tet-2027-vn`, 08/12/2026 → hết 27/01/2027, máy
(`neck-plus`) 790.000đ, combo (`item-1789442043284-vn`) 1.190.000đ.

Vì sao không sửa `store_items`: giá thành viên ở đó là list × phần trăm
nguyên (1.690.000đ × 50% = 845.000đ), và không phần trăm nguyên nào của hai
giá list ra đúng 790.000đ hay 1.190.000đ. Muốn ra đúng thì phải đổi "giá
gốc" — tức in một giá gốc bịa ra. Chiến dịch ghi thẳng giá, tự hết hạn, và
chiến dịch sau là một dòng mới chứ không phải một bản build.

- **Máy chủ tính tiền:** `place-app-order` đọc chiến dịch đang chạy của thị
  trường, dùng giá đó nếu thấp hơn giá list (giá cao hơn bị bỏ qua — lỗi gõ
  không thể đẩy giá lên). Tin nhắn đơn cho CSKH ghi "Giá Tết (-53%):
  790.000đ" thay cho "Giá thành viên". Tra chiến dịch lỗi thì đơn vẫn đi theo
  giá thành viên (CSKH gọi xác nhận mọi đơn).
- **App hiển thị:** `useStore.ts` lấy catalog và chiến dịch trong MỘT query
  (`['store_catalog', market]`), gắn `salePrice`/`saleLabel` vào từng item;
  `itemPrice()` trong `storePricing.ts` là chỗ duy nhất tính giá cho trang
  sản phẩm, giỏ, form đặt hàng và thẻ dùng thử — nên không màn nào hiện giá
  khác màn nào.
- Tab Cửa hàng: thẻ góc trên thành "🎁 Giá Tết −53%" (đỏ), thẻ thành viên dưới
  mô tả thành thẻ chiến dịch (QUÀ TẾT THERAHOME · Giá Tết 790.000đ · hạn).

**Popup** (`src/components/store/StoreCampaignPopup.tsx`): mở MỖI lần vào
tab khi có chiến dịch, đúng như chủ app yêu cầu (`visit` đếm lần vào tab,
kể cả lần vào trước khi catalog tải xong). Thẻ tối cùng màu panel cửa hàng;
ảnh trên (cắt phần người từ banner chủ app gửi, bỏ chữ in sẵn — chữ là chữ
thật để đổi được và đọc được), mờ dần vào thẻ; pill "QUÀ TẾT THERAHOME", nút
X; tiêu đề "Tết trao yêu thương"; một câu; hai ô giá bấm được (combo có
viền xanh và ruy băng đỏ "Quà trọn bộ", đứng trước để đẩy combo); dòng hạn;
nút "Chọn quà Tết". Bấm ô hoặc nút: đóng popup và lướt tới đúng sản phẩm.
Bấm ra ngoài, X hoặc nút Back: đóng. Ảnh nằm trong app
(`assets/store/campaign-tet-2027.jpg`, 139 KB) vì popup mở mỗi lần vào tab —
ảnh tải về thì tốn egress; `popup_image_url` thay được ảnh mà không cần build.
Giá trên ô lấy từ `itemPrice` của item, không lấy số trong dòng chiến dịch.

**Câu chữ:** không có "trị liệu", "giảm đau", tên bệnh. Thân: "Quà cho bố mẹ
thư giãn cổ vai gáy mỗi tối, có lộ trình 14 ngày đồng hành trên app."

**Đổi/tắt sau này:** sửa dòng `store_campaigns` (giá, chữ, `ends_at`); xoá
hoặc lùi `ends_at` về quá khứ là tắt cả giá lẫn popup, không cần build.
Từ 2026-12-10 việc này làm trên console, mục "Popup quà tặng" (xem dưới).

**Đã đưa lên (2026-12-08, chủ app cho phép trong chat):** migration
`store_campaigns_tet_prices` trên production (dòng `tet-2027-vn` đang chạy);
`place-app-order` v9. Từ lúc này MỌI đơn trong app — kể cả bản app cũ chưa có
popup — tính 790.000đ / 1.190.000đ; bản cũ vẫn HIỂN THỊ giá thành viên cũ
(845.000đ / 1.245.000đ) cho tới khi có bản app mới, khách được tính rẻ hơn
số đã thấy và tin nhắn đơn ghi đúng giá Tết.

**Đã kiểm trên iPhone 11 Pro Max qua Phản chiếu (bản thật, dữ liệu thật):**
popup hiện khi mở tab; bấm ô máy → đóng và lướt tới máy (790.000đ, gạch
1.690.000đ, "Tiết kiệm 900.000đ", thẻ "Giá Tết −53%", thẻ chiến dịch); form
đặt hàng ghi "Giá Tết đã được áp dụng tự động", dòng "Giá Tết −53%", tổng
790.000đ (KHÔNG gửi đơn — chủ app dặn thử thì không tạo thông báo đơn; 0 đơn
trong `app_orders` 2 giờ qua); giỏ hàng 790.000đ; ra tab Trang chủ rồi vào lại
→ popup hiện lại; nút X, bấm ra ngoài, nút "Chọn quà Tết" (→ combo
1.190.000đ, −52%) đều đóng popup. Typecheck sạch, lint 0 lỗi. Simulator đã
dùng một bản tạm có dữ liệu chiến dịch gắn cứng trước khi có bảng; đã gỡ,
bundle trên iPhone không chứa nó.

**CHƯA:** bản app mới chưa tới khách (cần bản build cửa hàng hoặc OTA — chủ
app quyết); Android chưa chạy; web Shopify vẫn 990k/1.490k (không thuộc việc
này).

### Cùng tối: tách Quà Tết khỏi ưu đãi thành viên

Chủ app: "tách biệt quà Tết với ưu đãi thành viên đi chứ". Bản đầu gộp hai ưu
đãi thành một "Giá Tết −53%", và thẻ "Ưu đãi thành viên giảm 50%" biến mất
khỏi mọi màn trong suốt chiến dịch. Giờ là HAI ưu đãi, mỗi cái nhãn và số
tiền riêng; giá cuối vẫn 790.000đ / 1.190.000đ:

- `itemPrice()` trả về `memberPercent`, `memberPrice` và `campaign: { label,
  saving }` — phần Quà Tết là khoảng cách giữa GIÁ THÀNH VIÊN và giá cuối
  (845.000 → 790.000 = 55.000đ; 1.245.000 → 1.190.000 = 55.000đ). Chiến dịch
  chỉ có hiệu lực khi giá của nó thấp hơn giá thành viên (trước: thấp hơn giá
  list), ở app lẫn `place-app-order`.
- Trang sản phẩm: hai thẻ góc trên ("−50%" như cũ + "🎁 Quà Tết" đỏ); thẻ
  "ĐẶC QUYỀN TRONG APP · Ưu đãi thành viên giảm 50%" giữ nguyên, thêm thẻ thứ
  hai "QUÀ TẾT THERAHOME · Quà Tết giảm thêm 55.000đ · Giảm thêm trên giá thành
  viên, đến hết ngày 27/01/2027".
- Form đặt hàng: hai viên thuốc ("−50%" xanh, "🎁 Quà Tết" đỏ); tóm tắt: Giá
  niêm yết / Ưu đãi trong app −50% / Quà Tết −55.000đ (× số lượng) / Tổng.
- Popup: giá gạch trên ô là GIÁ THÀNH VIÊN (845.000đ / 1.245.000đ), không còn
  giá list — popup nói về Quà Tết, và Quà Tết giảm từ giá thành viên.
- Tin nhắn đơn cho CSKH: Giá gốc / Giá thành viên (-50%) / Quà Tết: −55.000đ /
  Đơn giá: 790.000đ. `app_orders.discount_percent` vẫn là tổng % so với list.
- Dòng chiến dịch: `price_label` "Giá Tết" → "Quà Tết", `popup_note` → "Giảm
  thêm trên giá thành viên, đến hết ngày 27/01/2027" (sửa trực tiếp trên
  production, file migration cập nhật theo). `place-app-order` v10.

Đã kiểm trên iPhone 11 Pro Max qua Phản chiếu (bản thật, `place-app-order`
v10): popup gạch 1.245.000đ / 845.000đ, dòng hạn mới; hai thẻ góc "−50%" và
"🎁 Quà Tết"; trang máy có hai thẻ ưu đãi riêng (thẻ Quà Tết nằm dưới thẻ
thành viên, trên 11 Pro Max phải cuộn phần chữ một chút mới thấy); form đặt
hàng có hai viên thuốc và ba dòng tóm tắt, tổng 790.000đ. Không gửi đơn (0
đơn trong `app_orders`); món thêm vào giỏ khi thử đã xoá. Typecheck sạch,
lint 0 lỗi.

### Cùng tối, lần ba: Quà Tết là MÓN RIÊNG, giá riêng; popup một lần ở tab Lộ trình

Chủ app: "ý tôi là 2 giá khác nhau chứ không phải giảm thêm từ ưu đãi trong
app" — hỏi lại bằng hai bản phác, chủ app chọn **"Quà Tết là món riêng"**.

- `withCampaign` (useStore.ts) không đụng vào món của catalog nữa: máy và
  combo giữ nguyên giá thành viên (845.000đ / 1.245.000đ). Chiến dịch thêm
  một NHÓM riêng ở đầu cửa hàng ("QUÀ TẾT THERAHOME") gồm các món của chính
  nó — "Quà Tết · Combo máy + gối" 1.190.000đ, "Quà Tết · Máy TheraNECK+"
  790.000đ — dựng từ món catalog tương ứng (ảnh, mô tả), id
  `tet-2027-vn:<item_id>`, `baseItemId` = món catalog, `campaignId`.
- `itemPrice`: món chiến dịch có giá CỦA NÓ (`campaignLabel`), không còn là
  "giảm thêm" trên giá thành viên. Trang sản phẩm: món Quà Tết có thẻ "🎁 Quà
  Tết" và thẻ "QUÀ TẾT THERAHOME · Quà Tết: 790.000đ · hạn"; món thường giữ
  "−50%" và thẻ thành viên. Form: "Giá Quà Tết đã được áp dụng tự động.",
  dòng "Quà Tết 790.000đ".
- `place-app-order` v11: app gửi `campaignId` cùng món Quà Tết; máy chủ chỉ
  tính giá chiến dịch khi có `campaignId` (và chiến dịch còn chạy, có món đó,
  giá dưới giá list) — nếu không thì TỪ CHỐI (`409 campaign_not_active`),
  không lặng lẽ đổi sang giá thành viên. Đơn KHÔNG có `campaignId` = giá
  thành viên, kể cả khi chiến dịch đang chạy — nên bản app cũ (không biết món
  Quà Tết) từ v11 trở lại tính đúng giá nó hiển thị. Tên sản phẩm trong đơn:
  "Quà Tết · Combo Phục hồi toàn diện"; dòng giá "Quà Tết: 1.190.000đ". Mã
  giới thiệu/voucher vẫn trừ tiếp trên đơn Quà Tết như mọi đơn.
- Popup: hai ô là LỰA CHỌN (bấm để chọn, viền xanh = đang chọn, mặc định ô
  đầu), nút "Đặt hàng" (`popup_cta` đổi trên production) mở form đặt hàng cho
  món đang chọn. Giá gạch trên ô là giá list. `popup_note` về lại "Ưu đãi
  đến hết ngày 27/01/2027".
- **Tab Lộ trình** (`src/components/store/CampaignOfferOnce.tsx`): cùng popup,
  MỘT LẦN mỗi chiến dịch mỗi máy, khi lộ trình đã tới ngày 3
  (`CAMPAIGN_ROADMAP_DAY`, = max `currentDay` của các lộ trình đã kích hoạt),
  không chen khi thang đau hoặc lời mời khảo sát đang mở. Đánh dấu đã xem ngay
  lúc mở (`useAppStore.campaignPopupsSeen`, lưu AsyncStorage). "Đặt hàng" mở
  form ngay trên tab Lộ trình, không chuyển sang tab Cửa hàng (nơi popup của
  chính nó sẽ lại hiện).

Đã kiểm trên iPhone 11 Pro Max qua Phản chiếu (bản thật, `place-app-order`
v11): popup tab Cửa hàng có nút "Đặt hàng", bấm ô máy thì ô đó được chọn
(viền xanh), "Đặt hàng" mở form "Quà Tết · Máy TheraNECK+" — "Giá Quà Tết đã
được áp dụng tự động", dòng "Quà Tết 790.000đ", tổng 790.000đ; cửa hàng có 6
món (2 Quà Tết đứng đầu + 4 món thường), món Quà Tết có thẻ "🎁 Quà Tết" và
thẻ "QUÀ TẾT THERAHOME · Quà Tết: 790.000đ"; giỏ hàng: máy thường 845.000đ,
combo thường 1.245.000đ (giá thành viên, tách khỏi Quà Tết). Tab Lộ trình
(tài khoản trên máy đang ở ngày 14): popup hiện khi vào tab, "Đặt hàng" mở
form "Quà Tết · Combo máy + gối" 1.190.000đ ngay trên tab Lộ trình; ra Trang
chủ rồi vào lại → KHÔNG hiện lại. Không gửi đơn (0 đơn trong `app_orders` 3
giờ qua). Lần hiện một lần trên máy thử đã dùng mất. Typecheck sạch, lint 0
lỗi.

Lỗi nhỏ có từ trước, chưa sửa: form đặt hàng khi đang mờ dần lúc đóng thoáng
hiện "Ưu đãi 0% đã được áp dụng" (sản phẩm đã về null trong lúc modal còn
fade).

### Cùng tối, lần bốn: không thêm món vào chỗ vuốt ngang; thẻ "Quà Tết" mở popup

Chủ app: "đừng thêm sản phẩm ở chỗ vuốt ngang, vẫn hiện −50% và tag Quà Tết
bên cạnh; đặt hàng Quà Tết bấm từ nút Đặt hàng ở popup, còn nhấn Mua ngay là
−50%; bấm vào tag Quà Tết sẽ hiện popup. Ở tab Lộ trình mỗi người tập từ ngày
thứ 3 trở đi sẽ thấy popup duy nhất 1 lần."

- Pager trở lại đúng catalog (4 món, giá thành viên). Món "Quà Tết · …" vẫn
  được dựng (`campaignProducts` trong useStore.ts) nhưng nằm ở
  `campaign.products`, KHÔNG vào categories — chỉ popup dùng.
- Trang sản phẩm, món chiến dịch có: thẻ "−50%" như cũ + thẻ đỏ "🎁 Quà Tết ›"
  bên cạnh. Thẻ là nút: mở popup, ô quà của chính sản phẩm đó được chọn sẵn
  (`focusItemId`). Thẻ thành viên, giá 845.000đ / 1.245.000đ, "Mua ngay" — đều
  là giá thành viên như trước chiến dịch.
- "Đặt hàng" trong popup là đường DUY NHẤT tới giá Quà Tết: mở form với món
  của chiến dịch (gửi `campaignId`, máy chủ v11 tính giá chiến dịch). Món Quà
  Tết không vào giỏ hàng.
- Tab Lộ trình: một lần mỗi TÀI KHOẢN mỗi chiến dịch (khoá
  `<user id>:<campaign id>` trong `campaignPopupsSeen`), từ ngày 3. Lưu trên
  máy: gỡ app cài lại hoặc đổi máy thì có thể thấy lại một lần.

Đã kiểm trên iPhone 11 Pro Max qua Phản chiếu (bản thật): vào tab Cửa hàng →
popup; đóng → trang combo có "−50%" + "🎁 Quà Tết ›", giá 1.245.000đ, pager 4
món; bấm thẻ Quà Tết → popup (combo chọn sẵn); "Đặt hàng" → form "Quà Tết ·
Combo máy + gối" 1.190.000đ, giỏ không thêm gì; "Mua ngay" → form "Combo Phục
hồi toàn diện" 1.245.000đ, "−50%". Tab Lộ trình (tài khoản ngày 14): popup
hiện lần đầu; ra Trang chủ rồi vào lại → không hiện. 0 đơn trong
`app_orders`. Chưa thử thẻ Quà Tết trên trang MÁY vì Phản chiếu không vuốt
ngang được pager (cùng code với combo). Typecheck sạch, lint 0 lỗi.

**Soát lại toàn bộ trên iPhone 11 Pro Max qua Phản chiếu (2026-12-08, 22:15–22:19,
chủ app yêu cầu):**
- Thẻ "Quà Tết ›" trên trang MÁY (chủ app tự vuốt sang): popup mở, ô máy chọn
  sẵn; "Đặt hàng" → "Quà Tết · Máy TheraNECK+" 790.000đ; số lượng 2 → tổng
  1.580.000đ. "Mua ngay" trên trang máy → 845.000đ, −50%.
- Từ popup đổi chọn máy → combo rồi "Đặt hàng" → "Quà Tết · Combo máy + gối"
  1.190.000đ. Bấm ra ngoài đóng popup; ra Trang chủ vào lại Cửa hàng → popup
  tự hiện (combo chọn sẵn); nút X đóng.
- Giỏ hàng: chỉ 2 món thường của chủ app, giá thành viên; "Đặt hàng" từ giỏ →
  845.000đ. Món Quà Tết không lọt vào giỏ.
- Tab Lộ trình: không hiện lại (đã hiện một lần cho tài khoản này ở bản này).
- Máy chủ: chiến dịch đang chạy 1 dòng; mã chiến dịch sai → không tìm thấy
  (đơn sẽ bị từ chối 409); giá 790.000đ / 1.190.000đ đều dưới giá niêm yết.
  0 đơn và 0 cảnh báo "Đơn hàng mới" trong 4 giờ.
- Chế độ Tivi lần đầu trên iPhone thật: màn chuẩn bị nằm ngang đúng như
  simulator; "Bắt đầu" → đếm ngược 10 (Dừng lại · 1:50 · cung rỗng); đang tập →
  câu nhắc "Chưa thấy bạn" (camera tắt vì Phản chiếu), đồng hồ và cung chạy;
  "Dừng lại" → "Chưa ghi nhận được động tác nào"; "Tập lại" → đếm ngược với
  đồng hồ về 1:50; "Dừng lại" trong lúc đếm ngược → về màn chuẩn bị; "Thoát
  Tivi" → màn dọc; X → về tab trước.
- CHƯA làm lại: "Đặt hàng" từ popup tab Lộ trình ở bản cuối (đã thử ở bản
  trước, cùng form); muốn thấy lại popup Lộ trình trên máy thử phải xoá dữ
  liệu app (mất giỏ hàng của chủ app).


## 2026-12-10 — "Popup quà tặng": CSKH quản lý chiến dịch trên console

Chủ app yêu cầu: "làm thêm 1 mục trên web cskh có thể quản lý được popup quà
tặng như: chỉnh sửa đc nội dung, vị trí hiển thị, hiển thị bao nhiêu ngày,
bật tắt...". Màn hình nằm ở TheraHOME-WEB, `StoreCampaignsView`, có trong cả
NAV_CARE lẫn NAV_ADMIN.

**Migration `202612101000_store_campaigns_managed_from_the_console.sql`:**

- **Cột mới:**
  - `enabled` (bật/tắt).
  - `show_store_popup`, `show_store_tag`, `show_roadmap`: ba vị trí hiển thị.
  - `roadmap_from_day`: popup ở Lộ trình bắt đầu hiện từ ngày tập thứ mấy (1–60).
  - `updated_by`.

  Các cột đều có mặc định trùng với cách 1.0.7 đang chạy: bật, hiện ở cả ba
  chỗ, từ ngày 3.
- **Policy đọc:** đổi thành `using (enabled)`. Tắt một chiến dịch là nó biến
  khỏi mọi app, kể cả 1.0.7, ngay lần tải sau.
- **Ghi:** vẫn không có policy ghi trên bảng. Staff (admin hoặc cskh) đi qua
  ba RPC SECURITY DEFINER:
  - `staff_store_campaigns()`: đọc mọi dòng, kể cả dòng đang tắt.
  - `staff_save_store_campaign(jsonb)`: kiểm cả dòng rồi mới upsert (mã, thị
    trường, khung giờ, độ dài chữ, 1–6 sản phẩm có thật trong
    `store_items` của đúng thị trường, giá > 0).
  - `staff_set_store_campaign_enabled(id, bool)`.
- **Storage:** policy `staff upload campaign images` cho admin và cskh tải ảnh
  vào `store-images/campaigns/`. Ảnh sản phẩm vẫn chỉ admin được tải.

**Edge function `place-app-order`:** `campaignPrice` lọc thêm
`.eq('enabled', true)`, nên tắt chiến dịch là đơn theo giá ưu đãi bị từ chối
ngay. Đơn đó vẫn bị từ chối dù điện thoại còn đang mở popup đã tải từ trước.
**Thứ tự bắt buộc:** chạy migration TRƯỚC rồi mới deploy hàm. Deploy hàm trước
thì truy vấn hỏi một cột chưa có, và mọi đơn chiến dịch sẽ lỗi.

**Có hiệu lực ngay với 1.0.7** (app đọc thẳng các cột này):

- chữ trên popup và ảnh;
- tên ưu đãi;
- sản phẩm và giá;
- ngày bắt đầu và kết thúc;
- bật/tắt.

**Chỉ có hiệu lực với bản sau 1.0.7** (OTA hoặc build mới): bốn cột vị trí.
`fetchStoreCampaign` đọc chúng vào `campaign.placement`, và từng chỗ dùng
chúng như sau:

- `app/(tabs)/store.tsx`: popup khi mở tab dùng `placement.storePopup`, thẻ
  đỏ cạnh sản phẩm dùng `placement.storeTag`.
- `CampaignOfferOnce.tsx`: dùng `placement.roadmap` và `roadmapFromDay`.
  `CAMPAIGN_ROADMAP_DAY` chỉ còn là giá trị mặc định.

**Giá ưu đãi phải thấp hơn giá niêm yết.** Server so với số rút ra từ
`price_text`, gom mọi chữ số lại (`amountFrom`). Console tính đúng cách đó
(`listPriceOf`), cảnh báo và chặn lưu khi giá không thấp hơn. RPC không kiểm
điều này vì `price_text` chỉ là chữ hiển thị.

**Một thị trường chỉ hiện một chiến dịch:** chiến dịch đang chạy và bắt đầu
muộn nhất. Console gắn nhãn "Bị chiến dịch mới hơn che" cho những chiến dịch
đang chạy mà bị chiến dịch khác che mất.

## 2026-12-10 — Log Ingest: cron CRM 2 phút, nhắc chiếc iPhone build 46 cập nhật

Chủ máy hỏi vượt Log Ingestion (0,68/1 GB) và Log Query (68,3/100 GB) thì có
bị tính tiền không, và bảo tối ưu để không vượt.

**Trả lời:** gói Free không bao giờ bị trừ tiền. Nhưng thời gian ân hạn đã
hết từ 08/12. Từ đó, vượt bất kỳ hạn mức nào thì project có thể bị chặn:
request trả 402 và app ngừng chạy. Trang usage ghi hai hạn mức như sau:

- Log Ingestion: bắt đầu tính "sau khi hết ân hạn, đầu 2027".
- Log Query: "chưa tính trực tiếp, sẽ báo lịch áp dụng sau".

Tài liệu Supabase vẫn ghi 5 GB / 1.000 GB. Hạn mức đúng là số trên dashboard
(1 GB / 100 GB). Hơn 98% của cả hai chỉ số đến từ project therahome.

**Đo ngày 09/12 (24 giờ).** Hai đường được gọi nhiều nhất là
`GET notifications` (934 lần) và `GET calls` (929 lần). Phần lớn số đó đến từ
**một chiếc iPhone của khách chạy build 46**: 747 lần `calls`, 640 lần
`notifications`, 1.471 request/ngày, khoảng 17% lượng log ghi. Build 46 ra
trước hai thứ:

- bản sửa vòng lặp kết nối lại realtime (ddecff3, 03/11);
- màn nhắc cập nhật `app_config` (1e04242, 02/11).

Vì vậy cả OTA lẫn Admin đều không chạm được tới máy đó. Đã gửi riêng cho
khách này một thông báo trong hộp thư, loại `schedule`. Bấm vào thì build 46
mở `/home`, đã kiểm trong code của build đó. Kèm theo là một push Expo gửi
thẳng từ SQL, vì `dispatch-push` cần JWT của nhân viên; Expo trả `ok`. Nội
dung nhờ khách vào App Store bấm Cập nhật. Khách cập nhật thì phần 17% này
tự mất.

**Cron `crm-outbox-every-minute` đổi sang `*/2 * * * *`** (migration
`202612101500`). Tên job giữ nguyên vì các migration trước tìm job theo tên.
Tiết kiệm khoảng 1.440 dòng log mỗi ngày.

Cái giá thật nhỏ hơn điều tôi báo chủ máy lúc đầu ("chờ mã vận đơn tối đa
2 phút"). Kiểm lại trong code CRM (`TheraHOME CRM/src/lib/vtp/actions.ts`):
tạo **một** vận đơn thì CRM tự rút hàng đợi ngay sau khi xếp
(`drain(OUTBOX_HANDLERS, 5)`), không chờ cron. Cron chỉ làm hai việc:

- thử lại khi Viettel Post hoặc Shopify lỗi (tối đa 8 lần, khoảng 4 giờ);
- làm nốt phần còn lại khi tạo hàng loạt. CRM làm 4 việc ngay, sau đó mỗi
  lượt cron làm 6 việc. Một lô 40 đơn giờ xong sau khoảng 12 phút thay vì
  6 phút.

Ghi chú ngày 07/11 và 04/12 cho rằng nhân viên ngồi chờ cron, và điều đó
không đúng.

**Thực tế 14 ngày tới 10/12:** CRM nhận 229 đơn Shopify qua webhook, tất cả
vẫn ở trạng thái `new`. CRM cũng nhận 238 webhook từ Viettel Post. Nhưng từ
30/10 chưa có vận đơn nào được tạo trong CRM, và `crm.outbox` chỉ có 9 việc,
đều trong ngày 29/10. Nghĩa là hiện không ai dùng CRM để tạo vận đơn, nên
cron này đang chạy để chờ sẵn.

**Cố ý không đụng:** staleTime toàn cục của React Query. App tải lại khi mở
lại (`focusManager`) là có chủ đích, để tin nhắn và cuộc gọi luôn mới (xem
2026-09-05). Phần log còn lại là khách dùng app bình thường.

**Log Query** chỉ phát sinh khi có ai đó ĐỌC log: các trang Logs/Reports trên
Studio, `query_logs` của agent, Management API. Biểu đồ theo ngày có những
ngày gần 29 GB. Quy tắc:

- tra log trong khung ≤24 giờ, luôn có bộ lọc theo nguồn;
- không để tab Logs/Reports của Supabase mở và tự làm mới.

**Cập nhật cùng ngày: cron đã TẠM DỪNG** (migration `202612101700`,
`active := false`). Chủ máy: "hiện tại tôi đang chưa dùng cái này vì đang sử
dụng pancake nên tạm dừng để tránh vượt mức". Khi job dừng, việc lỗi không
được thử lại và phần còn lại của lô tạo vận đơn hàng loạt nằm chờ, nhưng
không mất. Tạo một vận đơn lẻ trong CRM vẫn chạy. **Bật lại TRƯỚC khi đội bắt
đầu tạo vận đơn bằng CRM**; câu lệnh nằm trong migration.

Đo thêm (24 giờ tới 10/12): chính Worker CRM gọi Supabase khoảng 1.670
request/ngày để xử lý webhook Shopify và Viettel Post, nặng khoảng 3 MB/ngày,
tức khoảng 11% log ghi. Con số này lớn hơn cả cron. Các request đó có UA rỗng
và không gắn người dùng, gọi vào các đường:

- `vtp_wards_v3` (328), `orders`, `webhook_events` (POST + PATCH);
- `addresses`, `customers`, `order_items` (xoá rồi ghi lại);
- `variants`, `vtp_provinces_v3`.

Webhook Shopify của CRM được đăng ký trong Shopify Admin → Settings →
Notifications, ở cấp cửa hàng, nên Admin API không thấy được. Topic
`orders/create` còn có webhook của app (`shopify-order-webhook` trên
supabase.co, dùng cho kích hoạt app). Webhook đó **không được gỡ**.

**Cập nhật lần 2 cùng ngày: TẮT HẲN CRM Cloudflare.** Chủ máy nói: "tôi làm crm
cloudflare để thử nghiệm thôi, tắt đi, ghi nhớ để khi nào cần dùng để bật
lại". Đã tắt hai thứ:

- **4 cron** `crm-*` (migration `202612101800`).
- **3 webhook Shopify** trỏ về `therahome-crm…workers.dev/api/shopify/webhook`
  (Order creation, update, cancellation), gỡ qua Shopify Admin. Webhook của
  app `…supabase.co/functions/v1/shopify-order-webhook` vẫn còn và đã kiểm
  lại trên trang.

Worker, schema `crm`, dữ liệu và webhook Viettel Post (khoảng 17 lượt/ngày)
vẫn để nguyên. Các bước bật lại ghi trong migration và ở đầu README của CRM
(`~/Documents/TheraHOME CRM`). Tiết kiệm dự kiến khoảng 11% log ghi mỗi ngày.

## 2026-12-10 — Popup khi mở app (in-app message)

Chủ máy nói: "tham khảo 1 số mobile app thỉnh thoảng khi người dùng vào app
là cứ thấy banner/popup ... tôi cũng muốn app therahome có tính năng vậy,
đảm bảo trên web có thể quản lý được phần này (cho vào tab popup đang có
luôn)". Đây là kiểu "in-app message" của Shopee, Lazada, MoMo, Firebase In-App
Messaging. Có hai kiểu:

- **Chỉ ảnh (poster):** một tấm ảnh dọc, bấm vào ảnh để mở. Nút X nằm dưới
  ảnh.
- **Thẻ:** ảnh (không bắt buộc), tiêu đề, nội dung, một nút.

**Dữ liệu:** migration `202612102100_app_popups.sql`.

- Bảng `app_popups`. Khách chỉ đọc được dòng đang bật và còn trong thời gian
  chạy (RLS).
- Bảng `app_popup_views`: mỗi khách mỗi popup một dòng (lượt hiện, lượt bấm).
  Chỉ ghi qua `record_app_popup_event`, chỉ đọc qua `staff_app_popups`.
- Console ghi qua `staff_save_app_popup` / `staff_set_app_popup_enabled` /
  `staff_delete_app_popup`, dùng chung guard admin/cskh với popup quà tặng.
- Ảnh nằm ở `store-images/campaigns/popups/<id>/`, dùng lại policy upload
  của `campaigns/`.

**App:**

- `src/lib/appPopups.ts`: logic thuần, chọn popup nào (test:
  `npm run test:popups`).
- `src/hooks/useAppPopups.ts`: 1 request mỗi lần mở app, cache 30 phút.
- `src/components/AppPopup.tsx`: giao diện và `AppPopupHost`, gắn ở
  `app/(tabs)/_layout.tsx`.

**Luật hiển thị:**

- Tối đa 1 popup mỗi lần mở app, chỉ ở Trang chủ, sau khi Home hiện được 1,5
  giây.
- Không hiện ở lần mở mà popup nhắc giờ tập hoặc "Mời bạn bè" đã hiện hoặc
  đang đến lượt. Không hiện khi thẻ cập nhật app đang hiện.
- Poster chỉ hiện khi ảnh đã tải xong. Mất mạng thì không có popup.
- Lọc theo thị trường (hoặc ALL) và đối tượng: tất cả / đã kích hoạt / chưa
  kích hoạt. "Kích hoạt" ở đây là có ít nhất một dòng `user_programs`.
- Tần suất: một lần / mỗi ngày một lần (theo ngày lịch) / mỗi lần mở app.
  Hai loại lặp lại có nút "Không hiện lại", tắt hẳn popup đó cho tài khoản đó
  trên máy đó.
- Nhiều popup cùng đến lượt thì `priority` cao hơn thắng, bằng nhau thì
  popup bắt đầu sau thắng.
- Nhớ trên máy theo tài khoản (`useAppStore.appPopupsSeen`), ghi ngay lúc
  popup mở.
- Link: một màn trong app (`SCREEN_ROUTES`; key lạ thì không mở gì), mở sau
  khi popup đã đóng xong; hoặc một link https mở bằng trình duyệt trong app.
  **Link web thì ngược lại:** popup (Modal) vẫn mở, chỉ nội dung biến mất,
  trình duyệt mở chồng lên trên, đóng trình duyệt rồi mới tắt Modal. Bản đầu
  đóng popup trước rồi 380 ms sau mới mở trình duyệt. Trên simulator, trình
  duyệt không hiện, log iOS báo "Attempt to present SFSafariViewController on
  RCTFabricModalHostViewController whose view is not in the window
  hierarchy". Cùng luật với `ExternalLinkModal.tsx`.

**Thống kê trên console** chỉ đếm tài khoản `account_type = 'normal'`.

**Phát hành:** cần app có `AppPopup.tsx` (OTA cho 1.0.7, hoặc build mới).
Bản đang có trên store không đọc bảng này, nên popup tạo trước đó chỉ được
lưu, chưa ai thấy.

## 2026-12-10 — Skeleton vẽ lại theo đúng hình từng màn

Chủ app: "ở 1 số chỗ đang ske kiểu 1 khối, 1 cục". Lý do:

- **Màu sai.** Trang chủ và Lộ trình mượn cặp màu của màn sáng (`bgCardAlt`
  `#F6F8FC`), nên vẽ ra những phiến gần trắng trên nền xanh đậm.
- **Cửa hàng.** Chỗ ảnh sản phẩm là một khối chữ nhật xám 62%×72%. Trong khi
  ảnh thật là sản phẩm tách nền, đứng trên nền trời.
- **Lộ trình.** Skeleton bắt chước danh sách ngày. Nhưng từ 2026-10-28, cái
  người dùng thấy đầu tiên là lịch tháng và thẻ hôm nay.
- **Trang chủ và Cộng đồng** trả về sớm một màn không có thanh tab.
  - Lúc tải chậm, người dùng không thoát sang tab khác được.
  - Riêng Cộng đồng còn có chữ thanh trạng thái màu tối trên nền tối, và nền
    phẳng.

**Đã làm:**

- **`src/components/ui/Skeleton.tsx`**
  - Thêm `tone="glass"`: dùng `homeGlassColors.skeletonBone` (lớp trắng 10%),
    nên mỗi "xương" mang màu của nền ngay dưới nó.
  - Bone mặc định bo tròn hẳn (pill), để vạch chữ đọc ra là dòng chữ, không
    phải hộp.
  - Có thêm `SkeletonCircle`.
  - Thêm **`SkeletonPulse`**: một đồng hồ dùng chung cho cả app, và một view
    animate cho mỗi *cụm*, không phải cho từng xương.
    - Mỗi cụm có `phase` riêng, nên nhịp "thở" chạy từ trên xuống thành một
      làn sóng.
    - Đồng hồ chỉ chạy khi có ít nhất một cụm đang hiển thị. Bật Reduce Motion
      thì đứng yên.
    - Lý do không làm shimmer cho từng khối: feed Cộng đồng từng phải bỏ
      entrance animation vì tốn khung hình trên bản Release.
- **Trang chủ** (`src/components/home/HomeSkeleton.tsx`)
  - Có header (2 nút kính và vạch tên), 4 vòng chỉ số bằng kính thật, và
    **chính `ArcGauge` ở trạng thái rỗng** (vạch và hạt không phải dữ liệu).
  - Con số ngày vẽ thành hai "chữ số" và chữ bên cạnh, thêm 2 dòng tagline và
    nút. Thêm thanh tab.
  - `heroPending` dùng chung `HomeHeroBones`.
  - Trong vòng chỉ số chỉ có một vạch giá trị: một chấm trên một vạch, đặt
    trong hình tròn, trông như icon người.
- **Lộ trình** (`src/components/roadmap/RoadmapSkeleton.tsx`): thẻ lịch
  (tháng, thứ, lưới 5×7, chú thích, tiến độ) và thẻ hôm nay, đúng kích thước
  của `RoadmapCalendar` và `TodayCard`. `GRID_ROWS`, `ROW_HEIGHT` và
  `MARKER_HEIGHT` được export để hai bên không lệch nhau.
- **Cửa hàng**
  - Chỗ ảnh là một đĩa trắng mờ có icon hộp, kèm 4 chấm trang.
  - Panel vẽ đủ tên, nhóm, giá cùng giá gạch, 2 dòng mô tả, dòng tiết kiệm,
    thẻ ưu đãi thành viên (chỉ có viền, vì nền thẻ thật trùng màu xương) và
    nút ở đáy.
- **Cộng đồng**
  - Nền, thanh trạng thái và thanh tab là thật. Tiêu đề "Cộng đồng" là chữ
    thật, cạnh hai nút.
  - Sau đó là hàng 5 vòng story, composer, 2 bài viết.
- **Thông báo**: nhãn mục, rồi một thẻ kính chứa các dòng ngăn bằng hairline,
  có dòng có thumbnail. Dòng "đang tải thêm" cũng dùng xương mới.

Không đụng `QuestionPreloadSkeleton` (onboarding): code `Animated` cũ đang
chạy tốt, theo luật không chuyển sang Reanimated của `docs/motion.md`.

**Kiểm tra:** bundle Release trên simulator, ép `useSteadyLoading` trả `true`
và ép skeleton của Cửa hàng/Cộng đồng, chụp từng tab trước và sau.
**Phát hành:** chỉ đổi JS, nên đi được bằng OTA cho 1.0.6/1.0.7.


## 2026-12-10 — Hai mức giá trong Cửa hàng: thành viên và khách chưa kích hoạt

**Yêu cầu của chủ app:** khách chưa kích hoạt máy trong app trả giá cao hơn
một chút. Thành viên giữ nguyên giá cũ.

| | Cửa hàng: TheraNECK+ | Cửa hàng: Combo | Quà Tết: máy | Quà Tết: combo |
|---|---|---|---|---|
| Thành viên (có dòng `user_programs`) | 845.000đ | 1.245.000đ | 790.000đ | 1.190.000đ |
| Chưa kích hoạt | 890.000đ | 1.390.000đ | 845.000đ | 1.245.000đ |

**Dữ liệu** (`202612102300_store_non_member_prices.sql`):
- Cột `store_items.non_member_price` và khoá `non_member_price` trong từng
  phần tử `store_campaigns.items`. Để null nghĩa là mọi người cùng trả giá
  thành viên.
- `staff_save_store_campaign` được tạo lại y hệt bản 202612101000, chỉ thêm
  trường này. Bản trên production đã được so md5 với file trước khi thay.
- Web console sửa ở hai nơi:
  - tab Sản phẩm: "Thành viên — giảm %" và "Khách chưa là thành viên — giá";
  - tab Popup quà tặng: cột "Giá thành viên" và "Giá chưa kích hoạt".
- Console từ chối giá chưa kích hoạt nằm ngoài khoảng giữa giá thành viên
  và giá niêm yết.

**Ai là thành viên:** có ít nhất một dòng `user_programs`, hoặc tài khoản
App Review. Tài khoản review luôn được qua mọi cổng.
- Phía app tính bằng `useStoreMember()` trong `useStore.ts`. Hook này không
  tốn request riêng: Home đã tải sẵn cả hai nguồn dữ liệu.
- Phía máy chủ, `place-app-order` tính lại từ dữ liệu của chính nó.
- Tài khoản CSKH chưa kích hoạt sẽ thấy giá của khách chưa kích hoạt. Đây
  là chủ ý, để họ thấy đúng thứ khách thấy.

**Không tính tiền khác với màn hình:**
- `place-app-order` chỉ áp giá chưa kích hoạt khi client gửi
  `pricing: 'tiered'`. Chỉ bản app có code này mới gửi cờ đó.
- Build hoặc bundle cũ hiện giá thành viên cho mọi người, nên máy chủ cũng
  tính giá thành viên cho chúng.
- Nếu không đọc được trạng thái thành viên, app hiện giá cao hơn. Máy chủ
  khi đó chỉ có thể tính bằng hoặc thấp hơn số đã hiện.
- Hàm `validPrice` giống nhau ở app (`storePricing.ts`) và máy chủ:
  - giá cửa hàng: không cao hơn giá niêm yết;
  - giá Quà Tết: thấp hơn hẳn giá niêm yết.
  Giá sai thì bị bỏ qua, không bao giờ bị tính tiền.

**Giao diện:**
- Thẻ "−%" ở đầu trang hiện đúng phần trăm người xem được giảm.
- Với khách chưa kích hoạt, thẻ đặc quyền đổi thành "Giá thành viên
  845.000đ — Dành cho khách đã kích hoạt máy TheraHOME trong app".
- Tin nhắn đơn gửi CSKH ghi "Giá khách chưa kích hoạt" thay cho "Giá
  thành viên".

**Kiểm tra:** `npm run test:store` (6 ca, đúng các con số trên).
**Phát hành:**
- Thứ tự: migration → deploy `place-app-order` → push web → OTA.
- Web và bundle mới đều đọc cột mới:
  - web lên trước migration thì hỏng tab Sản phẩm;
  - OTA lên trước thì app rơi vào phương án dự phòng không lọc thị trường,
    khiến Cửa hàng hiện sản phẩm của cả ba nước.
- Phần app đi bằng OTA cho 1.0.7; build cũ hơn vẫn thấy và trả giá thành viên.
- `src/types/database.ts` đã được generate lại từ database (xem mục
  "Kiểu dữ liệu sinh lại" bên dưới).

## 2026-12-10 — Voucher tặng qua thông báo, nhập mã khi đặt hàng

Yêu cầu của chủ máy: "bắn noti tặng voucher khi đặt hàng cho đối tượng khách
hàng cụ thể". Chủ máy đã chọn:
- voucher gửi trước bằng thông báo, form đặt hàng có ô nhập mã;
- giảm theo số tiền hoặc theo %;
- dùng cho mọi sản phẩm, kể cả Quà Tết;
- bốn nhóm khách: chưa kích hoạt, đã kích hoạt (chủ máy), chưa từng đặt hàng
  trong app, danh sách SĐT/email. "Tất cả khách" có sẵn.

**Dữ liệu** (`202612102330_gift_vouchers.sql`):
- `voucher_campaigns`: một đợt = một mã + mức giảm + thời hạn + nhóm khách +
  nội dung thông báo (VN/EN/MS) + giờ gửi. Trạng thái: `draft` →
  `scheduled` → `processing` → `sent`.
- `voucher_grants`: ai được tặng, mỗi người một dòng, dùng tối đa một lần.
- `app_orders.gift_voucher_*`: đơn đã dùng voucher nào, giảm bao nhiêu.

**Nhóm khách** (`voucher_audience`):
- "Khách" là `account_type = 'normal'` cùng thị trường với voucher; hồ sơ
  không có quốc gia tính là VN.
- Danh sách SĐT/email khớp với mọi loại tài khoản, để nhân viên tự thử bằng
  số của mình. So khớp theo 9 số cuối của SĐT, email so chữ thường, trên
  `profiles`, `auth.users`, `user_access_contacts` và `app_orders`.
- Danh sách được chốt lúc gửi, không phải lúc tạo.

**Gửi:** cron `dispatch-upsell-campaigns` (5 phút) gọi
`grant_voucher_campaign`. Hàm này ghi grant và dòng thông báo (type `ad`)
trong một transaction, rồi trả về đúng những người vừa được tặng để đẩy push.
Chạy lại sau lỗi không tặng hay đẩy trùng ai. Push lỗi không đưa đợt về hàng
đợi (thông báo trong app đã có); lỗi được ghi trong kết quả cron.

**Dùng mã:**
- App: ô "Mã voucher" + nút "Áp dụng" + danh sách voucher của khách để bấm
  chọn (`my_vouchers`). Bấm Áp dụng gọi `check_voucher_code`.
- `place-app-order` kiểm tra lại mã TRƯỚC khi ghi đơn. Mã hết hạn, đã dùng,
  bị tắt hay không phải của khách → 409 `voucher_invalid` kèm lý do, không
  có đơn nào được ghi; app báo lý do để khách đặt lại.
- Sau khi ghi đơn, `apply_gift_voucher_to_order` khoá đơn và grant rồi trừ
  tiền. Tiền do máy chủ quyết; con số trên app chỉ để hiển thị
  (`src/lib/vouchers.ts` dùng cùng công thức với `voucher_discount()`).
- Mỗi đơn một ưu đãi: voucher quà tặng thay cho voucher giới thiệu của chính
  khách, voucher đó được giữ cho đơn sau. Form ghi rõ điều này. Đơn đầu của
  người được giới thiệu VẪN gắn với lượt giới thiệu (người chia sẻ được
  thưởng) dù có dùng voucher quà tặng (sửa 2026-12-10, xem dưới).
- Giảm %: có thể đặt mức giảm tối đa. Không bao giờ giảm quá giá đơn. VN làm
  tròn đến đồng.
- Đơn bị huỷ thì voucher trở lại "chưa dùng" (nếu còn hạn).
- Tài khoản App Review dùng được mọi mã đang bật, được tặng ngay lúc dùng.

**Kiểm tra:** `npm run test:store` (13 ca: 6 giá hai mức + 7 voucher).

**Phát hành:**
- Thứ tự: migration → deploy `place-app-order` + `dispatch-upsell-campaigns`
  → push web → OTA.
- Web đọc đơn bằng `select("*")`, nên tab Đơn hàng không hỏng nếu web lên
  trước migration; tab Voucher thì cần migration.
- Build/bundle cũ không có ô nhập mã; khách vẫn nhận thông báo nhưng chỉ
  dùng được mã sau khi có OTA.
- `src/hooks/useVouchers.ts` gọi RPC có kiểu đầy đủ, không còn `as never`
  (sau khi `src/types/database.ts` được generate lại).

### Cùng ngày, sửa sau khi rà lại (migration `202612110000_voucher_notifications_open_the_voucher.sql`)

Chủ máy bấm thông báo voucher thì app mở popup Quà Tết ("chưa hợp lý lắm").
Giờ:
- `notifications.voucher_campaign_id` cho biết thông báo nào là voucher. Push
  mang `voucherCampaignId`. Bấm vào thì mở `/store?voucher=<id>`: tab Cửa
  hàng hiện thẻ voucher (`StoreVoucherSheet`) thay cho popup Quà Tết. Nút
  "Dùng ngay" mở form đặt hàng với mã đã điền sẵn (`initialVoucher`). Mã đã
  dùng hoặc hết hạn thì hiện thẻ "không còn dùng được".
- Ô voucher đã áp trong form dùng `darkColors.successTint`. Form luôn nền tối;
  token của theme sáng làm ô thành màu bạc hà nhạt.

Các lỗi agent rà ra, đã kiểm lại trong code rồi mới sửa:
- **Mở lại đơn đã huỷ** làm một mã dùng được hai lần. Trigger nay lấy lại
  voucher khi đơn rời trạng thái huỷ, hoặc chặn với lời báo trên console nếu
  mã đã dùng cho đơn khác. Voucher giới thiệu (`referral_on_order_status`)
  có cùng lỗi từ trước; đã sửa ở `202612110010` (mục bên dưới).
- **Đơn dùng voucher bỏ qua bước gắn lượt giới thiệu,** nên người chia sẻ
  không được thưởng. `place-app-order` nay luôn gọi
  `apply_referral_to_order`. Hàm này bỏ qua voucher riêng của người mua khi
  đơn đã có voucher quà tặng. Migration phải chạy TRƯỚC khi deploy hàm, nếu
  không hai voucher sẽ cộng dồn.
- **Mã bị mất do tranh chấp** (hai máy cùng đặt): trước đây đơn vẫn đi với
  giá đầy đủ mà không báo. Nay đơn bị gỡ và app báo lý do.
- **Lỗi sau khi đã trừ mã** (ghi tin nhắn đơn thất bại): đơn được chuyển sang
  huỷ để trả lại mã, nên khách bấm gửi lại không bị báo "đã dùng".
- `grant_voucher_campaign` trả một mảng jsonb. Kiểu trả về dạng bảng bị
  PostgREST cắt ở 1.000 dòng, nên khách thứ 1.001 trở đi không nhận được
  push.
- Push voucher gửi theo từng đợt 100, một đợt lỗi không chặn các đợt sau.
- `useStoreMember`: đọc sản phẩm lỗi thì trả về `false` (giá cao hơn), không
  để tab Cửa hàng kẹt mãi ở màn khung xương.
- Console: "50k"/"1tr" được hiểu đúng. Trước đây "50k" thành 50đ. Chặn số
  tiền dưới 1.000đ, và chặn gửi thông báo trước ngày mã bắt đầu dùng được.

Chưa sửa, đã báo chủ máy:
- Giá cho khách chưa kích hoạt chỉ áp khi app gửi `pricing: 'tiered'`. Bản
  app cũ vẫn trả giá thấp hơn. Đây là chủ ý: không bao giờ thu quá số tiền
  màn hình đã hiện.
- Nhóm "Danh sách SĐT" cũng khớp theo SĐT giao hàng của các đơn cũ.

### Cùng ngày: mở lại đơn có voucher giới thiệu (migration `202612110010_referral_order_reopened.sql`)

Huỷ đơn thì `referral_on_order_status` trả voucher giới thiệu của người mua
về "chưa dùng" và thu lại thưởng của người chia sẻ (nếu chưa tiêu). Khi CSKH
mở lại đơn đó, trước đây không có gì được đảo lại: đơn vẫn giữ tiền giảm
trong khi voucher dùng lại được (một mã, hai đơn), còn người chia sẻ mất
thưởng cho một đơn rốt cuộc vẫn giao. Giờ khi đơn rời trạng thái huỷ:
- Voucher của người mua bị lấy lại. Nếu nó đã dùng cho đơn khác hoặc đã bị
  vô hiệu, việc đổi trạng thái bị chặn, console hiện lời báo "Voucher giới
  thiệu của đơn này đã được dùng cho đơn khác… Hãy tạo đơn mới cho khách."
- Lượt giới thiệu còn đang chờ đơn đầu tiên thì được gắn lại vào đơn và
  thưởng lại cho người chia sẻ, cùng phép kiểm trùng SĐT như lúc đặt. Lượt đã
  được đơn sau của bạn bè lấy thì để nguyên.
- Lượt bị đóng chỉ vì người chia sẻ đã tiêu thưởng trước khi đơn bị huỷ
  (`order_cancelled_after_reward_spent`) thì trở về `delivered`, ghi chú
  `order_reopened`.
- Nhánh huỷ giữ nguyên, chỉ thêm điều kiện: chỉ trả voucher mà CHÍNH đơn này
  đã dùng (`used_order_id = new.id`).

Đã chạy thử trên production trong một khối tự huỷ (test11 làm người mua,
uitester làm người chia sẻ), đủ bốn tình huống: huỷ → mở lại; người chia sẻ
tiêu thưởng rồi mới huỷ → mở lại; mã đã dùng cho đơn mới → mở lại đơn cũ bị
chặn. Lúc chạy, production chưa có voucher giới thiệu nào ở trạng thái đã
dùng, nên điều kiện mới không đụng dữ liệu cũ.

### Kiểu dữ liệu sinh lại

`src/types/database.ts` được generate lại bằng MCP `generate_typescript_types`
(bản cũ lệch khoảng 2.000 dòng so với database). Kiểu mới chặt hơn làm lộ ba
chỗ, đều chỉ là kiểu, không đổi hành vi:
- `useCalls.ts`: Row của `calls` giờ có trường tính `log_call_to_thread`, RPC
  không trả về trường này; `toCallRow` nhận Row đã bỏ trường đó.
- `useQuiz.ts`, `useTrial.ts`: cột jsonb NOT NULL không nhận `null`, nên ép
  về `NonNullable<Json>`.
Bỏ được `as never` ở `useVouchers.ts` và `useAppPopups.ts`.

## 2026-12-11 — Voucher cho sản phẩm được chọn, thẻ voucher hiện đủ nội dung, "Xem thêm" trong hộp thư

Chủ app gửi thử voucher 20.000đ "khi mua miếng dán + gel" cho test11 và gặp
ba chỗ chưa ổn:
- Bấm thông báo thì ra popup Quà Tết. Nguyên nhân: máy đang chạy bản JS cũ
  (trước OTA `3c073655`). Hàm `my_vouchers()` không được gọi lần nào trong
  lúc chủ app mở thông báo, mà bản cũ chưa có thẻ voucher nên mở thẳng tab
  Sản Phẩm. OTA chỉ chạy từ lần mở app nguội thứ hai sau khi tải về.
- Hộp thư cắt tiêu đề còn 1 dòng, nội dung còn 2 dòng; các bước đặt hàng
  trong thông báo không đọc được ở đâu trong app.
- Mã dùng được cho mọi sản phẩm, thẻ voucher còn ghi "Dùng cho mọi sản phẩm",
  và "Dùng ngay" bắt khách tự vuốt tìm sản phẩm.

Đã làm (migration `202612110100_vouchers_for_chosen_products.sql`):
- **Server:**
  - `voucher_campaigns.item_ids`: id sản phẩm trong catalog, cùng thị trường
    với đợt; để trống là mọi sản phẩm.
  - `voucher_check_for` / `check_voucher_code` nhận thêm `p_item_id` (có giá
    trị mặc định). Sai sản phẩm thì trả `wrong_item` kèm tên sản phẩm đúng.
  - `apply_gift_voucher_to_order` kiểm `app_orders.store_item_id` của chính
    đơn, nên luật vẫn giữ kể cả khi bên gọi không truyền sản phẩm.
  - Đơn Quà Tết tính theo sản phẩm catalog của nó.
  - Tài khoản review được bỏ qua luật sản phẩm, như mọi luật khác.
  - `my_vouchers()` trả thêm danh sách sản phẩm, cùng tiêu đề và nội dung
    thông báo theo ngôn ngữ của khách.
  - Hai chữ ký hàm cũ bị drop để lời gọi theo tên của bản app cũ và
    `place-app-order` đang chạy không bị nhập nhằng.
- **`place-app-order`:** bước kiểm trước truyền `p_item_id`.
- **App:**
  - Thẻ voucher ghi "Dùng cho: …", hiện nguyên thông báo (cuộn được).
  - Voucher cho đúng một sản phẩm có nút "Đặt ngay": mở thẳng form đặt
    sản phẩm đó (giá thành viên, dòng catalog chứ không phải dòng Quà Tết),
    mã đã áp dụng. Voucher khác vẫn là "Dùng ngay".
  - Form đặt hàng chỉ gợi ý voucher dùng được cho sản phẩm đang đặt. Gõ mã
    sai sản phẩm thì báo "Mã này chỉ dùng cho …".
  - Hộp thư: mỗi dòng có "Xem thêm" / "Thu gọn" khi tiêu đề hoặc nội dung
    bị cắt. Việc đo dùng một bản sao vô hình, dài đủ, nằm cùng khung với
    chữ thật, vì `onTextLayout` của Text đã giới hạn dòng báo đủ số dòng
    trên iOS nhưng chỉ báo số dòng hiện trên Android.
- **Console** (tab Voucher):
  - Thêm mục "Áp dụng cho sản phẩm" (mặc định mọi sản phẩm). Đổi thị
    trường thì bỏ các sản phẩm không thuộc thị trường mới.
  - Bảng ghi phạm vi dưới mức giảm.
  - "Điền nội dung gợi ý" viết sẵn các bước đặt hàng khớp với nút trên thẻ.

### Thông báo trỏ tới một sản phẩm của Cửa hàng (2026-12-11, chiều)

Owner: "bấm vào sẽ bay đến tab cửa hàng, sản phẩm Miếng dán nóng thay vì thấy
popup quà tết".

- `app/(tabs)/store.tsx` nhận `?item=<store_items.id>`: pager lật tới sản phẩm
  đó, và lần vào tab này không bật popup Quà Tết (giống lần vào vì voucher).
  Voucher chỉ dùng cho MỘT sản phẩm cũng lật pager tới sản phẩm đó, nên đóng
  thẻ voucher là đứng ngay ở trang sản phẩm.
- Bẫy thứ tự effect: khi tab được mở kèm param, effect đọc param của màn chạy
  TRƯỚC sự kiện focus của navigator (effect của cha), và focus effect thì
  reset pager về sản phẩm đầu. `pendingJump` (ref) là cách focus effect biết
  để bỏ qua lần reset đó; `quietVisit` giữ "không popup" tới khi rời tab.
- Push `type: 'ad'` có `itemId` + `destination: 'store'` mở `/store?item=`
  (`app/(tabs)/_layout.tsx`). Máy chủ chưa gửi `itemId` cho đợt upsell nào:
  muốn chọn sản phẩm trong console cho thông báo quảng cáo thường thì cần thêm
  cột ở `upsell_campaigns` + `notifications` và truyền qua
  dispatch-upsell-campaigns. Voucher thì không cần: app suy ra từ phạm vi.
- Đã chạy trên simulator (Release): push voucher giả bằng `simctl push` (data
  nằm ở key `body` của payload APNs), link `therahome:///store?item=…` từ
  Trang chủ, và vào tab bình thường vẫn ra popup Quà Tết + sản phẩm đầu.

### App tự khởi động lại khi bản OTA mới đã tải xong (2026-12-11)

Owner: "những người dùng khác họ ko biết thì sao". Trước đây bản OTA tải về
lúc mở app và chỉ chạy ở lần mở lạnh kế tiếp; iOS giữ app trong bộ nhớ nhiều
ngày nên khách có thể chạy bản cũ rất lâu.

- `src/hooks/useOtaAutoReload.ts` (gắn ở `RootNavigator`): bản mới tải xong
  khi màn splash còn hiện → khởi động lại ngay (splash chạy lại, không mất
  gì); app quay lại sau ≥ 15 phút ở nền mà có bản chờ → khởi động lại. App chỉ
  được mở lại từ nền thì hỏi máy chủ tối đa 1 lần/giờ.
- Không khởi động lại khi: đang có cuộc gọi đổ chuông, đang ở `/call`,
  `/train`, `/trial`, `/community/create`, `/chat`, app không ở foreground
  (VoIP đánh thức nền), hoặc lần mở/quay lại đến từ bấm thông báo hay deep
  link — expo-notifications chỉ giao cú bấm cho JS context đang chạy, khởi
  động lại là mất đích đến.
- Chống vòng lặp: id bản đã khởi động lại vì nó được ghi vào AsyncStorage,
  không khởi động lại lần hai cho cùng một bản.
- Màn chuyển tiếp dùng `reloadScreenOptions` màu `splashColors.field`, cùng
  màu mở đầu của splash, để không chớp trắng. Binary 1.0.7 có expo-updates
  57.0.29 (commit c72f2e8) nên hỗ trợ tham số này.

### Voucher tặng khi kích hoạt máy (2026-12-11)

Owner: "bắn noti đến các tài khoản đã tải app nhưng chưa kích hoạt, sau khi
kích hoạt sẽ nhận được voucher 100k với đơn có máy và 50k với gối và 20k với
miếng dán".

- Voucher thường được tặng lúc gửi. Kiểu mới `audience = 'on_activation'`
  (migration `202612110200_vouchers_on_activation.sql`): lúc gửi không ai
  nhận; trigger statement-level trên `user_programs` tặng mọi đợt
  `on_activation` còn hạn, đúng thị trường, ngay lần kích hoạt ĐẦU TIÊN của
  khách (chưa có dòng `user_programs` nào trước câu lệnh đó), kèm một dòng
  hộp thư cho mỗi voucher. Chủ máy cũ không bao giờ bị quét vào, kể cả khi
  catalog có sản phẩm mới được cấp cho mọi người đã kích hoạt. Lỗi bên trong
  bị nuốt (warning), không bao giờ chặn việc kích hoạt.
- Thông báo mời là một upsell thường, target mới `unactivated:VN`
  (`dispatch-upsell-campaigns`): `unactivated` cũ gửi mọi thị trường, nên ưu
  đãi bằng VND sẽ tới cả tài khoản US/Malaysia. Không gắn voucher vào thông
  báo mời: khách chưa giữ voucher thì bấm vào sẽ ra thẻ "Voucher không còn
  dùng được".
- Đã chạy thử trong một giao dịch rồi rollback: tặng đúng 1 đợt hợp lệ, bỏ
  qua đợt US / đợt đang tắt / đợt kiểu gửi-lúc-gửi; dòng hộp thư và
  `recipient_count` đúng; audience lúc gửi = 0. `user_programs` có unique
  (user, product) nên "thêm dòng cho chủ máy cũ" không xảy ra với 1 sản phẩm.
- Console: nhãn "Tặng khi khách kích hoạt máy" + chú thích trong form.
- Đợt đầu (2026-12-11, hạn hết 12/12 23:59:59): KICHHOAT100 (máy TheraNECK+
  hoặc Combo), KICHHOAT50 (Gối công thái học), KICHHOAT20 (Miếng dán Vinh
  Gia). Đã thử trên production rồi rollback: trước kích hoạt `not_eligible`;
  sau kích hoạt có 3 voucher + 3 dòng hộp thư, mã 100k bị từ chối với gối.
  Thông báo mời (upsell `167e5161`, target `unactivated:VN`, mở tab Lộ trình)
  gửi 11:33: 246 hộp thư, 145 thiết bị / 143 người có push. Cuộc gọi pg_net
  của cron báo timeout 5s nhưng hàm vẫn chạy xong — trạng thái `sent` chỉ
  được ghi sau khi Expo nhận hết các lô.

## 2026-12-11 — TheraAI: chưa biết thì gọi "anh/chị", không hỏi nữa

Chủ tài khoản thấy câu "Cho em hỏi em nên gọi là anh hay chị ạ?" ở cuối câu
trả lời "hơi buồn cười": "cứ xưng anh/chị thôi, ko cần hỏi, chỉ xưng anh hoặc
chị khi đã biết cụ thể". Đổi luật (prompt trong `ai_prompts` + `chat-ai-reply`
v55): chưa biết thì gọi "anh/chị"; biết rõ từ lời khách thì gọi đúng "anh" hoặc
"chị"; không bao giờ hỏi. `fixAddress` giờ chạy cả khi chưa biết: thay "bạn"
bằng "anh/chị" và xoá câu hỏi anh-hay-chị nếu Haiku vẫn viết ra.

## 2026-12-11 — Giao diện Noel bật/tắt từ Admin, icon Noel đổi như MB Bank

Chủ tài khoản muốn "khoác áo" Noel cho Home, Lộ trình, Cửa hàng trong khoảng
một tuần rồi trở về như cũ, không xoá giao diện hiện tại, và đổi icon app theo
mùa như MB Bank. Noel là **một lớp riêng**: tắt thì mọi màn vẽ y hệt trước.

**Công tắc** — 3 dòng `app_config` (migration `202612111500_seasonal_theme_switch`):
`seasonal_theme` (`noel` = bật, trống = tắt), `seasonal_theme_from`,
`seasonal_theme_until` (YYYY-MM-DD, giờ Việt Nam, cả hai đầu tính trọn ngày;
sai định dạng = coi như tắt). Sửa ở Admin → Nội dung ứng dụng → Cấu hình chung
(nhãn tiếng Việt). `resolveSeason` + `useSeasonStatus` ở `src/lib/season.ts`;
app_config có staleTime 5 phút, nên đổi xong app mở lại mới thấy ngay.
`EXPO_PUBLIC_SEASON=noel` trong `.env.local` vẫn ép bật để xem trước.

**Lớp vẽ** — `src/theme/noel.ts` (token), `src/components/seasonal/`
(Snowfall, StringLights, SantaHat, SnowCap). Home: tuyết, đèn quanh vòng cung,
chữ chào, mũ Noel trên mascot. Lộ trình: tuyết, dây đèn, sao ở ngày cuối.
Cửa hàng: **chỉ đổi bầu trời** sang xanh băng — chủ tài khoản bỏ tuyết rơi và
đám tuyết dưới chân sản phẩm ("ko cần thêm đám mây/tuyết rơi"). Community không đổi.

**Icon** — `expo-alternate-app-icons` 11 (plugin trong `app.json`, ảnh ở
`assets/seasonal/`), `useSeasonalIcon()` gọi từ Home. Guard theo tên module
`ExpoAlternateAppIcons`. Chỉ đổi khi app_config **đã tải xong** (`isReady`):
trước đó `get()` trả giá trị rỗng, app sẽ đổi về icon thường rồi lại sang Noel —
hai lần hộp thoại iOS "Bạn đã thay đổi biểu tượng…" (hộp thoại này của hệ
thống, không tắt được; chỉ hiện một lần mỗi lần đổi). Android đổi
activity-alias khi app xuống nền.

**Đến tay khách**: phần vẽ đi bằng OTA cho 1.0.6/1.0.7; **icon cần bản build
native mới** (1.0.8). Bản cũ chưa có module thì `useSeasonalIcon` tự bỏ qua.

**Đã kiểm tra** (simulator iPhone + iPhone thật, bản tắt OTA): bật/tắt từ Admin
thật lưu vào Supabase và app đổi theo; ngày bắt đầu ở tương lai = tắt; ngày
kết thúc đã qua = tắt; mở lại khi icon đã là Noel thì không hiện hộp thoại.
Admin giờ báo lỗi thật khi RLS chặn lưu (trước kia "Đã lưu" giả).
Android (AVD therahome_cskh, bản release tắt OTA): bật thì Home có tuyết, đèn,
chữ chào, mũ Noel, Lộ trình có dây đèn, icon trong ngăn ứng dụng đổi sang Noel
sau khi app xuống nền (launcher entry = `MainActivityNoel`); tắt thì giao diện và
icon về `MainActivityDefault`. Android không có hộp thoại như iOS.

## 2026-12-13 — Loại đơn: Đơn lẻ / Combo / Khác

Theo yêu cầu chủ máy: mỗi khách mua phải lưu lại loại đơn, để biết ai mua máy lẻ (chưa có gối) mà mời mua gối.

- Migration `202612131600_order_purchase_type.sql` thêm cột `purchase_type` (`single` / `combo` / `other`) vào `orders` và `product_activation_contacts`.
- `shopify-order-webhook` tự tính loại đơn từ `line_items`. Combo từng được bán theo hai cách: sản phẩm "Combo Phục Hồi Toàn Diện" (TH02), và phổ biến hơn là máy + gối nằm chung một đơn. Cả hai đều tính là combo. Đơn cũ không có SKU, còn máy từng đổi tên, nên hàm khớp cả SKU lẫn tên sản phẩm.
- Trigger xếp hàng chép loại đơn sang liên hệ kích hoạt. Khi loại đơn của một đơn được điền sau (bổ sung dữ liệu cũ), các liên hệ còn trống cũng được điền theo. Loại do CSKH chọn tay thì không bị ghi đè.
- Console → Kích hoạt:
  - thêm SĐT tay (khách mua qua Messenger, Shopee, Zalo) bắt buộc chọn loại đơn;
  - mỗi dòng khách có ô chọn loại đơn để sửa hoặc điền;
  - gõ "chưa rõ" vào ô tìm kiếm để lọc ra những khách chưa có loại đơn.
- Dữ liệu cũ: 506 chủ máy kích hoạt bằng đơn Shopify đã được phân loại bằng cách đọc từng đơn trên Shopify (198 combo, 308 máy lẻ). Các đơn Shopify cũ chưa kích hoạt để trống, vì webhook không có quyền đọc Shopify Admin API để tự bổ sung. 114 chủ máy được thêm tay trước ngày này cũng để trống, CSKH điền dần (thêm 4 chủ máy không có dòng liên hệ nào, nên không điền được trên console).
- Đã chạy trên production ngày 13/12: migration, webhook v39, bổ sung dữ liệu cho 506 đơn. Kiểm tra lại cho thấy 198 combo, 308 máy lẻ, 118 chưa rõ.

## 2026-12-13 — Gối 540k + voucher GOI50; `voucher_audience('contacts')` nhanh lại

- Chủ máy đổi giá gối công thái học trong app: giảm 25% thay vì 30%, từ giá gốc 720.000đ còn 540.000đ (`store_items.discount_percent`, `item-1789440963558-vn`).
- Voucher **GOI50**: giảm 50.000đ, chỉ áp cho gối, nên còn 490.000đ, hạn đến hết 24/12/2026. Gửi cho 307 chủ máy mua máy lẻ (`purchase_type = 'single'`) và thêm khanha1k59. Không gửi cho tài khoản của chủ máy. Danh sách là email đăng nhập của từng tài khoản (audience `contacts`), chạy thử khớp đúng 308 người. Freeship và tặng gel nằm trong lời mời. App không thu phí ship; khách cần gel thì ghi "cần gel" ở ô Ghi chú, CSKH xử lý khi gọi xác nhận đơn.
- Lỗi lộ ra khi gửi: nhánh `contacts` của `voucher_audience` chạy một truy vấn con cho mỗi cặp (profile, liên hệ). Với 308 email, riêng bước tính đối tượng mất 8,4 giây. `dispatch-upsell-campaigns` gọi `grant_voucher_campaign` qua PostgREST, mà role `authenticator` có `statement_timeout = 8s`, nên mỗi lần cron chạy đợt gửi đều bị huỷ và quay về `scheduled`. Không ai nhận được gì, và không có dòng lỗi nào trong database. Các đợt `contacts` trước chỉ có 1 liên hệ nên không thấy. Migration `202612131800_voucher_audience_contacts_fast.sql` viết lại thành mỗi nguồn liên hệ quét một lần, join với danh sách khoá: kết quả giống hệt, 81–129 ms.
- **Ghi nhớ:** mọi hàm mà edge function gọi qua `admin.rpc(...)` đều chịu giới hạn 8 giây đó, kể cả khi dùng service role. Chạy thử trong `execute_sql` (role postgres, không có giới hạn) KHÔNG chứng minh hàm sẽ chạy được qua API; phải đo thời gian.

## 2026-12-14 — Màn hình gọi: nút thu nhỏ, tên và khung camera nhỏ không còn nằm dưới tai thỏ / Dynamic Island

Chủ app test cuộc gọi video trên iPhone 11 Pro Max (test14) và iPhone 15 Pro (admin): "nút back phía trên bị che khuyết", chữ phía trên "bị che 1 nửa"; yêu cầu giao diện đúng trên nhiều máy, nhất là iPhone 15 Pro.

- **Nguyên nhân:** nút thu nhỏ (`chevron-down`), tên + giờ gọi trên video và dòng "Mạng yếu" là phần tử `position: 'absolute'` nằm TRONG lớp có padding, với `top: 0, left: 0` / `top: 52`. Yoga đặt phần tử tuyệt đối có inset theo viền khung cha, KHÔNG cộng padding (`node_modules/react-native/ReactCommon/yoga/yoga/algorithm/AbsoluteLayout.cpp`, `positionAbsoluteChild`: inset + border + margin). Nên nút nằm đúng góc màn hình, dưới đồng hồ và bị góc bo cắt; tên trên video (`top: insetTop - 16`) chạm tai thỏ / Dynamic Island. Chú thích cũ trong file nói ngược lại ("absolute child is laid out inside its parent's padding") và đã được sửa.
- **Khung camera nhỏ (`CallPip`)** dùng `useSafeAreaInsets()`, mà trong `fullScreenModal` giá trị `top` là 0, nên khung bắt đầu ở y = 8, đè lên thanh trạng thái.
- **Sửa:** `src/lib/modalSafeArea.ts` → `useModalSafeArea()` lấy giá trị lớn hơn giữa context và `initialWindowMetrics` (cùng cách `community/create` đã làm). Nút thu nhỏ + tên/giờ là một hàng `topChrome` nằm NGOÀI lớp padding, ở `top: inset + 8`; tên dừng trước khung camera nhỏ (`PIP_WIDTH + 8`). Dòng mạng yếu ở `inset + 60`. Lớp nội dung là `View` thường với padding tự tính (trên/dưới/trái/phải), không còn `SafeAreaView`, để inset chỉ cộng một lần trên mọi nền tảng.
- **Phát hành:** OTA cho cả runtime 1.0.8 (từ `main`) và 1.0.7 (từ `ba6de56` + đúng 3 file này, worktree tạm). Không cần build.
- **Chưa xử lý:** thanh cuộc gọi thu nhỏ (`OngoingCallBar`, `top: insets.top + 6`) vẫn nổi đè lên header của màn hình bên dưới khi thu nhỏ cuộc gọi — đúng thiết kế hiện tại, chưa có yêu cầu đổi.

## 2026-12-19 — Log Ingestion: app thôi đọc lại dữ liệu của khách mỗi lần mở lại

- **Vì sao:** Log Ingestion (gói Free 1 GB/kỳ, vượt là dự án ngừng phục vụ) tính theo SỐ lượt gọi, mỗi lượt một dòng log. Chủ app hỏi cái gì đang tốn. Đo bằng hiệu hai lần chụp `pg_stat_statements` (16/12 16:06 → 19/12 10:04, 66 giờ): 33.240 lượt của khách (~12.100/ngày), service_role ~160/ngày, cron ~916 lần/ngày (~1.830 dòng). Vậy thủ phạm là app, không phải cron hay edge function.
- **Nguyên nhân:** `staleTime` mặc định 0 + `focusManager` nên mỗi lần quay lại app là đọc lại hết. `products` (có 5 phút) bị gọi 496 lượt, `user_programs` (không có) trên cùng màn hình 1.762 lượt.
- **Đo trên simulator, cùng kịch bản, đếm qua proxy localhost:**

  | Thao tác | Trước | Sau |
  |---|---|---|
  | Mở app | 36 | 28 |
  | Rời app rồi quay lại ×5 | 60 | 10 |
  | Lộ trình ↔ Trang chủ ×2 | 18 | 11 |
  | Vào Hồ sơ rồi ra | 7 | 2 |
  | Kéo thanh thông báo rồi đóng | 43 | 0 |

- **`src/lib/queryFreshness.ts`:** dữ liệu của chính khách (chương trình, ngày tập, mức đau, nước, khảo sát, khoá giai đoạn) dùng lại 5 phút. KHÔNG dùng lại khi: qua 0h (ngày tập tính lúc đọc), dữ liệu lấy từ bản lưu trên máy (tắt hẳn mở lại luôn hỏi máy chủ — đúng câu CSKH hay dặn), hoặc khách chưa có thiết bị nào (CSKH vừa kích hoạt hộ là thấy ngay). Hồ sơ chỉ 60 giây vì có cờ `locked`.
- **Luật khi thêm mutation:** ghi vào các bảng trên thì PHẢI `invalidateQueries`, nếu không khách chờ tới 5 phút mới thấy.
- **Không được đặt `staleTime` cho query đi cùng `useRealtimeSync`** (chat, cuộc gọi, thông báo). Hook đó dựa vào mặc định 0.
- **iOS `inactive` không còn tính là rời app** (`app/_layout.tsx`): thanh thông báo, Control Center, bảng hỏi quyền đều bắn `inactive`. `useRealtimeSync` đổi theo: chỉ bỏ qua lần đọc bù khi app thật sự từ `background` quay lại.
- **Trang chủ** gọi `useCommunityPosts(undefined, { live: false })`: nó chỉ lấy bài chính thức, trước đây nghe mọi lượt thả tim của cả cộng đồng.
- **Video bài tập (Mux)** báo tiến độ mỗi 3 phút thay vì 1 phút, và chỉ báo khi tạm dừng quá 5 giây (mạng khựng và tua cũng bắn "tạm dừng"). Rời màn hình, rời app, hết bài và mốc 5 phút vẫn báo ngay. iOS bắn `inactive` rồi `background` cho một lần rời app; chỉ lần đầu được gửi. Xem lại bài đã hoàn thành không còn làm tải lại lộ trình.
- **Test:** `npm run test:freshness`.
