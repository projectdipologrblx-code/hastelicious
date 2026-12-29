/** History-API router (clean paths such as /user/12). Page loading/guards live in main.js. */
let routes = [];
let onMatch = () => {};
const compile = (path) => new RegExp('^' + path.replace(/:[^/]+/g, '([^/]+)') + '/?$');
export function matchRoute(pathname) {
  for (const r of routes) {
    const m = r.re.exec(pathname);
    if (m) return { route: r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}
export function resolve() {
  const hit = matchRoute(location.pathname);
  return onMatch({ ...(hit || { route: null, params: {} }), path: location.pathname, query: new URLSearchParams(location.search) });
}
export function navigate(to, { replace = false } = {}) {
  history[replace ? 'replaceState' : 'pushState'](null, '', to);
  return resolve();
}
function onLinkClick(e) {
  const a = e.target.closest('a[href]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin || !matchRoute(u.pathname)) return;
  if (a.getAttribute('href').startsWith('#')) return; // in-page links such as “Skip to content”
  e.preventDefault();
  navigate(u.pathname + u.search);
}
export function startRouter(list, handler) {
  routes = list.map((r) => ({ ...r, re: compile(r.path), keys: (r.path.match(/:[^/]+/g) || []).map((k) => k.slice(1)) }));
  onMatch = handler;
  document.addEventListener('click', onLinkClick);
  addEventListener('popstate', resolve);
  return resolve();
}
