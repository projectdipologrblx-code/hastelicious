# Frontend architecture (Phase 2, updated for Phase 3)

The real Hastelicious frontend lives in `public/` and is served by the Worker through the `assets` binding in `wrangler.jsonc`
(`/api/*` and `/health` go to the Worker first; every other path falls back to `index.html` for clean client routes such as `/user/12`).
It is dependency-free: native ES modules, CSS custom properties, no build step. Since Phase 3 it runs on the real API adapter (`services/http-adapter.js`); the Phase 2 mock adapter and preview panel were removed.

## Layout
```
public/
  index.html                 entry (loads /js/main.js as a module)
  styles/                    tokens (themes + modes) · base · layout · components · pages
  js/
    main.js                  boot: prefs, session, router, lazy page loading, access guards, painting
    app/session.js           session store (user, role)  — UI gating only; server enforces authorization
    lib/                     html (auto-escaping templates), router, store, prefs, time, dom, icons, constants
    services/                contract.js (API shape) · http-adapter.js (real /api client) · index.js (the switch point)
    components/              avatar, user (verified badge), ui, dialog, toast, forms, charts, search, community,
                             post-card, post-controller, report-dialog, reactions-dialog
    layout/                  app-shell (header, rail, tabs, compose button, side column) · auth-layout
    pages/                   auth, feed, members, profile, chat, reports, dashboard, settings, status
```

## Conventions
- **Escaping:** templates use `html\`…\``; every interpolation is escaped unless it is itself `html`/`raw` output. Never concatenate user text into HTML strings.
- **Page contract:** `export default async function page(ctx)` returns `{ title, layout?: 'auth', view(), aside?(), mount?(el, {rerender}) → cleanup, afterRender?(el), keepScroll? }`.
  `ctx` = `{ params, query, path, user, role }`. Pages load data through `api` only and keep view state in closure.
- **Events:** delegated via `actions(root, { name(el, event) })` on `data-a="name"` elements; cleanup returned from `mount`.
- **Routes:** declared in `main.js` with `access: 'public' | 'member' | 'owner'`. Owner pages are not even imported for non-owners; real enforcement is server-side.
- **Theming:** `data-theme` (universal, cherry-blossom, golden-hour, sunset-glow, lavender-dream, royal-rose) and `data-mode` (light/dark; System resolves via `prefers-color-scheme`).
  Keys match `profiles.theme_key` / `appearance_mode`. `data-backdrop` (plain, wash, dusk) selects optional art behind the page margins. `localStorage` is used only for local appearance and time-zone display preferences.
- **Time:** timestamps are UTC ISO strings; `lib/time.js` only converts for display in the chosen IANA zone.

## Phase 3 integration (done)
- `services/http-adapter.js` implements `services/contract.js` against `/api/*`; errors reject with `Error(message)` (plus `status`/`code`). A 401 on a protected call fires `hl:session-ended`, which `app/session.js` turns into a signed-out state and a one-time notice on the sign-in page.
- `chat.*` and `titles.*` are live. `reports.*`, `stats.*` reject with "… isn't available yet." until Phase 5.
- Title badges: `public/assets/badges/*.svg`, rendered by `components/badges.js` (through `nameWithBadge`).
- Own posts have Edit/Delete; the recovery-PIN page asks for the current password when the server requires it.

## Known gaps
- No automated tests are committed yet (checks so far were run with throwaway Playwright scripts); no bundling/minification (not needed at this size).
- Pagination is cursor-based in the contract (`posts.page`, `comments.page`); server-side keyset paging is implemented in Phase 3.
- `public/sw.js` caches public app files only (network first). Add new `js/` or `styles/` files to its `FILES` list and bump `VERSION`.
- Accessibility has had focus-ring, labelling and contrast work but no screen-reader or full keyboard audit.
