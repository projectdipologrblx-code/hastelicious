export const $ = (s, e = document) => e.querySelector(s);
export const $$ = (s, e = document) => [...e.querySelectorAll(s)];
/** Delegated click handling: `data-a="name"` elements call handlers[name](el, event). Returns a disposer. */
export function actions(root, handlers) {
  const fn = (e) => {
    const el = e.target.closest('[data-a]');
    if (!el || !root.contains(el) || !handlers[el.dataset.a]) return;
    handlers[el.dataset.a](el, e);
  };
  root.addEventListener('click', fn);
  return () => root.removeEventListener('click', fn);
}
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
