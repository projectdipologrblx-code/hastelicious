/** Owner workspaces: one route per module, sharing this shell. The server authorizes every request. */
import { html } from '../lib/html.js';
import { api } from '../services/index.js';

const GROUPS = [
  ['', [['', 'Platform overview']]],
  ['Account management', [['members', 'Members'], ['administrators', 'Platform administrators']]],
  ['Trust and safety', [['reports', 'Reports management'], ['enforcement', 'Enforcement'], ['appeals', 'Appeals']]],
  ['Community management', [['community-chat', 'Community Chat'], ['chat-staff', 'Chat staff']]],
  ['Platform administration', [['settings', 'Platform configuration'], ['audit-logs', 'Audit logs']]]
];
const when = (v) => (v ? new Date(v).toLocaleString() : '');
const LABELS = { at: 'When', newThisWeek: 'New in last 7 days', commentsAndReplies: 'Comments and replies', newReports: 'New reports', activeRestrictions: 'Active softbans and bans', mutedUntil: 'Muted until' };
const label = (k) => LABELS[k] ?? k[0].toUpperCase() + k.slice(1);
const cell = (k, v) => (['at', 'joined', 'expires', 'revoked', 'mutedUntil', 'removed'].includes(k) ? when(v) : ['reports', 'sanction', 'appeals'].includes(k) ? (v ? 'Yes' : 'No') : v ?? '');
const list = (items, empty) => items.length
  ? items.map((r) => html`<div class="card">${Object.entries(r).map(([k, v]) => (cell(k, v) === '' ? '' : html`<div class="row"><small>${label(k)}</small><span class="sp" style="overflow-wrap:anywhere">${cell(k, v)}</span></div>`))}${r.username && r.id ? html`<a class="lk" href="/owner/members?id=${r.id}&q=${r.id}">Open member</a>` : ''}</div>`)
  : html`<p>${empty}</p>`;

const idField = (id) => html`<label>Member ID<input class="in" name="userId" inputmode="numeric" required value="${id}"></label>`;
const form = (name, title, id, body) => html`<form class="card stack" data-f="${name}"><h2>${title}</h2>${idField(id)}${body}<button class="btn">Save ${title.toLowerCase()}</button></form>`;
const options = (name, text, pairs) => html`<label>${text}<select class="in" name="${name}">${pairs.map(([v, t]) => html`<option value="${v}">${t}</option>`)}</select></label>`;
const reason = (required) => html`<label>Reason<textarea class="in" name="reason" maxlength="300" ${required ? 'required' : ''}></textarea></label>`;
const chatForm = (id) => form('chat', 'Chat action', id, html`${options('action', 'Action', [['warn', 'Warn'], ['mute', 'Mute'], ['remove', 'Remove'], ['restore', 'Restore access']])}<label>Mute minutes (1 to 1440)<input class="in" name="minutes" type="number" min="1" max="1440" value="10"></label><label>Reason (needed for a warning)<input class="in" name="reason" maxlength="300"></label>`);
const restrictForm = (id) => form('issue', 'Restriction', id, html`${options('action', 'Action', [['softban', 'Softban, 1 hour (permanently removes their content)'], ['1', 'Ban, 1 day'], ['3', 'Ban, 3 days'], ['7', 'Ban, 7 days'], ['30', 'Ban, 30 days'], ['permanent', 'Permanent ban']])}${reason(true)}`);

const SEND = {
  issue: (v) => api.mod.issue({ userId: Number(v.userId), reason: v.reason, kind: v.action === 'softban' ? 'softban' : 'ban', days: v.action === 'permanent' || v.action === 'softban' ? null : Number(v.action) }),
  chat: (v) => api.mod.chat({ userId: Number(v.userId), action: v.action, minutes: Number(v.minutes), reason: v.reason }),
  admin: (v) => api.mod.setAdmin(v.userId, { reports: 'reports' in v, sanction: 'sanction' in v, appeals: 'appeals' in v }),
  mod: (v) => api.mod.setModerator(v.userId, { moderator: v.action === 'grant' }),
  title: (v) => api.owner.adminTitle(v.userId, v.action === 'grant')
};

