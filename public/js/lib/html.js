/** Auto-escaping HTML templates. Every interpolation is escaped unless it is itself `html`/`raw` output. */
const RAW = Symbol('raw');
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
export const raw = (s) => ({ [RAW]: true, s: String(s) });
const val = (v) => (v == null || v === false ? '' : Array.isArray(v) ? v.map(val).join('') : v[RAW] ? v.s : escapeHtml(v));
export const html = (strings, ...vals) => raw(strings.reduce((o, s, i) => o + s + (i < vals.length ? val(vals[i]) : ''), ''));
/** Boolean attribute helper: `<input ${attr('checked', on)}>` */
export const attr = (name, on) => (on ? raw(' ' + name) : '');
/** Serialize any template output (html result, array of results, or plain text) to an HTML string. */
export const toHtml = (h) => val(h);
