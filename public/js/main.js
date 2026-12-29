import { initPrefs } from './lib/prefs.js';
import { toHtml } from './lib/html.js';
import { startRouter, navigate, resolve } from './lib/router.js';
import { initFormBehaviors } from './components/ui.js';
import { closeDialog } from './components/dialog.js';
import { appShell } from './layout/app-shell.js';
import { ownerShell, initOwnerShell } from './layout/owner-shell.js';
const shellFor = (path, role) => (role === 'owner' && path.startsWith('/owner') ? ownerShell : appShell);
import { authLayout } from './layout/auth-layout.js';
import * as statusPages from './pages/status.js';
import { skeleton } from './components/states.js';
import { initNetwork } from './lib/net.js';
import { api } from './services/index.js';
import { session, refreshSession } from './app/session.js';

/** access: 'public' (signed out ok) · 'member' (signed in) · 'owner' (owner only; the server also enforces this). */
const page = (loader) => () => loader();
const auth = (name) => () => import('./pages/auth.js').then((m) => m[name]);
const status = (name) => async () => statusPages[name];
const ROUTES = [
  { path: '/', access: 'member', load: page(() => import('./pages/feed.js')) },
  { path: '/members', access: 'member', load: page(() => import('./pages/members.js')) },
  { path: '/user/:id', access: 'member', load: page(() => import('./pages/profile.js')) },
  { path: '/chat', access: 'member', load: page(() => import('./pages/chat.js')) },
  { path: '/settings', access: 'member', load: page(() => import('./pages/settings.js')) },
  { path: '/settings/:tab', access: 'member', load: page(() => import('./pages/settings.js')) },
  { path: '/rules', access: 'public', load: page(() => import('./pages/rules.js')) },
  { path: '/appeal', access: 'member', load: page(() => import('./pages/appeal.js')) },
  { path: '/moderation', access: 'member', load: page(() => import('./pages/moderation.js')) },
  ...['', '/members', '/administrators', '/enforcement', '/appeals', '/community-chat', '/chat-staff', '/settings', '/audit-logs']
    .map((p) => ({ path: '/owner' + p, access: 'owner', load: page(() => import('./pages/owner.js')) })),
  { path: '/owner/reports', access: 'member', load: page(() => import('./pages/reports.js')) },
  { path: '/owner/reports/:id', access: 'member', load: page(() => import('./pages/reports.js')) },
  { path: '/owner/dashboard', access: 'owner', load: page(() => import('./pages/dashboard.js')) },
  { path: '/login', access: 'public', load: auth('login') },
  { path: '/register', access: 'public', load: auth('register') },
  { path: '/recover', access: 'public', load: auth('recover') },
  { path: '/recover/pin', access: 'public', load: auth('recoverPin') },
  { path: '/pin/setup', access: 'member', load: auth('pinSetup') }
];

const app = document.getElementById('app');
let cleanup = null;
let token = 0;
let shown = null;

async function show({ route, params, query, path }) {
  const t = ++token;
  const { user, role } = session.get();
  if (route && route.access !== 'public' && !user) return navigate('/login', { replace: true });
  if (user && route && route.access !== 'public' && path !== shown) {
    cleanup?.(); cleanup = null; closeDialog();
    app.innerHTML = toHtml(shellFor(path, role)({ content: skeleton(3), path, user, role, badge: 0 }));
  }
  let factory, view;
  try {
  if (!route) factory = await status('notFound')();
  else if (route.access === 'owner' && role !== 'owner') factory = await status('ownerOnly')();
  else { const m = await route.load(); factory = typeof m === 'function' ? m : m.default; }
  view = await factory({ params, query, path, user, role });
  } catch (err) { console.error(err); view = (await status('failed')())(err); }
  const badge = role === 'owner' && api.features.reports ? (await api.reports.counts().catch(() => ({ new: 0 }))).new : 0;
  if (t !== token) return;
  cleanup?.(); cleanup = null; closeDialog();
  const same = shown === path, y = scrollY;
  const layout = view.layout === 'auth' || !user ? authLayout : shellFor(path, role);
  app.innerHTML = toHtml(layout({ content: view.view(), aside: view.aside?.(), path, user, role, badge }));
  const main = app.querySelector('[data-main]');
  const redraw = () => { main.innerHTML = toHtml(view.view()); view.afterRender?.(main); };
  cleanup = view.mount?.(main, { rerender: redraw }) || null;
  view.afterRender?.(main);
  if (shown && !same) main?.focus({ preventScroll: true });
  shown = path;
  document.title = view.title ? `${view.title} · Hastelicious` : 'Hastelicious';
  if (!view.keepScroll) scrollTo(0, same ? y : 0);
}

document.addEventListener('click', (e) => { if (e.target.closest('[data-retry]')) { shown = null; resolve(); } });
addEventListener('online', () => { if (app.querySelector('[data-retry]')) { shown = null; resolve(); } });
initNetwork();
initPrefs();
initFormBehaviors();
initOwnerShell();
// Startup needs the session; if that fails (e.g. offline), explain and wait for Retry or reconnect.
for (;;) {
  try { await refreshSession(); break; } catch (err) {
    app.innerHTML = toHtml(statusPages.failed(err).view());
    await new Promise((r) => { addEventListener('online', r, { once: true }); app.querySelector('[data-retry]').onclick = r; });
  }
}
session.subscribe(() => resolve());
startRouter(ROUTES, show);
