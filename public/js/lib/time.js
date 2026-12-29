/** Timestamps arrive as UTC ISO strings; display only converts, never alters deadlines. */
import { effectiveTimeZone } from './prefs.js';
import { html } from './html.js';
const fmt = (d, o) => new Intl.DateTimeFormat('en', { ...o, timeZone: effectiveTimeZone() }).format(new Date(d));
export const formatAbsolute = (iso) => fmt(iso, { dateStyle: 'medium', timeStyle: 'short' });
export const formatMonthYear = (iso) => fmt(iso, { month: 'short', year: 'numeric' });
export function formatRelative(iso) {
  const m = (Date.now() - new Date(iso)) / 6e4;
  return m < 1 ? 'now' : m < 60 ? `${Math.floor(m)}m` : m < 1440 ? `${Math.floor(m / 60)}h` : m < 2880 ? 'Yesterday' : fmt(iso, { month: 'short', day: 'numeric' });
}
export function dayLabel(iso) {
  const day = (d) => fmt(d, { dateStyle: 'short' });
  return day(iso) === day(new Date()) ? 'Today' : day(iso) === day(Date.now() - 864e5) ? 'Yesterday' : fmt(iso, { month: 'short', day: 'numeric' });
}
export const timeEl = (iso) => html`<time datetime="${iso}" title="${formatAbsolute(iso)}">${formatRelative(iso)}</time>`;
