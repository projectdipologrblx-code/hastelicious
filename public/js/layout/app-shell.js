import { html } from '../lib/html.js';
import { icon } from '../lib/icons.js';
import { avatar } from '../components/avatar.js';
import { searchForm } from '../components/search.js';
const active = (href, path) => (href === '/' ? path === '/' : path === href || path.startsWith(href + '/'));
/**
 * Signed-in layout. Phones: top bar, content, bottom bar and a compose button. ≥760px: icon rail.
 * ≥1060px: labelled rail plus, on browsing pages, a side column with member search.
 */
export function appShell({ content, aside, path, user, role, badge }) {
  const base = [['/', 'home', 'Home'], ['/members', 'compass', 'Explore'], ['/chat', 'chat', 'Chat', 'Community Chat'], [`/user/${user.id}`, 'user', 'Me', 'My profile']];
  const settings = ['/settings', 'gear', 'Settings'];
  const owner = role === 'owner' ? [['/owner/reports', 'inbox', 'Reports'], ['/owner/dashboard', 'chart', 'Dashboard']] : [];
  const link = ([href, ic, label, full = label]) => html`<a href="${href}" aria-label="${full}" title="${full}" aria-current="${active(href, path) ? 'page' : 'false'}">${icon(ic)}<span>${label}</span></a>`;
  const wide = /^\/(chat|owner|settings)/.test(path);
  const explore = path.startsWith('/members');
  return html`<header class="hd"><a class="brand" href="/"><span class="mark" aria-hidden="true"></span>Hastelicious</a>
${role === 'owner' ? html`<a class="ib" href="/owner/reports" aria-label="Report inbox, ${badge} new">${icon('inbox')}${badge ? html`<span class="dot">${badge}</span>` : ''}</a><a class="ib" href="/owner/dashboard" aria-label="Owner dashboard">${icon('chart')}</a>` : ''}
<a class="ib" href="/members?focus=1" aria-label="Search members">${icon('search')}</a><a class="ib" href="/settings" aria-label="Settings">${icon('gear')}</a></header>
<div class="shell ${wide ? 'is-wide' : ''}"><nav class="rail" aria-label="Main"><a class="brand" href="/" aria-label="Hastelicious home"><span class="mark" aria-hidden="true"></span><span>Hastelicious</span></a>${base.map(link)}${link(settings)}${owner.length ? html`<span class="grp">Owner</span>${owner.map(link)}` : ''}
<a class="btn compose" href="/?compose=1" data-compose aria-label="Write a post">${icon('pen')}<span>Write a post</span></a>
<a class="acct" href="/user/${user.id}" aria-label="Your profile, signed in as ${user.displayName}">${avatar(user, 38)}<span><b>${user.displayName}</b><small>@${user.username}</small></span></a></nav>
<main class="main" id="main" tabindex="-1" data-main>${content}</main>
${wide ? '' : html`<aside class="aside" aria-label="Search and community">${explore ? '' : searchForm()}${aside ?? ''}</aside>`}</div>
${path === '/' || path.startsWith('/user/') ? html`<a class="fab" href="/?compose=1" data-compose aria-label="Write a post">${icon('pen')}</a>` : ''}
<nav class="tabs" aria-label="Main">${base.map(link)}</nav>`;
}
