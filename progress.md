# Hastelicious — Progress Tracker

**Current phase:** Phase 4 — Community & Ephemeral Chat (started at the user's request; Phase 3 approval not recorded)
**Project status:** Phase 3 implemented and locally tested against SQLite (D1 shim); never run on real D1/`wrangler dev`; not deployed; awaiting user review and approval  
**Stack:** Cloudflare Workers + D1 + Durable Objects  
**R2:** intentionally disabled/commented out  
**Production resources:** not created or deployed

## Confirmed requirements
- Sequential account IDs beginning at `1`, maximum `9,999,999`, permanent and never reused.
- Profile route `/user/{id}`.
- Native username/password is core; third-party auth optional in Phase 5.
- Text-only posts; preset avatars initially.
- Six reactions; one per member per post; top three shown with full breakdown.
- Comments and replies.
- Private owner inbox for member reports; reports do not automatically punish.
- Language detection is flag-only.
- Persistent community room with ephemeral message contents.
- D1 stores chat room/member metadata; Durable Objects own ephemeral message storage and live coordination.
- UTC storage and member-local display via IANA time zones.
- Universal default theme; five optional themes; Light/Dark/System modes.
- Fluid scaling and cross-platform browser compatibility.
- R2 is not provisioned or bound.

## Initial build contents
- Project instructions and six-phase roadmap.
- Progress tracker, suggestions register, and development log.
- Wrangler configuration template with D1 and SQLite-backed Durable Object bindings.
- TypeScript Worker entry point and chat Durable Object scaffold.
- Initial D1 SQL migration for accounts, profiles, sessions, social content, reports, moderation metadata, settings, and owner roles.
- Environment/type definitions and local development notes.
- Second migration (`0002_integrity_guards.sql`) enforcing account-ID non-reuse/immutability and comment thread integrity.

## Phase status
| Phase | Status | Notes |
|---|---|---|
| 1. Database & Project Foundation | Treated as complete per user instruction | User stated Phase 1 is complete when starting Phase 2. Outstanding decisions below remain open; Cloudflare resource IDs not supplied. |
| 2. Visual Design & UI Approval | Implemented, locally verified; awaiting user approval | Real frontend in `public/` on a mock data adapter; see Phase 2 section and `docs/frontend.md`. Not user-approved yet. |
| 2.5 UI Refinement & Frontend Completion | Implemented, locally checked; not user-approved | Loading/offline/error states, paging UX, accessibility refinements (details below). |
| 3. Core Platform & Native Authentication | Implemented, locally tested; not user-approved; not deployed | See "Phase 3" section below. Not run on real D1 or `wrangler dev`. |
| 4. Community & Ephemeral Chat | Implemented, locally tested; not user-approved; not deployed | See "Community Chat and titles". Not run on `wrangler dev` or real D1/Durable Objects. |
| 5. Advanced Integrations & Moderation | Not started | Detection and third-party auth are not implemented. |
| 6. Integration & Finalization | Not started | Not started. |

## Phase 2 — frontend implementation (2026-12-16)
Status: **implemented and locally verified in Chromium; not user-approved; not deployed.**
- Location: `public/` (real frontend, served by the Worker via a new `assets` block in `wrangler.jsonc`). Architecture and Phase 3 hand-off checklist: `docs/frontend.md`. An earlier throwaway `prototype/` folder was created and then deleted; nothing duplicates the frontend.
- Structure: modular ES modules; pages and components talk only to a service layer (`public/js/services`). Phase 2 uses an in-memory mock adapter; Phase 3 swaps one line in `services/index.js` for a real adapter. Mock-only preview controls live in `public/js/dev/` and are removed with the adapter.
- Screens: login, register, password recovery, recovery PIN (recover and set), feed + text composer, post cards, six reactions with breakdown, comments/nested replies, members discovery/follow, profiles (incl. verified Haste), community chat (room info, members, privacy messaging), report dialog, owner report inbox/detail/status, owner dashboard, settings (profile, security with sign out, time zone, appearance).
- Themes: Universal default + Cherry Blossom (C), Golden Hour (J), Sunset Glow (E), Lavender Dream (B), Royal Rose (L); Light/Dark/System. Keys match `profiles.theme_key`; report categories/statuses match the `reports` CHECK constraints.
- Decisions clarified for Phase 2.5: recovery PIN format is exactly 6 numeric digits; reported chat evidence is presented as a Message Evidence Snapshot containing only the reported message, sender identity, and timestamp. Chat expiry duration/cleanup remains pending approval. Whether member discovery/follow remains in initial scope is still awaiting confirmation.
- Not implemented in Phase 2 (by design): any backend, auth processing, API call, DB write, real-time chat, Phase 3+ feature, deployment.
- Out-of-scope edit: `wrangler.jsonc` gained an `assets` block (directory `./public`, SPA fallback, `run_worker_first` for `/api/*` and `/health`) because the Worker cannot serve the frontend otherwise. Not verified with `wrangler` (no network/install here); easy to revert.

## Phase 3 — Core Platform & Native Authentication (2026-12-17)
Status: **implemented and locally tested; not deployed; not run on real D1.** Docs conflicts found before editing: the task brief said there is one SQL file but the project has three migrations (`0001`–`0003`); Phase 3 schema changes were made in `0001` only (nothing is migrated) and `0002`/`0003` are untouched. `docs/architecture.md` called credential hashes "placeholders" (now updated).
- Backend (`src/`): `index.ts` delegates `/api/*` to `api/router.ts`; handlers in `api/{auth,posts,members}.ts`; helpers in `lib/{crypto,session,ratelimit,validate,cursor,http}.ts`. `/api/chat|reports|stats` return 501 (later phases).
- Auth: username+password only (no email/phone). PBKDF2-HMAC-SHA256, 100,000 iterations (the Workers Web Crypto maximum), per-secret random salt, input keyed with the `AUTH_PEPPER` secret. Sessions: random 256-bit token in an HttpOnly, SameSite=Strict, `__Host-` Secure cookie (plain name, no Secure only on http://localhost); only the SHA-256 digest is stored; 30-day absolute / 14-day idle expiry; revoked on logout, password change (other devices) and PIN reset (all); max 10 live sessions. CSRF: Origin must equal the site, JSON-only bodies, SameSite=Strict.
- Rate limits (D1 `rate_limits`, keyed hashes, no raw IPs): login 8/15 min per username and 60/15 min per IP; registration 10/h per IP; recovery 5/30 min per username and 30/h per IP; password re-check 8/15 min; writes 90/min per member; posts 12/10 min; comments 40/10 min. Attempts are counted before the slow hash so parallel guesses cannot bypass limits.
- Recovery PIN: exactly 6 digits, stored as peppered PBKDF2 hash; guessable PINs (all-same, straight sequences) refused; first-time set needs no password only within 15 min of sign-in, otherwise (and for any change) the current password is required. Reset: an attempt is reserved atomically before verifying; every 5th consecutive failure locks recovery for 15 min, doubling to a 24 h cap; success resets counters, sets the new password, revokes all sessions. Unknown usernames get identical responses and equal hashing cost.
- Accounts: `users.id` is the permanent ID (AUTOINCREMENT, 1–9,999,999, never reused; existing `0002` triggers verified); credentials are separate tables, so Phase 5 `external_identities` can attach to the same user. Registration inserts user + credentials + profile in one D1 batch (transaction). When the ID cap is hit, registration returns 503.
- Social: text-only posts (≤5000), edit/delete own posts (soft delete), comments (≤3000) with one reply level, six reactions (one per member; change/remove), follow/unfollow, member search, profile edit (display name, username, bio ≤280, preset avatar keys only). Keyset cursor pagination (feed 15, comments 10, max 50). All routes require a session; author/user IDs are never read from the client.
- Frontend: new `services/http-adapter.js`; mock adapter, mock data and `public/js/dev/` removed; edit/delete UI on own posts; PIN page asks for the password when required; sign-in page explains ended sessions; `sw.js` file list updated (`static-v2`). Chat/report/owner screens show "isn't available yet" (not implemented in Phase 3).
- Counting rules re-verified 2026-12-17 on SQLite (4 comments → soft-delete a parent with 2 live replies → 3; suspending the author → still 3). Known gap for later: there is no comment-delete endpoint yet; when one is added, a soft-deleted parent that still has live replies must be shown as a placeholder (the list API currently hides replies under a deleted parent), and content of `deleted_at` accounts is hidden by the API but still counted.
- Chat-report evidence (Message Evidence Snapshot) validation/processing is not part of Phase 3 and was not implemented.
- Not implemented (by scope): third-party auth (Phase 5), chat (Phase 4), report submission/owner inbox back end, account deletion, comment edit/delete, syncing time-zone/theme preferences to the server (still local), admin tooling. The owner flag is read from `owner_roles`, which no API writes (set by hand in D1).
- Setup required before sign-in works: set the `AUTH_PEPPER` secret (see `.dev.vars.example`).
- Tests run (throwaway harness outside the repo; real `src/` transpiled and driven through `fetch` against all three migrations in SQLite 3.54 via a D1-compatible shim): 264 checks passed on 3 consecutive runs — registration/duplicates/validation, login/logout/expiry/idle/revocation, rate limits, CSRF, PIN lockout/escalation/parallel guessing, ID allocation/non-reuse/cap, ownership, pagination, reactions, follows, profile, authorization sweep, SQL-injection payloads, secret-leak scan of every response and log. Chromium end-to-end (real frontend + Worker + shim): register → PIN → post → reload → edit → react → breakdown → comment → reply → delete → profile edit → logout → bad/good login → ended session; no JS errors. Backend typechecked with `tsc` against hand-written D1 stubs (real `@cloudflare/workers-types` not installable).
- Not tested: real D1 (true parallelism, `RETURNING` via `.all()`, error message text), `wrangler dev`, PBKDF2 CPU time on Workers, deployed cookies over HTTPS, Safari/Firefox, screen readers.

## Outstanding decisions
- Approve exact chat message expiration duration and cleanup semantics.
- Approve report categories, supported target types, evidence policy, and retention period.
- Confirm username constraints and account recovery details (Phase 3 implemented: 3–32 chars of letters/digits/`.`/`_`, case-insensitive unique, small reserved list; password ≥8 chars).
- Phase 3 hashing: PBKDF2-HMAC-SHA256 + per-secret salt + `AUTH_PEPPER` is the approved approach (Argon2/WASM rejected). Iterations are fixed at the Workers maximum of 100,000. Still to do: benchmark CPU time on the target Workers plan (Free plan limit is 10 ms CPU per request; one hash took a median of ~18 ms in plain Node on the build sandbox, which is not representative of Workers). Auth is not weakened to fit the Free plan; if the limit rejects hashing there, that is a plan constraint to report, not to work around.
- Phase 3: retention of soft-deleted posts/comments; whether report submission should move into Phase 3 (schema is ready).
- Confirm whether follows/member discovery are in initial scope.
- Select optional third-party login providers, if any.
- Supply the actual D1 database ID before remote deployment.
- Define duplicate-report handling.
- Deferred: `chat_behavior` report target validation, pending chat/reporting rules.
- Decide account deletion policy (a hard delete currently also removes reports that user filed).

## Verification log
- Initial SQL migration syntax checked with local SQLite compatibility validation.
- Account ID sequence locally checked for start-at-1, non-reuse after deletion, and seven-digit overflow rejection.
- 2026-12-16: `0001` + `0002` applied to in-memory SQLite 3.45.1; targeted ID and comment-integrity checks and foreign key check passed. Not run against local or remote D1.
- 2026-12-16: `0003` checked on in-memory SQLite: counters, cascades, report targets. Not run on D1.
- 2026-12-16: Counting rules approved (`docs/database.md`).
- 2026-12-16: `npm install` failed (no network). `tsc --noEmit` stopped at TS2688, missing `@cloudflare/workers-types`, so source was not checked. Wrangler unavailable, so no D1 validation.
- TypeScript typecheck still incomplete. Possible unverified issue: `DurableObjectNamespace<ChatRoom>` may reject a class that does not extend `DurableObject`.
- No Cloudflare deployment, remote D1 creation, authentication implementation, end-to-end test, or production test has been performed.
- 2026-12-16 (Phase 2): Chromium via Playwright against the real frontend served by a throwaway SPA-fallback static server (not `wrangler dev`). All 19 route checks (incl. unknown routes) at 360x740, 768x1024 and 1280x800 in light and dark: no console/page errors, no horizontal overflow, no empty pages. 53 scripted checks passed (deep links, back/forward, reactions, breakdown, lazy comments/replies, composer and HTML escaping, report flow into owner inbox, status/note save, filters, dashboard range, owner gate, modes, six themes, preference persistence, time zone, profile save and validation, chat, member search/follow, sign-in/out, register validation, PIN entry, password recovery). The run found and fixed one real bug (array rendering in the template helper). Contrast was computed earlier for all theme/mode pairs (min 5.0:1).
- Not tested in Phase 2: `wrangler dev`/Worker asset serving and the new `assets` config, Safari/iOS, Firefox, real devices, screen readers, full keyboard-only pass, forced-colors mode, Phase 1 typecheck (still no install/network). No automated tests are committed.


## Phase 2.5 — UI Refinement & Frontend Completion
Status: **implemented 2026-12-16, locally checked in Chromium; not user-approved; not deployed.** The bullets below are the scope; results follow.

Done: 6-digit PIN feedback; skeletons, action spinners, Load more; cursor paging (15 posts, 10 comments) with de-duplication; offline banner, retry, static-only service worker (`public/sw.js`); snapshot display (fictional mock data); error/empty states; focus handling. No SQL or config changes.
Checked (360px Chromium, throwaway static server): paging counts, static-only cache, offline banner/error/reload/recovery, short PIN, snapshot.
Not checked: `wrangler dev`, Safari/Firefox, real devices, screen readers, full keyboard pass, tablet/desktop layouts after these changes.
Open: snapshot persistence and retention need approval (not stored by default per instructions); schema has no snapshot columns.

- Recovery PIN UI uses exactly 6 numeric digits. Secure hashing, attempt limits, and temporary lockouts belong to the backend recovery implementation in Phase 3.
- Refine loading behavior with skeleton placeholders, inline action spinners, and progressive-loading indicators.
- Prepare cursor-based progressive pagination: 15 initial feed posts and 10 initial comments, with duplicate-entry prevention. Server-side pagination is implemented alongside the relevant backend features.
- Add browser connectivity detection, an offline indicator, graceful connection-loss handling, and selective caching for static assets and appropriate public resources. Do not cache ephemeral chat messages as offline history or unnecessarily cache private information.
- Add clear error/retry and empty states.
- Present chat-report evidence as a **Message Evidence Snapshot**: only the reported message, sender identity, and timestamp; never the entire conversation. Actual evidence capture and report processing require the relevant backend implementation.
- Refine responsive behavior, accessibility, and UI consistency across supported devices.
- Keep browser caching distinct from Workers, D1, and Durable Objects; Durable Objects remain server-side.

This phase is not complete and must not be treated as authorization to begin Phase 3 backend work. User review/approval remains required at the applicable phase gates.

## Visual overhaul (2026-12-29)
Status: **implemented and locally verified; not user-approved; not deployed.** Requested by the user per website_build.skill; presentation only, no phase change.
- Changed: public/styles/{tokens,base,layout,components,pages}.css (surface/radius/status tokens, sky-wash background, floating phone tab bar, pill navigation, inputs, dialogs, states, profile banner, wrapping segmented tabs); error colour in js/components/{ui,report-dialog}.js; status colour in js/pages/dashboard.js.
- Checked: local `wrangler dev` + local D1: register and post; 6 routes at 320/390/820/1366/1920 in light and dark without horizontal overflow (run before the segmented-tab wrap change); auth routes at 320; theme contrast computed.
- Typecheck passes only with a temporary version fix: package.json pins `@cloudflare/workers-types` as "5.20261223.1." (trailing dot). Not changed.
- Not tested: Safari/iOS, Firefox, real devices, screen readers, full keyboard pass, owner pages, dialogs, comments/reactions, remote D1.

## Visual and interaction pass 2 (2026-12-29)
Status: **partial overhaul; locally checked; not user-approved; not deployed.** No phase change; backend, schema and config untouched.
- Done: sky motif (auth, profile banner, unavailable states, feed profile panel); desktop side navigation and right column from 960px; designed "not open yet" screens for chat and owner areas; report controls hidden while reporting returns 501 (`api.features`); draft kept across navigation; Ctrl/Cmd+Enter to post; skip link, comment focus, IME Enter and same-page scroll fixes.
- Checked: Chromium against the real `src/` API on an in-memory SQLite D1 shim (not wrangler/D1): register, draft, post, react, comment; 7 routes at 360/820/1366 without horizontal overflow or page errors. Final CSS touch-ups after that run were not re-checked.
- Remaining: deeper redesign of members, settings and profile layouts; persistent shell and back/forward scroll restoration; dark mode, themes, Safari/Firefox, devices and screen readers untested; typecheck not run (no backend change).

## Community Chat and titles (2026-12-29)
Status: **implemented and locally tested; not user-approved; not deployed; migration 0004 not applied anywhere.**
- Chat: one room, WebSocket delivery, presence, 10-minute inactivity expiry, reconnect. Limits (chosen here, adjustable): 1000 characters, 15 messages per 30 s, newest 500 kept, 5 connections per member.
- Titles: Owner (`owner_roles`), Admin, Star Creator, VIP, Content Creator, Member; six SVG badges. Owner gives/removes Admin, Star Creator, VIP and Content Creator (VIP and Content Creator Owner-only for now); Admin gives/removes Star Creator; nobody edits their own; Admin cannot touch the Owner.
- Tests: 61 checks passed (throwaway harness outside the repo: SQLite shim for D1 and the Durable Object, minimal WebSocket server, Chromium at 320/360/1366). Typecheck passed with TypeScript 6 and hand-written Cloudflare type stubs, not `@cloudflare/workers-types`.
- Not tested: `wrangler dev`, real hibernation/alarms, Safari/Firefox, real devices, screen readers.
- Open: chat reporting still waits for Phase 5.

## Reports backend and owner inbox (2026-12-29)
Status: implemented, API tested locally; not user-approved, not deployed; migration 0005 not applied.
- Submit (member/post/comment, 1-hour cooldown), owner-only list/filter/search/paging/detail/review/severity/note, recent activity. Admin titles grant no report access.
- Not done: chat-message evidence, owner statistics dashboard, user management, platform settings, Admin panel, softbans/bans/Severe auto-ban (no approved policy in the repo).
- Not tested: browser UI (mobile/desktop/keyboard), wrangler/D1, typecheck.

## Community Rules and Enforcement Policy (2026-12-29)
Policy: docs/community-policy.md. Status: partial integration; tested locally; not deployed.
- Done: public /rules page (Part II), linked from Settings; Owner-review flag at five distinct Severe reporters (dismissed excluded, nothing automatic).
- Not implemented: softbans, temporary/permanent bans, appeals, Platform Administrator assignment, Community Chat warn/mute/remove/restore.
- Open questions: softban removal scope; who assigns Platform Administrators; whether "Admin" title is the Community Chat Admin and how Mod is assigned; who sets Severe and over what time window; how banned members reach appeals.

## Enforcement and appeals (2026-12-29)
Status: implemented, API tested locally; not deployed; migrations 0005 and 0006 not applied.
- Platform Administrators (Owner-appointed, three separate permissions), softbans, temporary/permanent bans, /appeal and /moderation pages, 30-day Severe window.
- Assumptions to confirm: Administrators cannot restrict other Administrators; permanent-ban appeals are decided by the Owner; reports keep their captured evidence excerpt (up to 500 characters) after softban removal.
- Not done: Community Chat Moderator role, warn/mute/remove/restore; disconnecting an already-open chat socket on ban.
- Not tested: browser UI, wrangler/D1, typecheck.

## Chat moderation and live enforcement (2026-12-29)
Status: implemented, API and Durable Object logic tested locally with stubs; not deployed; migration 0007 not applied.
- Moderator role, warn/mute/remove/restore with logging, per-message and per-broadcast revalidation.
- Assumption to confirm: only the Owner may act on other chat staff.
- Not done: appeals for chat actions, Moderator badge. Not tested: real WebSockets/hibernation, wrangler, browser UI, typecheck.

## Chat clarifications (2026-12-29)
Status: implemented, tested locally with stubs; not deployed; migration 0008 not applied.
- Staff protection and softban read-only behavior confirmed; Moderator badge; warning history.
- Planned: chat appeals. Open: no member-to-Owner support channel exists in the app.

2026-12-29 update: the owner reports having applied the SQL for the new migrations. This replaces the "not applied" notes above; not independently verified.

## Owner Dashboard (owner_dashboard.md)
- Added `/owner` workspaces and read-only `/api/owner/data/:view` (Owner only). Changes reuse existing endpoints. No migration.
- Kept existing behaviour for open decisions: current theme, Owner nav entry, Owner-only report inbox.
- Not done: platform settings editing, reversing a restriction outside appeals, filters/pagination in new lists, live browser and Workers runtime testing.
