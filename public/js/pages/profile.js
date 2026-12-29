import { html } from '../lib/html.js';
import { actions } from '../lib/dom.js';
import { api } from '../services/index.js';
import { icon } from '../lib/icons.js';
import { formatMonthYear } from '../lib/time.js';
import { avatar } from '../components/avatar.js';
import { nameWithBadge } from '../components/user.js';
import { createPostController } from '../components/post-controller.js';
import { openReportDialog } from '../components/report-dialog.js';
import { note, emptyState } from '../components/ui.js';
import { createPager } from '../lib/paginate.js';
import { busy, moreButton } from '../components/states.js';
import { toast } from '../components/toast.js';
import { num } from '../lib/number.js';
export default async function profile({ params, user: me }) {
  let info = await api.members.get(params.id);
  if (!info) return (await import('./status.js')).notFound();
  const pager = createPager((q) => api.posts.page({ ...q, authorId: info.user.id }), 15);
  await pager.more();
  const ctl = createPostController({ posts: () => pager.items, replace: pager.replace, remove: (id) => { pager.remove(id); info.stats.posts = Math.max(0, info.stats.posts - 1); }, me: () => me });
  const stat = (v, l) => html`<span><b>${v}</b><small>${l}</small></span>`;
  return {
    title: info.user.displayName,
    view: () => { const u = info.user; return html`<div class="stack"><a class="lk" href="/members">${icon('back')} Members</a><section class="card stack"><div class="banner"></div>
<div class="prof">${avatar(u, 84)}<div class="sp row">${info.isSelf ? html`<a class="btn sm ghost" href="/settings/profile">Edit profile</a>` : html`<button class="btn sm ${info.isFollowing ? 'ghost' : ''}" data-a="follow" aria-pressed="${info.isFollowing}">${info.isFollowing ? 'Following' : 'Follow'}</button>${!api.features.reports ? '' : html`<button class="ib" data-a="reportUser" aria-label="Report this member">${icon('flag')}</button>`}`}</div></div>
<div><h1>${nameWithBadge(u)}</h1><small>@${u.username} · Member #${u.id}</small></div><p>${u.bio}</p>
${u.verified ? note('shield', 'Verified is recognition of Haste’s official account. It does not give owner or moderator authority.') : ''}
<div class="stats">${stat(num(info.stats.posts), 'Posts')}${stat(num(info.stats.followers), 'Followers')}${stat(num(info.stats.following), 'Following')}${stat(formatMonthYear(u.joinedAt), 'Joined')}</div></section>
${pager.items.map((p) => ctl.render(p))}${moreButton(pager, 'Load more posts')}${pager.done && !pager.items.length ? emptyState('No posts yet.') : ''}</div>`; },
    mount(el, { rerender }) {
      const offP = ctl.attach(el, rerender);
      const off = actions(el, {
        follow: (b) => busy(b, async () => { await api.members.follow(info.user.id, !info.isFollowing); info = await api.members.get(info.user.id); rerender(); }),
        more: (b) => busy(b, async () => { const [first] = await pager.more(); rerender(); ctl.focus(first); }),
        reportUser: () => openReportDialog({ type: 'user', id: String(info.user.id), label: `Member @${info.user.username}`, excerpt: info.user.bio.slice(0, 140) })
      });
      return () => { offP(); off(); };
    }
  };
}
