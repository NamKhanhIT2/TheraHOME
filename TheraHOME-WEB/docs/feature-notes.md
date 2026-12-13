# Status log & dated feature notes

> Split out of `TheraHOME-WEB/CLAUDE.md` (2026-08-28) to keep that file
> small. Content is verbatim from the original — any "see X above/below"
> cross-reference may now live in `../CLAUDE.md` or in
> `TheraHOME-APP/docs/` (backend.md, auth-and-activation.md,
> feature-notes.md, manual-setup.md, roadmap.md).

## Status / next steps

- [x] Pull `TheraHOME Admin.html`, `TheraHOME Customer Care.html`, and the
      shared design-system bundle via `DesignSync` into `.design-reference/`
      (also pulled: `admin.jsx`, `admin-shared.jsx`, `care.jsx`, `data.js`,
      `icons-extra.jsx`, and the four token CSS files + `_ds_bundle.js`).
      **Known gap in the design source itself** (not a pull error):
      `admin-shared.jsx` references a `StaffAccountsView` component (the
      "Tài khoản nội bộ" sub-tab under Admin → User) that is never actually
      defined anywhere in the project — `SAMPLE_STAFF`/`STAFF_ROLE_META`
      data exists but the view was never built. Design it fresh when that
      tab gets built, or ask the user for direction first.
      `TheraHOME Web App.html` and its `web-*.jsx` sources also exist in the
      design project (confirmed via `list_files`) but weren't pulled this
      round — out of scope until the later public-web-app phase.
- [x] Scaffold the Next.js project (TypeScript strict, App Router, no
      Tailwind — design tokens ported to `src/design-tokens/tokens.css` and
      imported from `app/globals.css`, matching how the mobile app ported
      the same tokens into `src/theme/`). Route skeleton in place and
      verified with `next build` + `next dev`: `/` (redirects to
      `/welcome`), `/welcome`, `/verify`, `/admin`, `/care` — all currently
      placeholder UI, not the real translated screens.
      `.design-reference/**` is excluded from ESLint (it's frozen prototype
      source relying on script-tag globals like `React`/`IconX`, never
      meant to be linted/compiled as part of this app).
- [x] Migrated the contact-verification table + `SECURITY DEFINER` RPC in
      the shared Supabase project (`web_access_contacts` +
      `lookup_web_access_contact(p_phone, p_email)`, migrations
      `create_web_access_contacts` / `seed_web_access_contacts`); seeded the
      `khanha1k59@gmail.com` / `0856239030` row with `admin`+`cskh` roles.
      No client RLS policies on the table (same pattern as `orders`);
      `EXECUTE` revoked from `public`/`anon`, granted only to
      `authenticated`. Verified via direct SQL: matches by email, by plain
      phone, and by `+84`-prefixed phone (normalized through the existing
      `normalize_phone_vn`); a non-matching contact correctly returns null.
      `get_advisors` after the migration shows only the same INFO/WARN
      classes already present on `orders` and its RPCs (`rls_enabled_no_policy`,
      `authenticated_security_definer_function_executable`) — no new
      findings.
- [x] Wired Google OAuth (web redirect flow, `src/lib/googleAuth.ts`) and
      the contact-verification gate (`src/lib/webAccess.ts`'s
      `verifyWebAccessContact`, called from `/verify`) for real.
      `/welcome`'s button triggers `signInWithOAuth` → Google → back to
      `/verify`, which waits for the session (`onAuthStateChange`), then
      looks up the entered phone/email and routes to `/admin` or `/care`
      based on the roles returned. `/admin` and `/care` are now wrapped in
      `src/components/AccessGate.tsx`, which re-checks session + the
      granted roles (cached client-side after a successful verify) and
      shows an Admin ⇄ CSKH switcher + sign-out when an account holds both
      roles — as `khanha1k59@gmail.com` does. The Google Cloud OAuth client
      + Supabase provider dashboard steps below are **done** and verified
      working end to end via Supabase's `auth_logs`/`auth.users` (real
      `/authorize` → Google → `/callback` → session round trips recorded for
      `khanha1k59@gmail.com`).
      **Known simplification**: the granted roles are cached in
      `localStorage`, not a server-verified cookie — this is a client-side
      routing convenience, not a security boundary. Real data access on
      `/admin`/`/care` still has to go through the authenticated Supabase
      session + RLS on whatever tables those screens end up reading: don't
      rely on the `localStorage` flag for anything sensitive. Revisit with
      a proper server-side session (e.g. `@supabase/ssr` + middleware) if
      this ever needs to be a hard security boundary rather than a UX one.
- [x] Built the Admin shell and screens — translated `admin.jsx` +
      `admin-shared.jsx`'s views into `src/components/views/` (Dashboard,
      Lộ trình → `RoutineView`, Sản Phẩm → `ProductsView`, Thông báo →
      `NotificationsAdminView`, Cộng đồng → `CommunityView`, User →
      `UsersView`, AI Prompts → `AIPromptsView`) plus shared primitives
      under `src/components/ui/` (`Icon`, `Modal`, `Toast`, `TableShell`,
      `primitives.tsx`) and mock data ported to `src/lib/mockData.ts` /
      `src/lib/adminMockData.ts`. `admin.jsx`'s and `care.jsx`'s
      near-identical sidebar+topbar shells were unified into one
      parameterized `src/components/shell/AppShell.tsx` rather than kept as
      two duplicate copies — it also folds the Admin ⇄ CSKH switcher into
      the existing sidebar footer (via `useWebAccess()` from
      `AccessGate.tsx`, which now also exposes the real signed-in email
      instead of the design's hardcoded `admin@therahome.vn` placeholder).
      **`StaffAccountsView`** (the "Tài khoản nội bộ" sub-tab, referenced in
      `admin-shared.jsx` but never defined there — see the design-gap note
      above) is now implemented in `src/components/views/UsersView.tsx`,
      styled to match the rest but **not a translation of anything in the
      source** — revisit if the real design ever ships one.
      `next build` + `next lint` both pass clean.
- [x] Built the Customer Care shell — `care.jsx` → `ChatView` (in
      `src/components/views/ChatView.tsx`) + reused `NotificationsAdminView`
      and `UsersView role="care"` (read-only mode).
- [x] **Rewired every Admin/CSKH screen from mock data to real Supabase
      queries** (`src/lib/db.ts`), on the same shared project as the mobile
      app. What this took, beyond just swapping imports:
      - **`current_web_roles()`** (migration `web_admin_role_helper_and_columns`) —
        SECURITY DEFINER helper used inside RLS policies to check the caller's
        `web_access_contacts` roles by email; same class of
        `authenticated_security_definer_function_executable` advisor WARN as
        every other RPC in this project, already accepted there.
      - **New RLS policies** (migration `web_admin_rls_policies`) extending —
        not replacing — the mobile app's existing policies: admin-only CRUD on
        `products`/`program_phases`/`program_days`/`store_categories`/
        `store_items`/`web_access_contacts`; admin+cskh SELECT-all on
        `profiles`/`user_programs`/`user_program_days`/`pain_logs`/
        `notifications`/`chat_threads`/`chat_messages`; admin-only moderation
        on `community_posts`/`post_comments`; a second `chat_messages` INSERT
        policy for `sender_type='specialist'` (the mobile app's own policy
        only ever allowed `sender_type='user'`, so specialist replies were
        never possible before this). Verified with `get_advisors` (no new
        finding classes) and by simulating both an admin and a random
        authenticated JWT via `set local request.jwt.claims` — admin can
        read/write cross-user data and random users get exactly what
        `current_web_roles()` returning `{}` implies (none of the new access).
      - **New columns**: `profiles.app_role` + `profiles.locked` (the mock
        UsersView's phân quyền/khóa concepts had no real column before),
        `community_posts.pinned`, `web_access_contacts.disabled` (also wired
        into `lookup_web_access_contact` so a disabled contact can't pass the
        login gate).
      - **Two mock-only features dropped rather than faked**: "Thêm người
        dùng" in UsersView (app users only come from real Google sign-up in
        the mobile app, not an admin form) and "Lên lịch" (schedule-for-later)
        in Notifications (no scheduled-jobs table/worker exists).
      - **Notifications ⇒ real model shift**: the real `notifications` table
        is per-user rows, not a broadcast log, so composing one now fans out
        to one row per targeted user (`sendNotificationBroadcast`), and the
        admin list groups rows back into "campaigns" by
        `(type, title, body, created_at)` for display
        (`fetchNotificationCampaigns`).
      - **UserDrawer's pain trend** now reads that specific user's own
        `pain_logs` (real, personalized) instead of the mock's generic
        per-product illustrative curve — a genuine improvement, not just a
        like-for-like swap.
      - **Chat** reads/writes real `chat_threads`/`chat_messages`, subscribes
        to Realtime on `chat_messages` (already in the `supabase_realtime`
        publication) for live updates, and tracks Presence on
        `specialist-presence` while the CSKH Chat tab is mounted — closing
        the gap the mobile app's `useSpecialistPresence()` was built for but
        never had a real client on the other end of.
      - **Dashboard's WeekChart** is a real per-weekday computation (fraction
        of active `user_programs` with a `user_program_days` row completed
        that weekday), not illustrative mock numbers.
      - **AI Prompts stayed local-only** at this point — there was no
        `ai_prompts` table in the schema yet, so there was nothing real to
        wire it to. Wired for real later — see the 2026-08-19 entry below.
      - `next build` + `next lint` both pass clean; the live dev server
        (already running the real `khanha1k59@gmail.com` session) picked up
        every change via Fast Refresh without a restart.
