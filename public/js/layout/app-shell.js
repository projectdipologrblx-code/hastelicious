import { html } from '../lib/html.js';
import { icon } from '../lib/icons.js';
const active = (href, path) => (href === '/' ? path === '/' : path === href || path.startsWith(href + '/'));
/** Signed-in layout: top bar, side rail (≥760px), bottom tabs (phones), optional right column (≥1120px). */
export function appShell({ content, aside, path, user, role, badge }) {
  const base = [['/', 'home', 'Home'], ['/members', 'users', 'Members'], ['/chat', 'chat', 'Chat', 'Community Chat'], [`/user/${user.id}`, 'user', 'Me']];
  const settings = ['/settings', 'gear', 'Settings'];
  const owner = role === 'owner' ? [['/owner/reports', 'inbox', 'Reports'], ['/owner/dashboard', 'chart', 'Dashboard']] : [];
  const link = ([href, ic, label, full = label]) => html`<a href="${href}" aria-label="${full}" aria-current="${active(href, path) ? 'page' : 'false'}">${icon(ic)}<span>${label}</span></a>`;
  return html`<header class="hd"><a class="brand" href="/"><span class="mark">${icon('smile')}</span>Hastelicious</a>
${role === 'owner' ? html`<a class="ib ownerOnly" href="/owner/reports" aria-label="Report inbox, ${badge} new">${icon('inbox')}${badge ? html`<span class="dot">${badge}</span>` : ''}</a><a class="ib ownerOnly" href="/owner/dashboard" aria-label="Owner dashboard">${icon('chart')}</a>` : ''}
<a class="ib" href="/settings" aria-label="Settings">${icon('gear')}</a></header>
<div class="shell ${aside ? 'has-aside' : ''}"><nav class="rail" aria-label="Main"><a class="brand" href="/"><span class="mark"></span><span>Hastelicious</span></a>${base.map(link)}${link(settings)}${owner.length ? html`<span class="grp">Owner</span>${owner.map(link)}` : ''}</nav>
<main class="main ${/^\/(chat|owner)/.test(path) ? 'wide' : ''}" id="main" tabindex="-1" data-main>${content}</main>
<aside class="aside" aria-label="Community">${aside ?? ''}</aside></div>
<nav class="tabs" aria-label="Main">${base.map(link)}</nav>`;
}
