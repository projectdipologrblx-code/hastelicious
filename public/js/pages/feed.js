import { html, attr } from '../lib/html.js';
import { actions } from '../lib/dom.js';
import { api } from '../services/index.js';
import { LIMITS } from '../lib/constants.js';
import { avatar } from '../components/avatar.js';
import { roomCard, suggestedCard, loadSuggested } from '../components/community.js';
import { createPostController } from '../components/post-controller.js';
import { createPager } from '../lib/paginate.js';
import { busy, moreButton } from '../components/states.js';
import { emptyState } from '../components/ui.js';
import { toast } from '../components/toast.js';
const drafts = new Map(); // per member, memory only
export default async function feed({ user: me, query }) {
  const pager = createPager((q) => api.posts.page(q), 15);
  await pager.more();
  const [suggested, mine] = await Promise.all([loadSuggested(), api.members.get(me.id).catch(() => null)]);
  let draft = drafts.get(me.id) || '';
  const ctl = createPostController({ posts: () => pager.items, replace: pager.replace, remove: pager.remove, me: () => me });
  return {
    title: 'Home',
    view: () => html`<div class="stack"><div class="page-head"><h1>Home</h1><p class="mu">The latest from the community, newest first.</p></div><div class="feed"><section class="composer" aria-label="New post">${avatar(me, 44)}<div class="pmain"><textarea class="in" id="composer" maxlength="${LIMITS.post}" placeholder="Share a thought with the community…" aria-label="Write a post (text only)">${draft}</textarea><div class="row"><small>Text only</small><small class="sp" id="composer-count">${draft.length}/${LIMITS.post}</small><button class="btn sm" data-a="post" ${attr('disabled', !draft.trim())}>Post</button></div></div></section>${pager.items.map((p) => ctl.render(p))}</div>${moreButton(pager, 'Load more posts')}${pager.done ? emptyState(pager.items.length ? 'You’re all caught up.' : 'No posts yet. Share the first thought.') : ''}</div>`,
    aside: () => html`${mine ? html`<a class="card me-card" href="/user/${me.id}"><div class="sky"></div><div class="stack">${avatar(me, 56)}<b>${me.displayName}</b><div class="stats"><span><b>${mine.stats.followers}</b><small>Followers</small></span><span><b>${mine.stats.following}</b><small>Following</small></span></div></div></a>` : ''}${roomCard()}${suggestedCard(suggested)}`,
    mount(el, { rerender }) {
      const offP = ctl.attach(el, rerender);
      const offA = actions(el, {
        post: (b) => busy(b, async () => { pager.add([await api.posts.create({ body: draft })], true); draft = ''; drafts.delete(me.id); rerender(); toast('Posted'); }),
        more: (b) => busy(b, async () => { const [first] = await pager.more(); rerender(); ctl.focus(first); })
      });
      const onKey = (e) => { if (e.target.id === 'composer' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) el.querySelector('[data-a=post]').click(); };
      el.addEventListener('keydown', onKey);
      const onInput = (e) => { if (e.target.id !== 'composer') return; draft = e.target.value; drafts.set(me.id, draft); el.querySelector('#composer-count').textContent = `${draft.length}/${LIMITS.post}`; el.querySelector('[data-a=post]').disabled = !draft.trim(); };
      el.addEventListener('input', onInput);
      // Arrived through “Write a post” from another page: put the cursor in the composer, then clean the address.
      if (query.has('compose')) { history.replaceState(null, '', '/'); query.delete('compose'); setTimeout(() => el.querySelector('#composer')?.focus(), 0); }
      return () => { offP(); offA(); el.removeEventListener('input', onInput); el.removeEventListener('keydown', onKey); };
    }
  };
}