- [x] **Added "Tài khoản TheraHOME" to Admin** — manages the mobile app's
      new admin-issued, password-based login method (App Review, staff,
      partners, testers; see `TheraHOME-APP/CLAUDE.md`'s "TheraHOME-issued
      accounts" section for the full design). `src/components/views/TheraAccountsView.tsx`
      reads/writes `profiles.account_type <> 'normal'` — most fields go
      straight through the authenticated client + RLS (same as
      `updateAppUser`), and only account creation / password resets call
      the new `admin-manage-account` Edge Function (needs the service role
      for `auth.admin.*`). Admin-only nav item — not added to `NAV_CARE`,
      since these rows carry a password.
- [x] **Community expansion (reports, challenges)** — mirrors the mobile
      app's Community expansion (see `TheraHOME-APP/CLAUDE.md`'s "Community
      expansion" section for the full picture). New "Báo cáo" page
      (`src/components/views/ReportsView.tsx`, Admin + CSKH per
      `content_reports`' RLS) — hide/delete reported content, lock the
      author's account, resolve/dismiss. New "Thử thách" sub-tab inside
      `CommunityView.tsx` — create/end challenges, see participant/
      completion counts. Also fixed two bugs found while touching
      `CommunityView.tsx`: the "Badge" field on official posts was captured
      but silently never persisted (replaced with a proper content-type
      dropdown feeding the existing `tag` column), and `TableShell`'s
      search/filter inputs were decorative — extended `TableShell` itself
      with optional controlled `searchValue`/`onSearchChange`/
      `filterValue`/`onFilterChange` props (benefits every view that uses
      it, not just Community/Reports).
- [x] **AI Prompts wired for real (2026-08-19)** — added `ai_prompts`
      (singleton system-prompt row) + `ai_suggested_replies` tables
      (`TheraHOME-APP/supabase/migrations/202608192000_ai_assistant_admin.sql`).
      `AIPromptsView.tsx` now does real fetch-on-mount + save via new
      `db.ts` functions (`fetchAIPrompt`/`updateAIPrompt`/
      `fetchAISuggestedReplies`/`addAISuggestedReply`/
      `deleteAISuggestedReply`) instead of local `useState` + toast-only
      fake saves. Critically, the mobile app's `chat-ai-reply` Edge
      Function was also changed to read `ai_prompts.system_prompt` live on
      every request (service-role client, bypasses RLS) instead of a
      hardcoded constant — so edits made here take effect immediately with
      no redeploy, which is what makes this wiring actually meaningful
      rather than just cosmetic. `ai_suggested_replies` backs the AI chat's
      empty-state suggestion chips on mobile (previously a hardcoded
      3-string array) — the "Phản hồi mẫu" card's add/delete actions are
      real now. Also switched `chat-ai-reply` from the Anthropic API to
      Groq's free tier (no paid API key was available) — see
      `TheraHOME-APP/CLAUDE.md`'s Edge Functions section for the provider
      details; nothing on the WEB side needed to change for that part.
- [x] **Community pin discoverability + editable notification content
      (2026-08-22)** — CSKH reported never seeing the pin-post control on
      `/care`. It existed (`togglePin`, gated on `it.official`) but lived
      in a column with an empty `""` header and rendered as a bare
      unlabeled icon, invisible unless you already knew it was there;
      `pinOnly` mode also rendered an always-empty "Thao tác" column with
      nothing under its header, adding to the "is this broken?" read.
      Fixed in `CommunityView.tsx`: the pin column now has a real "Ghim"
      header and a labeled pill button ("Ghim"/"Đã ghim", not just an
      icon); the "Thao tác" column is omitted entirely in `pinOnly` mode
      instead of rendering empty. No RPC/RLS change needed — the backend
      (`set_official_post_pinned`) already allowed both `admin` and `cskh`
      roles; this was purely a frontend visibility bug.
      Separately: composing a post with "Gửi thông báo đến người dùng"
      checked used to push the post's own title/`text.slice(0,180)`
      verbatim with no way to write a shorter/different push blurb. Added
      editable "Tiêu đề thông báo"/"Nội dung thông báo" fields (shown only
      once the checkbox is checked, prefilled from the post's title/text
      on first check but never overwritten after that) — `createOfficialPost`
      in `db.ts` now takes optional `notifyTitle`/`notifyBody` and falls
      back to the post's own title/text when left blank. `next build` +
      `next lint` both pass clean.
- [x] **"Đăng nhập bằng tài khoản TheraHOME" replaces Google as the primary
      staff login (2026-08-23)** — WEB admin/cskh access no longer has to go
      through Google + the `/verify` contact-check. `/welcome` now offers
      three entry points: Google and Apple (both OAuth, unchanged flow into
      `/verify`) and a new "Đăng nhập bằng tài khoản TheraHOME" button
      (`/thera-login`, username/password, no OAuth). Reuses the exact
      mechanism `TheraHOME-APP` already built for mobile-only admin-issued
      accounts (`profiles.account_type`, the `admin-manage-account` Edge
      Function) rather than inventing a second one — see
      `TheraHOME-APP/CLAUDE.md`'s "TheraHOME-issued accounts" section and
      migration `202608230900_thera_accounts_web_roles_and_admin_seed.sql`.
      Concretely:
      - `current_web_roles()` (the single role source read by every RLS
        policy, `admin-manage-account`, and mobile's `useWebRoles`/
        `useIsStaff`) now has a second fallback branch: if the signed-in
        user's own `profiles` row has `account_type='admin'` →
        `{admin,cskh}`, `'cskh'` → `{cskh}` (gated on not-locked/not-expired),
        on top of the pre-existing `web_access_contacts` lookup. One change,
        threads through everywhere automatically.
      - New `resolve_thera_login_email(p_username)` SQL RPC (security
        definer, granted to `anon`) — TheraHOME accounts log in with a
        plain username, not a real email; Supabase Auth still needs an
        email-shaped identifier, so every such account actually has a
        synthetic `<username>@thera.local` address under the hood
        (`profiles.username` holds the real typed value). The RPC only ever
        resolves `account_type <> 'normal'` rows, never ordinary users, to
        limit the enumeration surface. `src/lib/theraAccountAuth.ts`'s
        `signInWithTheraAccount()` calls it then `signInWithPassword`.
      - Because `current_web_roles()` resolves straight from `account_type`
        once a session exists, `/thera-login` skips `/verify` entirely —
        it just pushes to `/admin`, and the unchanged `AccessGate` self-
        corrects to `/care` for a cskh-only account.
      - **Exactly one seeded admin account**: `TheraHOME` / `TheraHOME@/123`
        (`account_type='admin'`), created directly in the migration (SQL
        insert into `auth.users`/`auth.identities` using `pgcrypto`'s
        `crypt()`, since there was no existing admin session yet to call
        the Edge Function through the normal path). A partial unique index
        (`profiles_single_admin_idx`, on `(true) where account_type='admin'`)
        makes "exactly one" a hard DB invariant, not just a UI rule; the
        `admin-manage-account` Edge Function's `ACCOUNT_TYPES` whitelist
        also excludes `'admin'` from creation. **The password lives only in
        that migration file and this note — never re-committed elsewhere.**
      - The two previously-Google-based admin contacts (`khanha1k59@gmail.com`,
        `hoankenny2002@gmail.com`) had their `web_access_contacts.roles`
        cleared to `{}` by the same migration — they're ordinary (roleless)
        contacts now, not deleted, matching this file's existing
        "future ordinary customer contact" shape.
      - `src/lib/appleAuth.ts` mirrors `googleAuth.ts` exactly
        (`signInWithOAuth({provider:'apple', ...})`) but Apple Sign-In
        itself needs its own manual Apple Developer + Supabase-dashboard
        setup (Services ID, Key, redirect URIs) before it actually works —
        not something completable from this repo alone, same caveat as
        Google's existing "Manual setup needed" section.
      - **`TheraAccountsView.tsx` (Admin → "Tài khoản TheraHOME")**: gained
        a creatable `cskh` type ("Chăm sóc khách hàng") alongside the
        existing admin_issued/review/staff/partner/tester — `'admin'` stays
        excluded from the creatable list for the reason above. The create
        form's "Username / Email" field is now plain "Username" (no more
        email framing — `admin-manage-account` derives the synthetic email
        itself), plus a "Nhập lại Password" confirm field and a show/hide
        eye-icon toggle on both password fields (new `Icon` `"eye-off"`
        case). The one seeded admin row can't have its type changed or be
        locked/deleted from this screen — losing it has no recovery path
        short of re-running the seed migration.
      - `cskh` accounts skip the Edge Function's patient-catalog
        provisioning block entirely (no `user_access_contacts`/
        `user_programs` rows) — they aren't patients; see
        `TheraHOME-APP/CLAUDE.md`'s `isStaffAccount` RootNavigator gate for
        how mobile grants them app access a different way.
      - `next build`/`npm run lint`/`npx tsc --noEmit` all pass clean.
- [x] **Fixed `<div>` inside `<tbody>` hydration error, TableShell-wide
      (2026-08-23)** — reported from creating a TheraHOME account, but the
      root cause was in the shared `TableShell` component, not that one
      screen: `TableShell` puts its entire `children` prop inside
      `<tbody>`, and four views (`TheraAccountsView.tsx`, `UsersView.tsx`,
      `CommunityView.tsx` twice — challenges and posts) were passing their
      modals as trailing children alongside the `<tr>` rows, landing every
      `Modal`'s backdrop `<div>` inside `<tbody>` — invalid HTML, and a
      hydration mismatch since the browser silently relocates it out of
      the table on the client while SSR keeps it where React put it.
      `TableShell` gained a `modals?: ReactNode` prop, rendered as a
      sibling after `</table>` instead of inside it; all four call sites
      moved their modal JSX there. Checked every other `<tbody>` user in
      the codebase (`RoutineView.tsx`, `UpsaleNotificationsView.tsx`) —
      both already render modals as proper siblings outside `</tbody>`,
      not affected. `next build`/`next lint`/`tsc` all clean.
- [x] **Fixed account creation actually failing: `admin-manage-account` had
      no CORS/`OPTIONS` handling (2026-08-23)** — the `<tbody>` fix above
      resolved the console warning, but creating a TheraHOME account still
      silently failed. Root cause was different and pre-existing:
      `admin-manage-account` (unlike `dispatch-push` and every other
      browser-called function) never had `corsHeaders` or an `OPTIONS`
      short-circuit — confirmed via `query_logs` against `function_edge_logs`,
      which showed the browser's CORS preflight getting `OPTIONS | 405`
      every time, so the real `POST` never even left the browser. This
      likely predates every change made to this function this session —
      per this file's earlier notes, no `admin-manage-account`-created
      account existed in the database until now, meaning this code path
      had apparently never been successfully exercised from a browser
      before. Fixed by adding the same `corsHeaders` +
      `if (req.method === "OPTIONS") return new Response("ok", {headers: corsHeaders})`
      pattern every other function already uses, applied to all response
      paths via `jsonResponse`. Redeployed (v15); verified the preflight
      directly with `curl -X OPTIONS` (200, was 405), and confirmed the
      seeded `therahome` admin profile is still valid
      (`account_type='admin'`, not locked, no expiry) so
      `current_web_roles()` grants it through the function's admin check.
      Also grabbed a local copy at
      `TheraHOME-APP/supabase/functions/admin-manage-account/index.ts` —
      this function had never had one before, unlike every other function
      in this project.
- [ ] (Later, separate phase) Design and build the public Web App surface
      (`TheraHOME Web App.html` / `web-*.jsx` in the design project, not yet
      pulled), extending the same contact-verification gate to real
      customer contacts instead of the admin/CSKH-only seed data.
- [x] **Modal backdrop-click bug fixed, pin-with-display-info flow, Admin
      nav trimmed (2026-08-23)** — three related changes from the same
      request, alongside a larger mobile-app-side pass (see
      `TheraHOME-APP/CLAUDE.md`'s matching entry for the "Gợi ý cho bạn"
      article card / feed truncation / store-prefetch / local-reminder
      half of this same request).
      - **Root-caused "tạo tài khoản TheraHOME đang làm dở là bị thoát ra"**
        (the create-account form silently closing mid-edit) to
        `Modal.tsx`'s backdrop: `onClick={onClose}` on the backdrop plus
        `stopPropagation` on the content div looks correct for a normal
        click, but a click/drag that *starts* inside a field (e.g.
        selecting text in the "Ghi chú" textarea) and *releases* outside
        the modal's bounds still resolves the synthetic click's target to
        the backdrop — `stopPropagation` never runs because the event
        never actually bubbles up from inside the content div in that
        case. Fixed with the standard robust pattern (used by most modal
        libraries): track whether the *mousedown* itself started on the
        backdrop in a ref, and only close on `click` if both the mousedown
        and the click resolved to the backdrop element directly
        (`e.target === e.currentTarget`). This is the shared `Modal`
        component every modal in the app uses, so the fix isn't specific
        to account creation.
      - **Pinning an official post now asks what to actually show**, per
        request ("cskh khi tích chọn 1 bài để ghim cần phải chọn thêm
        thông tin hiển thị"). `community_posts` gained 3 nullable columns
        — `pinned_title`, `pinned_content`, `pinned_thumbnail_url` — and
        `set_official_post_pinned` (the existing SECURITY DEFINER RPC that
        already enforces "only one official post pinned at a time") now
        takes 3 more optional params and sets them alongside `pinned`
        (only when pinning — unpinning leaves them as-is, they're just
        inert while unpinned). The old 2-arg overload was dropped rather
        than left alongside the new 5-arg one — PostgREST resolves an RPC
        call by matching the JSON body's keys against parameter names, and
        with the 3 new params all defaulted, a call passing only
        `p_post_id`/`p_pinned` would otherwise match *both* overloads
        ("function is not unique"). `CommunityView.tsx`'s `togglePin` now
        branches: unpinning still calls the RPC directly with no prompt,
        but pinning opens a new `PinDisplayModal` first — prefilled from
        the post's own title/text/image (a sensible starting point,
        editable), with an optional thumbnail upload
        (`uploadPostThumbnail`, reusing the mobile app's `community-images`
        Storage bucket under the signed-in staff account's own
        `auth.uid()` — its existing RLS already permits that, no bucket
        change needed) or a pasted URL as a fallback. Both `admin` and
        `cskh` go through this same modal — `CommunityView`'s `pinOnly`
        prop (used by `/care`) only hides the *other* moderation actions
        (edit/hide/delete), pinning was already available to both roles
        via the RPC's own role check.
      - **Removed "Cộng đồng" from Admin's sidebar** (`NAV_ADMIN` in
        `adminMockData.ts`, the `community` case in `app/admin/page.tsx`,
        and the matching quick-link in `DashboardView.tsx`) — per explicit
        request. `NAV_CARE` (CSKH's nav) keeps it unchanged: CSKH's
        `CommunityView` usage was already scoped via `pinOnly` and is
        where the new pin-with-display-info flow above actually lives, so
        removing it there would have broken the very feature this request
        also asked for.
      `next build`/`npm run lint`/`tsc` all clean after every step;
      re-verified via `get_advisors` that the two new/changed RPCs show
      only the same class of expected "SECURITY DEFINER callable by
      authenticated" advisory every other self-scoped RPC in this project
      already shows (e.g. `complete_day`, `touch_last_login`) — not a new
      class of issue.
- [x] **Full admin review, requested after account creation "filled
      everything but couldn't create" (2026-08-23)** — the Modal fix two
      entries above turned out to only cover part of it. Diagnosed with
      `query_logs`: the account-creation `POST` was reaching
      `admin-manage-account` and getting a genuine **401**, not the earlier
      CORS 405. Reproduced directly with `curl` (signed in as the seeded
      `therahome` admin, called the function with a real access token +
      apikey header) — that call succeeded (reached "Unknown action" for a
      bogus action, proving the auth/role check itself is fine), which
      ruled out the function and pointed at the browser-side session
      instead. Two real bugs found, both fixed:
      - **`db.ts`'s `createTheraAccount`/`resetTheraAccountPassword` were
        silently discarding the actual failure reason.**
        `supabase.functions.invoke()` sets `error` to a `FunctionsHttpError`
        for any non-2xx response, and that error's `.message` is *always*
        the same hardcoded string ("Edge Function returned a non-2xx status
        code") — never the JSON body the function actually sent back
        (`"username_already_registered"`, `"invalid_username"`, or, in this
        case, `"Missing Authorization header"`). The real body only exists
        on `error.context` (the raw `Response`), which nothing was reading.
        So every distinct failure reason from this function — including a
        stale/expired session, indistinguishable from a real validation
        error — collapsed into the same generic "Không thể tạo tài khoản."
        toast. Fixed with a shared `invokeAdminManageAccount()` helper that
        reads `error.context.clone().json()` and throws the real message
        when present, falling back to the generic error only if the body
        genuinely isn't JSON.
      - **A stale session had no visible symptom until an action failed.**
        Supabase access tokens expire (~1h); if a background refresh
        silently fails (revoked refresh token, or a backgrounded tab having
        its refresh timer throttled long enough to matter — plausible for
        a long, many-field form like account creation), supabase-js fires
        `SIGNED_OUT` on its own, but `AccessGate` only ever checked the
        session *once*, on mount — nothing reflected the session going bad
        afterward, so the UI kept rendering as if signed in until the next
        action failed with a bare auth error. Fixed by adding an
        `onAuthStateChange` listener in `AccessGate` that redirects to
        `/welcome` the moment `SIGNED_OUT` fires, turning a confusing
        silent failure into an ordinary re-login prompt — this is a page
        wide fix, not specific to account creation. `TheraAccountsView`
        also special-cases the "Missing Authorization header" message
        specifically (now reachable thanks to the `db.ts` fix) with a clear
        toast + immediate sign-out, as defense in depth for the narrow
        window before the proactive listener catches it.
      - **Found the same backdrop-click bug fixed in `Modal.tsx` earlier,
        duplicated in `UsersView.tsx`'s `UserDrawer`** — a hand-rolled
        overlay (predates `Modal.tsx`) with the identical
        `onClick={onClose}` + child `stopPropagation()` pattern, same
        mousedown-tracking fix applied.
      - **Read through every other admin/CSKH view**
        (AIPromptsView/ChatView/DashboardView/NotificationsAdminView/
        ProductsView/ReportsView/RoutineView/UpsaleNotificationsView, plus
        re-checking CommunityView/TheraAccountsView) looking for the same
        two bug classes (swallowed edge-function errors, hand-rolled
        backdrop-click overlays) and anything else obviously broken —
        `admin-manage-account` was the only function with response-parsing
        logic to get wrong (the three `dispatch-push` call sites are
        deliberately fire-and-forget), and `UserDrawer` was the only
        duplicated backdrop pattern. Nothing else stood out.
      `next build`/`npm run lint`/`tsc` all clean after every step.
    - **CSKH's "Cộng đồng" tab (`CommunityView.tsx`, rendered `pinOnly` from
      `app/care/page.tsx`) split into two genuinely separate lists instead
      of one filterable list (2026-08-24)**: previously a `TableShell`
      dropdown filter (`AUTHOR_FILTERS`: "Tất cả"/"Bài của
      TheraHOME"/"Bài của người dùng") mixed both kinds of post in one
      table by default. Replaced with a second row of pill-tabs (same
      visual pattern as the existing "Bài viết"/"Thử thách" `subTab`
      switcher just above it) — "Từ TheraHOME" / "Khác" — backed by new
      `authorTab` state; there's no "all" option anymore, matching the
      explicit "tách ra, đừng để trong cùng 1 danh sách" (separate them,
      don't keep them in one list) request. The underlying data/filter
      predicate was already correct (`it.official`, from
      `community_posts.is_official`) — only the UI and default state
      changed. The "Đăng bài viết mới" action button and the table
      subtitle are now conditional on `authorTab === "official"`, since
      composing a new official post doesn't make sense while browsing the
      "Khác" (regular app-user posts) list.
    - **Investigated, deliberately left unchanged: CSKH's Chat list only
      shows patients who have opened the mobile Chat tab at least once**
      (`fetchChatThreads()`, `db.ts:886-931`, filters `chat_threads` where
      `kind='human'` — a thread already exists with zero messages the
      moment a patient opens `chat/human.tsx` in the app, shown here as
      "Chưa có tin nhắn", so this is "never opened chat," not "hasn't sent
      a message yet"). Confirmed this isn't a one-line query fix either:
      RLS on `chat_threads` gives admin/cskh `SELECT`/`UPDATE` on every
      row but no `INSERT` for a `user_id` that isn't their own
      (`"own chat_threads"` policy requires `user_id = auth.uid()`), so
      CSKH has no way to proactively start a thread with a patient who's
      never opened Chat even if the list itself were widened. Asked the
      user whether to build this (new RLS + a "browse all patients" UI) —
      confirmed **not** wanted; current behavior is correct as-is.

## Market content (VN/UK/ML) vs. UI language, separated for real (2026-08-24)

Large cross-repo pass — see `TheraHOME-APP/CLAUDE.md`'s entry of the same
name for the full data-model reasoning (per-market columns on
`program_days`, `group_key`-grouped `store_items`/`store_categories`,
`target_markets` on `community_posts`, `language` on
`system_notification_templates`, language variant columns on
`upsell_campaigns`). This entry covers the WEB-side admin UI changes only.

Removed the global market `<select>` from `AppShell.tsx` (`therahome:
admin-market` localStorage key and all) — its only consumer was
`ProductsView`, and the whole point of this pass was to stop making staff
pick one country and edit it in isolation. New shared `PillTabs`
(`src/components/ui/primitives.tsx`) — same pill-button convention already
used ad hoc throughout Admin (product switcher, `subTab` rows) — is what
every new market/language tab switcher below is built from, instead of
each view hand-rolling its own.

- **`ProductsView.tsx`** fully rewritten: was market-scoped (`{ market }`
  prop from the removed selector, one flat list per market). Now lists
  `group_key`-grouped products/categories (one row per conceptual
  product, not per market-row) via new `fetchStoreCategoryGroups()`; the
  edit modal has VN/UK/ML tabs and creates/updates up to 3
  `store_items`/`store_categories` rows at once (`saveStoreItemGroup`/
  `saveStoreCategoryGroup` in `db.ts`), all 3 required before save. The
  old single-market `createStoreCategory`/`createStoreItem`/
  `updateStoreItem`/`deleteStoreItem` functions were removed (only this
  view used them); `fetchStoreCategories(market)` itself is unchanged and
  still used by `RoutineView.tsx` for its VN product-link lookup.
- **`RoutineView.tsx`**: day-edit modal's Video/Support-tools fields
  became 3 tabbed sets (VN/UK/ML), all-3-required-or-all-empty (a rest day
  can have no video at all, but can't have it for only some markets).
  `ProgramDay.video`/`.supportToolsUrl` (`mockData.ts`) changed shape from
  a single string to a new `MarketContent { vn, us, malay }` type.
- **`CommunityView.tsx`**: "Đăng bài viết mới" compose modal gained a
  VN/UK/ML checkbox row (VN always included via the existing title/text
  fields; checking UK/ML reveals its own required title+text pair and
  adds it to the post's `target_markets`) — per explicit clarification,
  this is optional/targeted, not "always fill 3" like Products/Routine.
- **`NotificationsAdminView.tsx`**: template edit modal gained VN/EN/MS
  tabs; `SystemNotificationTemplate` reshaped from one flat
  `{title,body}` per key to `byLanguage: Partial<Record<...>>` grouping
  the now-multiple `(template_key, language)` rows per key.
- **`UpsaleNotificationsView.tsx`**: each scheduled day in the compose
  form gained its own VN/EN/MS tabs (optional per language) —
  `dispatch-upsell-campaigns` (redeployed) resolves each recipient's
  `profiles.language` and sends their matching variant at send time,
  falling back to the base VN/default text.

`npx tsc --noEmit`/`npm run lint`/`npm run build` all clean throughout and
at the end of the pass.

## Market/language pass — closing the push-notification gap (2026-08-24)

Follow-up to the previous entry's acknowledged gap: `dispatch-push`'s
`broadcast` mode (used by `createOfficialPost`'s optional "Gửi thông báo")
sent one flat message to every user regardless of the post's own
`target_markets` — a UK-only article's push notification was reaching VN
users too, who couldn't even see the linked post. See `TheraHOME
APP/CLAUDE.md`'s entry of the same name for the edge function's side of
this fix (now filters recipients by `profiles.language`-derived market and
optionally personalizes text per language, redeployed).

`createOfficialPost` (`db.ts`) now passes the post's own
`targetMarkets`/`titleUs`/`titleMalay` through to `dispatch-push`, plus 4
new optional inputs (`notifyTitleUs`/`notifyBodyUs`/`notifyTitleMalay`/
`notifyBodyMalay`) giving the push blurb the same "defaults to the post's
own market content, editable" relationship the existing VN
`notifyTitle`/`notifyBody` already had. `CommunityView.tsx`'s compose
modal's notification section reuses the same `PillTabs` VN/UK/ML switcher
already added to the post-content section above it (only shown once a
market checkbox is checked) — UK/ML notification text is optional, falls
back to that market's own post title/text when left blank.

`npx tsc --noEmit`/`npm run lint`/`npm run build` all clean.

## Quiz + phase-unlock admin (2026-08-26)

WEB-side half of the mobile app's new "quiz at end of phase, then a
promo/unlock screen" feature — see `TheraHOME-APP/CLAUDE.md`'s entry of the
same name for the full data-model/mobile picture (`quiz_questions`,
`phase_promos`, `phase_purchases`, `verify-apple-purchase`).

`RoutineView.tsx` gained a "Giai đoạn · Quiz &amp; Upsell" section listing
each product's phases with a "Quản lý Quiz &amp; Upsell" button per phase,
opening the new `PhaseContentModal.tsx` (VN/EN/MS `PillTabs` question
editor — question text + 2–6 options + correct-answer radio, matching the
`content jsonb` shape mobile reads — plus a promo-content form for both the
cross-sell card and the IAP-unlock card, including an `apple_product_id`
field and image upload via a new `uploadPhasePromoImage()` reusing the
existing `store-images` Storage bucket, no new bucket/RLS needed since that
bucket's policies are role-scoped, not path-scoped).

`ProgramPhase` (`mockData.ts`) gained an `id` field — previously admin only
ever kept the phase *name* around (day-edit dropdown matched a day to a
phase by name), which wasn't enough to key `quiz_questions`/`phase_promos`
lookups by; `fetchRoutineProducts()` now threads `program_phases.id`
through.

`npx tsc --noEmit`/`npm run lint`/`npm run build` all clean.

## "Tài khoản nội bộ" removed, CSKH's User tab gained edit powers (2026-08-26)

Per explicit request: the "Tài khoản nội bộ" sub-tab in `UsersView.tsx`
(reading/writing `web_access_contacts` — the original Google-login-bound
staff table) was redundant with **"Tài khoản TheraHOME"**
(`TheraAccountsView.tsx`, `profiles.account_type`), which is the actually-used
mechanism today (see the 2026-08-23 entry above — `web_access_contacts`
roles were already cleared to `{}` by that migration). Removed the `subTab`
state, tab-switcher buttons, `StaffAccountsView`/`StaffModal` components, and
the now-dead `fetchStaff`/`createStaffContact`/`toggleStaffDisabled`
(`db.ts`) + `StaffMember`/`StaffRole`/`STAFF_ROLE_META` (`adminMockData.ts`).
**`web_access_contacts` itself and `current_web_roles()`'s first-branch check
on it are untouched** — still live plumbing, just no UI to manage it; a row
would need direct SQL to add one now.

Separately, CSKH's "User" tab was read-only (banner: "Chế độ chỉ xem"),
showing only name/area/day/adherence/status. Per request, both Admin and
CSKH can now view **and edit** a user's email, phone, and roadmap phase —
plus view their orders — from the same `UserDrawer`. Deliberately still
admin-only: role (`permRole`)/lock toggle and removing a product
(`deleteUserProgram`) — those stayed gated on `!readOnly`, only the three new
capabilities below were opened to both roles per the actual request.

New `UserDrawer` sections (both roles):
- **"Thông tin liên hệ"** — editable email/phone inputs, saved via new
  `updateUserContact()` → `admin_update_user_contact(p_user_id, p_email,
  p_phone)` RPC (SECURITY DEFINER, gated on
  `current_web_roles() && array['admin','cskh']`). Deliberately narrow —
  only touches `profiles.email`/`.phone`, not the general "admin update any
  profile" RLS policy, so cskh doesn't gain write access to
  `account_type`/`app_role`/`locked`/etc. Doesn't touch
  `user_access_contacts` (the claimed-contact record used for order
  matching) — this is just correcting the profile's own contact fields.
- **"Đơn hàng đã đặt"** — read-only list from new `fetchUserOrders()` →
  `admin_fetch_user_orders(p_user_id)` RPC. `orders` has zero client RLS by
  design (same as `lookup_order`), so this had to go through a new
  SECURITY-DEFINER RPC rather than a direct `.from("orders")` query; matches
  by the user's `user_access_contacts.normalized_value` against
  `orders.phone`/`.email` (both already stored normalized — same comparison
  `claim_user_access_contact`/`activate_orders_by_contact` already rely on).
- **Phase selector on each "Sản phẩm sở hữu" row** — `fetchUserPrograms()`
  now also fetches `program_phases` and derives each program's
  `currentPhaseId`/`currentPhaseName` (`day_start <= current_day <=
  day_end`) plus the full phase list for that product. Picking a different
  phase + "Chuyển giai đoạn" calls new `setUserProgramPhase()` →
  `admin_set_user_phase(p_user_program_id, p_phase_id)` RPC. Went through an
  RPC rather than a new UPDATE RLS policy on `user_programs` (neither admin
  nor cskh had one) specifically so it could also reconcile
  `user_program_days.status` in the same transaction (days before the new
  phase → `done`, the phase's first day → `current`, days after → `locked`)
  — mirrors the done/current/locked bookkeeping `complete_day` already does
  for the mobile app's own day-by-day flow, instead of leaving `current_day`
  out of sync with per-day status the way a bare column UPDATE would.

All three new RPCs: `revoke ... from public` + explicit `revoke ... from
anon` (schema-level default privileges otherwise still grant `anon` EXECUTE
on new `public` functions — confirmed via `has_function_privilege`, same as
`get_default_product_for_contact`'s pre-existing advisor WARN), `grant ...
to authenticated`. `get_advisors` shows only the same
`anon_security_definer_function_executable`/
`authenticated_security_definer_function_executable` WARN classes already
accepted throughout this project — not a new class of finding.

`npx tsc --noEmit`/`npm run lint`/`npm run build` all clean.

## Orders table + admin phase activation in the User drawer (2026-08-26)

Follow-up to the 2026-08-26 CSKH user-management entry above, per explicit
request: the "Đơn hàng đã đặt" list is now a real `<table>` (Sản phẩm /
Trạng thái / Ngày đặt columns) instead of stacked cards. More importantly,
"Chuyển giai đoạn" now actually **unlocks** a payment-gated phase, not just
moves `current_day` into it — `admin_set_user_phase` (SQL) was extended: if
the target phase has `phase_promos.apple_product_id` set and the user has
no existing non-revoked `phase_purchases` row for it, the RPC inserts one
(`platform = 'admin_granted'`, distinct from a real `'ios'` IAP purchase so
it's identifiable later). Without this, moving a user's `current_day` into
a gated phase would leave them stuck — mobile's `roadmap.tsx` force-locks
every day of a phase that has `apple_product_id` set and no purchase,
regardless of `current_day`, so the two states (progress moved forward,
paywall still up) would otherwise directly contradict each other.

`fetchUserPrograms()` now also joins `phase_promos`/`phase_purchases` to
compute `requiresPayment`/`purchased` per phase (`db.ts`'s `UserProgramPhase`
gained both fields) — the phase `<select>` options show "(cần kích hoạt trả
phí)" / "(đã kích hoạt trả phí)" per phase, the current phase gets an
amber/green badge, and the move button relabels to "Chuyển & kích hoạt giai
đoạn" when the selected target actually needs the grant.

`npx tsc --noEmit`/`npm run lint`/`npm run build` all clean. `get_advisors`
shows no new finding classes.


## Paywall content editor in the phase Quiz & Upsell modal (2026-08-30)

WEB half of the mobile paywall redesign (see `TheraHOME-APP/docs/
feature-notes.md`, same date): `PhaseContentModal.tsx`'s promo tab's unlock
card was renamed "Màn paywall mở khoá giai đoạn" and gained fields for
badge, title, subtitle, benefits (textarea, one per line — stored as a
jsonb string array), package name, package description, and a fallback
display price. `db.ts`'s `PhasePromoAdmin`/`fetchPhasePromo`/
`savePhasePromo` extended to match (`unlockBenefits` is newline-joined text
in the admin type, split/joined at the DB boundary). Empty fields save as
NULL and the app shows its built-in defaults.

## Phase-promo image uploads are downscaled client-side (2026-08-30)

`uploadPhasePromoImage` (`db.ts`) now runs the file through a new
`downscaleImage` helper before upload: longest edge capped at 1600px,
PNG→WebP (keeps alpha; stays PNG on browsers whose canvas can't encode
WebP), others→JPEG at 0.82 quality, falling back to the original bytes on
any failure or when re-encoding didn't actually shrink the file. The
pre-check limit rose to 15MB (big originals get compressed instead of
rejected) while the post-compression cap stays 5MB. Fixes the mobile
paywall's slow hero load from multi-MB admin uploads.

## Community moderation queue in CSKH/Admin Community view (2026-08-31)

WEB half of the mobile post-moderation feature (see
`TheraHOME-APP/docs/feature-notes.md`, same date). `db.ts`:
`fetchCommunityPosts` now returns `status`
(pending/approved/rejected) and `setCommunityPostStatus()` updates it
(the DB trigger notifies the author). `CommunityView.tsx`: the "Khác"
(user posts) tab shows a "· N chờ duyệt" counter, pending posts sort to
the top with a "Chờ duyệt" badge ("Không duyệt" for rejected), and the
actions column gains approve (green check) / reject (red X) buttons for
pending posts (re-approve available on rejected ones). Both Admin and
CSKH can moderate — a new RLS policy grants CSKH post updates.

## Store-item + pinned-thumbnail uploads now downscaled (2026-08-31)

`uploadStoreItemImage` and `uploadPostThumbnail` (db.ts) run through the
same `downscaleImage` helper as phase-promo images (max edge 1600px,
WebP/JPEG re-encode, original kept on failure; 15MB pre-check / 5MB
post-compression cap). Mobile's Store tab and Home's pinned card were
loading multi-MB admin originals. Previously-uploaded images stay heavy
until re-uploaded through admin.

## Public /privacy and /terms pages (2026-08-31)

App Store Connect requires a publicly reachable privacy-policy URL, so the
web app now serves the mobile app's legal documents at
https://ad.therahomeai.com/privacy and /terms — static server-rendered
pages (app/privacy, app/terms → src/components/LegalPage.tsx), no auth,
outside every AccessGate. Content lives in src/lib/appLegalContent.ts, a
copy of TheraHOME-APP/src/lib/legalContent.ts (source of truth — keep in
sync; header comments in both files say so). Compared against
workoutinc.net's policies before publishing: ours already covers
everything theirs does plus third-party-AI processing and cross-border
transfer, so nothing was borrowed. Deployed via the normal Vercel push;
verified live (200 + section 5.1 present). The legal entity placeholders
("[Tên pháp nhân…]") still need filling before App Store submission.

## 3-market coverage audit + phase-promo translations (2026-09-01)

Audit per explicit request ("các tab admin/cskh quản lý được nội dung 3
thị trường"): Routine/Products (market dropdown + 3-market forms), Quiz
(vi/en/ms), system notification templates (vi/en/ms), Upsale campaigns
(vi + optional en/ms with VN fallback) and Community official posts
(VN + optional US/MALAY variants) were already covered. The one gap was
`phase_promos` (upsell card + paywall): single-language columns, so
UK/ML users saw Vietnamese. Fixed via a `translations` jsonb column
(migration `202609011100_phase_promo_translations`, keys = language →
snake_case column; images + apple_product_id stay shared) — the
PhaseContentModal Upsell editor gained VN/EN/MS tabs (empty field =
falls back to VN; placeholder shows the VN value), db.ts got
parse/serializePromoTranslations. Mobile merges in `usePhasePromo`.
Known remaining single-language content, deliberately out of scope:
`products.name`/`program_phases.name` (mobile hardcodes en/ms for the
seeded catalog in `src/lib/adminContent.ts` — a renamed/new product
shows its VN name in all languages) and `articles` (mobile ships static
vi/en/ms arrays in mockData.ts, no admin tab at all).

## Auto-draft EN/MS translations on admin authoring (2026-09-04)

Per explicit request: staff writes VN only; on save, empty EN/MS variants
are machine-drafted (Groq, same account as chat-ai-reply) and stored in the
SAME slots the app already reads — so an untouched draft simply ships, and
staff can refine it later in the existing VN/EN/MS tabs. New Edge Function
`translate-content` (verify_jwt + admin/cskh check against
web_access_contacts, source in
TheraHOME-APP/supabase/functions/translate-content/) + `src/lib/translate.ts`
helper (`translateDrafts` — resolves null on any failure so saving never
blocks). Wired into: PhaseContentModal (quiz questions + upsell
translations), CommunityView official-post composer (UK/ML variants no
longer block publish when empty — they auto-draft, incl. notify blurbs),
UpsaleNotificationsView (per-day EN/MS, batched 15 days/call). URLs and the
fallback price label are never auto-translated. Toasts say "đã tự dịch
nháp" so staff knows to review. Requires GROQ_API_KEY to be set; without it
everything saves VN-only exactly as before.

## Sửa nhắm thị trường + ghim theo quốc gia + mở tab Cộng đồng cho Admin (2026-09-04)

Ba việc theo yêu cầu:

**1. Bug: bài đăng cho UK vẫn tới người dùng VN.** Composer luôn ép VN vào
danh sách: `targetMarkets: extraMarkets.length ? ["VN", ...extraMarkets]`
— nên không có cách nào đăng riêng cho UK/ML. Nay có 3 checkbox VN/UK/ML
(VN mặc định tick, bỏ tick được); tick đủ 3 => gửi null (mọi thị trường,
kể cả thị trường thêm sau); bỏ hết => chặn kèm toast. Dữ liệu cũ: 2 bài
"relax in 5 minutes" (nội dung 100% tiếng Anh) đang là {VN,US} đã đổi về
{US}. Kiểm chứng bằng cách mô phỏng bộ lọc feed: VN 7 bài, US 9, MALAY 7.

**2. Ghim theo quốc gia.** `set_official_post_pinned` trước đây bỏ ghim MỌI
bài official khác => một slot ghim toàn cầu, ghim bài UK là VN mất bài
ghim. Migration `pin_per_market`: chỉ bỏ ghim những bài có thị trường CHỒNG
LẤN (target_markets NULL = mọi nơi nên vẫn đá tất cả). Giờ VN/UK/ML mỗi
thị trường giữ được bài ghim riêng. Mobile không cần sửa — feed đã lọc
theo thị trường trước khi tìm bài pinned. Danh sách bài trên admin nay có
badge thị trường (trước đó không hiển thị ở đâu cả).

**3. Mở tab "Cộng đồng" cho Admin.** `ChallengesAdminView` đã code xong
nhưng KHÔNG có đường vào: CommunityView chỉ mount ở CSKH với `pinOnly`,
mà chế độ đó lại ẩn đúng tab Thử thách; NAV_ADMIN không có mục Cộng đồng.
Thêm `{ id: "community" }` vào NAV_ADMIN + mount `<CommunityView />`
(không pinOnly) ở app/admin/page.tsx. Hợp với RLS: policy "web admin
manage challenges" vốn chỉ cho role admin ghi.

## Sản Phẩm: xoá theo từng thị trường, tab trống = không bán (2026-09-05)

Thùng rác giờ chỉ gỡ nhóm/sản phẩm khỏi thị trường ĐANG XEM (checkbox
"Xoá ở mọi thị trường" nếu cần). Luật "điền đủ 3 thị trường" bị bỏ: tab để
trống = không bán ở đó; tab đã có dữ liệu mà bỏ trống thì bị từ chối và
chỉ về thùng rác. Chi tiết + lý do trong
`TheraHOME-APP/docs/feature-notes.md` (mục cùng ngày) — cùng ngày, app
đổi sang lấy thị trường theo `profiles.country` thay vì ngôn ngữ.

## Đăng bài Cộng đồng chỉ cho một số quốc gia (2026-09-05)

Composer đã cho bỏ tick VN từ 04/09, nhưng phần "Tiêu đề/Nội dung (VN)"
vẫn BẮT BUỘC nên muốn đăng bài chỉ cho UK vẫn phải gõ một bản tiếng Việt
không ai đọc. Giờ: VN không tick → phần VN được bỏ trống (nhãn đổi thành
"có thể bỏ trống"), bản UK/ML điền đầu tiên trở thành nội dung gốc (DB bắt
buộc `text`; app dùng gốc làm fallback cho thị trường chưa có bản riêng).
Tick thêm thị trường khác mà chưa điền → dịch nháp từ bản gốc đó. Thông
báo đẩy cũng lấy tiêu đề/nội dung thông báo của bản gốc nếu phần VN trống.
Ảnh chụp chủ sở hữu gửi là bản Vercel cũ ("Cũng hiển thị bản riêng cho…") —
production chưa nhận các commit trên nhánh feature.

## Đăng bài: ghim ngay khi đăng; push đúng ngôn ngữ/thị trường (2026-09-05)

Composer có ô "Ghim bài lên đầu Cộng đồng ngay khi đăng". `createOfficialPost`
trả về id bài. Bug lớn hơn nằm ở server: `dispatch-push` cũ bỏ qua
`targetMarkets/titleUs…` mà composer gửi từ 04/09 → push tiếng Việt cho mọi
người; đã viết lại (v26) — chi tiết ở `TheraHOME-APP/docs/feature-notes.md`.

## Cộng đồng: bài dài không còn chiếm cả màn (2026-09-05)

Ô Nội dung in nguyên văn bài → một bài dạng blog đẩy mọi hàng khác ra khỏi
màn. Giờ clamp 3 dòng (`-webkit-line-clamp`), giữ xuống dòng, nút "Xem
thêm / Thu gọn" theo từng hàng (state `expandedIds`); chỉ hiện nút khi bài
> 180 ký tự hoặc > 3 dòng. Ô nội dung rộng tối đa 420px, căn trên.

## CSKH xoá được bài TheraHOME (2026-09-05)

Trước đây chủ ý chỉ cho CSKH xoá bài thành viên (RLS `NOT is_official` +
UI ẩn nút). CSKH đã được đăng và sửa bài chính thức nên chặn xoá là lệch;
đổi policy thành "web cskh delete any post" (migration
202609051200) và bỏ điều kiện ẩn nút. Xoá bài cascade sang bình luận,
cảm xúc, lưu, và dòng hộp thư thông báo — vẫn qua hộp xác nhận.

## Ghim theo thị trường, sửa bài đủ 3 thị trường (2026-09-05)

Modal Sửa bài chỉ ghi được bản VN (bản UK/ML sau khi đăng là không sửa được),
và modal Ghim không cho chọn ghim ở quốc gia nào — thẻ ghim lại dùng chung
một bộ cột cho cả 3 thị trường. Đã sửa cả 3 tầng; chi tiết + kịch bản kiểm
chứng ở `TheraHOME-APP/docs/feature-notes.md` mục cùng ngày.

## Cộng đồng chuyển sang CSKH, bỏ bản rút gọn (2026-09-05)

NAV_ADMIN mất "Cộng đồng" và "Khảo sát & Giao dịch"; NAV_CARE nhận cả hai.
CommunityView bỏ prop `pinOnly` — CSKH giờ dùng bản đầy đủ (bài viết +
Thử thách). Kèm migration nới policy `challenges` từ admin-only sang
admin+cskh, nếu không tab Thử thách sẽ không đọc/ghi được.

## Rà soát toàn diện (2026-09-05, chiều)

Chi tiết đầy đủ ở `TheraHOME-APP/docs/feature-notes.md` mục cùng tên. Phía
web: modal Sửa bài không còn chặn bài cũ thiếu bản UK/ML; link sản phẩm ở
Lộ trình key theo products.id và chỉ ghi row VN, không bao giờ ghi ""; Lộ
trình hiện đủ 28 ngày; UsersView bỏ "/14" cứng và bộ lọc "Tạm dừng" chết;
chat ký URL ảnh theo lô; sửa target markets đối chiếu pin; bình luận ẩn
có badge + bỏ ẩn; hủy Upsale/lưu prompt/khoá tài khoản báo đúng kết quả;
onboarding tạo được bản ngôn ngữ thiếu; quiz đồng bộ số option 3 ngôn ngữ;
đăng bài báo khi push lỗi; nav parent "notifications-group"; lint 0 error.

## Lộ trình tách khỏi Sản phẩm; xuất bản/ẩn/xoá độc lập (2026-09-05)

App không còn đọc "nhóm chính" của Cửa hàng để quyết định lộ trình nào
hiện; đọc `products.roadmap_published` do tab Lộ trình quản. Tab có badge
trạng thái, bảng sẵn-sàng video theo thị trường, Xuất bản/Ẩn/Xoá (xoá bị
chặn khi đã có khách), sửa tên giai đoạn VN, và khoá "Đang mở bán" cho giai
đoạn thiếu/lặp video. Chi tiết ở `TheraHOME-APP/docs/feature-notes.md`.

## Xoá hẳn 3 lộ trình nháp; Xoá không còn chặn theo khách (2026-09-05, tối)

Chủ sở hữu chốt: chỉ còn TheraNECK+. Migration `202609051700` chuyển FK
`user_programs.product_id` sang CASCADE (kèm pain_logs/ngày/quiz), rồi xoá
neck-pro / back-plus / back-pro. `deleteRoutineProduct` chỉ còn chặn khi
sản phẩm đã có `orders` (`has_orders`); confirm xoá hiện số tài khoản sẽ
mất tiến trình (`countRoadmapOwners`). Tab Kích hoạt đọc cùng bảng
`products` nên danh sách sản phẩm luôn khớp tab Lộ trình. Chi tiết ở
`TheraHOME-APP/docs/feature-notes.md`.

## Giai đoạn: thêm/sửa/xoá; bảng sẵn sàng theo 1 thị trường (2026-09-05, tối)

**Yêu cầu chủ sở hữu:** (1) cho thêm/sửa/xoá giai đoạn — hiện mới làm 14
ngày nên phải bỏ được giai đoạn 3; (2) đang chọn thị trường VN mà bảng vẫn
hiện UK/ML thì rối, các thị trường quản lý độc lập.

**db.ts:** `createProgramPhase` / `updateProgramPhase` / `deleteProgramPhase`
/ `fetchPhaseDeleteImpact` / `reassignDaysToPhases`. `updateProductInfo` nhận
thêm `totalDays` (con số app đếm tới: "NGÀY 12 / 14").

**RoutineView:**
- Thẻ Giai đoạn có nút Thêm giai đoạn, mỗi dòng có bút sửa + thùng rác, hiện
  số ngày đã tạo và tên UK/ML. Modal sửa: tên VN/UK/ML + ngày bắt đầu/kết
  thúc; chặn trùng tên (vì `createProgramDay` tra giai đoạn theo tên) và
  chặn trùng khoảng ngày.
- Xoá giai đoạn: confirm nêu rõ số ngày tập, số lượt mua và số lượt khảo sát
  sẽ mất (tất cả đều CASCADE từ `program_phases`).
- Ngày lệch khoảng giai đoạn → hiện cảnh báo + nút "Gán lại ngày theo khoảng
  giai đoạn" (`reassignDaysToPhases`), không tự đổi ngầm.
- Bảng sẵn sàng video chỉ hiện thị trường đang chọn ở đầu trang. Confirm
  Xuất bản mới là nơi nêu tên thị trường còn thiếu/lặp video.
- Ô "Nội dung theo thị trường" trong modal Ngày bỏ ràng buộc điền đủ cả 3 —
  lưu riêng từng thị trường được; thêm nút "Dùng link này cho cả 3 thị
  trường" (hợp với cách dùng 1 link YouTube auto-dubbing cho mọi thị trường).
- Modal "Sửa thông tin" bỏ khối tên giai đoạn (đã có editor riêng), thay bằng
  ô Thời lượng lộ trình.

## Chọn quốc gia khi tạo tài khoản TheraHOME (2026-09-05, tối)

Tài khoản do Admin cấp (App Review, tester, đối tác…) không đi qua màn chọn
quốc gia lúc onboarding, nên `profiles.country` bỏ trống và app phải đoán thị
trường theo ngôn ngữ máy — sai với quy tắc "nội dung theo quốc gia, chữ theo
ngôn ngữ". Nay modal Tạo tài khoản và modal Chỉnh sửa đều có ô **Quốc gia /
Thị trường** (VN / UK / ML, mặc định VN), bảng có thêm cột Thị trường.
`admin-manage-account` (v25) nhận `country`, kiểm tra thuộc VN/US/MALAY
(thiếu thì mặc định VN để caller cũ không vỡ) và ghi vào `profiles.country`
cạnh `country_confirmed`. `COUNTRY_META` / `COUNTRY_OPTIONS` ở
`adminMockData.ts`.

## Lộ trình đọc theo thị trường + tự dịch nháp tên (2026-09-05, tối)

Chủ sở hữu báo: chọn thị trường UK nhưng tab Lộ trình vẫn hiện toàn tiếng
Việt; và mong muốn chung là "tạo nội dung VN xong thì các thị trường khác tự
dịch sẵn bản nháp để sửa sau".

- `marketText(vn, en, ms, market)` mới: tên sản phẩm, tên giai đoạn, cột
  Giai đoạn trong bảng ngày, và `<select>` giai đoạn trong modal Ngày đều đọc
  theo thị trường đang chọn. Giá trị LƯU vẫn là tên VN (vì
  `createProgramDay`/`updateProgramDay` tra giai đoạn theo tên) — chỉ đổi
  phần hiển thị. Thiếu bản UK/ML thì hiện bản VN kèm chú thích vàng
  "Chưa có bản UK — đang hiện bản VN."
- `translateDrafts` (Edge Function `translate-content`, Groq — đã có sẵn và
  đang dùng ở Cộng đồng / Upsell / FAQ / Quiz / AI Prompts) nay nối vào tab
  Lộ trình: lưu giai đoạn hoặc lưu thông tin sản phẩm mà ô UK/ML trống thì
  hệ thống tự dịch từ bản VN và điền nháp. Dịch lỗi thì vẫn lưu bản VN,
  không chặn thao tác lưu.

## Nối nốt tự dịch: Cửa hàng, Onboarding, Thông báo hệ thống (2026-09-05, tối)

- **Cửa hàng (`ProductsView`)** — dùng NÚT, không tự điền khi lưu. Lý do: ở
  đây tab trống nghĩa là "không bán ở thị trường đó", nên tự điền sẽ vô tình
  mở bán; và giá/link/ảnh không phải thứ dịch được. Modal nhóm có "Dịch tên
  nhóm từ bản VN sang UK/ML"; modal sản phẩm có "Dịch tên & mô tả từ bản VN
  sang UK/ML" (chỉ chữ, kèm chú thích rằng giá và link vẫn nhập riêng). Cả
  hai chỉ điền vào ô đang trống, không đè bản đã có.
- **Onboarding (`OnboardingContentView`)** — nút "Tạo bản UK/ML từ bản VN"
  trước đây SAO CHÉP nguyên văn tiếng Việt; nay dịch thật qua
  `translateDrafts` (tiêu đề + mô tả phụ + từng đáp án). Số lượng đáp án giữ
  nguyên tuyệt đối vì câu trả lời cũ map theo VỊ TRÍ; field nào dịch hỏng thì
  rơi về bản VN. Dịch lỗi hoàn toàn thì vẫn tạo bản sao chép như cũ.
- **Thông báo hệ thống (`NotificationsAdminView`)** — modal sửa một ngôn ngữ
  mỗi lần, nên có nút "Dịch từ bản VN" hiện khi đang ở tab EN/MS.
- **`translate-content` v2**: thêm luật giữ nguyên placeholder dạng
  `{{day}}` / `{{days}}` — mẫu thông báo và upsell đều dùng.

**Cố ý KHÔNG nối:** Nội dung pháp lý (`LegalContentView`). Bản tiếng Anh và
Malay đã được viết tay sẵn trong `appLegalContent.ts`, editor mở ra là đúng
ngôn ngữ đó rồi; máy dịch đè lên văn bản pháp lý là hạ chất lượng và rủi ro.

## 2026-09-06 — "Xoá rồi vẫn hiện" + bộ lọc thị trường VN/UK/ML

### Vì sao xoá xong vẫn thấy

Hai chỗ, hai nguyên nhân khác nhau, đều kiểm chứng bằng code chứ không đoán:

1. **Tài khoản TheraHOME — nút "Xóa" không hề xoá.** `deleteAccount` gọi
   `updateTheraAccount(id, { locked: true })`, tức là đúng việc mà nút "Khóa"
   ngay bên cạnh đã làm (và làm được cả chiều ngược lại). Dòng ở lại bảng với
   nhãn "Đã khóa". Nay xoá thật: `admin-manage-account` (v27) có thêm action
   `delete` chạy bằng service role — RLS không cấp được quyền xoá
   `auth.users`. Chặn 3 trường hợp: tài khoản admin gốc (được seed bằng
   migration, có partial unique index), chính tài khoản đang đăng nhập, và
   tài khoản khách thường (`account_type = 'normal'`, khách tự xoá trong app).
   Xoá `auth.users` kéo theo profiles, user_programs + tiến độ, nhật ký
   đau/nước, hội thoại + tin nhắn, thông báo, push token, kết quả khảo sát,
   liên hệ truy cập. `community_posts.author_id` là SET NULL nên bài đã đăng
   vẫn còn, chỉ mất tên tác giả. `upsell_campaigns.created_by` là RESTRICT
   nên tài khoản từng tạo chiến dịch sẽ báo lỗi thay vì xoá — thông báo tiếng
   Việt riêng cho trường hợp này. Hộp xác nhận đổi từ `window.confirm` sang
   `ConfirmModal` liệt kê rõ hậu quả và nhắc dùng "Khóa" nếu chỉ muốn tạm chặn.

2. **Hàng đợi Báo cáo — xoá nội dung nhưng báo cáo vẫn "Đang chờ".** Ẩn/xoá
   nội dung hay khoá tác giả đều không đụng tới `content_reports.status`, nên
   dòng báo cáo nằm lại với ô nội dung ghi "(Nội dung đã bị xoá)". Nay mỗi
   thao tác xử lý xong sẽ tự đánh dấu `resolved` (best-effort: việc kiểm
   duyệt đã thành công rồi, không được báo lỗi chỉ vì đóng báo cáo thất bại);
   "Khoá tài khoản" cũng gọi `reload()` — trước đó nó là thao tác duy nhất
   không làm mới bảng.

### Chặn tận gốc: xoá 0 dòng không còn im lặng

PostgREST trả `error: null` cho lệnh DELETE bị RLS lọc còn 0 dòng — không
phân biệt được với xoá thành công, nên giao diện báo "Đã xoá", tải lại, và
dòng vẫn nguyên đó. Thêm helper `runDelete()` trong `db.ts`: mọi lệnh xoá
kèm `.select("id")` và ném lỗi `blocked_or_already_deleted` nếu không có
dòng nào bị xoá. Áp dụng cho 13 hàm: products, program_days, program_phases,
store_categories/store_items (cả nhóm và từng thị trường),
product_activation_contacts, quiz_questions, user_programs, community_posts,
post_comments, ai_suggested_replies, faq_items. Riêng `deleteLegalOverride`
giữ nguyên vì "khôi phục bản gốc" khi chưa có bản ghi đè là hợp lệ. Ở tab
Báo cáo, lỗi này được nuốt có chủ đích: báo cáo thường sống lâu hơn nội dung
nó tố, không còn gì để xoá chính là kết quả mong muốn.

### Bộ lọc thị trường VN / UK / ML

Nguyên tắc chọn chỗ đặt: chỉ nơi dữ liệu THẬT SỰ có chiều thị trường, và
không chồng lên các màn đã có sẵn tab ngôn ngữ VN/EN/MS (Thông báo hệ thống,
FAQ, Pháp lý, Onboarding, Prompt AI, Nội dung ứng dụng — đó là trục ngôn ngữ,
không phải trục thị trường). Lộ trình và Cửa hàng đã có sẵn `MarketSelect`,
không đụng vào.

| Màn | Kiểu lọc | Cột dữ liệu |
| --- | --- | --- |
| Người dùng | lọc dòng + thêm cột "Thị trường" | `profiles.country` |
| Trò chuyện (CSKH) | lọc dòng | `country` đã có sẵn trên mỗi thread |
| Cộng đồng | lọc dòng + cột "Thị trường" | `community_posts.target_markets` |
| Thống kê (khảo sát + giao dịch) | lọc dòng + cột | `profiles.country`, thêm vào 2 hàm fetch |
| Tài khoản TheraHOME | lọc dòng | `profiles.country` (cột đã có) |

Chi tiết đáng nhớ:
- Nhãn UI là **UK** nhưng mã trong DB là **US** — giữ đúng ánh xạ mà
  RoutineView/ProductsView đang dùng.
- `target_markets = null` nghĩa là bài tới MỌI thị trường (mọi bài của người
  dùng đều vậy), nên khi lọc theo UK thì bài null vẫn phải hiện. Bộ lọc trả
  lời câu "bảng tin thị trường này gồm những gì", không phải "bài nào chỉ
  dành riêng cho nó".
- Khách chưa xác nhận quốc gia có `country = null`; Người dùng và Thống kê
  có thêm lựa chọn "Chưa chọn" để nhóm này không biến mất khỏi danh sách.
- Bảng tổng hợp đáp án khảo sát cũng chạy theo bộ lọc — "câu nào khách UK
  trả lời sai nhiều nhất" là câu hỏi khác với số liệu toàn cầu.

### Lỗi phụ sửa kèm

`RoutineView` gọi `fetchStoreCategories()` không truyền thị trường nên luôn
rơi vào mặc định "VN": dòng "Link sản phẩm" hiển thị link VN ngay cả khi
dropdown đang chọn UK/ML. Nay tải link của cả ba thị trường và hiển thị theo
thị trường đang xem (có ghi rõ trong nhãn). Modal "Sửa thông tin" vẫn chỉ
sửa link VN — đúng như `updateProductInfo` đã ghi chú từ 2026-09-05.

## 2026-09-14 — Đăng nhập web đổi sang Email + mật khẩu

`/thera-login` trước đây hỏi "Tên đăng nhập". Tab **Tài khoản TheraHOME**
của Admin lại luôn nói ngược lại — "Đăng nhập bằng Email + mật khẩu", và ô
Email ở đó là tuỳ chọn với ghi chú "Bỏ trống → đăng nhập bằng
`username@thera.local`". Màn đăng nhập là chỗ duy nhất còn nói theo kiểu cũ,
nên nay thống nhất theo tab cấp tài khoản: web chỉ hỏi **Email**.

- `app/(auth)/thera-login/page.tsx`: ô đầu thành `type="email"`, placeholder
  **Email**, `autoComplete="username"` (ô mật khẩu thêm
  `autoComplete="current-password"` để trình duyệt/trình quản lý mật khẩu
  điền đúng cặp). Báo lỗi đổi thành "Email hoặc mật khẩu không chính xác."
- `src/lib/theraAccountAuth.ts`: đổi tên tham số, không đổi cách gọi — vẫn
  gửi `identifier` cho Edge Function `auth-sign-in`.
- **Không đụng tới `auth-sign-in`.** Hàm này dùng chung với mobile và đã tự
  phân nhánh: có `@` thì đăng nhập thẳng bằng email, không có `@` thì mới
  tra `profiles.username` (chỉ nhân viên). Web đơn giản là không bao giờ gửi
  dạng không-`@` nữa, nên màn đăng nhập bằng tên trên app vẫn chạy nguyên.
  Không cần deploy lại function.
- Tài khoản không có email thật vẫn đăng nhập được: gõ đúng địa chỉ tổng hợp
  `<username>@thera.local` mà `admin-manage-account` đã tạo cho họ.

### Tài khoản admin duy nhất đổi địa chỉ

Bản seed trong `202608230900_thera_accounts_web_roles_and_admin_seed.sql`
tạo admin với email tổng hợp `therahome@thera.local`. Theo yêu cầu, tài
khoản này (`c71c9b2c-…`) nay dùng **`hoankenny@therahomeai.com`** và mật
khẩu mới — cập nhật thẳng trên Supabase (`auth.users.email` +
`encrypted_password` băm bằng `extensions.crypt`, `auth.identities.
identity_data`, `profiles.email`), không viết migration vì file seed chỉ
chạy khi chưa có `username = 'therahome'` và không nên sửa lại lịch sử.
`profiles.username` giữ nguyên `therahome` — nó vẫn là tên hiển thị và là
đường đăng nhập trên mobile. Đã thử gọi `auth-sign-in` bằng địa chỉ mới:
trả về phiên hợp lệ; `account_type='admin'`, `locked=false`,
`expires_at=null` nên `current_web_roles()` vẫn cho `{admin,cskh}`.

## 2026-09-15 — Đơn Shopify tự vào tab Kích hoạt (chờ CSKH duyệt)

Trước đây `shopify-order-webhook` ghi đúng một bảng: `orders`. Tab Kích hoạt
đọc `product_activation_contacts` — bảng hoàn toàn khác — nên mỗi đơn về, CSKH
phải gõ lại số điện thoại khách sang tab này. Kết quả: **219 đơn** trong DB mà
tab Kích hoạt mới có **30 dòng**, chỉ 3 số trùng nhau. Hơn 200 khách đã mua
hàng nhưng không có đường vào app.

Nay đơn Shopify tự đẩy SĐT + email sang tab Kích hoạt, nhưng ở trạng thái
**chờ duyệt** — CSKH bấm Duyệt mới cấp quyền. Chủ dự án chọn có bước duyệt
thay vì cấp thẳng: webhook không xử lý `orders/cancelled` nên đơn huỷ vẫn
trôi vào, và một đơn tự nó chưa phải bằng chứng nên cho vào app.

### Vì sao không cần bảng mới, không cần RPC mới, không cần build lại app

Cột `disabled` trên `product_activation_contacts` đã có sẵn từ
`202609011000_per_product_activation.sql` và **mọi** đường cấp quyền đã kiểm
tra nó — kiểm chứng trực tiếp trên DB thật, không suy đoán:
`activate_product_by_contact` (`and pac.disabled = false`),
`claim_user_access_contact` (2 chỗ, gồm cổng raise `order_contact_not_found`),
và `auto_claim_product_activation_contact` (`if new.disabled then return new`).
Tức `disabled = true` **đã sẵn** nghĩa là "có trong bảng nhưng không cấp gì" —
đúng y trạng thái chờ duyệt. Dùng lại nó nên không RPC nào phải đổi.

App vì thế không phải build lại: nó chỉ gọi `claim_user_access_contact`,
`activate_product_by_contact`, `get_default_product_for_contact`, không bao giờ
đọc thẳng `orders`/`product_activation_contacts`, và mọi truy vấn quyền đều là
truy vấn sống. Điều này đáng lưu hơn bình thường vì app **không có OTA**
(`expo-updates` không cài, bị tắt trong cả `Expo.plist` lẫn `AndroidManifest`),
nên đổi tên một RPC / một tham số / một trong 5 chuỗi lỗi mà
`app/activate.tsx:126-138` so khớp là phải nộp store lại.

### Migration `202609151000_shopify_orders_feed_activation_queue.sql`

- 3 cột mới trên `product_activation_contacts`: `source_order_id` (null = thêm
  tay như cũ), `approved_at`, `approved_by`. `source_order_id` kiêm luôn khoá
  gộp dòng — SĐT và email của cùng một đơn dùng chung nó.
- `enqueue_order_activation_contacts(order_id)` — chuẩn hoá SĐT qua
  `normalize_phone_e164(phone,'84')` (`orders.phone` lưu dạng nội địa `0912…`,
  `normalized_value` là E.164 `+84912…`), tự validate bằng **đúng** regex của
  trigger BEFORE rồi bỏ qua giá trị hỏng, `on conflict do nothing`.
  - Tự validate là bắt buộc chứ không phải cẩn thận thừa: trigger BEFORE raise
    `invalid_contact`, mà lỗi đó trong AFTER INSERT ON orders sẽ làm **hỏng cả
    lệnh insert đơn hàng** → webhook 500 → Shopify gửi lại vô hạn.
- Trigger `c_enqueue_activation_contacts AFTER INSERT ON orders`, bọc
  `EXCEPTION WHEN OTHERS` → hàng chờ lỗi cũng không bao giờ làm mất đơn.
  Đặt ở DB chứ không sửa Edge Function để bắt mọi đường ghi vào `orders` và
  khỏi phải deploy lại function.
- **Chỗ dễ sai nhất**: `b_auto_claim_product_activation_contact` vốn là AFTER
  **INSERT ONLY**. Nó là thứ mở lộ trình cho khách đã có tài khoản. Để nguyên
  thì bấm Duyệt (một UPDATE) sẽ không mở khoá cho ai cả. Đã mở rộng thành
  `after insert or update of disabled`, thêm chốt `tg_op = 'UPDATE' and
  old.disabled is not distinct from new.disabled → return` để UPDATE không đổi
  `disabled` thì không chạy lại. Không đệ quy: lệnh `update … set
  claimed_by_user_id` bên trong hàm không nhắc `disabled`, mà `update of
  disabled` chỉ kích hoạt khi cột đó nằm trong SET.
- `approved_at`/`approved_by` do trigger BEFORE tự đóng dấu từ `auth.uid()`,
  client không gửi lên — và vì policy RLS là `FOR ALL` (staff update thẳng qua
  PostgREST được), để logic này trong trigger thay vì trong một RPC là cách duy
  nhất không bị đi vòng.
- Backfill 219 đơn ngay trong migration.

Kết quả đo được sau khi chạy: **321 dòng chờ** (214 SĐT + 107 email) trải trên
**216 đơn**, còn số dòng đang cấp quyền vẫn **đúng 30** và `user_programs` vẫn
**đúng 19** — không ai bị cấp quyền ngoài ý muốn.

### `202609151100_activation_queue_ordering_and_index.sql`

Backfill chạy trong một transaction nên cả 321 dòng dính **cùng một**
`created_at` tới từng micro giây → danh sách "mới nhất trước" thật ra là thứ
tự vật lý, mà hàng chờ lại phân trang 20 đơn một. Đã gán lại `created_at` theo
`orders.created_at` (nay 216 mốc khác nhau, trải 16/08→15/09) + thêm partial
index cho truy vấn hàng chờ. Lệnh UPDATE này cố ý **không** nhắc `disabled`
nên trigger auto-claim không chạy, không cấp quyền cho ai.

### WEB

- `db.ts`: `ActivationContact` thêm `sourceOrderId`/`disabled`/`approvedAt`;
  thêm `approveOrderActivationContacts`, `approveAllQueuedActivationContacts`
  (một câu UPDATE, không lặp 216 request), `dismissOrderActivationContacts`.
  Dọn luôn `normalized` chết ở `addProductActivationContact` — nó tính dạng
  `0912…` cũ và bị trigger BEFORE ghi đè, đọc vào tưởng web lưu dạng nội địa.
- `ActivationView.tsx`: khối "Đơn Shopify chờ duyệt" trên cùng, gộp theo
  `sourceOrderId` nên **một khách một dòng** (`+84856239030 / khach@gmail.com`,
  SĐT trước), phân trang 20 + "Xem thêm", `Duyệt` / `Bỏ qua` / `Duyệt tất cả`.
  Danh sách đã cấp quyền cũng gộp cùng kiểu — đây là yêu cầu "tránh nhiều dòng
  gây rối". Dòng thêm tay (`sourceOrderId === null`) vẫn mỗi liên hệ một dòng.
  `Bỏ qua` có hộp xác nhận vì nó xoá cứng dòng chờ.
- Đếm ở đầu thẻ sản phẩm đổi từ "N liên hệ" sang "N khách" cho khớp việc gộp,
  và **chỉ đếm dòng đã duyệt** — nếu không tab sẽ hiện 351 liên hệ với 321
  dòng chưa duyệt trông y như đã cấp quyền.

### Sửa kèm: `normalizePhone` của webhook

Hàm này trả dạng nội địa cũ, và với số ngoài VN thì mất luôn dấu `+`:
`+44 7911 123456` → `447911123456`, sau đó `normalize_phone_e164(…, '84')` đọc
thành `+84447911123456` — sai hoàn toàn. Đã port 1:1 logic của
`normalize_phone_e164`. An toàn ngược: chỉ có 2 hàm đụng `orders.phone`
(`get_default_product_for_contact` và `enqueue_order_activation_contacts`) và
cả hai đều bọc normalizer, vốn idempotent với giá trị đã có `+`. **Không** ghi
lại 218 dòng `orders.phone` cũ — không cần và chỉ thêm rủi ro.
Cần `supabase functions deploy shopify-order-webhook`; không phải build app.

### Sửa sau khi chủ dự án xem tab thật (2026-09-15, chiều)

Hai phản hồi khi nhìn tab trên `ad.therahomeai.com`:

**"Tab kích hoạt không có thêm thủ công nữa à?"** — vẫn còn, nhưng bị chôn.
Ô thêm tay nằm trong thẻ từng sản phẩm, mà khối chờ duyệt ở trên hiện 20 dòng
nên đẩy nó xuống mấy màn hình, nhìn như đã bị gỡ. Sửa: khối chờ mặc định chỉ
hiện **6 đơn** ("Xem thêm" +20), thêm nút thu gọn ở tiêu đề, và nói thẳng
trong cả đoạn mô tả đầu tab lẫn trong khối chờ rằng khách không mua qua
Shopify thì thêm tay ở ô của từng sản phẩm. Bài học: thêm một khối dài lên
đầu một tab đang có thì phải tính lại đường đi của thao tác cũ.

**Định dạng SĐT** — chủ dự án để tự quyết, kèm thông tin app phục vụ US, VN,
Malaysia. Giữ **E.164 nhưng tách nhóm cho dễ đọc**: `+84 902 846 888`,
`+1 415 555 0123`, `+60 123 456 789`. Không dùng dạng nội địa `0902846888`:
đa thị trường thì nó nhập nhằng, và số `+1`/`+60` vốn không có số 0 đầu để mà
hiển thị. E.164 cũng đúng bằng chuỗi khách phải khớp, nên cái CSKH đọc chính
là cái DB so sánh. Bù lại: `title=` giữ giá trị gốc khi rê chuột, và ô tìm
kiếm nhận **mọi dạng gõ** — `0902846888`, `902 846 888`, `+84902846888` đều
quy về cùng chuỗi chữ số (bỏ số 0 đầu, tối thiểu 4 chữ số để không khớp bừa).

Ghi nhận thêm: trong lúc sửa, số đơn tự tăng 219 → 222 do đơn Shopify thật về
và tự vào hàng chờ — xác nhận trigger chạy đúng trên production.

## 2026-09-15 — Trang công khai TheraHome (port từ Claude Design)

Dựng toàn bộ trang giới thiệu công khai trong chính `TheraHOME-WEB`, cùng
domain với bảng điều khiển Admin/CSKH. Nguồn: Claude Design project
`b34e8246-a1b9-44a1-ad8c-63a4025fd12a` — **khác** với project
`d030fe5f-…` mà CLAUDE.md ghi (Admin/Customer Care/Web App), nhưng dùng chung
design system bundle `therahome-design-system-78705102-…` vốn đã port sẵn vào
`src/design-tokens/tokens.css`, nên phần token không phải làm gì.

### Cấu trúc

Route group `(public)` có layout riêng: `/` (trang chủ), `/san-pham`,
`/ung-dung`, `/gioi-thieu`, `/luyen-tap`. `app/page.tsx` cũ (redirect sang
`/welcome`) bị xoá — `/` nay là trang chủ. `(auth)`, `/admin`, `/care` giữ
nguyên.

**Chủ đề tối đóng khung bằng `body:has(.landing-root)`**, không đặt global.
Landing là nền `#02030B` chữ trắng còn app là chủ đề sáng, chung một Next app
một domain — một luật global cho bên này sẽ phá bên kia. Đã kiểm: `/thera-login`
vẫn `rgb(238,243,251)`.

### Một cửa đăng nhập, ba đích đến

Đây là điểm chủ dự án nhấn mạnh. Trước đó `/thera-login` đẩy **mọi người** vào
`/admin` rồi để `AccessGate` đá ngược ra — chạy được với nhân viên nhưng khách
thường rơi vào vòng chuyển hướng. Nay `src/lib/postSignInRoute.ts` hỏi
`current_web_roles()` và rẽ: `admin` → `/admin`, `cskh` → `/care`, mảng rỗng
(khách thường, 45/47 tài khoản) → `/`. Lỗi khi tra vai thì coi như khách
thường — hướng an toàn và cũng là ca phổ biến nhất.

Nav phản ánh trạng thái thật (Supabase session, không phải localStorage giả
như `auth-state.js`): đăng nhập rồi thì cặp Đăng Ký/Đăng Nhập thành chip tài
khoản, nav mọc thêm mục **Luyện tập**. Thêm một mục design chưa có: admin/cskh
đang xem trang công khai có **Bảng điều khiển** để quay lại — một cửa đăng
nhập nghĩa là cùng một người có thể ở cả hai phía.

### Tab Luyện tập dùng chung database với app

`/luyen-tap` đọc/ghi đúng những dòng mà mobile app dùng — `user_programs`,
`user_program_days`, `program_days`, `pain_logs`, `water_logs` — nên tiến độ
là **một**, không phải hai bản sao. Ba cơ chế bắt buộc khớp, ghi rõ ở đầu
`src/lib/training.ts`:

1. **Ngày nào đang mở không đọc từ `user_programs.current_day`** mà suy ở
   client từ `activated_at` theo ngày lịch **địa phương**. Dùng
   `localDateString()`, không `toISOString()` (UTC sẽ lật ngày sai múi giờ).
2. **Cổng nhật ký đau**: ngày mở được mà chưa có `pain_logs` thì hiện thang
   0–10 trước. Ghi log lỗi **không** được chặn buổi tập.
3. **Không có nút "hoàn thành"** — xem video là xong, qua RPC
   `mark_day_watched`. `complete_day` vẫn còn trong DB và vẫn cấp quyền cho
   `authenticated` nhưng không ai gọi; đây đúng là cái bẫy làm người port dựng
   nhầm, nên nói thẳng trong comment.

Kiểm chứng bằng SQL trên khách thật: một người đang ở ngày 7 ra đúng
`1:done 2:missed … 7:current 8:upcoming 9–14:locked`.

### Hero cuộn 600vh của trang Sản phẩm

`hero-scroll.js` chép **nguyên văn** vào `public/landing/hero-scroll.js`, nạp
bằng `next/script`. Nó là custom element thuần trình duyệt, và phần biên đạo
theo cuộn quá dày để viết lại mà không lệch. `ProductScrollHero` dò ảnh
`device.png` trước: thiếu ảnh thì texture load hỏng và khách sẽ gặp **sáu màn
hình cuộn trống**, nên nó hạ cấp xuống hero tĩnh một màn cùng nội dung chữ.

### Ảnh còn thiếu

`logo.png`, `hero-bg.png`, `device.png` và bộ `assets/app/*.png` **vượt giới
hạn đọc 256 KiB của DesignSync** — kéo về bị cắt, thiếu chunk IEND, không
render được. Đã xoá thay vì commit ảnh vỡ; `public/landing/README.md` ghi rõ
cần export tay những file nào. `SafeImg` tự gỡ ảnh 404 (phải kiểm cả
`naturalWidth` lúc mount, vì `onError` thường đã bắn xong trước khi React
hydrate nên không bắt được).

### Vài chỗ phải dịch chứ không chép được

Design host **không chạy JS**, nên tương tác làm bằng CSS: menu mobile là
`<input type=checkbox>` + `<label>`, reveal là `animation-timeline: view()`.
CSS sống sót nguyên vẹn; checkbox thành React state. `lang.js` thành
`useSyncExternalStore` (`src/lib/langPreference.ts`) — đọc localStorage rồi
setState trong effect chính là pattern `react-hooks/set-state-in-effect` chặn.
Ngôn ngữ vẫn trung thực như design: mới có tiếng Việt, chọn English thì báo
"sắp có" chứ không đổi nửa vời.

### Tab Cửa hàng và Cộng đồng (2026-09-15, tiếp)

Dựng nốt hai tab còn lại của `Dashboard.dc.html`, đều chạy trên dữ liệu thật
dùng chung với app.

**Cửa hàng** đọc `store_categories` + `store_items` theo `profiles.market`.
Design hard-code hai thẻ "TheraNECK+ 120$" và "Ergonomic Pillow 45$" vì nó
không có dữ liệu để đọc; bản web lấy catalog sống nên hiện đúng ba sản phẩm VN
thật (Combo 1.490.000đ, TheraNECK+ 990.000₫, Gối 590.000đ) và Admin sửa ở tab
Sản phẩm là trang này đổi theo. Nút "Dùng thử" chỉ hiện khi danh mục thật sự có
`has_trial` **và** món đó có `preview_url` — design cho hiện luôn.

**Cộng đồng** đăng bài bằng một lệnh insert trần chỉ gồm `author_id` + `text`.
Năm trigger của DB lo phần còn lại: `set_author_info` (tên/avatar),
`enforce_content_rate_limit`, `filter_unsafe_community_content`,
`set_post_moderation_status`. Nhờ vậy bài đăng từ web hành xử **y hệt** bài
đăng từ app — kể cả việc bị giữ chờ CSKH duyệt, và kể cả ngoại lệ của tài khoản
App Review vốn nằm trong trigger chứ không nằm ở client. Bài mới mặc định
`status = 'pending'` nên UI nói thẳng "đang chờ duyệt — bạn vẫn thấy nó, người
khác thì chưa", thay vì để người dùng tưởng bài biến mất. Bình luận đi qua RPC
`create_community_comment` chứ không insert thẳng, vì RPC giữ bộ đếm và cùng
lớp kiểm duyệt.

#### Một phát hiện: bảng tin không đọc được khi chưa đăng nhập

Không phải do port. Policy `public read posts` OR bốn nhánh, trong đó có hai
nhánh gọi `current_web_roles()` — mà `EXECUTE` của hàm này **chỉ cấp cho
`authenticated`**. Khách vãng lai gọi vào là cả câu SELECT chết với
`42501 permission denied for function current_web_roles`, dù nhánh đầu ("đã
duyệt và không ẩn") lẽ ra đúng. Tức bảng tin xưa nay vốn chỉ đọc được khi đã
đăng nhập.

Đã chọn **không** nới `current_web_roles` cho `anon` — hàm đó gác mọi policy
nhân viên trong schema, nới ra là một thay đổi bảo mật không đáng cho một tab.
Thay vào đó tab yêu cầu đăng nhập, cũng đúng chỗ design đặt nó (bên trong vỏ
đã đăng nhập). Cửa hàng thì khác: `store_*` có `public read USING (true)` không
đụng `current_web_roles`, nên xem được khi chưa đăng nhập.

### Soát lại logic tab Luyện tập cho khớp app (2026-09-15, tối)

Chủ dự án yêu cầu đảm bảo logic web giống app. Đọc đối chiếu trực tiếp
`usePrograms.ts`, `useRequestDay.ts`, `useAccessibleProgress.ts`,
`app/day/[dayId].tsx` — tìm ra **10 chỗ lệch**, đã sửa hết.

**Nghiêm trọng nhất — đánh dấu hoàn thành sai thời điểm.** Web dùng `<iframe>`
trần và ghi nhận ở sự kiện `load`, tức **ngay khi mở ngày**, chưa xem giây nào
video đã tính hoàn thành và điện thoại cũng thấy done. App ghi ở
`state === 'playing'`. Đã thay bằng YouTube IFrame Player API
(`YouTubeLesson.tsx`) nghe `onStateChange === PLAYING`, đúng luật app.

**Lệch múi giờ DST — sai vĩnh viễn với khách Mỹ.** `daysSinceLocal` của tôi
dùng `Math.floor`, app dùng `Math.round`. Hai đầu đều chuẩn hoá về nửa đêm địa
phương nên khoảng cách luôn là bội số 24h — *trừ* khi vắt qua ngày đổi giờ,
lúc đó là 23h hoặc 25h. Kiểm bằng `TZ=America/New_York`: hoạt hoá 01/03/2026,
tới 09/03 app ra ngày 9 còn web ra ngày 8, và lệch này **giữ nguyên tới mùa
thu**. Đã copy nguyên văn hàm của app.

Tám chỗ còn lại:

| # | Lệch | Sửa |
|---|---|---|
| 3 | `canRecordWatch` — app chỉ ghi cho ngày `current`/`missed` | thêm |
| 4 | Tài khoản App Review bỏ qua mọi khoá ngày (app có, server `mark_day_watched` cũng có ngoại lệ khớp) | thêm `canOpenDay(day, isReviewAccount)` |
| 5 | Khoá giai đoạn trả phí — web mở được ngày thuộc giai đoạn chưa mua | loại khỏi `totalDays` và chặn mở |
| 6 | `roadmap_published = false` — app từ chối mở ngày | thêm thẻ "đang hoàn thiện" |
| 7 | Chống bấm hai lần ở thang đau (app đã từng ghi 2 dòng `pain_logs`) | thêm chốt `gateBusy` |
| 8 | Thứ tự `user_programs` — app order theo `activated_at` **rồi `id`** cho tất định | thêm |
| 9 | Chọn lộ trình — app hỏi `get_default_product_for_contact` (thứ khách thật sự mua), web lấy dòng đầu | dùng RPC, fallback dòng đầu |
| 10 | `pain_logs` lọc theo `user_id`, app lọc theo `user_program_id` | đổi |
| 11 | Lỗi `mark_day_watched` chỉ `console.error`, app báo người dùng | hiện thông báo |

Khoá giai đoạn hiện **vô hiệu** — không giai đoạn nào có `apple_product_id`
hay `google_product_id` (đúng như ghi chú IAP Giai đoạn 3 chưa dựng). Nhưng
web không có đường bán, nên khi Giai đoạn 3 ra mắt, web sẽ khoá và trỏ khách
sang app thay vì để lọt nội dung trả phí.

Kiểm chứng: viết test đối chiếu chạy **cùng lúc** hàm của app và hàm của web
(`daysSinceLocal` + `deriveDayStatus`) trên 656 tổ hợp — mọi ngày hoạt hoá từ
60 ngày trước tới 3 ngày sau, các mốc DST Mỹ, và toàn bộ ma trận
ngày × trạng thái × hôm-nay: **0 lệch**.

### Màn Đăng nhập/Đăng ký theo design + 7 ảnh App Store (2026-09-15, khuya)

Chủ dự án báo hai việc: *"màn đăng nhập/đăng ký chưa giống với design, nó vẫn
dùng màn cũ"* và *"ảnh ở tab App đang dùng ảnh cũ, trước đó tôi gửi 7 ảnh rồi
đó"*.

**1. Port `Auth.dc.html` → `/dang-nhap` + `/dang-ky`.** Trước đó tôi ghi trong
`.design-reference/landing/README.md` là "không port, vì `/welcome` đã là cửa
đăng nhập rồi". Lập luận đó đúng về *chức năng* nhưng sai về *yêu cầu*:
`/welcome` là màn nội bộ cũ, không mang giao diện design. Đã dựng
`AuthPanel.tsx` — cột trái lợi ích + thẻ kính có cặp tab Đăng Nhập / Đăng Ký,
hiện/ẩn mật khẩu, checkbox điều khoản, nút Apple/Google.

Một file design, **hai route thật**, cặp tab là `<Link>` giữa chúng — để nút
Back của trình duyệt và việc gửi link cho nhau đều đúng. Đặt trong group
`(auth-screen)`, **ngoài `(public)`**, vì nav trang công khai đã có sẵn hai
link Đăng Nhập / Đăng Ký, render nó trên chính màn auth thì thấy trùng hai lần.

Ba quyết định lệch design, có lý do:

- **Bỏ ô "Ghi nhớ đăng nhập".** supabase-js lưu phiên vào localStorage dù có
  tích hay không, nên ô đó sẽ không điều khiển gì. Một cái nút không làm gì tệ
  hơn là không có nút.
- **"Họ và tên" ghi vào `full_name`, không phải `username`.** Trigger
  `handle_new_user` kiểm `username` theo shape rule không cho khoảng trắng —
  tên tiếng Việt sẽ bị từ chối ngay ở database.
- **Luật mật khẩu không viết lại**, chép từ `isPasswordStrongEnough` của app
  (`TheraHOME-APP/src/lib/authAccount.ts`): 8 ký tự, có chữ + số + ký tự đặc
  biệt. Cùng một mật khẩu phải được chấp nhận ở cả hai nơi. Trường hợp email
  đã tồn tại cũng dùng đúng phép thử `identities.length === 0` của Supabase.

Sau khi đăng nhập vẫn đi qua `resolvePostSignInRoute()` — admin → `/admin`,
CSKH → `/care`, khách → `/`. Một cửa, ba đích, không đổi.

Nav trang công khai và hai chỗ nhắc đăng nhập trong tab Luyện tập / Cộng đồng
đã trỏ từ `/welcome` sang `/dang-nhap`. `/welcome` và `/thera-login` giữ
nguyên — đó là lối vào nội bộ, tới từ console chứ không từ trang công khai.

**2. Thay 7 ảnh App Store.** Bộ ảnh nằm ở
`~/Downloads/TheraHOME_AppStore_7_Screenshots_1242x2688/`; tôi đã bỏ sót vì
`ls ~/Downloads` chỉ liệt kê mức trên cùng, không vào thư mục con — **lần thứ
hai trong ngày mắc đúng lỗi này** (lần trước là ảnh hero). Tìm file của chủ dự
án thì phải `find`, không `ls`.

Đây là **panel marketing hoàn chỉnh** (tiêu đề + màn hình đã lồng khung trên
nền thương hiệu), không phải ảnh chụp màn trần. Nên đã **bỏ khung điện thoại**
ở cả `AppCarousel` lẫn trang `/ung-dung`: panel tự mang khung rồi, bọc thêm
một lớp nữa thì thành điện thoại trong điện thoại. Tỉ lệ 1242:2688 = 0.462,
hai khung dùng đúng tỉ lệ đó với `object-fit: contain` — không cắt gì.

Năm ảnh `app/*.png` cũ đã xoá. `ChatMock` (191 dòng) cũng xoá — chết từ lúc
carousel đổi sang panel thật.

### Kiểm chứng đồng bộ hai chiều web → app (2026-09-16)

Chủ dự án tự chạy phép thử cuối, thứ tôi không làm thay được (không gõ mật
khẩu khách vào trình duyệt): đăng nhập tài khoản thật trên web, mở một ngày,
xem video — **mở app trên điện thoại thì ngày đó hiện đã xem**.

Đây là bằng chứng end-to-end cho toàn bộ kiến trúc dùng chung database: web
gọi `mark_day_watched` ghi thẳng vào `user_program_days` mà app đang đọc, RLS
khoá theo `auth.uid()` nên cùng tài khoản là cùng dữ liệu bất kể trình duyệt
hay điện thoại. Không có bản sao, không có đồng bộ nền, không có gì để lệch.

Lưu ý còn đúng: `user_program_days` **không** nằm trong publication
`supabase_realtime`, nên app cập nhật ở lần refetch/mở lại kế tiếp chứ không
tức thì — đúng như quan sát khi thử.

### Màn kích hoạt cho web, chép từ app (2026-09-16)

Chủ dự án: *"tham khảo giao diện bắt nhập mã nếu chưa kích hoạt ở trên mobile
rồi làm tương tự cho web"*. Trước đó khách đăng nhập web mà chưa kích hoạt gặp
ngõ cụt — một khối chữ bảo "hãy kích hoạt trong ứng dụng". Giờ là chính màn
của app: `ActivationPanel.tsx`, port từ `TheraHOME-APP/app/activate.tsx`.

Giống app từng chi tiết: icon khiên, tiêu đề "Xác nhận thông tin đặt hàng",
hai dòng lợi ích, ô nhập kèm chọn mã vùng (+1 / +84 / +60 / +44 đúng thứ tự
app liệt kê), dòng khoá "Không cần mã kích hoạt thiết bị · Thông tin của bạn
được bảo mật". Gõ có `@` thì ô mã vùng biến mất — đúng phép thử `isEmail` của
app. Mã vùng mặc định lấy từ `profiles.market`, chỉ là chọn sẵn vì 'US' trải
cả +1 lẫn +44.

**Chỉ port chế độ claim lần đầu** (`claim_user_access_contact`). App còn chế độ
thứ hai `activate_product_by_contact`, vào từ thẻ thiết bị bị khoá ở Lộ trình,
để chuộc thiết bị thứ hai mua bằng số khác. Web chưa có danh sách thiết bị nên
không có đường bấm tới, đừng gắn thêm vào panel này khi chưa có thẻ cấp
`productId`.

`toE164` **chép nguyên văn**, kể cả tật gõ mã vùng vào ô số thì bị nhân đôi
(`+8484…`) mà chủ dự án đã xem ngày 2026-09-13 và quyết định không sửa. Điểm
mấu chốt là hai bên sai giống hệt nhau, nên số nào kích hoạt được trên điện
thoại thì kích hoạt được trên web. "Sửa cho tốt hơn" ở một bên mới là lỗi thật.

Bảy câu báo lỗi cũng chép nguyên văn từ `i18n.ts` — khách chụp màn hình gửi
CSKH thì ra đúng câu CSKH đã quen.

Kiểm chứng: test đối chiếu rút **chính hàm `toE164` của hai file** rồi chạy
song song 52 tổ hợp mã vùng × chuỗi nhập (có số 0 đầu, có khoảng trắng, có
người gõ sẵn +84, chuỗi rỗng, chữ cái) — **0 lệch**; và soát 7 nhánh lỗi so
với `i18n.ts` — **0 khác**. Giao diện chụp thật trên dev: ô mã vùng hiện với
số, mất với email, đủ 4 mã đúng thứ tự.

Kích hoạt xong gọi `refresh()` của trang, refetch rồi hiện thẳng lộ trình —
không phải tải lại trang.

### Lỗi: web đọc `profiles.market`, cột đó không tồn tại (2026-09-16)

Phát hiện khi soát câu hỏi "có cần trang quản trị riêng cho app và web không".
Trang web đọc `profiles.market`; cột thật tên là **`country`** (và đã chứa
đúng mã `VN`/`US`/`MALAY` — xem `useMarket.ts` của app). PostgREST gặp cột
không tồn tại thì **hỏng cả dòng**, mà cả hai chỗ gọi đều bỏ qua `error` nên
không ai thấy gì.

Hậu quả, im lặng, đã lên production:

1. **Mọi khách đều bị coi là thị trường VN** — video, tên giai đoạn, link dụng
   cụ, catalog Cửa hàng, và mã vùng mặc định của màn kích hoạt tôi vừa làm
   hôm nay. 14 tài khoản US và 2 Malaysia đang xem nội dung VN.
2. **`isReviewAccount` luôn false** — tài khoản App Review mất quyền bỏ qua
   khoá ngày trên web. Đây là thứ phải đúng ở *mọi* cổng, và nó đã hỏng ngay
   từ lúc tab Luyện tập lên sóng. 7 tài khoản review bị ảnh hưởng.

Sửa: đọc `country`, và **log `error` thay vì nuốt** ở cả hai chỗ. Chính việc
nuốt lỗi mới là nguyên nhân — sai tên cột chỉ là cái cớ.

Soát cả lớp lỗi chứ không chỉ chỗ đã biết: rút **mọi** cặp `.from("bảng")
.select("cột")` trong toàn bộ web (200+ cặp, 38 bảng) rồi đối chiếu với
`information_schema` trên production — sau khi sửa còn **0 cột không tồn tại**.
`profiles.market` là trường hợp duy nhất.

Ghi chú cho người sau: `store_categories` và `store_items` **thật sự có** cột
`market` — đừng đổi nhầm chúng sang `country`.

### Nội dung website — mục quản trị cho trang giới thiệu (2026-09-16)

Trước đây mọi giá, số liệu, câu FAQ và thông tin liên hệ trên `/`, `/san-pham`,
`/ung-dung`, `/gioi-thieu` đều hardcode trong TSX: đổi `990.000₫` phải sửa code
và deploy lại. Giờ có mục **Nội dung website** trong Admin.

**Bảng `site_content`** (`key text`, `value jsonb`), migration
`202609160900_site_content.sql`. Đọc công khai (`anon`), ghi admin — cùng dạng
policy với `app_config` / `legal_documents`.

Hai quyết định đáng ghi:

- **Không tái dụng `app_config`.** Policy SELECT của nó là `TO authenticated`,
  mà trang giới thiệu do khách chưa đăng nhập đọc. Nó cũng là remote config
  của app — trộn nội dung web vào sẽ không còn biết dòng nào thuộc bề mặt nào.
- **`jsonb` chứ không phải cột text.** Hai trong bảy khoá là danh sách (4 số
  liệu, 6 câu FAQ), không phải giá trị đơn.

**Cố ý KHÔNG đưa mọi thứ vào form.** Tiêu đề lớn, văn xuôi từng khối, ba thẻ
trụ cột vẫn nằm trong code: chúng được viết vừa khít một bố cục, và một cái ô
cho phép dán ba đoạn văn vào chỗ tiêu đề một dòng sẽ làm vỡ trang mà không ai
biết. Cái đưa vào là cái thật sự hay đổi: giá, nhãn khuyến mãi, số liệu, FAQ,
liên hệ, link mạng xã hội và link tải app.

**Giá trị mặc định nằm ở hai nơi, có chủ đích.** `DEFAULT_SITE_CONTENT` trong
`src/lib/siteContent.ts` là đúng chuỗi trang đang chạy, và là thứ được dùng khi
không đọc được bảng. Trang bán hàng phải hiện được giá thật ngay cả khi Supabase
chết, chứ không để một khoảng trắng. Ghép theo **từng khoá**, nên một dòng hỏng
không kéo theo các dòng còn lại.

`(public)/layout.tsx` đặt `revalidate = 60` — sửa trong Admin thì khoảng một
phút sau trang đổi, không phải deploy, cũng không bắt mỗi lượt xem đều truy vấn
database. `/luyen-tap` là client page, tự lấy dữ liệu trực tiếp nên không bị
độ trễ này.

**`/privacy` và `/terms` giờ đọc `legal_documents`.** Admin có trình soạn thảo
pháp lý từ lâu nhưng chỉ app đọc — nên sửa chính sách thì app đổi còn hai URL
đã khai với App Store và Google Play vẫn hiện bản cũ. Giờ cả hai đọc cùng một
bản ghi đè, và rơi về văn bản trong bundle khi chưa có bản ghi đè (hiện bảng
đang rỗng nên không có gì đổi). Đọc lỗi **không được** làm trắng trang: URL này
đã nộp cho hai cửa hàng, chính sách rỗng còn tệ hơn chính sách hơi cũ.

Kiểm chứng:
- Sửa `pricing.current` thẳng trong DB thành chuỗi kiểm thử → trang `/san-pham`
  hiện đúng chuỗi đó, và chuỗi hardcode cũ biến mất. **Đây mới là phép thử thật**
  — nó loại đúng kiểu lỗi hôm qua: đọc hỏng nhưng âm thầm rơi về mặc định trông
  vẫn "đúng". Đã trả giá về `990.000₫` sau khi thử.
- Trình soạn thảo nạp đúng giá trị thật từ DB (29 ô nhập, 10 ô văn bản).
- RLS: `anon` SELECT được 7 dòng, `anon` UPSERT bị chặn `42501`.

### Lỗi: đăng nhập Google/Apple ở màn mới không vào được (2026-09-16)

Chủ dự án báo "chưa đăng nhập bằng apple/google được".

Không phải lỗi cấu hình. Kiểm chứng trước khi sửa: gọi thẳng
`/auth/v1/authorize` của Supabase với cả hai đường về (`/verify` cũ và
`/dang-nhap` mới) × hai provider — **cả bốn đều 302 sang provider**, nghĩa là
danh sách redirect cho phép cả hai. Đi tiếp một bước nữa: Google trả về trang
đăng nhập thật (client_id hợp lệ, `redirect_uri` là callback của Supabase đã
đăng ký), Apple trả trang 131 KB có form thật chứ không phải `invalid_client`.
Vậy phía Google/Apple lành.

Lỗi nằm trong `AuthPanel.tsx` của tôi: nó chỉ gọi `getSession()` **một lần lúc
mount**. Khi trình duyệt quay về `/dang-nhap?code=…`, supabase-js mới *bắt đầu*
đổi code lấy phiên, bất đồng bộ. Đọc phiên ngay khoảnh khắc đó ra null, effect
kết thúc, và **không có gì chạy lại nữa** — khách đi Google về rồi lại nhìn thấy
đúng cái form đăng nhập. Không có thông báo lỗi nào vì thật sự không có lỗi nào
xảy ra; chỉ là không ai đợi.

Màn `/verify` xưa nay vẫn `onAuthStateChange` — tôi port màn mới mà bỏ mất nửa
đó. Đã thêm: `getSession()` cho trường hợp đã đăng nhập sẵn, `onAuthStateChange`
cho trường hợp vừa đổi code xong.

Thêm luôn: nếu provider trả về kèm `error`/`error_description` (khách bấm Huỷ,
Apple từ chối…) thì hiện hẳn câu đó thay vì lặng lẽ vẽ lại form trống.

Kiểm chứng: `/dang-nhap?error=access_denied&error_description=…` hiện đúng câu
báo lỗi và form vẫn dùng được; tải sạch không báo lỗi giả. Phép thử cuối —
bấm Google/Apple thật — cần chủ dự án chạy, tôi không gõ mật khẩu vào trình
duyệt được.

### Treo ở "Đang xử lý..." — do chính bản sửa OAuth phía trên (2026-09-16)

Chủ dự án gửi ảnh: đăng nhập bằng **email/mật khẩu** (tài khoản admin) đứng im
ở nút "Đang xử lý...", không báo lỗi, không đi đâu. Không phải Google/Apple.

Đây là **hồi quy do tôi gây ra ngay trong lần sửa trước**. Đường mật khẩu vốn
chạy tốt suốt phiên; thứ duy nhất đổi trên màn này là cái
`onAuthStateChange` tôi vừa thêm.

Cơ chế: supabase-js giữ khoá auth (`navigator.locks`) trong suốt `setSession()`
và phát sự kiện `SIGNED_IN` **từ bên trong** khoá đó. Callback của tôi là
`async` và `await` một lời gọi supabase khác (`resolvePostSignInRoute()` gọi
rpc `current_web_roles`, mà rpc cần phiên nên cần đúng khoá ấy). Thành vòng
chờ: callback đợi khoá, `setSession` đợi callback, khoá không bao giờ nhả. Nút
đứng mãi ở "Đang xử lý..." mà không có lỗi nào — vì thật sự không có gì hỏng,
chỉ là hai bên chờ nhau.

Đã loại trừ trước khi kết luận: Edge Function `auth-sign-in` trả 401 trong
1,9s với CORS đúng (thử bằng thông tin bịa, không dùng mật khẩu của chủ dự án);
`INITIAL_SESSION` không gây kẹt (thử ngay trong trình duyệt, có
`navigator.locks`). Không dựng được phiên thật để tái hiện đúng nhánh
`SIGNED_IN` vì đăng nhập ẩn danh đang tắt và tôi không gõ mật khẩu khách vào
trình duyệt — nên phần này dựa vào ràng buộc Supabase đã ghi rõ cộng bằng chứng
trước/sau.

Sửa hai lớp:

1. Callback **không async**, chỉ `setTimeout(..., 0)` giao việc ra ngoài để
   trả quyền điều khiển và nhả khoá ngay. Thêm chốt `navigating` vì cả listener
   lẫn `onSubmit` cùng dẫn tới một chỗ — ai tới trước thì đi, người sau thành
   vô hiệu.
2. `resolvePostSignInRoute()` có **timeout 6 giây** cho việc tra vai trò. Đây
   không phải đệm phòng thân: màn hình vừa treo vô hạn vì không có gì để rơi
   về. Quá hạn thì coi như khách thường và về "/" — nhân viên gặp timeout vẫn
   vào được trang chủ rồi thử lại, tốt hơn hẳn một vòng xoay bất tận.

### Đăng nhập Google/Apple trên web: lỗi cấu hình, không phải code (2026-09-16)

Console của chủ dự án cho câu trả lời dứt khoát:

```
Failed to launch 'exp://192.168.88.170:8081#access_token=eyJhbGciOi…'
because the scheme does not have a registered handler.
```

Token đã được cấp thành công — chỉ là bị ném sang một địa chỉ không tồn tại.

Dò bằng `/auth/v1/verify?token=bogus&type=signup&redirect_to=…` (trả về đúng
`redirect_to` khi được phép, rơi về Site URL khi không) — **không cần thông tin
đăng nhập nào**. Kết quả trước khi sửa:

| Đường về | |
|---|---|
| `therahome://auth/callback` | ✅ |
| `https://ad.therahomeai.com/dang-nhap` | ❌ rơi về `exp://192.168.88.170:8081` |
| `https://ad.therahomeai.com/verify` | ❌ như trên |
| (không truyền) → Site URL | `exp://192.168.88.170:8081` |

Tức **đăng nhập Google/Apple trên web chưa bao giờ chạy** — kể cả màn `/welcome`
cũ, không riêng màn mới. Site URL trỏ vào máy chạy Expo trong LAN, di tích của
một phiên dev nào đó.

Chủ dự án đã sửa trong dashboard (Authentication → URL Configuration): thêm
`https://ad.therahomeai.com/**` vào Redirect URLs và đổi Site URL thành
`https://ad.therahomeai.com`. Dò lại: cả bốn đường đều ALLOWED, app mobile
không suy suyển vì nó luôn gửi kèm `redirect_to` của riêng nó.

Việc đổi Site URL còn sửa một chỗ hỏng âm thầm: mọi email Supabase gửi (xác
nhận tài khoản, đặt lại mật khẩu) lấy Site URL làm link, nên trước đó chúng trỏ
vào máy cá nhân. Chưa ai dính vì 50 tài khoản đều đã xác nhận sẵn.

**Bài học cho lần sau:** thêm một route auth mới trên web thì phải thêm URL đó
vào Redirect URLs — không có gì trong repo báo cho bạn biết, và triệu chứng
(quay về trang trắng / lỗi scheme) trông y hệt lỗi code.

### Avatar trong chip tài khoản + tab Luyện tập thành sidebar (2026-09-16)

**Avatar.** Chip tài khoản chỉ vẽ chữ cái đầu. Dữ liệu vốn đã có:
`profiles.avatar_url` được điền cho **cả 22 tài khoản Google** — phần lớn là
link CDN của Google, 5 trường hợp là ảnh tự tải lên bucket `avatars` (bucket
này `public = true`). Kiểm tra thẳng ảnh của chủ dự án: HTTP 200, 70 KB,
`image/jpeg`. Vậy lỗi chỉ là không ai đọc cột đó.

Đã cho `useLandingSession` đọc `avatar_url`, và fallback sang ảnh provider gửi
kèm (`user_metadata.avatar_url` / `picture`) cho tài khoản Google chưa từng đặt
ảnh trong app. Chữ cái đầu vẫn nằm dưới nên ảnh hỏng hay đang tải thì chip vẫn
trọn vẹn; dùng `SafeImg` vì nó bắt được cả trường hợp ảnh lỗi **trước** khi
hydrate, thứ `onError` thường bỏ sót.

**Tên thì giữ nguyên `profiles.full_name`, cố ý.** Tài khoản chủ dự án có
`full_name = "Khanh"` còn tên Google là "Nguyễn Trần Nam Khánh" — hai thứ khác
nhau thật. App hiển thị `full_name` ở mọi nơi, nên lấy tên Google riêng cho web
sẽ làm cùng một người đọc ra hai tên khác nhau giữa điện thoại và trình duyệt.
Muốn đổi thì sửa ở hồ sơ trong app hoặc tab User của Admin, và cả hai bên đổi
theo. (3/22 tài khoản Google có `full_name` khác tên Google — đều là đã sửa tay.)

**Sidebar.** Ba tab chuyển thành rail dọc bên trái, `position: sticky` nên vẫn
thấy khi cuộn lưới ngày. Dưới 900px `landing.css` cho nó nằm ngang trở lại
thành đúng hàng pill cũ — cột trái cố định trên điện thoại sẽ bóp nội dung còn
lại không đọc được. Kiểm ở 375px: rail nằm ngang, nội dung đủ 335px, trang
không tràn ngang.

**Tiện tay sửa một mầm lỗi cùng loại với vụ "Đang xử lý...":**
`useLandingSession` cũng `await` lời gọi supabase ngay trong
`onAuthStateChange`. Nav này có mặt trên mọi trang công khai, nên đã hoãn bằng
`setTimeout` như `AuthPanel`.

### Google không hiện màn "Chọn tài khoản" (2026-09-16)

Chủ dự án bấm Google thì vào thẳng, không thấy màn chọn tài khoản. Google bỏ
qua bước đó khi trình duyệt chỉ có đúng một phiên — hành vi mặc định, không
phải lỗi.

Đã thêm `queryParams: { prompt: "select_account" }` cho **cả hai cửa web**:
`AuthPanel` (`/dang-nhap`, `/dang-ky`) và `signInWithGoogle()` (`/welcome`,
cửa nội bộ). Ở cửa nội bộ nó còn quan trọng hơn: chuyên viên CSKH dùng máy
chung phải chọn được tài khoản.

**Apple không thêm**, vì Sign in with Apple không có tham số tương đương — nó
tự quản màn chọn của mình. Đoán bừa một tham số lạ cho Apple chỉ tổ sinh lỗi.

Kiểm chứng ở tầng thật, không chỉ đọc code: gọi `/auth/v1/authorize` hai lần và
so URL Google trả về — không truyền thì `prompt` vắng mặt, truyền thì
`prompt=select_account` có trong URL sang `accounts.google.com`.

**Kèm một điểm cần ghi để khỏi tưởng là lỗi:** đăng nhập Google bằng
`hoankenny2002@gmail.com` rơi về trang chủ là **đúng**. Tài khoản Google đó
hiện `web_access_contacts.roles = []`, tức không còn là nhân viên; quyền admin
nằm ở tài khoản TheraHOME `hoankenny@therahomeai.com` (`account_type='admin'`),
đăng nhập bằng email + mật khẩu. CLAUDE.md vẫn ghi hai địa chỉ Gmail là
"provisioned admins" — mô tả đó đã cũ so với dữ liệu thật.

## 2026-09-17 — Tương phản: khai báo nền tối, rồi nâng chữ mờ

Web **không có chế độ tối theo máy**: chỉ một bộ token sáng ở `:root`, khu
Admin/CSKH dùng nó, còn trang công khai tự tô nền gần đen bằng màu viết cứng
trong `landing.css`. Hai thế giới **không dùng chung thành phần nào** (đã
kiểm: không file nào trong `app/(public)`, `app/(auth)`, `components/landing`
import từ `components/ui`, `components/views`, `components/shell`), nên không
hề có chuyện màu sáng lọt vào nền tối. `ToastHost` cũng chỉ được gắn trong
`AppShell`, tức chỉ có ở Admin/CSKH.

**Không nơi nào khai báo `color-scheme`**, nên trình duyệt vẽ chrome kiểu nền
sáng trên mọi trang tối: thanh cuộn, viền focus, popup `<select>`, autofill,
và tệ nhất là màu `::placeholder` mặc định. Quy tắc placeholder duy nhất lại
bó hẹp trong `.auth-field`, chỉ phủ form đăng nhập — ô số điện thoại/email của
`ActivationPanel` và ô soạn bình luận đều rơi về mặc định trình duyệt. Đã thêm
`color-scheme: dark` cho `body:has(.landing-root)`, mở rộng quy tắc placeholder
cho mọi `input`/`textarea` trong `.landing-root`, và thêm lớp `.dark-surface`
trong `globals.css` cho ba màn auth nằm ngoài wrapper (`welcome`,
`thera-login`, `dat-lai-mat-khau`) kèm `body:has(.dark-surface)` để overscroll
không lòi dải sáng.

**Chữ mờ trên nền tối** (trắng alpha thấp, dưới 4.5:1, nay khoảng 7:1): nhãn
"Chưa mở" trên ô ngày khoá (0.38 → 0.62, chữ mờ nhất trên trang khách hay dùng
nhất), trạng thái khoá của dòng khảo sát, dòng trấn an dưới ô kích hoạt, mốc
thời gian bình luận, giá gốc gạch ngang. Viền thẻ 0.06–0.08 → 0.12–0.14.

**Khu quản trị nền sáng cũng có lỗi, từ token chứ không phải literal.**
`--text-muted` #a0a8b4 chỉ đạt 2.4:1 trên nền trắng mà lại gánh nội dung thật
(tiêu đề cột mọi bảng, câu giải thích trạng thái rỗng, vai trò dưới email đang
đăng nhập). Hạ cả hai token một bậc — `--text-secondary` #6b7480 → #59616d,
`--text-muted` #a0a8b4 → #6e7683 — để muted qua 4.5:1 mà vẫn nhạt hơn
secondary. Cả bốn nhãn `StatusPill` nằm trong khoảng 2.7–3.8:1 trên chính nền
tint 12% của nó; giữ nguyên tint, chỉ làm đậm nhãn.

### Đăng xuất khỏi console về trang chủ, không về màn đăng nhập (2026-09-17)

Chủ dự án: đăng xuất xong nó nhảy về `/welcome` — màn đăng nhập nội bộ cũ.
Đọc như "bạn vừa đăng xuất, mời đăng nhập lại", và người rời console không có
đường nào khác để đi. Giờ về `/` — đúng chỗ mà menu tài khoản của trang công
khai vẫn đưa tới, nên hai bên khớp nhau.

Đổi ở `AccessGate.tsx`, hai chỗ: nhánh `SIGNED_OUT` và hàm `signOut()`, cùng
trỏ vào hằng `AFTER_SIGN_OUT`.

**Không đổi chỗ thứ ba**: người vào thẳng `/admin` mà chưa có phiên vẫn bị đẩy
sang `/welcome`. Người đó đang muốn *vào*, họ cần màn đăng nhập chứ không phải
trang giới thiệu. Chỉ lối *ra* mới đổi.

### Trang chủ: mở đầu cinematic (2026-09-17)

Chủ dự án: *"trang Home tôi muốn thay đổi phần đầu tạo cảm giác cinematic"*,
kèm file mới trong design project — `Home Cinematic.dc.html`.

Port thành `CinematicHero.tsx` + `public/landing/cinematic-scroll.js`. Một
đường cuộn 640vh (420vh trên điện thoại) với sân khấu dính 100vh: cuộn tới
đâu, "máy quay" đi tới đó qua bốn khung — ngoại cảnh hoàng hôn → cửa kính mở →
sảnh → phòng tập — sáu khối chữ hiện rồi tan theo một thanh tiến độ bên trái.
Khung hình cũ (`Hero Section.dc.html`, ảnh + mặt nạ hai lớp) bị thay; các
section bên dưới vẫn là của Hero Section.

**Bốn khung là ảnh của chủ dự án**, không phải của design: ảnh trong design
project vượt mức 256 KiB của DesignSync như mọi ảnh khác. Tìm thấy trong
`~/Downloads` bốn file `ChatGPT Image 16_40_29/40/50/58` sinh liên tiếp đúng
thứ tự máy quay — lần này dùng `find` theo đúng bài học hôm trước, không `ls`.

**Script chép gần nguyên văn** (lý do như `hero-scroll.js`: choreography dày,
diễn giải lại là lệch). Hai chỗ khác, đánh dấu `NEXT` trong file:

- Design vẽ nav của riêng nó bằng màu cố định. Ở đây nav dùng chung cho mọi
  trang công khai và đã có kính mờ sẵn, nên script chỉ làm nó **trong suốt khi
  ở đầu trang** rồi *trả lại* đúng inline style cũ khi cuộn xuống — và trả lại
  cả khi element unmount, vì trong Next nav sống lâu hơn trang.
- Nhánh video giữ nguyên nhưng không dùng: design mô tả footage
  `approach.mp4` mà HTML không hề chứa.

`fill.png` của design (nền sau các khung `object-fit: contain`, che dải đen
khi viewport không phải 16:9) không kéo được → dùng chính khung ngoại cảnh, làm
mờ và tối bằng CSS, đúng cách hero cũ làm nền.

Ba con số ở đầu trang chủ (admin sửa được ở Nội dung website) không có chỗ
trong đoạn cinematic và design bỏ hẳn; tôi giữ chúng thành một dải riêng ngay
sau hành trình, vì đó là số của chủ dự án và có người đang sửa.

`LandingNav` để lại một spacer 84px dưới thanh cố định — mọi trang khác cần,
trang này thì không: track được kéo lên `margin-top: -84px` để khung đầu chạy
dưới nav trong suốt, đúng như design.

Kiểm chứng trên dev: element được đăng ký, track = 6,4 × viewport, sân khấu
dính ở `top: 0`, bốn plate tải xong; cuộn tới 62% → scene 4, plate sảnh
opacity 1, khối chữ 4 hiện, mốc 4 sáng; ở đầu trang: scene 1, nav inline
`transparent`. **Không chụp được ảnh giữa hành trình**: Browser pane đang ẩn
(`document.visibilityState === "hidden"`), transition CSS đứng ở t=0 và
screenshot trả về khung đen — giới hạn của môi trường xem, không phải lỗi.
Ảnh đầu trang chụp được và đúng.

### Nút về trang chủ trong console Admin/CSKH (2026-09-18)

Chủ dự án: admin và CSKH đăng nhập là vào thẳng dashboard (đúng, đó là
`resolvePostSignInRoute`: admin → `/admin`, cskh → `/care`, cả ba cửa
`/dang-nhap`, `/thera-login`, `/welcome`→`/verify` đều thế) — nên cần một icon
ngôi nhà để từ dashboard bấm ra trang giới thiệu.

Thêm vào thanh trên cùng của `AppShell`, ngay cạnh ô tìm kiếm và chuông, dùng
icon `home` sẵn có. Trước đó console là căn phòng không cửa: lối ra duy nhất là
đăng xuất — mà từ 2026-09-17 đăng xuất cũng về trang chủ, nên hai đường giờ
khớp nhau, chỉ khác là nút này không mất phiên.

**Vì sao là class `.shell-icon-btn` chứ không phải inline style:** quy tắc
toàn cục `a { color: var(--color-primary) }` sẽ tô xanh cái icon; muốn chặn thì
phải đặt `color` inline, mà inline lại **chặn luôn mọi đổi màu khi hover** —
rule trong stylesheet thì `:hover` ghi đè được, inline thì không. Nên toàn bộ
kiểu dáng nằm trong `app/globals.css`.

Kiểm chứng: dựng route tạm để soi (console có AccessGate, tôi không đăng nhập
được). Lần đầu đặt nhầm vào nhóm `(auth-screen)` — nền tối, `--text-secondary`
hoá trắng, nút trắng trên trắng. Đó là lỗi của cái giá đỡ thử, không phải của
nút: đặt lại đúng ngữ cảnh console thì màu ra `#59616d`, **đúng bằng màu icon
chuông**, cùng kích thước 38×38. Đã xoá route tạm.

### Cinematic bản 2: footage thật thay cho bốn ảnh tĩnh (2026-09-18)

Chủ dự án: *"làm lại phần cinematic cho mượt mà, dùng ảnh đính kèm để làm phần
kết thay thế ảnh hiện tại trên design vì ảnh cũ trên ti vi có người bị tật"*.

Design đã được viết lại hẳn: thêm `cinematic-config.js`, `cinematic-scroll.js`
thay mới hoàn toàn. Bản cũ hoà tan bốn ảnh tĩnh; bản này **tua video thật theo
cuộn** — hai clip đi xuyên nhà, cảnh kết là ảnh tĩnh (ghi chú của design: chuyển
động người trong footage sinh ra trông giả).

Độ mượt đến từ chính script mới, không phải tôi chỉnh tay: `smoothing 0.07`,
`maxStep` chặn mỗi tick không nhảy quá ~2 khung nguồn, và khi tua tới thì cho
decoder **chạy đuổi bằng `playbackRate`** thay vì seek liên tục — seek chỉ dùng
khi lùi hoặc nhảy xa.

Tài nguyên (đều là của chủ dự án):

| | |
|---|---|
| `00.mp4` | `Cinematic Architectural Video.mp4` — 8,04s, cảnh tiến vào và cửa mở |
| `03.mp4` | `3.mp4` — 5,04s, cảnh đi trong sảnh |
| `gym-final.jpg` | ảnh mới 16:23 hôm nay, **thay ảnh của design** vì người trên TV bị lỗi |

Cả hai clip đúng 1248×704 — khớp `sourceAspect` trong config, xác nhận đây đúng
là nguồn design dùng. Copy nguyên bản, không nén lại: script tua theo từng
khung, nén lại là mất độ chính xác.

Bốn ảnh tĩnh của bản hôm qua đã xoá (khung giờ `cover` nên không còn viền đen,
`fill` cũng không cần).

**Ba chỗ tôi làm khác design, đều có lý do:**

1. **Gộp config vào một file.** Design tách `cinematic-config.js` rồi
   `cinematic-scroll.js` đọc `window.CINEMATIC_CONFIG` **ngay lúc load**. Tách
   đôi nghĩa là đặt cược phần mở đầu trang chủ vào thứ tự nạp hai thẻ
   `<Script>` của Next. Một file thì không thể sai.
2. **Dọn dẹp khi rời trang.** Design chưa bao giờ unmount; Next thì unmount mỗi
   lần chuyển trang. Đã thêm `destroy()`: dừng video, thu hồi blob URL, gỡ
   listener và huỷ rAF — nếu không, video vẫn giải mã ngầm sau lưng trang kế.
3. **Mobile: khung lấp đầy màn hình.** Khung của design giữ tỉ lệ 1248×704, ở
   375px chỉ cao **211px** — tiêu đề tràn hẳn ra ngoài, còn lại là nền đen. Đã
   kiểm thật và thấy vỡ. Dưới 760px khung cao bằng viewport, `cover` cắt hai
   bên; phần cắt đó cũng **xoá luôn watermark** của footage nên tag góc trên
   mobile chỉ còn là nhãn thương hiệu.

**Tag góc không phải trang trí:** footage có watermark "Dola AI" ở đúng góc
dưới phải, khối gradient đó để che. Kiểm bằng cách ẩn tag đi — watermark hiện
ra ngay.

Kiểm chứng trên dev: hai clip nạp xong (`readyState 4`, blob), tua
`setProgress(0.55)` → clip 2 tại 1,92s, khối chữ 3, mốc 3; `setProgress(0.90)`
→ ảnh kết `gym-final.jpg`, `scale(1.0277)`, khối chữ 5, mốc 5; scrim sau chữ
lên `opacity 1` đúng lúc. Mobile 375px: khung cao 728px = đúng viewport trừ nav,
chữ nằm trọn trong khung, không tràn ngang.

**Cần biết:** phần mở đầu giờ nặng **4,2 MB video**, tải hết trước khi tua
được. Trên 4G Việt Nam là vài giây. Thẻ loading đã có ảnh khung đầu thật (kéo
bằng `qlmanage`) nên không còn màn hình đen chờ, nhưng nếu muốn nhẹ hơn thì
phải nén lại footage — nói tôi nếu cần.

### Nén footage cinematic — và một lỗi tương thích tìm ra khi nén (2026-09-18)

Chủ dự án bảo nén cho nhẹ. Cài `ffmpeg` rồi soi nguồn thì phát hiện thứ quan
trọng hơn dung lượng: **hai clip gốc là HEVC (H.265)**.

HEVC trong MP4 chỉ phát được khi máy có giải mã phần cứng — Safari thì được,
còn Chrome trên nhiều máy Windows/Linux/Android thì **không**. Nghĩa là phần mở
đầu trang chủ có thể đang đen thui với một phần khách truy cập. Máy này giải mã
được nên lúc kiểm tra hôm qua tôi không thấy gì bất thường; đó đúng là kiểu lỗi
chỉ lộ ra khi đo bằng công cụ thay vì nhìn màn hình.

Điều thứ hai: **clip gốc gần như không có keyframe** — `00.mp4` có 2 cái cho
8 giây, `03.mp4` có đúng **1 cái** cho cả clip. Khi cuộn ngược, trình duyệt phải
giải mã lại từ keyframe gần nhất, tức gần như từ đầu clip. Đây chính là thứ làm
việc tua giật, và cũng là thứ chủ dự án gọi là "chưa mượt".

Đã chuyển sang **H.264 Main, CRF 30, preset veryslow, tune film**, và quan
trọng nhất: `keyint=12:min-keyint=12:scenecut=0` — keyframe mỗi 0,47 giây (17
và 11 cái thay vì 2 và 1). Bỏ audio, `+faststart`.

Cân nhắc mức nén bằng số, không bằng cảm tính:

| | 00+03 | SSIM |
|---|---|---|
| gốc (HEVC) | 3,99 MB | — |
| CRF 28 | 3,43 MB | 0,969 |
| CRF 29 veryslow | 2,96 MB | 0,964 |
| **CRF 30 veryslow** | **2,65 MB** | **0,960** |
| CRF 31 | 2,46 MB | 0,957 |

Lưu ý ngược đời: H.264 ở CRF 26 **nặng hơn** bản HEVC gốc (4,29 MB) — H.264 kém
hiệu quả hơn HEVC, nên phải chấp nhận CRF cao hơn để vừa nhẹ vừa chạy được mọi
nơi. Chọn CRF 30: nhẹ hơn gốc 34%, và soi crop 1:1 vùng tán lá + đèn (chỗ H.264
vỡ trước tiên) thì không thấy vỡ khối.

Kiểm chứng trong trình duyệt: cả hai clip `readyState 4`, **seek lùi trung bình
6,3ms** (7 lần nhảy ngược qua cả clip), tua `setProgress` tới 0.30/0.60/0.95 ra
đúng khối chữ và ảnh kết.

Tổng thư mục `cine/` giờ **3,1 MB** (gồm cả ảnh kết và poster), trước là 4,6 MB.

### Soát tồn đọng sau khi xong cinematic (2026-09-18)

Chủ dự án bảo còn gì cần sửa thì làm nốt. Soát console, link, tài nguyên thừa,
lint trên toàn bộ trang công khai. Bốn thứ đáng sửa, ba thứ không:

**1. Nút "Tải trên App Store" dẫn vào trang chủ Apple.** App iOS **đã lên store
thật** — tra `itunes.apple.com/lookup?bundleId=ai.therahome` ra
`id6803739232`. Đã cập nhật link thật vào `site_content`.

**2. Nút "Tải trên Google Play" dẫn vào trang 404.** Package name đúng
(`ai.therahome`) nhưng listing chưa công khai — bản Android đang ở closed
testing. Kiểm đối chứng: cùng user-agent, Spotify trả 200 còn app ta trả 404,
nên không phải bot bị chặn. Đã thêm luật **để trống link = ẩn nút**, và để
trống ô Play. Khi app lên store chính thức, dán link lại là nút hiện lại.

**3. Link YouTube ở chân trang là 404.** `@bacsilong1974` không tồn tại (kiểm
bằng trình duyệt thật, không chỉ curl). Kênh đúng là **`@therahomeai`** — tìm
ra bằng cách đọc `ownerChannelName`/`canonicalBaseUrl` của chính những video mà
`program_days` đang phát cho app, nên chắc chắn là kênh của TheraHOME chứ không
phải đoán. Đã sửa giá trị mặc định trong code; **bản ghi trong DB vẫn còn link
cũ** — lệnh ghi bị chính sách chặn, cần chủ dự án dán vào Admin → Nội dung
website → YouTube (đã để sẵn placeholder).

**4. Hai clip tải song song.** Design bắn cả hai `fetch` cùng lúc, nghĩa là
clip 2 (0,92 MB, chưa cần đến 44% hành trình) giành băng thông với khung hình
đầu tiên mà khách đang chờ. Đã xếp hàng: clip 1 xong mới tới clip 2. Đo bằng
Resource Timing trên dev: clip 2 bắt đầu **sau** khi clip 1 kết thúc 4ms.

**Không sửa, có lý do:**
- Link Facebook trả 400 với curl nhưng **sống bình thường** trên trình duyệt
  (đúng trang "Hiểu đúng về cột sống - TheraHome", 2K người theo dõi) — chỉ là
  Facebook chặn bot.
- `public/landing/app/*.jpg` bị công cụ báo "không dùng" nhưng thực ra dùng qua
  template literal `` `/landing/app/${n}.jpg` `` — dương tính giả.
- `hero-bg.png` (605 KB) đúng là không còn trang nào render, nhưng không trang
  nào *yêu cầu* nó nên không tốn băng thông của khách; README đã ghi rõ giữ lại
  vì đó là bản gốc của design.

### Video mở đầu nét hơn + khối "Bước vào TheraHOME" che watermark (2026-09-18, tối)

Chủ dự án gửi bản quay lại nét hơn và một ảnh mẫu cho góc dưới phải, yêu cầu
"che vừa đẹp Dola AI, không quá to hay quá nhỏ".

**Video mới:** 2552×1440, H.264 sẵn, 4,9s, 15,7 MB. Xuất ra **1920×1084 CRF 30**
— 2,30 MB, SSIM 0,951. Chọn 1920 vì đó là độ phân giải đa số màn hình desktop
hiển thị 1:1; bản 1248 cũ **bị phóng to trên gần như mọi máy**, đó chính là cái
"chưa nét" mà chủ dự án thấy. Clip 2 vẫn là nguồn 1248 nên đoạn giữa hành trình
mềm hơn đoạn đầu — chưa có bản nét hơn của cảnh đó.

**Khối che: đo chứ không ước lượng.** Lấy giá trị tối nhất của từng điểm ảnh
qua 30 khung (lớp phủ tĩnh thì luôn sáng, cảnh động thì về tối) → watermark nằm
ở **đúng cùng ô tương đối trên cả hai clip**: mép trái 87,8% chiều rộng, mép
trên 92,4% chiều cao, cách lề phải 2,31%, cách đáy 3,97%.

**Hai lần sai trước khi đúng, cả hai đều do đo mới lộ ra:**

1. Lần đầu tôi tính theo % chiều cao khung. Nhưng khung bị `max-height` giới
   hạn theo viewport, nên `cover` cắt trên–dưới và watermark **trôi xuống** khỏi
   vùng che — ảnh chụp cho thấy "Dola AI" lòi ra ngay dưới khối. Sửa: neo video
   theo đáy (`object-position: center bottom`), phần cắt dồn hết lên trời, vị
   trí watermark thành cố định và quy được về **đơn vị chiều rộng (vw)**.
2. Lần hai khối đã đúng chỗ nhưng nền `rgba(...,0.58)` quá trong — chữ trắng
   của watermark **ánh xuyên qua lớp kính**. Một lớp che trong suốt thì không
   phải là lớp che. Nâng lên 0,9, vẫn ra chất kính nhờ blur và viền sáng.

Kiểm chứng bằng đại số thay vì mắt (pane trình duyệt đang ẩn nên `getBoundingClientRect`
trả 0): dựng lại hộp khối che và hộp watermark từ chính các quy tắc CSS, quét
**8 chiều rộng × 5 chiều cao** màn hình — **0 cấu hình hở**. Dư ra ít nhất
9–21px mỗi phía ở các độ phân giải phổ biến.

Trên mobile khung cắt theo chiều ngang nên watermark ra hẳn ngoài khung hình;
ở đó khối chỉ còn là cái nút, thu nhỏ theo nội dung.

**Khối là link thật** (`/san-pham`), không phải nhãn trang trí: mẫu thiết kế vẽ
mũi tên, mà mũi tên không bấm được là nói dối người dùng.

**Sửa tiếp sau khi deploy:** ảnh chụp production (pane trình duyệt ẩn nên render
ở khung ~250px) lộ ra một lỗ hổng tôi bỏ sót — luật mobile chỉ xét **chiều
rộng**, nên **điện thoại xoay ngang** (667×375: hẹp hơn 760px nhưng khung vẫn
rộng hơn 16:9) rơi vào chế độ "nút nhỏ" trong khi watermark **không** bị cắt.
Điều kiện đúng không phải "cửa sổ hẹp" mà là "khung cao hơn tỉ lệ phim", nên đã
đổi sang `@media (max-width: 759px) and (max-aspect-ratio: 3/4)`. Quét lại 14
cấu hình từ 320×568 tới 3440×1440: **0 chỗ hở**.

### Xoá hẳn watermark khỏi video, bỏ mũi tên (2026-09-18, khuya)

Chủ dự án gửi ảnh phóng to: "vẫn thấy mờ mờ chữ Dola AI ở phía sau, bỏ mũi tên
ở cuối đi".

**Tôi dừng việc vá bằng CSS.** Ba lần sửa lớp che đều hở theo một kiểu khác
nhau — % chiều cao sai vì khung bị cắt, nền trong thì chữ trắng ánh qua, luật
mobile sai vì chỉ xét chiều rộng. Vấn đề gốc là watermark **ở trong video**, mà
vị trí hiển thị của nó lại phụ thuộc vào cách `cover` cắt khung theo từng
viewport. Che một thứ di động bằng một lớp tĩnh là cuộc chiến không thắng được.

Đã dùng `ffmpeg delogo` nội suy từ viền quanh ô watermark để **xoá nó khỏi
chính hai clip**:
- clip 00: `x=2228:y=1320:w=280:h=76` (nguồn 2552×1440)
- clip 03: `x=1088:y=644:w=140:h=40` (nguồn 1248×704)

Kiểm chứng bằng **chính bộ dò đã tìm ra watermark**: quét 30 khung mỗi clip,
trước đây ra hàng nghìn điểm tĩnh-sáng, giờ ra **0 điểm** ở cả hai ngưỡng. Vùng
được vá là tán lá tối, ngoài nét — nhìn không ra vết.

Hệ quả dây chuyền, đều là dọn bớt chứ không thêm:
- Khối góc **không còn nhiệm vụ che** nên bỏ hết phần tính toán hình học theo
  `vw`, quay về kích thước `clamp()` bình thường, nền nhẹ lại còn 0,62 cho ra
  chất kính.
- **Bỏ `object-position: center bottom`** — nó chỉ tồn tại để khoá vị trí
  watermark. Khung hình trở lại căn giữa đúng như design.
- **Bỏ luật `max-aspect-ratio`** cho mobile, cũng chỉ phục vụ việc che.
- **Bỏ mũi tên** cuối khối theo yêu cầu.

Bài học ghi lại: khi một thứ cần che nằm trong nội dung động, sửa nội dung rẻ
hơn nhiều so với đuổi theo nó bằng layout. Nếu sau này thay footage mới thì
phải chạy lại `delogo` — ô toạ độ đã ghi trong `public/landing/README.md`.

### "Không thể thêm" khi số đã có sẵn — và cùng lỗi ở 4 chỗ khác (2026-09-19)

Chủ dự án thêm `0903873639` vào TheraNECK+ và nhận "Không thể thêm. Vui lòng
thử lại."

**Số đó đã có sẵn**: vào từ đơn Shopify **TH-2128** ngày 16/09, **đã duyệt**,
khách chưa kích hoạt. Ràng buộc `(product_id, normalized_value)` từ chối bản
thứ hai — đúng. Sai là câu báo: bảo "thử lại" cho một việc thử bao nhiêu lần
cũng không được.

**Nguyên nhân gốc — và nó không chỉ ở chỗ này.** Code đã có sẵn nhánh báo trùng,
nhưng đọc lỗi bằng `error instanceof Error ? error.message : ""`. Lỗi của
PostgREST **không phải `Error`** — kiểm trên chính supabase-js 2.112.3 của dự
án: constructor là `Object`. Nên chuỗi đọc ra rỗng, mọi nhánh đều trượt.

App mobile **đã tìm ra đúng cái bẫy này từ trước** và có `errorMessage()` trong
`TheraHOME-APP/src/lib/errorMessage.ts` kèm chú thích. Web chưa từng được port.
Grep ra **6 chỗ** cùng kiểu viết:

| Chỗ | Nhận lỗi từ | Có bị |
|---|---|---|
| Admin → Kích hoạt | insert | **có** (lỗi được báo) |
| Màn kích hoạt cho khách | RPC | **có** — số chưa đăng ký chỉ thấy "Có lỗi xảy ra" |
| Cộng đồng trên web | insert | **có** — mất báo giới hạn/lọc nội dung |
| Cộng đồng CSKH | update | **có** — mất báo ảnh quá lớn/sai định dạng |
| Tài khoản TheraHOME ×2 | Edge Function (Error thật) | không, đổi cho đồng nhất |

Đã port nguyên văn thành `src/lib/errorMessage.ts`, thêm `errorCode()` đọc
SQLSTATE (`23505` đáng tin hơn so khớp chữ trong message), và áp cho cả sáu.

**Riêng ca trùng, không dừng ở câu báo đúng.** Lý do chủ dự án không thấy dòng
cũ là nó nằm tít dưới danh sách. Giờ khi trùng: nói rõ nguồn và trạng thái
("Số này đã có sẵn trong danh sách (Đơn Shopify TH-2128 · 16/09/2026 — đã
duyệt, khách chưa kích hoạt). Không cần thêm lại."), và **tự lọc danh sách về
đúng số đó**; nếu dòng đang chờ duyệt thì mở luôn khu chờ duyệt.

Kiểm chứng từng mắt xích bằng dữ liệu thật (không đăng nhập admin được):
lỗi PostgREST thật — cách cũ đọc ra `""`, cách mới ra đúng message và mã;
đối tượng lỗi 23505 được nhận ra; `0903873639` với mã +84 chuẩn hoá đúng thành
`+84903873639` như trong DB, nên tra dòng cũ khớp; bộ lọc áp cho cả dòng đã
duyệt nên TH-2128 hiện ra.

### Trang Sản phẩm: bộ xoay 360 và dựng lại thứ tự bán hàng (2026-09-20)

Chủ dự án gửi ảnh 3D sản phẩm (`TheraNECK_1.glb`) và video 360 (`TheraNECK_360_5.mp4`),
yêu cầu trình bày trang TheraNECK+ chuyên nghiệp và thu hút hơn.

**Chọn video 360, không dùng GLB — và lý do là một giới hạn thật, không phải
chê file.** 3D thật cần runtime WebGL cộng một component từ CDN, và diện mạo
phụ thuộc vào ánh sáng mà mình phải tự dựng. Pane trình duyệt trong môi trường
này **không vẽ WebGL** — tôi dựng thử `model-viewer` và chỉ nhận về khung đen.
Ship một thứ trưng bày mà chính mình chưa từng nhìn thấy là rủi ro lớn hơn.
Video turntable thì tôi đã xem từng khung bằng ffmpeg, nhẹ 0,36 MB, chạy không
cần WebGL. File GLB vẫn nằm trong `~/Downloads` nếu sau này muốn làm 3D/AR.

**Mã hoá all-intra, đây là điểm mấu chốt.** Bản gốc có **đúng 1 keyframe cho
cả 96 khung** — mỗi lần kéo ngược, trình duyệt phải giải mã lại từ đầu clip.
Xuất lại 900×900 CRF 30 với `keyint=1` → **96/96 keyframe**, mọi khung tua tức
thì hai chiều, 0,36 MB, SSIM 0,993.

**Dựng lại thứ tự trang.** Trước đây giá và nút mua nằm sau bốn màn hình lý lẽ.
Giờ: hero → **sản phẩm & giá** → 4 liệu pháp → kết quả → lộ trình → FAQ. Cửa
hàng thì cho xem món hàng trước, thuyết phục sau. Khối mua hàng gom lại quanh
bộ xoay: ảnh 360 bên trái, tên/đánh giá/giá/nút mua/bộ quà tặng/cam kết bên phải
— không nhân đôi giá ở hai nơi.

**Một lỗi tìm ra nhờ đo, không nhờ nhìn — và nó sẽ dính khách thật.** Kéo chuột
không xoay, trong khi phím mũi tên lại xoay được. Hoá ra `loadedmetadata` bắn
**trước khi React kịp gắn listener** (video nạp xong từ cache trước lúc
hydrate), nên cờ `ready` không bao giờ bật; nhánh kéo chuột kiểm `ready` nên bị
chặn ngay dòng đầu, còn nhánh bàn phím không kiểm nên vẫn chạy. Đã đổi sang hỏi
thẳng `video.readyState` lúc mount rồi mới nghe sự kiện — đúng khuôn `SafeImg`
đã dùng cho ảnh hỏng trước khi hydrate.

Kiểm chứng: kéo ¼ chiều rộng ra **đúng 24 khung** (¼ vòng), cả hai chiều; bàn
phím xoay đúng; desktop panel 468×468 vuông, mobile 375px xếp dọc 335×335,
không tràn ngang, `touch-action: pan-y` nên vuốt dọc vẫn cuộn trang.

**Chưa tự nhìn được:** pane ẩn không repaint phần dưới màn hình đầu, nên tôi
chỉ xác minh được bố cục bằng số đo chứ chưa thấy khối sản phẩm bằng mắt.

### 3D thật cho trang Sản phẩm — và một kết luận sai của tôi hôm qua (2026-09-20, tối)

Chủ dự án: *"tôi mới thấy xoay 360 chưa có 3D"*. Đúng — và lý do tôi bỏ qua GLB
hôm qua là **một kết luận sai**.

Tôi đã viết rằng "pane trình duyệt ở đây không vẽ WebGL" sau khi dựng thử
`model-viewer` và chỉ nhận về **ảnh chụp đen**. Kiểm lại cho tử tế: tạo canvas,
lấy context WebGL, xoá màu rồi `readPixels` — **WebGL 2.0 chạy hoàn hảo**, pixel
đọc ngược ra đúng. Thứ hỏng chỉ là *ảnh chụp màn hình* của pane ẩn, không phải
việc render. Tôi đã suy từ một công cụ hỏng ra một kết luận về nền tảng.

Có đường nhìn khác: **đọc thẳng canvas** bằng `toDataURL()`. Và để ảnh ra được
file mà không qua context (chép base64 tay đã làm hỏng một lần), dựng tạm một
route POST ghi thẳng ra đĩa. Từ đó mới thật sự *nhìn* được model.

**Ánh sáng chọn bằng đối chứng, không bằng cảm tính.** Render bốn cấu hình
environment/exposure/tone, ghép trên đúng nền `#02030B` của trang rồi so:
`legacy` và `agx` bạc màu và bệt; `neutral` ở exposure 1.15 giữ được màu xanh
ngọc và chi tiết. Đó là cấu hình ship.

**Nền trong suốt là điểm ăn tiền.** GLB render nền trong suốt nên sản phẩm nằm
thẳng trên nền tối của trang — không cần "bục sáng" như video turntable (nền
xám sáng của nó buộc phải bọc trong một panel). Thêm một vũng sáng mờ dưới đáy
thay cho cái bóng đổ mà không có sàn.

**Giữ bộ xoay 360 làm dự phòng, không phải đồ thừa.** WebGL có thể bị thiếu
hoặc bị chặn, CDN của model-viewer có thể không vào được ở vài mạng — khách gặp
vậy sẽ không thấy gì cả. Video 0,36 MB đứng thay trong những ca đó. Đã kiểm
thật: chặn `getContext('webgl')` rồi ép component mount lại → `model-viewer`
biến mất, bộ xoay hiện ra.

Android có thêm nút **"xem trong phòng"** (AR qua scene-viewer, dùng thẳng GLB).
iOS Quick Look cần file `.usdz` mà ta chưa có, nên nút đơn giản không hiện ở đó
— thà không có còn hơn có mà hỏng.

Kiểm chứng: model `loaded`, render sống trên trang (chụp lại từ canvas, xem
bằng mắt); desktop khung 468×468, mobile 335×335 xếp dọc, không tràn ngang,
`touch-action: pan-y` nên vuốt dọc vẫn cuộn trang.

### Trang Sản phẩm: đối chiếu với Shopify, thêm card và CTA mua hàng (2026-09-20, khuya)

Chủ dự án yêu cầu đối chiếu `/san-pham` với trang bán thật
`therahomeai.com/products/maytrilieuco` và bổ sung các card cùng CTA mua hàng,
dùng chung cổng thanh toán.

**Lỗ hổng lớn nhất không phải thiếu card — là web chỉ bán được một nửa.** Shopify
bán **hai** gói: bộ giải pháp 990.000đ và **Combo Phục hồi toàn diện
1.490.000đ** (thêm gối công thái học cho đốt sống C4–C7). Web chưa hề có gói
combo, tức khách muốn mua gói đắt hơn thì không có đường. Nay hộp mua hàng có
cả hai, mỗi gói một nút riêng.

**Về link thanh toán — tôi không dùng đúng link bạn gửi, và đây là lý do.** Link
đó (`/checkouts/cn/hWNH2j3E…?cart_link_id=lXg5sLKD`) **302 sang một mã checkout
khác ở mỗi lần gọi** — nó là link chia sẻ giỏ hàng, gắn với một giỏ tạo ra tại
một thời điểm, không phải địa chỉ cố định. Thay bằng **cart permalink** của
Shopify: `/cart/<variant>:1`. Kiểm chứng cả hai đều 302 vào **đúng cổng
`/checkouts/cn/…`** của cửa hàng, nhưng permalink tự mô tả mua gì, số lượng bao
nhiêu, và luôn tạo giỏ mới nên không hết hạn.

Mã biến thể đọc từ `products/maytrilieuco.js` và đối chiếu `products.json`:
`47368656257260` = Bộ giải pháp Trị Liệu Cổ, `47600674111724` = Combo Phục Hồi
Toàn Diện (1.490.000đ). Cả hai link **đều để admin sửa được** ở Nội dung website,
kèm ghi chú đừng dán link dạng `/checkouts/cn/…`.

**Ba section mới, bê từ trang Shopify:**
- **"Khác gì máy massage cổ thông thường?"** — bảng so sánh 5 tiêu chí. Đây là
  lập luận bán hàng mạnh nhất của trang gốc mà web thiếu hẳn.
- **"Sản phẩm rõ nguồn gốc. Chính sách rõ ràng sau khi mua."** — 3 card chứng từ
  (hóa đơn VAT, hồ sơ sản phẩm, chứng nhận hợp quy của gối) + 4 badge chính sách.
- **"Khách hàng nói gì sau khi dùng"** — 3 đánh giá thật kèm tên sản phẩm, đóng
  bằng cặp CTA mua hàng. Đây là **ảnh chụp tại 2026-09-20**, không phải feed:
  bên này không có API đánh giá, nên khi trang gốc đổi thì phải cập nhật tay.

Giá combo cũng nằm trong Nội dung website. Không cần migration: `mergeRow` ghép
giá trị lưu lên mặc định **theo từng khoá**, nên khoá mới trong code chạy được
ngay cả khi dòng trong DB chưa có.

Kiểm chứng: 6 section đúng thứ tự, 4 nút mua đều trỏ vào permalink thật (đã thử
cả hai, đều 302 vào cổng thanh toán), bảng so sánh 6 dòng, 3 card chứng từ + 4
badge, 3 đánh giá; không còn link placeholder `https://therahomeai.com`; mobile
375px không có phần tử nào rộng quá màn hình.

### Dùng chung cổng thanh toán Shopify trên toàn web (2026-09-20, tiếp)

Chủ dự án xác nhận muốn mọi nút mua đều đi vào cổng thanh toán Shopify của
`therahomeai.com`. Trang `/san-pham` đã làm xong ở lượt trước; soát tiếp toàn
bộ web thì còn **một chỗ sót và một link sai**.

**Tab Cửa hàng** (trong khu Luyện tập, và **cùng dữ liệu với app mobile**) có nút
"Mua ngay" trỏ tới `store_items.external_link` — tất cả đều là **trang sản
phẩm**, không phải cổng thanh toán. Riêng dòng **"Combo TheraNECK+" còn trỏ
nhầm sang trang của bộ cơ bản**, tức khách bấm mua combo lại ra sản phẩm khác.

Đã đổi ba dòng VN sang cart permalink, lấy mã biến thể từ `products.json`:

| Món | Variant | |
|---|---|---|
| TheraNECK+ | `47368656257260` | 990.000đ |
| Combo TheraNECK+ | `47600674111724` | 1.490.000đ |
| Gối công thái học | `47381647753452` | Shopify bán **490.000đ** |

Kiểm cả ba: đều 302 vào `/checkouts/cn/…`.

**Không đụng hai dòng US và MALAY.** Cửa hàng Shopify tính bằng VND; đẩy khách
Mỹ/Malaysia vào một giỏ VND là sai. Hai dòng đó giữ nguyên link trang sản phẩm.

**Đây là dữ liệu dùng chung với app mobile** — nút "Mua ngay" trong app cũng đổi
theo, giờ vào thẳng thanh toán thay vì trang sản phẩm. Đúng nghĩa "Mua ngay",
và revert được trong Admin → Sản Phẩm nếu chủ dự án không muốn.

Sửa thêm: nút "Mua ngay" trong Cửa hàng trước đây rơi về **trang chủ shop** khi
món hàng không có link. Một nút ghi "Mua ngay" mà dẫn ra trang chủ là ngõ cụt
đội lốt CTA — nay không có link thì không hiện nút.

**Một sai lệch giá cần chủ dự án quyết, tôi không tự sửa:** gối công thái học
ghi **590.000đ** trong `store_items` nhưng Shopify bán **490.000đ**. Khách thấy
giá này rồi bấm sang thanh toán lại ra giá khác. Sửa ở Admin → Sản Phẩm.

### Quay về sau thanh toán, và gối 590k thật sự nằm ở đâu (2026-09-20, khuya)

**1. "Thanh toán xong quay lại thì ra therahomeai.com".** Đúng, và đây là lý do.

Nút mua trỏ sang cổng thanh toán Shopify — nằm trên `therahomeai.com`. Trang
cảm ơn sau khi đặt hàng **do Shopify dựng**, nút "tiếp tục mua sắm" của nó trả
khách về cửa hàng của chính nó. Không phải lỗi cấu hình bên mình.

Đã thử ép từ phía link: `?return_to=...`, `?checkout[return_to]=...` — **Shopify
bỏ qua hết**, cả bốn biến thể đều ra cùng một cổng thanh toán. Tra tiếp qua
Admin API: cửa hàng gói **Basic** (không có `checkout.liquid`) và
`typOspPagesActive = true`, tức **trang cảm ơn đã chuyển sang checkout
extensibility** nên ô "Additional scripts" cũ cũng không còn. Nghĩa là không có
đường chèn chuyển hướng.

**Thứ sửa được nằm ở phía mình:** `LandingButton` render `<a>` trần, nên bấm
mua là **thay thế trang của mình** bằng Shopify. Thanh toán xong, khách mắc kẹt
bên đó, muốn về phải gõ lại địa chỉ. Nay link ra ngoài mở **tab mới**
(`target="_blank" rel="noopener noreferrer"`), trang của mình vẫn nằm dưới —
đóng tab thanh toán là về. Link nội bộ giữ nguyên cùng tab.

Hai việc còn lại **thuộc Shopify admin, chủ dự án làm**, tôi không tự đụng:
- **Email xác nhận đơn hàng** (Settings → Notifications) — sửa được ở mọi gói.
  Đây là chỗ tốt nhất để dặn khách tải app và kích hoạt lộ trình, vì mọi người
  mua đều nhận.
- **Giao diện therahomeai.com** — thêm một đường dẫn sang `ad.therahomeai.com`,
  vì đó là nơi khách đáp xuống sau khi mua.

**2. Gối công thái học 590.000đ có trên web, không chỉ trong app.** Nó nằm ở
`ad.therahomeai.com/luyen-tap` → tab **Cửa hàng** → mục "Sản phẩm đi kèm" (mở
thật và đọc ra đúng ba món). Tab Cửa hàng trên web đọc **cùng bảng
`store_items`** với app, nên sai lệch giá 590.000đ (web) so với 490.000đ
(Shopify) hiển thị ở cả hai nơi.

### Trang combo với hiệu ứng carousel (2026-09-20)

Chủ dự án đưa một prompt tham khảo cho hiệu ứng — một carousel figurine tên
"TOONHUB", viết cho **React + Vite + Tailwind + lucide-react** — và yêu cầu
"sửa text cho phù hợp", thêm **một trang trong tab sản phẩm** dùng hiệu ứng đó
để mô tả combo: máy massage, gối công thái học, app, miếng dán Vinh Gia.

Lần đầu tôi hiểu sai thành một **trang riêng** `/san-pham/combo` kèm mục trong
dropdown "Sản phẩm". Chủ dự án sửa ngay: *"ý tôi ko phải thêm submenu combo, nó
vẫn ở trong theraneck+, ý là thêm phần carousel so với hiện tại"*. Đúng — combo
là một gói CỦA chính sản phẩm này, không phải sản phẩm thứ hai, nên nó không
được có trang và mục nav riêng. Trang con và mục dropdown đã gỡ.

Carousel giờ là **một dải nằm trong `/san-pham`**, đặt **ngay dưới khối hai gói
giá** (`#mua-hang`): thẻ combo ở trên vừa nêu giá mà chưa hề cho thấy trong hộp
có gì, dải này trả lời đúng câu đó. Neo `#combo`, có trong sub-nav của trang
("Trong combo có gì") — đó là mục lục các phần của cùng một trang, không phải
submenu.

Hai điều chỉnh vì nó là dải giữa trang chứ không phải mở đầu trang:
`min-height` bị chặn ở 860px (một màn hình không chặn thì trên desktop cao nó
thành bức tường), và nhãn góc trên trái đẩy xuống `clamp(58px, 8vh, 78px)` cho
khỏi nấp sau thanh sub-nav dính (~48px) của trang sản phẩm.

**Giữ nguyên hiệu ứng** — nền đổi màu theo món đang chọn ở 650ms
cubic-bezier(.4,0,.2,1), lớp grain fractalNoise 200px, chữ khổng lồ nằm sau sản
phẩm, nhãn góc trên trái, link display góc dưới phải. **Năm chỗ phải dịch sang
host này** (chép nguyên sẽ hỏng, lý do ghi trong header của
`src/components/landing/ComboCarousel.tsx`):

1. Không có Tailwind. Toàn bộ class nằm trong `src/styles/landing.css` dưới
   `.landing-root`, giống `p3d`/`p360`/`cine` sẵn có.
2. **Bỏ state `isMobile`.** Prompt rẽ nhánh layout theo `window.innerWidth`;
   trang này SSR nên lần vẽ đầu sẽ là layout desktop rồi mới nhảy sau
   hydration. Hai con số thật sự khác nhau (`--cmb-step`, `--cmb-box-w`) thành
   CSS custom property sau media query.
3. **Bỏ `height: 100vh` cứng.** Phần chữ tiếng Việt dưới sân khấu dài ngắn khác
   nhau; chiều cao cứng cộng `overflow: hidden` sẽ cắt mất món dài nhất trên
   laptop màn thấp. Thay bằng flex column + `min-height: calc(100svh - nav)`.
4. **Bỏ vòng preload `new Image()`.** next/image viết lại src thành
   `/_next/image?url=…`, preload file gốc là tải hai lần. Cả bốn `<Image>` đã
   nằm sẵn trong DOM (món không được chọn chỉ bị transform + mờ đi).
5. Chữ khổng lồ để trắng ~9% thay vì `opacity: 1`. Nền của prompt là màu pastel,
   nền ở đây tối.

**Hai thứ phải tự tính, không có trong prompt:**

- **Cỡ chữ khổng lồ theo độ dài từ** (`ghostSize()`). Một `clamp()` cố định thì
  hoặc cắt mất "ĐỒNG HÀNH" trên điện thoại, hoặc để "LÀM DỊU" bé tẹo. Anton có
  advance chữ hoa trung bình ~0.45em nên từ n ký tự rộng ~0.45n em; muốn phủ
  ~88vw thì cỡ chữ là `195/n` vw. Đo lại trên máy thật: bốn từ phủ 68–90% bề
  ngang, không từ nào tràn.
- **Trên điện thoại `--cmb-step` (60vw) nhỏ hơn `--cmb-box-w` (72vw)** để món kế
  tiếp ló ra ở mép — đó là thứ duy nhất báo cho ngón tay biết có thể vuốt. Để
  bằng nhau thì chúng nằm vừa đúng ngoài màn hình (đo được: ló 37px mỗi bên).

**Chữ tiếng Việt:** font display là **Anton** — có subset `vietnamese` (kiểm
qua Google Fonts CSS API trước khi dùng), nên "TRỊ LIỆU"/"ĐỒNG HÀNH" giữ được
dấu thay vì rơi sang font dự phòng giữa từ. `line-height` để 1.14 chứ không
phải 1: dấu trên chữ hoa (Ồ, Ị) bị cắt ở cỡ đó.

**Ảnh:** chủ dự án gửi bốn ảnh; ba ảnh đã sẵn nền trong suốt, riêng ảnh app là
panel App Store có nền xanh — chủ dự án nhắn thêm "bỏ background đi, để mỗi cái
điện thoại thôi", nên chiếc điện thoại được cắt ra và bo góc vào kênh alpha.
Chi tiết trong `public/landing/README.md`.

**Đã kiểm trên máy thật** (dev, 1440x900 và 390x844): bấm món bên cạnh, bấm dấu
chấm, phím mũi tên — chỉ số, màu nền và chữ khổng lồ đổi khớp nhau ở cả bốn
món; tự chạy dừng hẳn sau tương tác đầu tiên (giữ nguyên 10,8s sau một cú bấm);
không tràn ngang ở cả hai bề ngang.

#### Vòng sửa của chủ dự án sau khi xem thật (2026-09-21)

Năm điểm, sửa hết:

1. **Bỏ thanh điều hướng phụ dính của `/san-pham`** — cái thanh "Sản phẩm ·
   TheraNECK+ · Giá & bộ quà tặng · 4 liệu pháp…" ghim ở `top: 84`. Nó đi kèm
   trang từ đầu, nhưng khi trôi qua dải carousel có nền màu thì lớp kính mờ của
   nó thành một vệt bẩn vắt ngang. Đã xoá cả thanh lẫn mảng dữ liệu `SUBNAV`.
   Nút "Khám phá 4 liệu pháp" trong hero vẫn trỏ `#lieu-phap-4` như cũ.
2. **Bỏ chữ khổng lồ phía sau.** Đây là phần trung tâm của prompt gốc và tôi đã
   dựng nó tử tế — kể cả hàm `ghostSize()` tính cỡ chữ theo độ dài từ. Nhưng
   trên một dải giữa trang nó đọc ra thành nhiễu sau sản phẩm chứ không ra chữ.
   Xoá luôn cả `ghostSize()` và trường `ghost`.
3. **Tốc độ tự xoay 4,6s → 3s.**
4. **Ảnh app mới.** Lần này chủ dự án gửi nguyên chiếc điện thoại đã sẵn nền
   trong suốt và đủ cả trên lẫn dưới, nên bỏ hẳn phần cắt-và-bo-góc thủ công
   của bản trước.
5. **Chia 3:7** — chữ ở cột 3, sân khấu ở cột 7. Kéo theo hai thay đổi:
   - `--cmb-step`/`--cmb-box-w` phải tính theo **bề ngang sân khấu** (~7/10
     màn hình) chứ không theo bề ngang màn hình. Ở 1440 là sân khấu ~900px:
     vật thể 440px, bước 340px, vừa đủ để mép trong của món bên cạnh không đè
     lên món đang chọn. Đo lại trên máy thật: cột chữ 384px, sân khấu 897px —
     đúng 3:7.
   - Dưới 900px thì 3/10 hẹp đến mức không đọc được, nên xếp chồng: **sân khấu
     lên trên** (`order: -1`), chữ xuống dưới.

`min-height` cũng hạ từ 860 xuống 720px: bỏ chữ khổng lồ đi thì dải không còn
gì để lấp chiều cao đó.

### Google Play: link thật, và một mã QR cho mỗi cửa hàng (2026-09-24)

Chủ dự án đưa link `https://play.google.com/store/apps/details?id=ai.therahome`
và nhờ thêm mã QR tải trên Google Play ở `ad.therahomeai.com/app`.

**Việc đầu tiên không phải là mã QR mà là điền link.** `app_links.playStore`
trong `site_content` vẫn còn rỗng, nên mọi thứ phụ thuộc vào nó đều đang tắt:
nút Google Play trên `/app`, `/ung-dung`, thanh dính và hộp mời tải đều bị ẩn,
còn `/app/tai` thì gặp máy Android là rơi về `/app` thay vì sang cửa hàng. Điền
xong là cả năm chỗ sống lại mà không phải sửa dòng code nào — đúng ý đồ khi
dựng `/app/tai` hồi 2026-09-22.

**Rồi mới đến mã QR.** Trước đó `/app` có **một** mã thông minh không nhãn, trỏ
`/app/tai`, tự đoán cửa hàng theo user-agent. Giờ là **hai mã có nhãn** — App
Store và Google Play — vì người xem biết trong túi mình là máy gì, còn một ô
vuông không nhãn thì không nói cho họ biết nó dẫn đi đâu.

Điểm phải giữ: **hai mã vẫn không mã hoá link cửa hàng.** Chúng mã hoá
`/app/tai/ios` và `/app/tai/android` — hai route mới đọc link từ Admin ngay lúc
quét (`app/app/tai/[store]/route.ts`). Nếu nhúng thẳng link cửa hàng vào ảnh QR
thì mai kia đổi link trong Admin là mọi tờ in đã phát ra thành rác. Mã cũ
`qr-tai-app.*` vẫn giữ và route `/app/tai` vẫn chạy, phòng khi đã có ai in.

**Hai sửa chữ sau khi chủ dự án xem thật:** nhãn dưới mỗi mã không chỉ là tên
cửa hàng nữa mà thêm dòng thiết bị — "App Store / cho iPhone, iPad" và
"Google Play / cho Android" — vì câu người xem thật sự đang hỏi là "cái nào
cho máy của tôi", tên cửa hàng không trả lời câu đó. Và nút Google Play đổi
"TẢI NỘI DUNG TRÊN" thành "Tải về trên": đó vốn là chữ chính thức của Google
bản tiếng Việt, nhưng đứng cạnh "Tải về trên" của Apple thì thành hai giọng
khác nhau. Bản tiếng Anh và tiếng Mã Lai giữ nguyên chữ chính thức của từng
cửa hàng, ở đó chúng không chỏi nhau.

**Đã đọc ngược lại cả hai mã bằng `jsqr` trước khi ship** — một mã QR chưa ai
giải thì mới chỉ là phỏng đoán, mà thứ này đem đi in.

Kiểm trên localhost: `/app/tai/ios` → App Store, `/app/tai/android` → Google
Play, `/app/tai` với user-agent Android → Google Play, với iPhone → App Store,
đường dẫn lạ → `/app`. Bố cục hai mã đứng cạnh nhau ở 1440 và 960px, cả nền
sáng lẫn nền tối, không tràn ngang.

### Gỡ hai tab khỏi web: Luyện tập và App (2026-09-25)

Chủ dự án bỏ khu luyện tập trên web — "dùng trên điện thoại đủ rồi" — rồi bỏ
luôn tab App, vì `/app` (trang giới thiệu ứng dụng dựng riêng từ 2026-09-22) đã
làm đúng việc mà `/ung-dung` từng làm.

**Gỡ hẳn trang chứ không chỉ giấu link.** Một trang không còn lối vào nhưng vẫn
đọc/ghi dữ liệu thật thì tệ hơn là không có: nó vẫn phải giữ đồng bộ với app.
Đã xoá `app/(public)/luyen-tap/`, `src/lib/training.ts`, `src/lib/appTabs.ts`,
`StoreTab`, `CommunityTab`, `ActivationPanel`, `YouTubeLesson` (~2.200 dòng), và
`app/(public)/ung-dung/`, `AppCarousel`, `public/landing/app/*.jpg` (1 MB, chỉ
trang đó dùng). Lịch sử git giữ lại tất cả — commit `b964bf0` và commit này.

**Mất theo khu luyện tập:** lưới ngày cùng phần ghi mức đau / lượng nước, khảo
sát cuối giai đoạn, tab Cửa hàng, tab Cộng đồng, ô kích hoạt thiết bị. Tất cả
chỉ sống trong trang đó, và app đã làm hết.

**Được một thứ:** quy tắc mở khoá ngày tập trước đây viết hai lần (app và
`training.ts`) và đã lệch nhau hai lần thật — hoàn thành bài kích hoạt theo sự
kiện `load` của iframe, rồi `Math.floor` so với `Math.round` trong
`daysSinceLocal`. Giờ chỉ còn một bản ở app, cộng luật phía server trong
`mark_day_watched`. Không còn gì để chép qua chép lại.

**Chuyển hướng chứ không 404.** `/luyen-tap`, `/luyen-tap/*` và `/ung-dung` →
`/app`, khai trong `next.config.ts`, để **tạm thời** (307) vì đây là quyết định
sản phẩm chứ không phải dời địa chỉ vĩnh viễn. Người đã lưu địa chỉ cũ rơi
đúng vào trang phát app.

**Link nội bộ phải đổi theo:** nút "Tải miễn phí" trên `/ung-dung` vốn trỏ vào
khu luyện tập chứ không phải chỗ tải (giờ moot, trang đã xoá); thẻ "Ứng dụng /
TheraAI" và nút "Kiểm tra bây giờ" ở trang chủ, link "Tìm hiểu ứng dụng" ở
`/gioi-thieu` — tất cả về `/app`.

**Đính chính cho mục 2026-09-24 ngay trên:** `app_links.playStore` không còn
điều khiển nút trên `/ung-dung` nữa. Các chỗ còn đọc nó: `/app`, thanh dính, hộp
mời tải, hai mã QR và `/app/tai*`.

**Một đường nối cần biết:** `/app` nằm ngoài lớp giao diện tối của site
marketing — nền sáng, ba ngôn ngữ, thanh điều hướng riêng — nên bấm từ trang chủ
sang là đổi hẳn phong cách. Đó là hệ quả của việc chọn `/app` làm trang giới
thiệu app, không phải lỗi; nếu thấy chỏi thì cách sửa là cho `/app` một lối
quay lại site, chứ không phải dựng lại trang thứ hai.

Kiểm trên localhost: thanh điều hướng còn Trang chủ · Sản phẩm · Về chúng tôi ở
cả desktop lẫn menu điện thoại 375px; menu tài khoản khi đăng nhập còn "Đăng
xuất" (nhân viên vẫn có "Bảng điều khiển"); `/luyen-tap` và `/ung-dung` đều sang
`/app`; `next build` và `eslint` sạch; không còn chuỗi "Luyện tập" nào trong mã
nguồn hay trong gói client đã build.

### `/app` mặc định nền tối (2026-09-25)

Chủ dự án: "để mặc định màu /app là tối". Trước đây trang theo cài đặt của máy
(`prefers-color-scheme`) khi chưa có lựa chọn nào; giờ **luôn mở ra nền tối**,
chỉ khi khách tự bấm sang sáng thì cookie mới ghi đè. Sửa đúng một dòng trong
`app/app/page.tsx` vì lựa chọn vốn đã đọc ở server và đóng dấu
`data-app-theme` — nên không có chớp sáng lúc tải, không cần script khởi động.

**Nút sáng/tối gọn theo:** trước nó phải đoán trạng thái hiện tại bằng
`matchMedia` khi chưa có dấu; giờ server luôn đóng dấu một trong hai nên chỉ
cần đọc `data-app-theme`.

**Một chỗ dễ sót: nền sau lưng trang.** `.app-landing` tự sơn nền của nó, nhưng
phần "cao su" khi kéo quá mép trang là do `<html>` sơn — mà `<html>` nằm ngoài
`.app-landing` nên không thấy token của nó. Để mặc định tối mà không sửa chỗ
này thì mỗi lần kéo quá đầu/cuối trang sẽ lộ ra dải nền sáng của phần còn lại
của app. Đã thêm `html:has(.app-landing[data-app-theme="dark"])` với đúng màu
nền của trang (`--nm-bg` bản tối, `#141c29`).

Kiểm trên localhost, cả ba trạng thái: chưa có cookie → tối; bấm nút → sáng,
cookie ghi `light`, tải lại vẫn sáng; bấm lại → tối, tải lại vẫn tối. `?lang=`
vẫn chạy song song (thử `?lang=en` ở nền tối). Nền `<html>` và nền trang đo ra
cùng một màu. Xem ở 375px: đầu trang, thân trang và chân trang đều tối, không
còn mảng sáng nào.

### Kích hoạt: lọc theo trạng thái, và một ô tìm kiếm giả bị gỡ (2026-10-08)

Chủ dự án xin "nút sắp xếp/lọc để phân loại chưa sử dụng và đã kích hoạt" cho
tab Kích hoạt — danh sách TheraNECK+ đã 659 khách, không soi tay được nữa.

**Ba nút lọc** (`PillTabs`) nằm cùng hàng với ô tìm kiếm: Tất cả / Chưa sử
dụng / Đã kích hoạt, mỗi nút kèm số đếm. Hai quyết định nhỏ nhưng đáng ghi:

- **Số đếm tính sau ô tìm kiếm**, không phải trên toàn bộ dữ liệu. Nếu tính
  trên toàn bộ thì nút sẽ hứa một con số mà cú bấm không cho ra.
- **Tiêu đề mỗi sản phẩm đổi thành "x / 659 khách"** khi có lọc *hoặc* có tìm
  kiếm. Trước đây nó luôn ghi tổng, kể cả lúc đang tìm kiếm và bên dưới chỉ
  còn ba dòng — lỗi có sẵn, sửa luôn.
- **"Chờ duyệt" không phải một lựa chọn trong ba nút.** Đơn Shopify chờ duyệt
  chưa được cấp quyền gì nên nó không phải "chưa sử dụng"; nó thuộc khối hàng
  chờ riêng ở trên. Chọn "Đã kích hoạt" thì khối đó tự ẩn, vì không đơn nào
  trong đó có thể đã kích hoạt.

**Rồi chủ dự án chỉ ra hai ô tìm kiếm chồng nhau và bảo bỏ một.** Thứ phải bỏ
không phải ô của trang mà là ô **"Tìm kiếm..." trên thanh đầu của `AppShell`**:
nó **không có `value`, không có `onChange`, không nối với gì cả** — bê từ bản
thiết kế sang và chưa từng tìm được thứ gì, trên *mọi* trang của bảng điều
khiển chứ không riêng trang này. Hai ô cạnh nhau mà một ô im lặng không làm gì
thì tệ hơn là chỉ có một ô chạy thật. Các trang khác vì thế cũng mất ô đó —
chúng chỉ mất một ô giả; trang User vốn có ô tìm riêng và không ảnh hưởng. Nếu
sau này làm tìm kiếm chung thật thì chỗ của nó vẫn ở đấy.

Đoạn mô tả bốn dòng đầu trang cũng bỏ theo yêu cầu. Phần giải thích "đơn
Shopify về đây chưa cấp quyền gì, phải bấm Duyệt" thì giữ — nó nằm trong khối
hàng chờ và là luật duy nhất ở trang này mà người mới không tự đoán được.

Chưa xem được bằng mắt từ phía tôi: trang Admin đòi đăng nhập và tôi không
đăng nhập hộ. Chủ dự án tự mở localhost kiểm tra rồi mới cho deploy.

## Trung tâm điều hành Agent — `/agent`, a third console surface (2026-10-09)

A third shell beside `/admin` and `/care`, for running the TheraHOME AI team
(the `therahome-ai-team` plugin's seven agents) from the browser. Reached from
the account menu on the public site, where the owner already is when they think
of it; the menu's existing entry was renamed **"Bảng điều khiển App"** at the
same time so the two read as siblings.

**Who gets in (revised 2026-10-09).** Admin and cskh. The owner was asked
whether to add a staff role and answered that the staff are the customer-care
accounts — "nhân viên" and `cskh` are the same people — so no new role was
invented and `AccessGate` learned to admit several instead
(`requiredRole={["admin", "cskh"]}`; it depends on a joined string, not the
array, or an inline literal would re-run the gate forever).

What differs inside is what you may RELEASE, not what you may look at: only
admin decides an approval or runs a command that changes advertising spend.
`canApprove` reads the signed-in role, the console hides the buttons, and the
database refuses the write independently — the rule is held in two places and
neither is the only one holding it.

Worth knowing: `current_web_roles()` resolves an `admin` account_type to
`['admin', 'cskh']`, so the owner already carries both. Two accounts currently
hold cskh, neither locked nor expired.

A cskh reader sees Tổng quan and Chiến dịch, which show revenue and ad spend.
That was the owner's call to open; narrowing it later is a per-tab check in
`app/agent/page.tsx`, not a rework.

**No cross-link to Admin, by request.** An earlier pass added a `shellLinks`
prop to `AppShell` so the two consoles could link to each other; the owner said
the two jobs are unrelated (2026-10-09) and it was reverted. `AppShell`,
`adminMockData.ts` and `app/admin/page.tsx` are therefore untouched by this
feature.

**Its own dark shell, not `AppShell`.** `src/components/agent/AgentShell.tsx`.
Keeping them apart means the light Admin/CSKH chrome is unaffected, and this
surface can be dark without threading a theme flag through a shared component.
Its palette lives in `src/styles/agentConsole.css`, scoped under
`.agent-console` so none of it can leak.

**Window picker (2026-10-09).** Top right of the header: 7 / 14 / 30 ngày,
each a real read rather than a slider over one week's numbers. Three windows
and not an open calendar, because the data behind them is a snapshot — a free
date range would promise fetches this app cannot make. When the connectors
land this becomes a date range and nothing else changes.

It earns its place immediately: cancelled-and-returned orders are 8,6% over
seven days and **10,5% over thirty**, so the same tile reads "Dưới ngưỡng" in
green or "Vượt ngưỡng" in red depending only on how far back you look. CPA
blended drifts upward as the window widens, and clears the ceiling in all
three.

Daily rows are one 30-day series and the shorter windows are SLICES of it, so
a day cannot carry two values depending on which window is open; the Pancake
totals and the campaign rows are per-window reads, because revenue,
cancellations and campaign spend cannot be derived by adding day counts up.
Cross-checked: per-day Meta spend sums to the per-campaign totals exactly in
all three windows.

Two chart consequences, both in `charts.tsx`: axis labels thin to every nth
date and per-bar totals disappear past ten bars, and the CPA line now accepts
`null`. 09/09 spent a full day's budget and recorded no orders at all — spend
÷ 0 is not a
number to draw, so that day is a GAP in the line (one path per unbroken run)
rather than a straight leap across it, and the subtitle counts the gaps.

**The figures left the source tree (2026-10-09).** They were a dated snapshot
in `src/lib/agentConsole.ts`. The owner read the warning about git history
before pushing and asked for them to be read at runtime instead, so they moved
into three tables (`agent_metrics_days`, `_windows`, `_campaigns`) and are
fetched by `src/lib/agentMetrics.ts`.

This is the read half of live connectors, not a detour from them: what fills
those tables stays an open question — a human run through the MCP connectors
today, a scheduled job with credentials later — and neither `agentMetrics.ts`
nor any view changes when that swaps. It is also the right shape on its own: a
dashboard calling Meta's API on every page load buys rate limits and a slow
first paint for nothing.

`agentConsole.ts` keeps only what belongs in source control — who the agents
are, the quick commands, the CPA band and the cancellation ceiling. Those
change when the product changes, not when yesterday's orders come in.

Both number screens go through `MetricsGate`, which distinguishes "đang đọc"
from "không đọc được". They look identical if both render an empty dashboard,
and a reader who cannot tell them apart will assume the business had no orders.

**The figures were real.** `src/lib/agentConsole.ts` holds values read on
2026-10-09 from Meta Ads (account 2259241291085932, account- and
campaign-level spend) and Pancake POS (orders, revenue, cancellations,
per-source and per-utm_campaign splits) for 2026-10-02 → 2026-10-08. It is a
SNAPSHOT: the app holds no Meta or Pancake credentials, so nothing refreshes,
and every screen states the window and the read date. Replacing that file with
live server-side reads is the next step — same shapes.

What the real numbers say, since it is the first thing anyone will ask: CPA
blended is above the 150–250k target, so the console opens on a red tile. Per-campaign CPA is harsher still (491k and 566k) because only 92 of
the window's 139 orders carry a `utm_campaign`; the Chiến dịch tab explains the
gap rather than hiding it, since both numbers are true and answer different
questions.

**Screens with no data source are empty on purpose.** Bot CSKH and Nhật ký say
what is missing and what would fill them. An audit log seeded with invented
rows is the one kind of fake data that could later be mistaken for evidence.

**Look (revised 2026-10-09, third pass).** The owner supplied two reference
dashboards and a palette: near-black violet-navy page (`#090913`), violet-navy
sidebar and cards (`#100C1D`, `#171327`), electric violet / neon pink / cyan
accents with coral as a highlight. Implemented as a four-surface token set with
layered card backgrounds (a violet sheen from the top-left, a faint cyan rise
from the bottom, then the card colour), a hairline inner highlight plus a soft
drop shadow, 18px radii, and an aurora of three wide radial lights behind the
whole page. The selected sidebar item carries a cyan→violet→pink marker with a
glow — the one place the full palette appears at once. The header carries three
blurred ribbons of those accents: decoration only, behind the content, with
`pointer-events: none` and `aria-hidden`.

Chart series moved to cyan + magenta, re-validated on the new card surface
(worst adjacent colour-blind ΔE 8.4); the donut ramp moved to violet and
re-passed the ordinal checks. The brighter neon the design asks for (`#22D3EE`,
`#EC4899`) is used for glow and for the top of a gradient, where nothing is
read off it; the solid mark underneath stays the validated colour. Status hues
are unchanged and still reserved, so "Vượt trần" reads as a warning rather than
as another accent.

**KPI tile alignment (2026-10-09).** The owner pointed out the figures sat at
different heights across the strip. Cause: the status pill shared a row with
the label, so a card with a pill wrapped to two lines while one without did
not, and a long label wrapped where a short one did not — three different
starting heights in one row.

The first fix gave the label a row of its own that always reserved two lines.
It aligned them and the owner immediately caught the cost: every tile grew
about 40px taller, and the six-across breakpoint had been raised to 1800px to
stop the figure wrapping, which dropped a ~1734px screen to three fat columns.

The fix that held keeps three rows. The glyph is 34px tall and two lines of
12.5px label come to 33px, so one row holding both is 34px whether the label
wraps or not — no reserved row needed. The status pill moved BELOW the figure,
where a card having one cannot push anything out of line, and where it reads in
the right order anyway: the number, the verdict on it, then the target it is
judged against. The figure never wraps and sizes with `clamp()` per layout
(21px at two columns, `clamp(20px, 1.9vw, 28px)` at three, `clamp(19px,
1.25vw, 24px)` at six), so it fits the narrowest column each layout produces
without shrinking away on a wide screen; the six-across breakpoint went back to
1500px. Measured at 1734, 1500, 1440, 960 and 430px: every figure in a row
shares one top, nothing wraps, no horizontal page scroll.

**Responsive.** Below 940px the sidebar becomes a horizontally scrolling strip
across the top, the two panes become one scrolling document, and KPI figures
step down from 28px to 21px — at the larger size the revenue figure ran
straight out of its card on a phone. Checked at 430px: no horizontal page scroll.

**The session is read in one place.** `AgentShell` and `ConsoleProvider` take
`account`, `onSignOut`, `canApprove` and `actor` as props; only `ConsoleBody`
in `app/agent/page.tsx` calls `useWebAccess`. That keeps the whole console
renderable outside an authenticated session, which is what makes it possible
to look at the thing while building it.

**Look (2026-10-09, second pass).** The owner found the first dark
pass flat and the charts stiff. What changed, and what did not: lines are now
Catmull-Rom curves whose control points are clamped to each segment's own
range, so a smoothed line can never bulge past a value the data never reached;
areas and bars carry a vertical gradient; each line is drawn twice, a blurred
pass under a crisp one, for the lit look those reference dashboards are built
around; bars got a 7px cap; big figures wear a white→cool-grey gradient (pure
white at the top of the ramp, so contrast is not spent on the effect). The
categorical pair moved from blue+coral to blue+magenta, re-validated against
this surface (worst-pair colour-blind ΔE 11.1). A product-mix donut was added —
parts of a whole, so ONE hue light→dark validated as an ordinal ramp, not three
categorical hues, with every slice named and numbered beside the ring.

**Charts are hand-drawn** (`src/components/agent/charts.tsx`) — three small
charts of seven points each do not justify a dependency. Every palette is run
through a validator against this page's own surface before it ships — the
categorical pair against the lightness band, chroma floor, colour-blind
separation, normal-vision separation and contrast; the donut's ramp against
monotone lightness, step gaps, single hue and light-end contrast. Status hues
are reserved and never reused as a series colour; every chart carries a hover tooltip. Each
chart picks a viewBox width in proportion to how wide it renders, because a
single fixed viewBox prints a full-width chart's axis labels at twice the size
of a half-width one's.

**Approvals are the point, and they are real (2026-10-09).** An agent
prepares, the owner releases. Backed by `agent_approvals` in the shared
Supabase project — admin-only RLS, narrower than the admin-or-cskh policies
most tables carry, because cskh has no business releasing an advertising
change. A decision survives a reload and records who made it: `decided_by` and
`decided_at` are stamped by a trigger from `auth.uid()` rather than sent by the
client, and the update carries `status = 'pending'` in its filter so two open
consoles cannot overwrite each other's call. PostgREST answers an update that
matched nothing with `error: null`, so the zero-row case is turned into an
error by hand — the same trap `runUpdate` in db.ts was written for. Queries
live in `src/lib/agentApprovals.ts`, not db.ts, whose header says it serves
Admin and CSKH.

What a decision does NOT yet do is carry the change out: Meta Ads is not
connected, so approving the seeded pause marks the decision rather than pausing
the campaign, and the screen says so. The seeded proposal is built from real
figures — pause "TheraNECK_ APP 2", the worst cost per tagged order in the
account — and
proposes a pause rather than a budget change, because the campaign's daily
budget was never read and a budget card with a number nobody read would be the
invented figure the rest of this console avoids.

**No role switcher.** An earlier pass put a "Xem với vai" toggle in the topbar
so the owner could preview the staff view. The owner removed it (2026-10-09):
the console already knows who signed in, and a control that pretends otherwise
is theatre. `canApprove` now reads the signed-in person's web role, and a
dispatched job is credited to their account rather than to a hardcoded name.

**Motion is entrance only.** Tiles and cards rise in on a 55ms stagger,
figures count up once, bars grow from the baseline and lines draw themselves
(`pathLength="1"` so one dash rule fits any length). Nothing loops and nothing
moves while being read. The hidden start state lives only in the keyframes, so
`prefers-reduced-motion` switches the whole set off with `animation: none` and
every element still renders — a start state written as a base `opacity: 0`
would have left the page blank for those readers instead.

**No money amounts in this repository.** Figures live in `agent_metrics_*`
and `agent_approvals`; these notes keep percentages and ratios, which carry
the reasoning without carrying the books.

**Known gap:** like `/admin`, the shell assumes a desktop width — fixed 252px
sidebar, `height: 100vh`. Not addressed here.

Files: `app/agent/page.tsx`, `src/lib/agentConsole.ts`,
`src/styles/agentConsole.css`, and `src/components/agent/` (`AgentShell`,
`state`, `parts`, `charts`, and the seven views).

### Màn chat CSKH: tám chỗ sửa về trải nghiệm (2026-10-09)

Bắt đầu từ một báo lỗi của chủ dự án: *"gửi tin nhắn mới nhất thì đoạn ko nhảy
lên đầu tiên"*, kèm yêu cầu xem Messenger/Zalo/Telegram làm thế nào.

**1. Danh sách sắp sai gốc.** Nó sắp theo `chat_threads.created_at` — ngày
*mở* hội thoại, thứ không bao giờ đổi. Giờ hiển thị trong danh sách cũng là
ngày đó. Đo trên dữ liệu thật lúc sửa: cuộc có **tin mới nhất toàn hệ thống**
đang nằm ở **hàng 13**. Giờ sắp theo tin nhắn cuối, và giờ hiện ra cũng là giờ
tin cuối.

**2. Dòng xem trước** thêm "Bạn: " khi tin cuối là của mình (trước đây lời của
chính CSKH nằm dưới tên khách, đọc ra như khách nói), và tin chỉ có tệp thì ghi
"[Hình ảnh]" / "[Video]" thay vì để trống.

Rồi chủ dự án hỏi còn gì tối ưu nữa không. Đọc kỹ thì ra sáu chỗ nữa:

**3. Không có một dòng code cuộn nào.** Mở hội thoại là đứng ở tin **cũ nhất**;
tin mới đến cũng không kéo xuống. Nay: mở là nhảy xuống đáy, tin mới kéo theo
**chỉ khi** người đọc đang ở đáy — ai đang cuộn lên đọc lịch sử thì không bị
giật xuống.

**4. Ô nhập là `<input>` một dòng** nên không gõ nổi hai dòng. Đổi sang
textarea cao dần, Enter gửi, Shift+Enter xuống dòng. Hai thứ phải sửa kèm, nếu
không thì vô dụng: bong bóng tin nhắn phải `white-space: pre-wrap` (không thì
xuống dòng bị nuốt), và Enter phải bỏ qua khi `isComposing` — **bộ gõ tiếng
Việt** đang ghép chữ mà Enter tính là gửi thì tin bay đi với nửa chữ.

**5. Trả lời/sửa/xoá/thả cảm xúc chỉ có qua chuột phải**, không có gì trên màn
hình báo. Thêm nút ⋯ hiện khi rê chuột. Và bảng chọn trước đây luôn ghim sát ô
nhập (`bottom: 70, left: 16`) nên bấm tin ở đầu cuộc hội thoại dài thì menu
nhảy xuống tận đáy màn hình — nay nó mở ngay tại tin nhắn.

**6. Chấm chưa đọc** chỉ tắt khi *đổi* hội thoại. Khách nhắn lúc đang mở đúng
cuộc đó thì chấm vẫn còn. Thêm `active.unread` vào dependency; đánh dấu đã đọc
làm cờ tắt nên effect dừng sau một lượt, không lặp.

**7. Tìm kiếm** trong danh sách chat (trước đây không có), theo tên khách *và*
nội dung tin nhắn.

**8. Tệp đính kèm** giờ xem được và gỡ được. Kèm một lỗi có sẵn: chọn ảnh, bỏ
ra, chọn lại **đúng ảnh đó** thì `input.value` chưa reset nên không có sự kiện
nào bắn ra và ảnh không bao giờ quay lại.

Cộng thêm: vạch ngăn theo ngày (Hôm nay / Hôm qua / thứ / ngày), và hộp xác
nhận xoá chuyển từ `window.confirm` sang `ConfirmModal` của chính bảng điều
khiển — chỗ cuối cùng còn dùng hộp trình duyệt.

#### Cái đắt nhất: thôi tải toàn bộ lịch sử mỗi lần có thay đổi

Mỗi sự kiện realtime — bất kỳ tin nhắn hay cảm xúc nào, ở bất kỳ hội thoại nào
— kéo **toàn bộ `chat_messages`** + toàn bộ `profiles` + toàn bộ reactions về
trình duyệt và ký lại mọi đường dẫn tệp, chỉ để vẽ ~15 dòng chữ xem trước. Chi
phí tăng theo tổng lịch sử và không bao giờ giảm.

View mới `chat_thread_overview` (migration `202610092000_…`) tính sẵn tin cuối
+ số chưa đọc của từng hội thoại trong Postgres, trên `chat_messages_thread_created_idx`
đã có sẵn. `security_invoker = true` nên RLS cũ vẫn là thứ quyết định ai đọc
được gì — đã thử gọi bằng khoá công khai: trả về rỗng. Danh sách đọc 15 dòng;
tin nhắn chỉ tải cho **đúng hội thoại đang mở**; thả cảm xúc không còn tải lại
danh sách; tìm theo nội dung chuyển xuống Postgres và nhờ thế tìm được **toàn
bộ lịch sử** chứ không chỉ phần đang nằm trong trình duyệt.

Một cái bẫy do chính thay đổi này sinh ra, đã chặn: vì tin nhắn tải riêng, bấm
nhanh qua hai hội thoại có thể khiến kết quả về chậm của cuộc trước đổ vào cuộc
sau. Tin nhắn lưu **kèm mã hội thoại** và chỉ hiển thị khi khớp.

**Một chỗ tôi đã nói quá chắc rồi phải rút lại:** tôi bảo Supabase mặc định cắt
ở 1.000 dòng nên lịch sử sẽ âm thầm biến mất. Kiểm lại thì trong database không
có cấu hình `pgrst` nào; giới hạn đó nếu có nằm ở dashboard (Settings → API →
Max rows), chỗ không đọc được từ đây. Lý do sửa vẫn đúng, nhưng là lý do hiệu
năng chứ không phải mất dữ liệu.

**Kiểm chứng:** view khớp 15/15 hội thoại với cách tính cũ (cả giờ tin cuối lẫn
số chưa đọc). Trên giao diện thật: thứ tự đúng, cuộn chạm đáy (`scrollTop
18/676`), Shift+Enter giữ `"dong mot\ndong hai"`, ô cao 39→59px, nút ⋯ hiện khi
rê chuột, menu mở tại tin nhắn, vạch ngày đủ, tìm "máy" ra 4 cuộc đúng bằng số
cuộc `kind='human'` chứa chữ đó trong database (6 cuộc tổng, 2 là chat AI),
đính kèm xem và gỡ được, ảnh cũ vẫn tải sau khi tách theo hội thoại. Chưa kiểm
được: chấm chưa đọc tự tắt khi khách nhắn lúc đang mở — cần tin thật từ khách.

---

## 2026-11-01 — Đơn đặt trong app cuối cùng cũng là một đơn hàng

Trước hôm nay, khách bấm đặt hàng trong app thì `place-app-order` làm ba việc:
viết một **đoạn chữ** vào luồng chat CSKH, đổi tên báo động cho nhân viên, gửi
biên nhận cho khách. Không có dòng dữ liệu nào là "đơn hàng". Hệ quả: không lọc
được, không tìm được theo số điện thoại, không đếm được, không đánh dấu "đã
giao" được. Quản lý đơn = cuộn luồng chat đọc tay. Chủ sản phẩm chỉ ra điều này
khi đọc lại phần kiểm tra hôm qua: thấy được đơn trên console không có nghĩa là
**quản lý** được đơn.

**Bảng `app_orders`** (migration `202611011800_orders_placed_in_the_app.sql`,
nằm ở repo APP cùng mọi migration khác). Cố ý **không** dùng bảng `orders` có
sẵn: `orders` là feed Shopify, mang `activation_code`, và là thứ
`claim_user_access_contact` kiểm tra để mở quyền dùng app — một dòng rơi vào đó
sẽ xếp hàng số điện thoại của khách vào `product_activation_contacts`. Đơn mua
hàng trong app **không cấp quyền gì cả**, nên nó phải nằm riêng.

Giá và tên sản phẩm được **chụp lại** vào đơn chứ không join sang `store_items`:
đổi giá hay đổi tên trong kho hàng không được phép viết lại lịch sử một đơn đã
đặt. `phone_digits` (chỉ chữ số) nằm cạnh `phone` để tìm "0328552894" vẫn ra
đơn khách gõ "032 855 2894".

RLS: admin/cskh đọc và sửa; **không có policy INSERT cho bất kỳ ai** — chỉ
Edge Function (service_role) được ghi, vì một đơn là bản ghi app đã tính tiền,
không phải thứ gõ tay vào console. Khách đọc được đơn của chính mình, để sau
này làm "đơn của tôi" trong app không cần migration nữa. Trigger
`touch_app_order` tự đóng dấu ai nhận xử lý và lúc nào, ngay lần đầu trạng thái
rời khỏi "mới".

**Trang "Đơn hàng"** (`src/components/views/OrdersView.tsx`) có mặt ở **cả
Admin lẫn CSKH** — cùng một hàng đợi, cùng quyền. Bốn ô số (chờ xử lý, đang
xác nhận/giao, đã giao, doanh thu đã giao trong tháng), bảng tìm theo mã/tên/số
điện thoại, lọc theo trạng thái, mở từng đơn xem địa chỉ và ghi chú của khách.
Chỉ **trạng thái** và **ghi chú nội bộ** sửa được; phần còn lại là thứ khách đã
mua và app đã tính, một console sửa lén được những con số đó còn tệ hơn console
không sửa được.

**Kiểm chứng:** typecheck sạch, `/admin` biên dịch và phục vụ 200. Policy và
trigger thử trực tiếp trên database bằng danh tính Google của chủ sản phẩm
(`set local request.jwt.claims`): đọc được, chuyển trạng thái được,
`handled_at`/`handled_by` tự đóng dấu đúng; một tài khoản khách lạ đọc ra 0
dòng. **Chưa kiểm được bằng mắt trên giao diện** — vào console phải đăng nhập
Google, việc tôi không được phép tự làm, nên phần nhìn thấy trang phải do chủ
sản phẩm mở.

## 2026-11-13 — Tab "Lịch hẹn" (đặt lịch gặp chuyên viên qua Google Meet)

`src/components/views/AppointmentsView.tsx` + `src/lib/appointments.ts`; có trong cả
nav Admin lẫn CSKH (`adminMockData.ts`). Tab có các phần:

- **Phòng Meet của tôi**: mỗi nhân viên tạo một phòng Meet cố định rồi dán link vào
  đây. Link được chuẩn hoá về `https://meet.google.com/xxx-xxxx-xxx`, rồi lưu vào
  hàng `specialists` của chính người đó.
- **Mở giờ trống**: chọn ngày, khoảng giờ, độ dài và khoảng nghỉ, rồi gọi
  `open_appointment_slots_for`.
- **Lịch theo ngày**: cho từng buổi có thể mở Meet, đánh dấu đã gặp hoặc khách không
  vào, ghi chú nội bộ, gửi lời dặn vào chat của khách, huỷ kèm lý do
  (`cancel_appointment` + push). Giờ đang có người giữ thì không rút được (RLS).

Schema và RPC nằm ở `TheraHOME-APP/docs/backend.md`. App Review cần ít nhất một
chuyên viên đang bật thì mới thấy được giờ tạo sẵn.

## 2026-12-04 — Admin → "Theo dõi xem bài"

`src/components/views/LessonWatchView.tsx`, mục menu `lesson-watch`. Trang đo khách xem video bài tập 7 ngày đầu (VN, Mux) được bao nhiêu:
- thẻ tổng quan;
- bảng từng ngày;
- biểu đồ khách bỏ xem theo từng phút;
- danh sách từng khách, mỗi ngày một chấm, kèm nhận xét.

Mọi số liệu đều do các hàm SQL `lesson_watch_*` tính sẵn (chỉ admin/cskh gọi được), nên trang chỉ tải vài dòng. Trang tải lại khi đổi khoảng thời gian, tìm kiếm hoặc sang trang; không tự làm mới định kỳ. Một ngày tính là hoàn thành khi khách xem đủ 5 phút (xem TheraHOME-APP/docs/feature-notes.md, 2026-12-04). Chính sách quyền riêng tư thêm §2.5 và §5.2, giữ giống hệt bản trong app.

**Thứ tự deploy:** chỉ deploy WEB sau khi migration `202612041800_…` đã chạy trên production. Nếu chưa, trang báo không tải được số liệu.


## 2026-12-10 — CSKH/Admin → "Popup quà tặng"

Chủ app yêu cầu một mục trên web CSKH để quản lý popup quà tặng trong app.
Mục này quản lý được:

- nội dung popup;
- vị trí hiển thị;
- số ngày hiển thị;
- bật/tắt.

Mục có mặt ở cả `/care` và `/admin` (id `store-campaigns`).

**Các file:**

- `src/components/views/StoreCampaignsView.tsx`: danh sách chiến dịch, form
  sửa có xem trước popup, và upload ảnh.
- `src/lib/storeCampaigns.ts`: lớp dữ liệu.
- `uploadStoreCampaignImage` trong `src/lib/db.ts`.

**Dữ liệu:** bảng `store_campaigns`. Chỉ đọc và ghi qua các RPC `staff_*`, vì
policy SELECT của bảng ẩn những dòng đang tắt. Chi tiết, kèm phần nào có
hiệu lực với bản app nào, ở TheraHOME-APP `docs/feature-notes.md` (2026-12-10).

**Ngày giờ:** ô datetime-local hiểu theo múi giờ của máy đang mở console.
Muốn ưu đãi chạy "đến hết ngày 27/01" thì `ends_at` phải là 28/01 00:00.
Danh sách hiển thị ngày cuối là ngày liền trước `ends_at`.

**Ảnh mặc định** là `public/campaigns/default-tet-2027.jpg`, bản sao của
`assets/store/campaign-tet-2027.jpg` trong app. Console chỉ dùng nó để xem
trước khi chiến dịch không có ảnh riêng.

**Thứ tự deploy:** chỉ deploy web SAU KHI migration `202612101000_…` đã chạy
trên production. Nếu chưa, mục này báo "Database chưa có chức năng quản lý
popup".

**Lượt soát thứ hai (cùng ngày, chủ app hỏi "đã đủ tính năng chưa"):**

- **Tối đa 2 sản phẩm.** App xếp các ô trên MỘT hàng (`StoreCampaignPopup`
  có `tiles` theo hàng, mỗi ô `flex: 1`). Từ ô thứ 3, chữ "1.190.000đ" bị cắt.
  Vì vậy console đặt `MAX_CAMPAIGN_ITEMS = 2`. RPC vẫn nhận 1–6, lần migration
  sau nên hạ xuống 2.
- **Khung xem trước là bản sao của popup trong app ở máy 375pt:**
  - kích thước: thẻ 335, ảnh cao 251;
  - cỡ chữ và màu giống app. Màu lấy từ token `--campaign-*`, port từ
    `storeColors`.
  - **giới hạn dòng giống app**: tiêu đề 2, mô tả 3, ghi chú 2, tên ô / nhãn
    góc / nút 1. App cắt chữ dài bằng "…", nên xem trước cũng cắt như vậy.
- **Bật/tắt trên danh sách phải xác nhận** (`window.confirm`), vì một cú bấm
  là đổi thứ mọi khách thấy.
- **Nhân bản** tạo chiến dịch mới đang tắt, bắt đầu hôm nay, cùng số ngày.
  - Nếu ghi chú là câu tự sinh ("Ưu đãi đến hết ngày …") thì ngày trong ghi
    chú đổi theo.
  - Mã mới khác mã cũ, nên popup ở Lộ trình sẽ hiện lại một lần cho mọi
    người.
  - Mã bị trùng thì tự thêm `-2`, `-3`.
- **"Lên đầu"** đổi thứ tự ô. Ô đầu tiên là ô được chọn sẵn khi popup mở.
- **Danh sách hiện thêm:**
  - "Sửa lần cuối";
  - số đơn trong app và doanh thu của từng chiến dịch (`fetchCampaignOrderStats`).
    `app_orders` không có cột campaign id, nên đơn được ghép theo tên
    "<tên ưu đãi> · …", cùng thị trường, đặt trong thời gian chạy.

## 2026-12-10 — Tab "Popup": thêm "Popup khi mở app"

Tab `store-campaigns` đổi tên thành **"Popup"** và có hai mục con
(`src/components/views/PopupsView.tsx`):

- **Popup khi mở app** (`AppPopupsView.tsx`, lớp dữ liệu
  `src/lib/appPopups.ts`, upload `uploadAppPopupImage` trong `db.ts`):
  - tạo, sửa, nhân bản, xoá, bật/tắt;
  - chọn kiểu (ảnh / thẻ), thị trường, đối tượng (đã / chưa kích hoạt),
    tần suất, độ ưu tiên, thời gian, link (màn trong app hoặc https);
  - khung xem trước bằng đúng kích thước app;
  - số khách đã thấy, số khách bấm, tỉ lệ bấm (chỉ đếm khách thường).
- **Popup quà tặng:** `StoreCampaignsView.tsx` như cũ. Một số helper được
  export để mục mới dùng lại.

Chi tiết luật hiển thị trong app ở TheraHOME-APP `docs/feature-notes.md`
(2026-12-10, "Popup khi mở app").

**Thứ tự deploy:** chỉ deploy web SAU KHI migration `202612102100_app_popups`
đã chạy. Nếu chưa, mục này báo "Database chưa có chức năng popup mở app".


## 2026-12-10 — Hai mức giá: thành viên và khách chưa kích hoạt

**Tab Sản phẩm:** trường "Giá" giờ là "Giá niêm yết", đi kèm hai ô:
- "Thành viên (đã kích hoạt) — giảm %": cột cũ `discount_percent`;
- "Khách chưa là thành viên — giá": cột mới `store_items.non_member_price`.
  Để trống thì mọi người trả giá thành viên.

Bên dưới mỗi ô hiện số tiền thật người đó trả. Danh sách sản phẩm ghi thêm
"Chưa kích hoạt: …".

**Tab Popup quà tặng:** mỗi sản phẩm có "Giá thành viên" và "Giá chưa kích
hoạt" (`items[].non_member_price`).

Giá chưa kích hoạt phải nằm giữa giá thành viên và giá niêm yết, nếu không
console từ chối lưu.

Cách app và `place-app-order` dùng hai giá này được ghi ở
`TheraHOME-APP/docs/feature-notes.md`, mục cùng ngày. **Phải chạy migration
`202612102300` trước khi push web:** trang đọc cột mới.

## 2026-12-10 — Thông báo › Voucher

Tab mới, chỉ Admin (các RPC kiểm vai trò admin, nên không có trong
NAV_CARE): `src/components/views/VouchersView.tsx` + `src/lib/vouchers.ts`.
Phía dữ liệu và app: xem `TheraHOME-APP/docs/feature-notes.md`, mục
"2026-12-10 — Voucher tặng qua thông báo".

- Tạo đợt: tên (chỉ admin thấy), mã (tự sinh, sửa được), giảm số tiền hoặc
  %, mức giảm tối đa cho %, thị trường, bắt đầu/hết hạn, nhóm khách, nội
  dung thông báo VN/EN/MS, gửi ngay / hẹn giờ / lưu nháp.
- Không còn ô "mở tại": bấm thông báo voucher luôn mở thẻ voucher trong Cửa
  hàng (chủ máy: bấm vào lại ra popup Quà Tết là "chưa hợp lý lắm").
- Ô số tiền hiểu cách gõ tắt: "50k" = 50.000, "1tr" = 1.000.000. Trước đó
  "50k" thành 50đ. Số tiền dưới 1.000đ bị chặn vì gần như chắc là gõ thiếu
  số 0. Cũng chặn gửi thông báo trước ngày mã bắt đầu dùng được.
- Mở lại một đơn đã huỷ có voucher: database lấy lại mã. Nếu mã đã dùng cho
  đơn khác thì việc lưu bị chặn, và lời báo hiện trên toast.
- "Đếm số khách" gọi `staff_preview_voucher_audience`, đếm tại thời điểm bấm.
- "Điền nội dung gợi ý" viết sẵn tiêu đề và nội dung từ mã, mức giảm và hạn
  dùng. Lời văn chỉ nói về ưu đãi, không có công dụng sức khoẻ.
- EN/MS để trống thì được dịch nháp khi lưu (giống Upsale).
- Sau khi gửi, đợt không sửa hay xoá được, chỉ "Tắt mã" / "Bật lại". Tắt mã
  có hiệu lực ngay với form đặt hàng và `place-app-order`.
- Bảng hiện số khách đã nhận, số đơn đã dùng và tổng tiền đã giảm.
- Tab Đơn hàng thêm dòng "Voucher MÃ: −số tiền". `fetchAppOrders` chuyển sang
  `select("*")` để không hỏng khi cột mới chưa có.

## 2026-12-13 — Kích hoạt: loại đơn (Đơn lẻ / Combo / Khác)

- Thêm SĐT/email tay bắt buộc chọn loại đơn. Nút Thêm vẫn bấm được, nhưng nếu chưa chọn loại đơn thì hiện lời nhắc thay vì bị khoá mà không giải thích.
- Mỗi dòng (cả hàng chờ duyệt lẫn danh sách đã duyệt) có ô chọn loại đơn. Đổi loại đơn sẽ cập nhật cả SĐT lẫn email của cùng một đơn, và sửa ngay trên danh sách đang hiển thị, không tải lại 2.600 dòng.
- Ô tìm kiếm khớp cả loại đơn: gõ "đơn lẻ", "combo" hoặc "chưa rõ".
- Cột `purchase_type`: xem `TheraHOME-APP/supabase/migrations/202612131600_order_purchase_type.sql`. Console đọc cột mới, nên **chỉ deploy WEB sau khi migration đã chạy**.
- Sửa lỗi có từ trước: tab Kích hoạt chỉ đọc một lần `select`, mà PostgREST trả tối đa 1000 dòng và không báo gì. Bảng có 2.610 dòng, nên console chỉ hiện 701 trên 1.796 khách. Mọi liên hệ thêm trước 03/11 đều bị thiếu, trong đó có 339 khách đã kích hoạt: tìm không ra, và không chọn được loại đơn. Giờ `fetchProductActivationContacts` đọc từng trang 1000 dòng cho đến hết, và tra tên khách theo từng nhóm 150 id. Đã kiểm trên localhost: Tất cả 1.796, Đã kích hoạt 634, khớp với database.
