import { html } from '../lib/html.js';
import { toast } from './toast.js';
/** Inline spinner on a control while fn runs; blocks double clicks and reports failures. */
export async function busy(el, fn) {
  if (el.getAttribute('aria-busy') === 'true') return;
  const was = el.disabled;
  el.setAttribute('aria-busy', 'true'); el.disabled = true;
  try { await fn(); } catch (e) { toast(e.message || 'Something went wrong.'); }
  finally { el.removeAttribute('aria-busy'); el.disabled = was; }
}
/** Placeholder rows shaped like a post or comment: avatar gutter plus text lines. */
export const skeleton = (n = 3, label = 'Loading') => html`<div class="skels" role="status"><span class="vh">${label}…</span>${Array.from({ length: n }, () => html`<div class="skel" aria-hidden="true"><b></b><span><i></i><i></i><i></i></span></div>`)}</div>`;
/** Progressive-loading footer: error message plus Load more / Retry. */
export const moreButton = (p, label, action = 'more', id = '') => html`${p.error ? html`<p class="empty" role="alert">${p.error}</p>` : ''}${p.done ? '' : html`<button type="button" class="btn sm ghost more" data-a="${action}" data-id="${id}">${p.error ? 'Retry' : label}</button>`}`;
