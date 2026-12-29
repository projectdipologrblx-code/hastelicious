/** Local client appearance + time-zone display preferences (affect only this member's interface). */
import { createStore } from './store.js';
import { THEMES, MODES, BACKDROPS } from './constants.js';
const KEY = 'hl-prefs';
const defaults = { mode: 'system', theme: 'universal', backdrop: 'wash', timeZone: 'auto' };
const load = () => {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      mode: MODES.some((m) => m.key === p.mode) ? p.mode : defaults.mode,
      theme: THEMES.some((t) => t.key === p.theme) ? p.theme : defaults.theme,
      backdrop: BACKDROPS.some((b) => b.key === p.backdrop) ? p.backdrop : defaults.backdrop,
      timeZone: typeof p.timeZone === 'string' ? p.timeZone : defaults.timeZone
    };
  } catch { return { ...defaults }; }
};
export const prefs = createStore(load());
const mq = matchMedia('(prefers-color-scheme: dark)');
export function applyAppearance() {
  const { mode, theme, backdrop } = prefs.get();
  const root = document.documentElement;
  root.dataset.mode = mode === 'dark' || (mode === 'system' && mq.matches) ? 'dark' : 'light';
  root.dataset.theme = theme;
  root.dataset.backdrop = backdrop;
}
export function initPrefs() {
  applyAppearance();
  mq.addEventListener('change', applyAppearance);
  prefs.subscribe((p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage unavailable */ } applyAppearance(); });
}
export const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export const effectiveTimeZone = () => (prefs.get().timeZone === 'auto' ? deviceTimeZone() : prefs.get().timeZone);
