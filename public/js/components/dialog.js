import { html, toHtml } from '../lib/html.js';
import { icon } from '../lib/icons.js';
let el = null;
let ctl = null;
function getEl() {
  if (el) return el;
  el = document.createElement('dialog');
  el.setAttribute('aria-modal', 'true');
  document.body.append(el);
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-close]')) el.close(); });
  el.addEventListener('close', () => ctl?.abort());
  return el;
}
export const closeDialog = () => { if (el?.open) el.close(); };
/** Opens a modal. `render()` returns body html; call `redraw()` after state changes. `listen` handlers are removed on close. */
export function openDialog({ title, render }) {
  const d = getEl();
  ctl?.abort();
  ctl = new AbortController();
  let t = title;
  const redraw = (newTitle) => {
    if (newTitle) t = newTitle;
    d.innerHTML = toHtml(html`<div class="dh"><h2>${t}</h2><button class="ib" data-close aria-label="Close">${icon('x')}</button></div><div class="db">${render()}</div>`);
  };
  redraw();
  if (!d.open) d.showModal();
  return { el: d, redraw, close: closeDialog, listen: (type, fn) => d.addEventListener(type, fn, { signal: ctl.signal }) };
}
