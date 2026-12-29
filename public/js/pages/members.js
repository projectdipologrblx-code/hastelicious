import { html, toHtml } from '../lib/html.js';
import { actions, debounce } from '../lib/dom.js';
import { api } from '../services/index.js';
import { userLink } from '../components/user.js';
import { segmented, emptyState } from '../components/ui.js';
import { busy } from '../components/states.js';
import { toast } from '../components/toast.js';
let query = '';
let onlyFollowing = false;
export default async function members() {
  let data = await api.members.list({ query, followingOnly: onlyFollowing });
  const load = async () => { data = await api.members.list({ query, followingOnly: onlyFollowing }); };
  const list = () => (data.items.length ? data.items.map((u) => html`<div class="card mem">${userLink(u)}<button class="btn sm ${u.isFollowing ? 'ghost' : ''}" data-a="follow" data-id="${u.id}" data-on="${!u.isFollowing}" aria-pressed="${u.isFollowing}">${u.isFollowing ? 'Following' : 'Follow'}</button></div>`) : emptyState('No members match.'));
  return {
    title: 'Members',
    view: () => html`<div class="stack"><h1>Members</h1>${segmented({ label: 'Filter', active: onlyFollowing ? 'fol' : 'all', action: 'filter', items: [{ key: 'all', label: 'Discover' }, { key: 'fol', label: `Following (${data.followingCount})` }] })}<div class="fld"><label class="vh" for="mq">Search members</label><input class="in" id="mq" type="search" placeholder="Search by name or @username" value="${query}"></div><div id="mlist" class="stack">${list()}</div></div>`,
    mount(el, { rerender }) {
      const paint = () => { el.querySelector('#mlist').innerHTML = toHtml(list()); };
      const search = debounce(async () => { try { await load(); paint(); } catch (e) { toast(e.message); } }, 150);
      const onInput = (e) => { if (e.target.id === 'mq') { query = e.target.value; search(); } };
      el.addEventListener('input', onInput);
      const off = actions(el, {
        filter: (b) => busy(b, async () => { onlyFollowing = b.dataset.v === 'fol'; await load(); rerender(); }),
        follow: (b) => busy(b, async () => { await api.members.follow(b.dataset.id, b.dataset.on === 'true'); await load(); rerender(); })
      });
      return () => { off(); el.removeEventListener('input', onInput); };
    }
  };
}
