/** Local client appearance + time-zone display preferences (affect only this member's interface). */
import { createStore } from './store.js';
import { THEMES, MODES } from './constants.js';
const KEY = 'hl-prefs';
const defaults = { mode: 'system', theme: 'universal', timeZone: 'auto' };
const load = () => {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      mode: MODES.some((m) => m.key === p.mode) ? p.mode : defaults.mode,
      theme: THEMES.some((t) => t.key === p.theme) ? p.theme : defaults.theme,
      timeZone: typeof p.timeZone === 'string' ? p.timeZone : defaults.timeZone
    };
  } catch { return { ...defaults }; }
};
export const prefs = createStore(load());
const mq = matchMedia('(prefers-color-scheme: dark)');
export function applyAppearance() {
  const { mode, theme } = prefs.get();
  const root = document.documentElement;
  root.dataset.mode = mode === 'dark' || (mode === 'system' && mq.matches) ? 'dark' : 'light';
  root.dataset.theme = theme;
}
export function initPrefs() {
  applyAppearance();
  mq.addEventListener('change', applyAppearance);
  prefs.subscribe((p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage unavailable */ } applyAppearance(); });
}
export const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export const effectiveTimeZone = () => (prefs.get().timeZone === 'auto' ? deviceTimeZone() : prefs.get().timeZone);
