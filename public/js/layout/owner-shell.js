/** Owner workspace shell: grouped sidebar (rail when collapsed, drawer on small screens) and top bar. */
import { html } from '../lib/html.js';
import { icon } from '../lib/icons.js';
import { api } from '../services/index.js';
import { refreshSession } from '../app/session.js';

export const GROUPS = [
  ['Overview', [['', 'Platform overview', 'chart']]],
  ['Account management', [['members', 'Members', 'users'], ['administrators', 'Platform administrators', 'user']]],
  ['Trust and safety', [['reports', 'Reports management', 'inbox'], ['enforcement', 'Enforcement', 'lock'], ['appeals', 'Appeals', 'info']]],
  ['Community management', [['community-chat', 'Community Chat', 'chat'], ['chat-staff', 'Chat staff', 'shield']]],
  ['Platform administration', [['settings', 'Platform configuration', 'gear'], ['audit-logs', 'Audit logs', 'back']]]
];
const collapsed = () => { try { return localStorage.getItem('hl-owner-rail') === '1'; } catch { return false; } };

export function ownerShell({ content, path, user }) {
  const slug = path.split('/')[2] ?? '';
  const title = GROUPS.flatMap((g) => g[1]).find(([s]) => s === slug)?.[1] ?? 'Owner';
  return html`<div class="ow ${collapsed() ? 'rail-only' : ''}"><nav class="onav" id="onav" popover aria-label="Owner modules"><a class="obrand" href="/owner"><span class="mark">${icon('smile')}</span><span>Hastelicious</span></a>
${GROUPS.map(([g, items]) => html`<p>${g}</p>${items.map(([s, t, ic]) => html`<a href="/owner${s ? '/' + s : ''}" title="${t}" aria-label="${t}" aria-current="${s === slug ? 'page' : 'false'}">${icon(ic)}<span>${t}</span></a>`)}`)}</nav>
<div class="obody"><header class="otop"><button class="ib omenu" popovertarget="onav" aria-label="Open navigation">☰</button><button class="ib ocollapse" data-rail aria-label="Collapse or expand sidebar">☰</button><strong>${title}</strong>
<details class="sp"><summary>@${user.username}</summary><div class="card stack"><small>Platform Owner</small><a href="/">Back to Hastelicious</a><button class="btn sm ghost" data-logout>Log out</button></div></details></header>
<main class="omain" id="main" tabindex="-1" data-main>${content}</main></div></div>`;
}

export function initOwnerShell() {
  document.addEventListener('click', async (e) => {
    if (e.target.closest('[data-rail]')) {
      const on = document.querySelector('.ow').classList.toggle('rail-only');
      try { localStorage.setItem('hl-owner-rail', on ? '1' : '0'); } catch { /* preference only */ }
    }
    if (e.target.closest('[data-logout]')) {
      try { await api.auth.logout(); await refreshSession(); } catch (err) { alert(err.message); }
    }
  });
}
