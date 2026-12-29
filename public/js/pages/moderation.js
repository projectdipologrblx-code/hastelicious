import { html } from '../lib/html.js';
import { api } from '../services/index.js';
export default async function moderation() {
  let d;
  try { d = await api.mod.appeals(); } catch (err) { return { title: 'Moderation', view: () => html`<p role="alert">${err.message}</p>` }; }
  const member = new URLSearchParams(location.search).get('member') ?? '';
  return {
    title: 'Moderation',
    view: () => html`<div class="stack"><h1>Moderation</h1>${d.powers.reports ? html`<a class="lk" href="/owner/reports">Report inbox</a>` : ''}
${d.powers.sanction ? html`<form class="card stack" data-f="issue"><h2>Restrict a member</h2><label>Member ID<input class="in" name="userId" inputmode="numeric" required value="${member}"></label><label>Action<select class="in" name="action"><option value="softban">Softban, 1 hour (permanently removes their content)</option><option value="1">Ban, 1 day (repeated minor)</option><option value="3">Ban, 3 days (moderate)</option><option value="7">Ban, 7 days (serious)</option><option value="30">Ban, 30 days (severe)</option>${d.isOwner ? html`<option value="permanent">Permanent ban</option>` : ''}</select></label><label>Reason shown to the member<textarea class="in" name="reason" maxlength="500" required></textarea></label><button class="btn">Apply</button></form>` : ''}
${d.isOwner ? html`<form class="card stack" data-f="admin"><h2>Platform Administrator</h2><label>Member ID<input class="in" name="userId" inputmode="numeric" required></label><label><input type="checkbox" name="reports"> Review reports</label><label><input type="checkbox" name="sanction"> Softbans and temporary bans</label><label><input type="checkbox" name="appeals"> Review appeals</label><small>Saving with nothing ticked revokes the role.</small><button class="btn">Save</button></form>` : ''}
${d.powers.chat ? html`<form class="card stack" data-f="chat"><h2>Community Chat</h2><label>Member ID<input class="in" name="userId" inputmode="numeric" required></label><label>Action<select class="in" name="action"><option value="warn">Warn</option><option value="mute">Mute</option><option value="remove">Remove</option><option value="restore">Restore access</option></select></label><label>Mute length in minutes (1 to 1440)<input class="in" name="minutes" type="number" min="1" max="1440" value="10"></label><label>Reason (required for a warning)<input class="in" name="reason" maxlength="300"></label><button class="btn">Apply</button></form>` : ''}
${d.isOwner ? html`<form class="card stack" data-f="modrole"><h2>Community Chat Moderator</h2><label>Member ID<input class="in" name="userId" inputmode="numeric" required></label><label><input type="checkbox" name="moderator"> Moderator (untick to revoke)</label><button class="btn">Save</button></form>` : ''}
${d.powers.appeals ? html`<h2>Pending appeals</h2>${d.items.length ? d.items.map((a) => html`<section class="card stack"><b>@${a.username}: ${a.kind}${a.kind === 'ban' ? `, ${a.days ?? 'permanent'}` : ''}</b><p>Reason: ${a.reason}</p><p>Appeal: ${a.appeal_text}</p><p>${a.appeal_evidence ?? ''}</p><div class="row"><button class="btn sm" data-id="${a.id}" data-o="upheld">Uphold</button><button class="btn sm ghost" data-id="${a.id}" data-o="reversed">Reverse</button>${a.kind === 'ban' ? [1, 3, 7].filter((n) => !a.days || n < a.days).map((n) => html`<button class="btn sm mute" data-id="${a.id}" data-o="reduced" data-d="${n}">Reduce to ${n}d</button>`) : ''}</div></section>`) : html`<p>No pending appeals.</p>`}` : ''}<p role="alert" id="err"></p></div>`,
    mount(el, { rerender }) {
      const run = async (fn) => { try { await fn(); d = await api.mod.appeals(); rerender(); } catch (err) { el.querySelector('#err').textContent = err.message; } };
      const submit = (e) => {
        e.preventDefault();
        const f = e.target, v = Object.fromEntries(new FormData(f));
        if (!confirm(`Apply this change to member ${v.userId}?`)) return;
        run(() => f.dataset.f === 'chat' ? api.mod.chat({ userId: Number(v.userId), action: v.action, minutes: Number(v.minutes), reason: v.reason })
          : f.dataset.f === 'modrole' ? api.mod.setModerator(v.userId, { moderator: 'moderator' in v })
          : f.dataset.f === 'admin'
          ? api.mod.setAdmin(v.userId, { reports: 'reports' in v, sanction: 'sanction' in v, appeals: 'appeals' in v })
          : api.mod.issue({ userId: Number(v.userId), reason: v.reason, kind: v.action === 'softban' ? 'softban' : 'ban', days: v.action === 'permanent' ? null : Number(v.action) }));
      };
      const click = (e) => { const b = e.target.closest('[data-o]'); if (b && confirm(`${b.textContent} this appeal?`)) run(() => api.mod.decide(b.dataset.id, { outcome: b.dataset.o, days: Number(b.dataset.d) })); };
      el.addEventListener('submit', submit); el.addEventListener('click', click);
      return () => { el.removeEventListener('submit', submit); el.removeEventListener('click', click); };
    }
  };
}
