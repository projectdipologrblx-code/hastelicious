/** Owner workspaces: one route per module, sharing this shell. The server authorizes every request. */
import { html } from '../lib/html.js';
import { api } from '../services/index.js';

import { GROUPS } from '../layout/owner-shell.js';
const when = (v) => (v ? new Date(v).toLocaleString() : '');
const LABELS = { at: 'When', newThisWeek: 'New in last 7 days', commentsAndReplies: 'Comments and replies', newReports: 'New reports', activeRestrictions: 'Active softbans and bans', mutedUntil: 'Muted until' };
const label = (k) => LABELS[k] ?? k[0].toUpperCase() + k.slice(1);
const cell = (k, v) => (['at', 'joined', 'expires', 'revoked', 'mutedUntil', 'removed'].includes(k) ? when(v) : ['reports', 'sanction', 'appeals'].includes(k) ? (v ? 'Yes' : 'No') : v ?? '');
const list = (items, empty) => {
  if (!items.length) return html`<p class="empty">${empty}</p>`;
  const keys = Object.keys(items[0]).filter((k) => k !== 'id'), link = items[0].username && items[0].id;
  return html`<div class="card otw"><table class="ot"><thead><tr>${keys.map((k) => html`<th scope="col">${label(k)}</th>`)}${link ? html`<th scope="col">Manage</th>` : ''}</tr></thead><tbody>${items.map((r) => html`<tr>${keys.map((k) => html`<td data-l="${label(k)}">${cell(k, r[k]) === '' ? '–' : cell(k, r[k])}</td>`)}${link ? html`<td data-l="Manage"><a class="lk" href="/owner/members?id=${r.id}&q=${r.id}">Open member</a></td>` : ''}</tr>`)}</tbody></table></div>`;
};
const ABOUT = { overview: 'Live counts and recent activity.', members: 'Find members and review their history.', administrators: 'Appoint platform-wide administrators. This is separate from chat staff.', appeals: 'Review pending appeals independently.', enforcement: 'Softbans and platform bans.', 'community-chat': 'Chat-only warnings, mutes and removals.', 'chat-staff': 'Chat Admins and Moderators. Their authority covers Community Chat only.', settings: 'Owner-controlled settings.', 'audit-logs': 'Read-only administrative history. Dates are UTC; shows matches from the latest 500 events.' };
const STATS = [['members', 'Total members', 'members'], ['newThisWeek', 'New in last 7 days', 'members'], ['posts', 'Posts', ''], ['commentsAndReplies', 'Comments and replies', ''], ['newReports', 'New reports', 'reports'], ['activeRestrictions', 'Active softbans and bans', 'enforcement']];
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
  const status = query.get('status') ?? '', from = query.get('from') ?? '', to = query.get('to') ?? '', page = Math.max(Number(query.get('page')) || 1, 1);
  const extra = { q, status, from, to, page };
  const pager = () => html`<div class="row">${page > 1 ? html`<a class="btn ghost sm" href="/owner/members?${new URLSearchParams({ q, status, page: page - 1 })}">Previous</a>` : ''}<small>Page ${page}</small>${d.more ? html`<a class="btn ghost sm" href="/owner/members?${new URLSearchParams({ q, status, page: page + 1 })}">Next</a>` : ''}</div>`;
  const load = async () => (view === 'appeals' ? api.mod.appeals() : ['reports', 'settings'].includes(view) ? {} : api.owner.get(view, extra));
  let d = await load();
  let m = view === 'members' && id ? await api.owner.get('member', { id }) : null;
  const search = () => html`<form class="row" action="/owner/${slug}" method="get"><input class="in sp" name="q" value="${q}" aria-label="Search" placeholder="${view === 'members' ? 'Username, name or ID' : 'Action or username'}">${view === 'members' ? html`<select class="in" name="status" aria-label="Account status" style="width:auto"><option value="">All statuses</option>${['active', 'suspended', 'deactivated'].map((v) => html`<option value="${v}" ${v === status ? 'selected' : ''}>${v}</option>`)}</select>` : html`<label>From<input class="in" type="date" name="from" value="${from}"></label><label>To<input class="in" type="date" name="to" value="${to}"></label>`}<button class="btn">Search</button></form>`;
  const body = () => {
    switch (view) {
      case 'overview': return html`<section class="ohero"><p class="obrand">Hastelicious</p><h1>Owner Dashboard</h1><p>Full control. A better community.</p></section><div class="ostats">${STATS.map(([k, t, to]) => html`<a class="card" href="/owner${to ? '/' + to : ''}"><small>${t}</small><b>${d.totals[k]}</b></a>`)}</div><div class="row"><h2>Recent activity</h2><a class="lk sp" href="/owner/audit-logs">Full audit history</a></div>${list(d.recent, 'No activity yet.')}`;
      case 'members': return html`${search()}${m ? html`<h2>Member ${id}</h2>${list(d.items.filter((x) => String(x.id) === id), 'That member was not found.')}<h3>Restrictions</h3>${list(m.restrictions, 'No restrictions.')}<h3>Chat warnings</h3>${list(m.warnings, 'No warnings.')}<h3>Recent posts</h3>${list(m.posts, 'No posts.')}<a class="lk" href="/user/${id}">Public profile</a>${restrictForm(id)}` : html`${list(d.items, 'No members match.')}${pager()}`}`;
      case 'administrators': return html`${list(d.items, 'No Platform Administrators.')}${form('admin', 'Permissions', id, html`<label><input type="checkbox" name="reports"> Review reports</label><label><input type="checkbox" name="sanction"> Softbans and temporary bans</label><label><input type="checkbox" name="appeals"> Review appeals</label><small>Saving with nothing ticked removes the administrator.</small>`)}`;
      case 'appeals': return d.items.length ? html`${d.items.map((a) => html`<section class="card stack"><h2>@${a.username}: ${a.kind}${a.kind === 'ban' ? `, ${a.days ? a.days + ' days' : 'permanent'}` : ''}</h2><p>Reason: ${a.reason}</p><p>Appeal: ${a.appeal_text}</p><p>${a.appeal_evidence ?? ''}</p><div class="row"><button class="btn sm" data-id="${a.id}" data-o="upheld">Uphold</button><button class="btn sm ghost" data-id="${a.id}" data-o="reversed">Reverse</button>${a.kind === 'ban' ? [1, 3, 7].filter((n) => !a.days || n < a.days).map((n) => html`<button class="btn sm mute" data-id="${a.id}" data-o="reduced" data-d="${n}">Reduce to ${n} days</button>`) : ''}</div></section>`)}` : html`<p class="empty">No pending appeals.</p>`;
      case 'enforcement': return html`${restrictForm(id)}<h2>History</h2>${list(d.items, 'No restrictions have been issued.')}`;
      case 'community-chat': return html`<a class="lk" href="/chat">Open Community Chat</a><h2>Muted or removed now</h2>${list(d.items, 'Nobody is muted or removed.')}${chatForm(id)}<h2>Recent chat moderation</h2>${list(d.recent, 'No chat moderation yet.')}`;
      case 'chat-staff': return html`${list(d.items, 'No chat staff.')}${form('mod', 'Moderator role', id, options('action', 'Change', [['grant', 'Assign'], ['revoke', 'Revoke']]))}${form('title', 'Chat Admin title', id, options('action', 'Change', [['grant', 'Assign'], ['revoke', 'Revoke']]))}`;
      case 'settings': return html`<p class="empty">No editable platform settings are available yet.</p>`;
      default: return html`${search()}${list(d.items, 'No matching records.')}`;
    }
  };
  return {
    title,
    view: () => html`<div class="stack">${slug ? html`<header><h1>${title}</h1><p class="mu">${ABOUT[view]}</p></header>` : ''}<p role="status" data-msg></p>${body()}</div>`,
    mount(el, { rerender }) {
      const submit = async (e) => {
        const f = e.target;
        if (!f.dataset.f) return;
        e.preventDefault();
        const v = Object.fromEntries(new FormData(f));
        if (!confirm(`${f.querySelector('h2').textContent}: apply ${v.action ? `“${f.querySelector('[name=action]').selectedOptions[0].text}”` : 'this change'} to member ${v.userId}?`)) return;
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
      const click = async (e) => {
        const b = e.target.closest('[data-o]');
        if (!b || !confirm(`${b.textContent} this appeal?`)) return;
        b.disabled = true;
        let message = 'Saved.';
        try { await api.mod.decide(b.dataset.id, { outcome: b.dataset.o, days: Number(b.dataset.d) }); d = await load(); rerender(); } catch (err) { message = err.message; b.disabled = false; }
        el.querySelector('[data-msg]').textContent = message;
      };
      el.addEventListener('submit', submit); el.addEventListener('click', click);
      return () => { el.removeEventListener('submit', submit); el.removeEventListener('click', click); };
    }
  };
}
