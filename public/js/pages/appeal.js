import { html } from '../lib/html.js';
import { api } from '../services/index.js';
export default async function appeal() {
  let { items } = await api.mod.mine();
  const { items: warnings } = await api.mod.warnings();
  return {
    title: 'Moderation history',
    view: () => html`<div class="stack"><h1>Your moderation actions</h1>${items.length ? items.map((s) => html`<section class="card stack"><h2>${s.kind === 'softban' ? 'One-hour softban' : s.days ? `${s.days}-day ban` : 'Permanent ban'}</h2><p>${s.reason}</p><small>Issued ${new Date(s.issuedAt).toLocaleString()}. ${s.revoked ? 'Reversed.' : ''} ${s.appealStatus ? `Appeal: ${s.appealStatus}.` : ''} ${s.appealBy ? `Appeal deadline: ${new Date(s.appealBy).toLocaleString()}.` : 'You can appeal at any time.'}</small>
${s.canAppeal ? html`<label for="t-${s.id}">Your explanation</label><textarea class="in" id="t-${s.id}" maxlength="2000"></textarea><label for="e-${s.id}">Evidence or context (optional)</label><textarea class="in" id="e-${s.id}" maxlength="2000"></textarea><button class="btn" data-id="${s.id}">Submit appeal</button><small>An appeal doesn’t pause the restriction.</small>` : ''}</section>`) : html`<p>You have no moderation actions.</p>`}<h2>Community Chat warnings</h2>${warnings.length ? warnings.map((w) => html`<section class="card stack"><small>${new Date(w.issuedAt).toLocaleString()}</small><p>${w.reason}</p></section>`) : html`<p>You have no warnings.</p>`}<p><small>Chat warnings, mutes and removals can’t be appealed in the app yet. If you have a concern, you can contact the Platform Owner.</small></p><p role="alert" id="err"></p></div>`,
    mount(el, { rerender }) {
      const click = async (e) => {
        const b = e.target.closest('[data-id]'); if (!b) return;
        const id = b.dataset.id; b.disabled = true;
        try { await api.mod.appeal(id, { text: el.querySelector(`#t-${id}`).value, evidence: el.querySelector(`#e-${id}`).value }); ({ items } = await api.mod.mine()); rerender(); }
        catch (err) { el.querySelector('#err').textContent = err.message; b.disabled = false; }
      };
      el.addEventListener('click', click);
      return () => el.removeEventListener('click', click);
    }
  };
}
