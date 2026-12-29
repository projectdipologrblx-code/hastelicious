# Hastelicious — Development Log

## 2026-12-16 — Initial project scaffold
**Scope:** initial Phase 1 foundation package.

### Added
- `instructions.md`: permanent project rules and product requirements.
- `roadmap.md`: six phases with deliverables and approval gates.
- `progress.md`: confirmed requirements, current state, and outstanding decisions.
- `suggestions.md`: approval-only proposal register.
- `devlog.md`: chronological implementation record.
- Wrangler configuration template for Workers, D1, and declaratively exported SQLite-backed Durable Objects.
- TypeScript Worker entry point and chat Durable Object scaffold.
- Initial D1 migration covering identity, profile, sessions, social features, reports, moderation metadata, and platform settings.
- Type definitions and README setup notes.

### Decisions applied
- Cloudflare Workers + D1 + Durable Objects.
- R2 is intentionally commented out and has no binding.
- D1 stores permanent relational records and chat metadata; Durable Objects own ephemeral chat message storage.
- Account IDs are sequential, begin at 1, stop at 9,999,999, and are never reused.
- All authoritative timestamps are UTC; display conversion is per member's IANA time zone.

### Validation
- SQL migration syntax was checked using local SQLite.
- Account ID behavior was locally checked: starts at 1, does not reuse a deleted ID, and rejects values beyond the seven-digit cap.
- No remote Cloudflare resources were created.
- No deployment was performed.
- No production authentication or chat behavior was implemented.
- No full Cloudflare typecheck/build was run in this environment.

### Remaining before Phase 1 approval
- User review of schema and project foundation.
- Decide exact chat expiry and report retention/evidence policy.
- Replace the D1 database ID placeholder before remote deployment.

## 2026-12-16 — Schema integrity guards (Phase 1)
- Added `migrations/0002_integrity_guards.sql`: blocks reuse of allocated account IDs, ID changes via `rowid`, cross-post replies and comment re-parenting. `0001` unchanged.
- Updated `docs/database.md` and `progress.md`.
- Tested on in-memory SQLite 3.45.1 (passed). Not tested: D1/Wrangler, TypeScript typecheck.
- Remaining: Phase 1 product decisions, typecheck, local D1 migration, user review.

## 2026-12-16 — Checklist gaps: counters and report targets (Phase 1)
- Added `migrations/0003_counters_and_report_targets.sql`: post counter triggers and backfill, report target existence checks, two lookup indexes.
- Documented the counting strategy in `docs/database.md`; updated `progress.md`.
- Tested on in-memory SQLite only. Remaining: approve counting rules, D1 migration, typecheck.

## 2026-12-16 — Counting rules approved; verification attempt (Phase 1)
- Recorded the approved counting rules; deferred chat-behavior report target validation. No schema or source changes.
- `npm install` failed (no network); typecheck stopped at TS2688 (missing Workers types); D1 validation not run (no Wrangler).

## 2026-12-16 — Phase 2: visual prototype (frontend only)
- Added `prototype/` (`index.html`, `css/app.css`, `js/mock-data.js`, `js/app.js`, `README.md`): dependency-free responsive prototype with mock data and local state covering auth, feed/composer/reactions/comments, members, profiles, chat, reporting, owner inbox, owner dashboard, settings and appearance (Universal + five themes, Light/Dark/System).
- Updated `progress.md` (current phase, phase table, Phase 2 section, verification log). `instructions.md`, `roadmap.md`, `suggestions.md`, schema/migrations, Worker source and config were not modified; no out-of-scope edits were needed.
- Tested (Chromium via Playwright): all routes at phone/tablet/desktop in light and dark for errors and overflow; scripted interaction checks; contrast calculation. Not tested: Safari/iOS, Firefox, physical devices, screen readers, Worker serving.
- Limitations: mock data resets on reload; prototype is not served by the Worker; placeholders noted in `progress.md`. Awaiting user review; Phase 3 not started.

## 2026-12-16 — Phase 2 correction: real frontend in `public/` (supersedes the entry above)
- The previous entry described a separate `prototype/` folder. That was the wrong approach; it was deleted. The frontend is now built once, in place, in `public/`, as production-intended modular code (see `docs/frontend.md`).
- Added: `public/` (index.html, `styles/`, `js/{lib,app,services,components,layout,pages,dev}`), `docs/frontend.md`. Pages/components depend only on `public/js/services/contract.js`; the mock adapter is the only Phase 2 data source and is swapped in `services/index.js` in Phase 3.
- Modified: `wrangler.jsonc` (added `assets` block so the Worker serves `./public`; minimal out-of-scope edit required for integration), `progress.md`. Unchanged: `instructions.md`, `roadmap.md`, `suggestions.md`, migrations, `src/`, `package.json`, `tsconfig.json`.
- Tested: Chromium via Playwright (routes × viewports × modes, 53 interaction checks); one real bug found and fixed. Not tested: `wrangler dev`, Safari/Firefox/devices, screen readers.
- Limitations: mock data resets on reload; no committed automated tests; placeholders listed in `progress.md`. Awaiting user review; Phase 3 not started.


