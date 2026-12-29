import { html } from '../lib/html.js';
import { num } from '../lib/number.js';
const bucket = (a, max = 30) => { const k = Math.ceil(a.length / max), o = []; for (let i = 0; i < a.length; i += k) o.push(a.slice(i, i + k).reduce((x, y) => x + y, 0)); return o; };
export const sum = (a) => a.reduce((x, y) => x + y, 0);
export function barChart(series, label) {
  const b = bucket(series), m = Math.max(...b, 1);
  return html`<div class="bars" role="img" aria-label="${label}: total ${num(sum(series))}">${b.map((v) => html`<i style="height:${Math.max(3, (v / m) * 100)}%" title="${v}"></i>`)}</div>`;
}
export function hBars(rows) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return html`${rows.map((r) => html`<div class="hb"><span>${r.label}</span><u><i style="width:${Math.max(2, (r.value / max) * 100)}%"></i></u><b>${num(r.value)}</b></div>`)}`;
}
export function stackedBar(parts, label) {
  return html`<div class="stk" role="img" aria-label="${label}">${parts.map((p) => html`<i style="flex:${p.value};background:${p.color}"></i>`)}</div>`;
}
