import { html, attr } from '../lib/html.js';
import { REPORT_CATEGORIES, LIMITS } from '../lib/constants.js';
import { icon } from '../lib/icons.js';
import { api } from '../services/index.js';
import { openDialog } from './dialog.js';
import { note } from './ui.js';
/** target: {type:'post'|'comment'|'user'|'chat_behavior', id, label, excerpt} (display snapshot only; the server resolves the real target). */
export function openReportDialog(target) {
  const s = { category: null, explanation: '', done: false, busy: false, error: '' };
  const d = openDialog({
    title: 'Report',
    render: () => s.done
      ? html`<div class="stack" style="align-items:center;text-align:center">${icon('check')}<h3>Thank you</h3><p class="mu">Your report went to the private owner inbox for review. It doesn’t automatically affect anyone, and the member won’t see who reported.</p><button class="btn wide" data-close>Done</button></div>`
      : html`<div class="snap"><b>${target.label}</b><br><small>${target.excerpt}</small></div>
<fieldset style="border:0;padding:0;margin:0" class="stack"><legend class="lbl" style="margin-bottom:8px">What’s the concern?</legend>${REPORT_CATEGORIES.map((c) => html`<label class="opt"><input type="radio" name="cat" value="${c.key}" ${attr('checked', s.category === c.key)}><span><b>${c.label}</b><br><small>${c.hint}</small></span></label>`)}</fieldset>
<div class="fld"><label for="rx-note">Anything else we should know? (optional)</label><textarea class="in" id="rx-note" maxlength="${LIMITS.explanation}">${s.explanation}</textarea><small>Please don’t include passwords or private details.</small></div>
${note('shield', 'Reports are allegations for review, not proof. Your identity isn’t shown to the reported member.')}
<p role="alert" style="color:var(--a)">${s.error}</p><button class="btn wide" data-a="submit" aria-busy="${s.busy}" ${attr('disabled', !s.category || s.busy)}>Submit report</button>`
  });
  d.listen('input', (e) => { if (e.target.id === 'rx-note') s.explanation = e.target.value; });
  d.listen('change', (e) => { if (e.target.name === 'cat') { s.category = e.target.value; d.redraw(); d.el.querySelector('input[name=cat]:checked')?.focus(); } });
  d.listen('click', async (e) => {
    if (!e.target.closest('[data-a=submit]') || s.busy) return;
    s.busy = true; s.error = ''; d.redraw();
    try { await api.reports.create({ targetType: target.type, targetId: target.id, label: target.label, excerpt: target.excerpt, category: s.category, explanation: s.explanation }); s.done = true; d.redraw('Report sent'); }
    catch (err) { s.error = err.message; s.busy = false; d.redraw(); }
  });
}
