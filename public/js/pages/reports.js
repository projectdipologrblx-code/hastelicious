import { unavailable } from '../components/unavailable.js';
import { html, attr } from '../lib/html.js';
import { actions } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { api } from '../services/index.js';
import { REPORT_STATUSES, REPORT_CATEGORIES, LIMITS, categoryLabel } from '../lib/constants.js';
import { timeEl } from '../lib/time.js';
import { chip, note, emptyState } from '../components/ui.js';
import { busy } from '../components/states.js';
import { toast } from '../components/toast.js';
const evidence = (r) => {
  if (r.targetType !== 'chat_behavior') return html`<div class="snap">${r.excerpt}</div>`;
  const s = r.snapshot;
  return html`<figure class="snap" style="margin:0"><figcaption class="lbl">Message Evidence Snapshot</figcaption>${s ? html`<b>${s.sender.displayName}</b> <small>@${s.sender.username} · ${timeEl(s.sentAt)}</small><p>${s.body}</p>` : html`<small>No snapshot captured. Secure capture arrives with backend reporting.</small>`}</figure>`;
};
const filters = { status: 'all', category: 'all' }; // kept across navigation within the session
const statusChip = (s) => chip(REPORT_STATUSES[s], `s-${s}`);
export default async function reports({ params }) {
  if (!api.features.reports) return unavailable('Report inbox', 'Report inbox', 'Member reports will arrive here for private review. Reporting is not collecting anything yet.');
  let list = await api.reports.list(filters);
  let sel = params.id ? await api.reports.get(params.id) : null;
  let noteDraft = sel?.ownerNote ?? '';
  const reload = async () => { list = await api.reports.list(filters); if (sel) sel = await api.reports.get(sel.id); };
  const opt = (map, cur, all) => html`<option value="all" ${attr('selected', cur === 'all')}>${all}</option>${map.map(([k, v]) => html`<option value="${k}" ${attr('selected', cur === k)}>${v}</option>`)}`;
  const detail = () => !sel ? html`<div class="card empty det" style="align-items:center">Select a report to review it.</div>` : html`<div class="card stack det"><a class="lk bk" href="/owner/reports">${icon('back')} All reports</a>
<div class="row">${statusChip(sel.status)}${chip(categoryLabel(sel.category))}<small class="sp">${timeEl(sel.createdAt)}</small></div><h2>${sel.targetLabel}</h2>${evidence(sel)}
<div><span class="lbl">Reporter’s explanation</span><p>${sel.explanation}</p><small>Reported by @${sel.reporter.username} · hidden from the reported member</small></div>
${note('info', `A report is an allegation for review, not proof. Changing the status never suspends, deletes or restricts anyone automatically.`)}
<small>${sel.relatedCount} other report(s) on this item</small>
<div class="fld"><label for="owner-note">Private owner note</label><textarea class="in" id="owner-note" maxlength="${LIMITS.ownerNote}">${noteDraft}</textarea></div>
<div class="row"><button class="btn sm" data-a="status" data-v="reviewing" ${attr('disabled', sel.status === 'reviewing')}>Mark reviewing</button><button class="btn sm ghost" data-a="status" data-v="resolved">Resolve</button><button class="btn sm ghost" data-a="status" data-v="dismissed">Dismiss</button><button class="btn sm mute" data-a="saveNote">Save note</button></div></div>`;
  return {
    title: 'Report inbox',
    view: () => html`<div class="stack"><div class="row"><h1>Report inbox</h1>${chip(html`${icon('lock')} Owner only`, 'sp')}</div>
<div class="row"><div class="fld" style="flex:1;min-width:140px"><label class="vh" for="f-status">Status</label><select class="in" id="f-status" data-f="status">${opt(Object.entries(REPORT_STATUSES), filters.status, 'All statuses')}</select></div><div class="fld" style="flex:1;min-width:140px"><label class="vh" for="f-cat">Category</label><select class="in" id="f-cat" data-f="category">${opt(REPORT_CATEGORIES.map((c) => [c.key, c.label]), filters.category, 'All categories')}</select></div></div>
<div class="split ${sel ? 'has-sel' : ''}"><div class="stack lst" role="list">${list.length ? list.map((r) => html`<a class="rpi" role="listitem" href="/owner/reports/${r.id}" ${sel && sel.id === r.id ? html`aria-current="true"` : ''}><div class="row">${statusChip(r.status)}${chip(categoryLabel(r.category))}<small class="sp">${timeEl(r.createdAt)}</small></div><b>${r.targetLabel}</b><small>${r.explanation}</small></a>`) : emptyState('No reports match.')}</div>${detail()}</div></div>`,
    mount(el, { rerender }) {
      const save = (b, patch, msg) => busy(b, async () => { sel = await api.reports.update(sel.id, { ...patch, ownerNote: noteDraft }); await reload(); rerender(); toast(msg); });
      const off = actions(el, { status: (b) => save(b, { status: b.dataset.v }, `Marked ${REPORT_STATUSES[b.dataset.v].toLowerCase()}`), saveNote: (b) => save(b, {}, 'Note saved') });
      const onInput = (e) => { if (e.target.id === 'owner-note') noteDraft = e.target.value; };
      const onChange = async (e) => { if (e.target.dataset.f) { filters[e.target.dataset.f] = e.target.value; try { await reload(); rerender(); } catch (err) { toast(err.message); } } };
      el.addEventListener('input', onInput); el.addEventListener('change', onChange);
      return () => { off(); el.removeEventListener('input', onInput); el.removeEventListener('change', onChange); };
    }
  };
}
