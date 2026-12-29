import { html, attr } from '../lib/html.js';
import { actions } from '../lib/dom.js';
import { api } from '../services/index.js';
import { LIMITS } from '../lib/constants.js';
import { avatar } from '../components/avatar.js';
import { userLink } from '../components/user.js';
import { createPostController } from '../components/post-controller.js';
import { createPager } from '../lib/paginate.js';
import { busy, moreButton } from '../components/states.js';
import { emptyState } from '../components/ui.js';
import { toast } from '../components/toast.js';
const drafts = new Map(); // per member, memory only
export default async function feed({ user: me }) {
  const pager = createPager((q) => api.posts.page(q), 15);
  await pager.more();
  const [suggested, mine] = await Promise.all([api.members.suggested().catch(() => []), api.members.get(me.id).catch(() => null)]);
  let draft = drafts.get(me.id) || '';
  const ctl = createPostController({ posts: () => pager.items, replace: pager.replace, remove: pager.remove, me: () => me });
  return {
    title: 'Home',
    view: () => html`<div class="stack"><section class="card stack" aria-label="New post"><div class="row" style="flex-wrap:nowrap;align-items:flex-start">${avatar(me)}<textarea class="in" id="composer" maxlength="${LIMITS.post}" placeholder="Share a thought with the community…" aria-label="Write a post (text only)">${draft}</textarea></div><div class="row"><small>Text only · no images</small><small class="sp" id="composer-count">${draft.length}/${LIMITS.post}</small><button class="btn sm" data-a="post" ${attr('disabled', !draft.trim())}>Post</button></div></section>${pager.items.map((p) => ctl.render(p))}${moreButton(pager, 'Load more posts')}${pager.done ? emptyState(pager.items.length ? 'You’re all caught up.' : 'No posts yet. Share the first thought.') : ''}</div>`,
    aside: () => html`${mine ? html`<a class="card me-card" href="/user/${me.id}"><div class="sky"></div><div class="stack">${avatar(me, 56)}<b>${me.displayName}</b><div class="stats"><span><b>${mine.stats.followers}</b><small>Followers</small></span><span><b>${mine.stats.following}</b><small>Following</small></span></div></div></a>` : ''}<section class="card stack"><h2>The Common Room</h2><p class="mu">Live conversation with messages that fade away. Not open yet.</p><a class="btn sm ghost" href="/chat">About the room</a></section>${suggested.length ? html`<section class="card stack"><h2>Suggested members</h2>${suggested.map((u) => userLink(u))}</section>` : ''}`,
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
      return () => { offP(); offA(); el.removeEventListener('input', onInput); el.removeEventListener('keydown', onKey); };
    }
  };
}
