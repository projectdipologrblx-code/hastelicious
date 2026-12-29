import { html, toHtml } from '../lib/html.js';
import { actions, debounce } from '../lib/dom.js';
import { api } from '../services/index.js';
import { userLink } from '../components/user.js';
import { roomCard } from '../components/community.js';
import { segmented, emptyState } from '../components/ui.js';
import { icon } from '../lib/icons.js';
import { busy } from '../components/states.js';
import { toast } from '../components/toast.js';
let query = '';
let onlyFollowing = false;
export default async function members(ctx) {
  query = (ctx.query.get('q') || '').slice(0, 50);
  if (ctx.query.has('q')) onlyFollowing = false;
  const wantsFocus = ctx.query.has('focus') || ctx.query.has('q');
  let data = await api.members.list({ query, followingOnly: onlyFollowing });
  const load = async () => { data = await api.members.list({ query, followingOnly: onlyFollowing }); };
  const list = () => (data.items.length ? data.items.map((u) => html`<div class="mem">${userLink(u, 44)}<button class="btn sm ${u.isFollowing ? 'ghost' : ''}" data-a="follow" data-id="${u.id}" data-on="${!u.isFollowing}" aria-pressed="${u.isFollowing}" aria-label="${u.isFollowing ? 'Unfollow' : 'Follow'} ${u.displayName}">${u.isFollowing ? 'Following' : 'Follow'}</button></div>`) : emptyState(query ? `No members match “${query}”.` : onlyFollowing ? 'You aren’t following anyone yet. Find people under Discover.' : 'No other members yet.'));
  return {
    title: 'Explore',
    aside: () => roomCard(),
    view: () => html`<div class="stack"><div class="page-head"><h1>Explore</h1><p class="mu">Find people in the community.</p></div><div class="search big" role="search">${icon('search')}<label class="vh" for="mq">Search members</label><input class="in" id="mq" type="search" maxlength="50" placeholder="Search by name or @username" value="${query}" autocomplete="off"></div>${segmented({ label: 'Filter', active: onlyFollowing ? 'fol' : 'all', action: 'filter', items: [{ key: 'all', label: 'Discover' }, { key: 'fol', label: `Following (${data.followingCount})` }] })}<div id="mlist" class="people" aria-live="polite">${list()}</div></div>`,
    mount(el, { rerender }) {
      const paint = () => { el.querySelector('#mlist').innerHTML = toHtml(list()); };
      const search = debounce(async () => { try { await load(); paint(); } catch (e) { toast(e.message); } }, 150);
      const onInput = (e) => { if (e.target.id !== 'mq') return; query = e.target.value; history.replaceState(null, '', query ? `/members?q=${encodeURIComponent(query)}` : '/members'); search(); };
      el.addEventListener('input', onInput);
      const off = actions(el, {
        filter: (b) => busy(b, async () => { onlyFollowing = b.dataset.v === 'fol'; await load(); rerender(); }),
        follow: (b) => busy(b, async () => { await api.members.follow(b.dataset.id, b.dataset.on === 'true'); await load(); rerender(); })
      });
      if (wantsFocus) setTimeout(() => el.querySelector('#mq')?.focus(), 0);
      return () => { off(); el.removeEventListener('input', onInput); };
    }
  };
}
