/* Caches the public app files only. API responses, private data and chat messages are never stored. Bump VERSION when this list changes. */
const VERSION = 'static-v11';
const FILES = ['/', '/js/app/session.js', '/js/components/avatar.js', '/js/components/badges.js', '/js/components/charts.js', '/js/components/dialog.js', '/js/components/forms.js', '/js/components/post-card.js', '/js/components/post-controller.js', '/js/components/reactions-dialog.js', '/js/components/report-dialog.js', '/js/components/states.js', '/js/components/toast.js', '/js/components/unavailable.js', '/js/components/ui.js', '/js/components/user.js', '/js/layout/app-shell.js', '/js/layout/auth-layout.js', '/js/layout/owner-shell.js', '/styles/owner.css', '/js/lib/constants.js', '/js/lib/dom.js', '/js/lib/html.js', '/js/lib/icons.js', '/js/lib/net.js', '/js/lib/number.js', '/js/lib/paginate.js', '/js/lib/prefs.js', '/js/lib/router.js', '/js/lib/store.js', '/js/lib/time.js', '/js/main.js', '/js/pages/auth.js', '/js/pages/chat.js', '/js/pages/dashboard.js', '/js/pages/feed.js', '/js/pages/members.js', '/js/pages/profile.js', '/js/pages/reports.js', '/js/pages/rules.js', '/js/pages/appeal.js', '/js/pages/moderation.js', '/js/pages/owner.js', '/js/pages/settings.js', '/js/pages/status.js', '/js/services/contract.js', '/js/services/http-adapter.js', '/js/services/index.js', '/styles/base.css', '/styles/components.css', '/styles/layout.css', '/styles/pages.css', '/styles/tokens.css', '/assets/badges/owner.svg', '/assets/badges/admin.svg', '/assets/badges/moderator.svg', '/assets/badges/star-creator.svg', '/assets/badges/vip.svg', '/assets/badges/content-creator.svg', '/assets/badges/member.svg'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api') || url.pathname === '/health') return;
  const page = e.request.mode === 'navigate';
  const key = page ? '/' : url.pathname;
  if (!FILES.includes(key)) return;
  // Network first, so updates are never hidden by the cache.
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok && (page || !res.headers.get('content-type')?.includes('text/html'))) { const copy = res.clone(); e.waitUntil(caches.open(VERSION).then((c) => c.put(key, copy))); }
    return res;
  }).catch(async () => (await caches.match(key)) || Response.error()));
});
