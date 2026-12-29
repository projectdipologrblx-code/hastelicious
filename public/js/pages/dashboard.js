import { unavailable } from '../components/unavailable.js';
import { html } from '../lib/html.js';
import { actions } from '../lib/dom.js';
import { api } from '../services/index.js';
import { REACTIONS, REPORT_STATUSES, REPORT_CATEGORIES } from '../lib/constants.js';
import { num } from '../lib/number.js';
import { barChart, hBars, stackedBar, sum } from '../components/charts.js';
import { busy } from '../components/states.js';
import { chip, note, segmented } from '../components/ui.js';
let range = 30;
const COLORS = { new: 'var(--a)', reviewing: 'var(--a2)', resolved: 'var(--ok)', dismissed: 'var(--ln)' };
const kpi = (l, v, s = '') => html`<div class="card kpi"><small>${l}</small><b>${v}</b><small>${s}</small></div>`;
const row = (l, v) => html`<div class="row"><span>${l}</span><b class="sp">${v}</b></div>`;
export default async function dashboard() {
  if (!api.features.stats) return unavailable('Owner dashboard', 'Owner dashboard', 'Aggregate community counts will appear here. No statistics are being shown until they are real.');
  let s = await api.stats.overview(range);
  return {
    title: 'Owner dashboard',
    view: () => {
      const d = s.days, st = s.reports.byStatus, open = st.new + st.reviewing;
      return html`<div class="stack"><div class="row"><h1>Owner dashboard</h1><div class="sp">${segmented({ label: 'Date range', active: String(range), action: 'range', items: [7, 30, 90].map((x) => ({ key: String(x), label: `${x}d` })) })}</div></div>
${note('shield', 'Aggregate counts and trends only. No message text, member content or private report evidence appears here.')}
<div class="grid">${kpi('Accounts', num(s.accounts.total), `Soft-deleted: ${s.accounts.softDeleted}`)}${kpi('New accounts', num(s.accounts.newInRange), `last ${d} days`)}${kpi('Posts', num(sum(s.postsPerDay)), `last ${d} days`)}${kpi('Open reports', open, 'new + reviewing')}</div>
<div class="g2"><section class="card stack"><h2>Posts per day</h2>${barChart(s.postsPerDay, 'Posts')}<small>Total ${num(sum(s.postsPerDay))} · avg ${(sum(s.postsPerDay) / d).toFixed(1)}/day</small></section>
<section class="card stack"><h2>Comments per day</h2>${barChart(s.commentsPerDay, 'Comments')}<small>Total ${num(sum(s.commentsPerDay))} · avg ${(sum(s.commentsPerDay) / d).toFixed(1)}/day</small></section>
<section class="card stack"><h2>New accounts</h2>${barChart(s.newAccountsPerDay, 'New accounts')}<small>Suspended ${s.accounts.suspended} · Deactivated ${s.accounts.deactivated}</small></section>
<section class="card stack"><h2>Room activity</h2>${barChart(s.roomMessagesPerDay, 'Chat messages')}<small>Message counts only; text isn’t retained.</small></section></div>
<div class="g2"><section class="card stack"><h2>Reactions by type</h2>${hBars(REACTIONS.map((r) => ({ label: `${r.emoji} ${r.label}`, value: s.reactionsByType[r.key] })))}<small>Reactions on posts (all time)</small></section>
<section class="card stack"><h2>Reports by status</h2>${stackedBar(Object.keys(REPORT_STATUSES).map((k) => ({ value: st[k], color: COLORS[k] })), Object.keys(REPORT_STATUSES).map((k) => `${k} ${st[k]}`).join(', '))}${Object.keys(REPORT_STATUSES).map((k) => html`<div class="row">${chip(REPORT_STATUSES[k], `s-${k}`)}<b class="sp">${st[k]}</b></div>`)}</section>
<section class="card stack"><h2>Reports by category</h2>${hBars(REPORT_CATEGORIES.map((c) => ({ label: c.label, value: s.reports.byCategory[c.key] })))}</section>
<section class="card stack"><h2>Moderation</h2>${row('Report reviews completed', s.moderation.reviewsCompleted)}${row('Language flags (flag-only)', s.moderation.languageFlags)}${row('Flags later dismissed', `${s.moderation.flagsDismissedPct}%`)}${row('Owner actions logged', s.moderation.ownerActions)}<small>Flags are never proof; nothing is blocked or punished automatically.</small></section></div></div>`;
    },
    mount(el, { rerender }) { return actions(el, { range: (b) => busy(b, async () => { const n = Number(b.dataset.v); s = await api.stats.overview(n); range = n; rerender(); }) }); }
  };
}