export default async function owner({ path, query }) {
  const slug = path.split('/')[2] ?? '';
  const title = GROUPS.flatMap((g) => g[1]).find(([s]) => s === slug)[1];
  const q = query.get('q') ?? '', id = query.get('id') ?? '';
  const view = slug || 'overview';
  const load = async () => (['reports', 'appeals', 'settings'].includes(view) ? {} : api.owner.get(view, { q }));
  let d = await load();
  let m = view === 'members' && id ? await api.owner.get('member', { id }) : null;
  const search = () => html`<form class="row" action="/owner/${slug}" method="get"><input class="in sp" name="q" value="${q}" aria-label="Search" placeholder="${view === 'members' ? 'Username, name or ID' : 'Action or username'}"><button class="btn">Search</button></form>`;
  const body = () => {
    switch (view) {
      case 'overview': return html`${list([d.totals], '')}<p><a class="lk" href="/owner/members">Members</a> <a class="lk" href="/owner/reports">Reports</a> <a class="lk" href="/owner/enforcement">Enforcement</a></p><h2>Recent staff activity</h2>${list(d.recent, 'No staff activity yet.')}`;
      case 'members': return html`${search()}${m ? html`<h2>Member ${id}</h2>${list(d.items.filter((x) => String(x.id) === id), 'That member was not found.')}<h3>Restrictions</h3>${list(m.restrictions, 'No restrictions.')}<h3>Chat warnings</h3>${list(m.warnings, 'No warnings.')}<h3>Recent posts</h3>${list(m.posts, 'No posts.')}<a class="lk" href="/user/${id}">Public profile</a>${restrictForm(id)}` : list(d.items, 'No members match.')}`;
      case 'administrators': return html`${list(d.items, 'No Platform Administrators.')}${form('admin', 'Permissions', id, html`<label><input type="checkbox" name="reports"> Review reports</label><label><input type="checkbox" name="sanction"> Softbans and temporary bans</label><label><input type="checkbox" name="appeals"> Review appeals</label><small>Saving with nothing ticked removes the administrator.</small>`)}`;
      case 'appeals': return html`<p>Pending appeals are reviewed on the moderation page.</p><a class="btn" href="/moderation">Review appeals</a>`;
      case 'enforcement': return html`${restrictForm(id)}<h2>History</h2>${list(d.items, 'No restrictions have been issued.')}`;
      case 'community-chat': return html`<a class="lk" href="/chat">Open Community Chat</a><h2>Muted or removed now</h2>${list(d.items, 'Nobody is muted or removed.')}${chatForm(id)}<h2>Recent chat moderation</h2>${list(d.recent, 'No chat moderation yet.')}`;
      case 'chat-staff': return html`${list(d.items, 'No chat staff.')}${form('mod', 'Moderator role', id, options('action', 'Change', [['grant', 'Assign'], ['revoke', 'Revoke']]))}${form('title', 'Chat Admin title', id, options('action', 'Change', [['grant', 'Assign'], ['revoke', 'Revoke']]))}`;
      case 'settings': return html`<p>No editable platform settings are available yet.</p>`;
      default: return html`${search()}${list(d.items, 'No matching records.')}`;
    }
  };
  return {
    title,
    view: () => html`<div class="stack"><details class="card"><summary>Owner menu: ${title}</summary><nav aria-label="Owner modules">${GROUPS.map(([g, items]) => html`<div class="stack">${g ? html`<small>${g}</small>` : ''}${items.map(([s, t]) => html`<a class="lk" href="/owner${s ? '/' + s : ''}" aria-current="${s === slug ? 'page' : 'false'}">${t}</a>`)}</div>`)}</nav></details><h1>${title}</h1><p role="status" data-msg></p>${body()}</div>`,
    mount(el, { rerender }) {
      const submit = async (e) => {
        const f = e.target;
        if (!f.dataset.f) return;
        e.preventDefault();
        const v = Object.fromEntries(new FormData(f));
        if (!confirm(`Apply this change to member ${v.userId}?`)) return;
        const button = f.querySelector('button');
        button.disabled = true;
        let message = 'Saved.';
        try {
          await SEND[f.dataset.f](v);
          d = await load();
          if (m) m = await api.owner.get('member', { id });
          rerender();
        } catch (err) { message = err.message; button.disabled = false; }
        el.querySelector('[data-msg]').textContent = message;
      };
      el.addEventListener('submit', submit);
      return () => el.removeEventListener('submit', submit);
    }
  };
}
