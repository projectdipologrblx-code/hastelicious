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
export default async function feed({ user: me }) {
  const pager = createPager((q) => api.posts.page(q), 15);
  await pager.more();
  const suggested = await api.members.suggested();
  let draft = '';
  const ctl = createPostController({ posts: () => pager.items, replace: pager.replace, remove: pager.remove, me: () => me });
  return {
    title: 'Home',
    view: () => html`<div class="stack"><section class="card stack" aria-label="New post"><div class="row" style="flex-wrap:nowrap;align-items:flex-start">${avatar(me)}<textarea class="in" id="composer" maxlength="${LIMITS.post}" placeholder="Share a thought with the community…" aria-label="Write a post (text only)">${draft}</textarea></div><div class="row"><small>Text only · no images</small><small class="sp" id="composer-count">${draft.length}/${LIMITS.post}</small><button class="btn sm" data-a="post" ${attr('disabled', !draft.trim())}>Post</button></div></section>${pager.items.map((p) => ctl.render(p))}${moreButton(pager, 'Load more posts')}${pager.done ? emptyState(pager.items.length ? 'You’re all caught up.' : 'No posts yet. Share the first thought.') : ''}</div>`,
    aside: () => html`<section class="card stack"><h2>The Common Room</h2><p class="mu">A persistent room where messages fade away.</p><a class="btn sm ghost" href="/chat">Open chat</a></section>${suggested.length ? html`<section class="card stack"><h2>Suggested members</h2>${suggested.map((u) => userLink(u))}</section>` : ''}`,
    mount(el, { rerender }) {
      const offP = ctl.attach(el, rerender);
      const offA = actions(el, {
        post: (b) => busy(b, async () => { pager.add([await api.posts.create({ body: draft })], true); draft = ''; rerender(); toast('Posted'); }),
        more: (b) => busy(b, async () => { const [first] = await pager.more(); rerender(); ctl.focus(first); })
      });
      const onInput = (e) => { if (e.target.id !== 'composer') return; draft = e.target.value; el.querySelector('#composer-count').textContent = `${draft.length}/${LIMITS.post}`; el.querySelector('[data-a=post]').disabled = !draft.trim(); };
      el.addEventListener('input', onInput);
      return () => { offP(); offA(); el.removeEventListener('input', onInput); };
    }
  };
}
