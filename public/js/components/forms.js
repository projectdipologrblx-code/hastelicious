import { showError } from './ui.js';
/** Delegated submit handling with busy state + inline error. handler(FormData, form) may throw Error(message). */
export function handleForms(root, handler) {
  const fn = async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('[type=submit]');
    showError(f, ''); if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); }
    try { await handler(new FormData(f), f); } catch (err) { showError(f, err.message || 'Something went wrong.'); } finally { if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); } }
  };
  root.addEventListener('submit', fn);
  return () => root.removeEventListener('submit', fn);
}