## 2026-12-16 — Phase 2.5: UI refinement and frontend completion
- Added `js/lib/paginate.js`, `js/lib/net.js`, `js/components/states.js`, `sw.js`; contract now uses `posts.page` / `comments.page`.
- Added PIN feedback, loading/error/empty states, offline handling, Message Evidence Snapshot display, focus handling, mock latency and sample data.
- Fixed during testing: offline reload showed a blank screen.
- Targeted Chromium checks passed. No SQL, config, dependency or Worker changes; nothing deployed.

## 2026-12-17 — Phase 3: core platform & native authentication
- Added `src/api/{router,auth,posts,members,types}.ts`, `src/lib/{crypto,session,ratelimit,validate,cursor,http}.ts`, `public/js/services/http-adapter.js`. Modified `src/index.ts`, `src/env.d.ts` (single `Env`, `AUTH_PEPPER`), `migrations/0001_initial_schema.sql` (username charset CHECK, PIN lockout columns, `rate_limits` table), `.dev.vars.example`, `public/sw.js`, `public/js/{main,app/session,services/index,services/contract,lib/paginate}.js`, `layout/{app-shell,auth-layout}.js`, `pages/{auth,feed,profile}.js`, `components/{post-card,post-controller}.js`, docs and `progress.md`.
- Removed: `public/js/services/mock-adapter.js`, `mock-data.js`, `public/js/dev/` (mock layer replaced by the real adapter).
- Unchanged: `wrangler.jsonc`, `package.json`, `tsconfig.json`, `0002`/`0003` migrations, `instructions.md`, `roadmap.md`, `suggestions.md`.
- Tests: 264 backend checks (SQLite D1 shim) x3 runs and a Chromium end-to-end flow passed; nothing run on real D1 or deployed. A control-character regex written with raw U+2028 characters was found and fixed by the tests.

## 2026-12-17 — Phase 3 clarifications applied
- Confirmed approved hashing approach and counting rules against the code: no source or schema changes needed. Recorded the PBKDF2 CPU benchmark caveat and a known counting/visibility gap for future comment deletion in `progress.md`.

## Visual overhaul (2026-12-29)
Status: **implemented and locally verified; not user-approved; not deployed.** Requested by the user per website_build.skill; presentation only, no phase change.
- Changed: public/styles/{tokens,base,layout,components,pages}.css (surface/radius/status tokens, sky-wash background, floating phone tab bar, pill navigation, inputs, dialogs, states, profile banner, wrapping segmented tabs); error colour in js/components/{ui,report-dialog}.js; status colour in js/pages/dashboard.js.
- Checked: local `wrangler dev` + local D1: register and post; 6 routes at 320/390/820/1366/1920 in light and dark without horizontal overflow (run before the segmented-tab wrap change); auth routes at 320; theme contrast computed.
- Typecheck passes only with a temporary version fix: package.json pins `@cloudflare/workers-types` as "5.20261223.1." (trailing dot). Not changed.
- Not tested: Safari/iOS, Firefox, real devices, screen readers, full keyboard pass, owner pages, dialogs, comments/reactions, remote D1.

## 2026-12-29 — Visual and interaction pass 2
- Added `public/js/components/unavailable.js`. Modified `public/js/{main,lib/router,services/http-adapter}.js`, `layout/{app-shell,auth-layout}.js`, `pages/{feed,profile,chat,reports,dashboard}.js`, `components/{post-card,post-controller}.js`, `styles/layout.css`, `sw.js` (static-v3), `progress.md`.
- Details, checks and limits: see `progress.md`, "Visual and interaction pass 2".

## 2026-12-29 — Community Chat, titles and badges
- Added migration `0004`, `src/api/{chat,titles}.ts`, `src/lib/titles.ts`, `components/badges.js`, six badge SVGs. Completed `ChatRoom`.
- Extended router, session/member/post queries, API adapter, chat and profile pages, styles, `sw.js` (static-v4). Updated `instructions.md` (approved expiry and titles), docs and `progress.md`.
- Tests and limits: see `progress.md`, "Community Chat and titles". Nothing deployed.
- User decision: VIP and Content Creator are assigned and removed by the Owner only (`src/api/titles.ts`). Retested.

## 2026-12-29 — Reports workflow
Added src/api/reports.ts and migrations/0005_report_review.sql; connected router, HTTP adapter and inbox page; bumped service worker cache. 15 API checks passed on an in-memory SQLite shim.

## 2026-12-29 — Policy integration
Added docs/community-policy.md and the /rules page (service worker v6); added severe-reporter count and Owner-review flag to reports.

## 2026-12-29 — Enforcement and appeals
Added migration 0006, sanctions API, enforcement checks, appeal and moderation pages; policy addendum; service worker v7.

## 2026-12-29 — Chat moderation
Added migration 0007, chat-access checks, moderator role and actions, immediate ban disconnect; service worker v8.

## 2026-12-29 — Chat clarifications
Added Moderator badge, migration 0008 and warning history; documented planned chat appeals; service worker v9.

## Owner Dashboard
- New: src/api/owner.ts, public/js/pages/owner.js. Edited: router.ts, http-adapter.js, main.js, app-shell.js, sw.js (cache v10).
