import { html, attr } from '../lib/html.js';
import { icon } from '../lib/icons.js';
import { $$ } from '../lib/dom.js';
export const PIN_LENGTH = 6; // exactly six numeric digits
export const note = (iconName, content) => html`<div class="note">${icon(iconName)}<span>${content}</span></div>`;
export const chip = (text, cls = '') => html`<span class="chip ${cls}">${text}</span>`;
export const emptyState = (text) => html`<p class="empty">${text}</p>`;
/** Segmented control. mode 'buttons' → data-a actions with aria-pressed; 'links' → navigation. */
export const segmented = ({ label, items, active, action, mode = 'buttons' }) => html`<div class="seg" role="group" aria-label="${label}">${items.map((i) =>
  mode === 'links' ? html`<a href="${i.href}" aria-current="${i.key === active ? 'page' : 'false'}">${i.label}</a>`
    : html`<button type="button" data-a="${action}" data-v="${i.key}" aria-pressed="${i.key === active}">${i.icon ? icon(i.icon) : ''}${i.label}</button>`)}</div>`;
export const passwordField = ({ id, name = id, label, placeholder = '', autocomplete = 'off' }) => html`<div class="fld"><label for="${id}">${label}</label><div class="pw"><input class="in" id="${id}" name="${name}" type="password" autocomplete="${autocomplete}" placeholder="${placeholder}"><button type="button" class="ib" data-eye aria-label="Show or hide password">${icon('eye')}</button></div></div>`;
export const textField = ({ id, name = id, label, value = '', hint = '', maxlength = '', autocomplete = 'off', placeholder = '' }) => html`<div class="fld"><label for="${id}">${label}</label><input class="in" id="${id}" name="${name}" value="${value}" maxlength="${maxlength}" autocomplete="${autocomplete}" placeholder="${placeholder}">${hint ? html`<small>${hint}</small>` : ''}</div>`;
export const pinInputs = () => html`<div class="pin" role="group" aria-label="Recovery PIN">${Array.from({ length: PIN_LENGTH }, (_, i) => html`<input inputmode="numeric" maxlength="1" pattern="[0-9]" autocomplete="off" aria-label="PIN digit ${i + 1}">`)}</div><small data-pin-status aria-live="polite">Enter exactly ${PIN_LENGTH} digits.</small>`;
const pinStatus = (box, problem) => { const s = box.parentNode.querySelector('[data-pin-status]'), n = $$('input', box).filter((i) => i.value).length; if (s) s.textContent = problem || (n === PIN_LENGTH ? `All ${n} digits entered.` : `${n} of ${PIN_LENGTH} digits entered.`); };
export const readPin = (root) => $$('.pin input', root).map((i) => i.value).join('');
export const formError = () => html`<p class="mu" role="alert" data-error style="color:var(--err);min-height:1.2em"></p>`;
export const showError = (root, msg) => { const e = root.querySelector('[data-error]'); if (e) e.textContent = msg || ''; };
/** One-time document-level behaviors for shared form widgets (password toggle, PIN boxes). */
export function initFormBehaviors() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-eye]'); if (!b) return;
    const i = b.parentNode.querySelector('input'); i.type = i.type === 'password' ? 'text' : 'password';
  });
  const pins = (t) => $$('.pin input', t.parentNode);
  document.addEventListener('input', (e) => {
    const t = e.target; if (!t.matches('.pin input')) return;
    const bad = /\D/.test(t.value);
    t.value = t.value.replace(/\D/g, '').slice(0, 1); pinStatus(t.parentNode, bad && 'Digits only (0–9).');
    const i = pins(t), k = i.indexOf(t); if (t.value && k < i.length - 1) i[k + 1].focus();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Backspace' || !e.target.matches('.pin input') || e.target.value) return;
    const i = pins(e.target), k = i.indexOf(e.target); if (k > 0) i[k - 1].focus();
  });
  document.addEventListener('paste', (e) => {
    if (!e.target.matches('.pin input')) return;
    e.preventDefault();
    const d = (e.clipboardData.getData('text') || '').trim(), ok = new RegExp(`^\\d{${PIN_LENGTH}}$`).test(d);
    if (ok) pins(e.target).forEach((x, i) => { x.value = d[i]; });
    pinStatus(e.target.parentNode, !ok && `Paste exactly ${PIN_LENGTH} digits.`);
  });
}
export { attr };
