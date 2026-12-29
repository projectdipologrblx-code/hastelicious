import { html } from '../lib/html.js';
import { actions } from '../lib/dom.js';
import { api } from '../services/index.js';
import { icon } from '../lib/icons.js';
import { formatMonthYear } from '../lib/time.js';
import { avatar } from '../components/avatar.js';
import { nameWithBadge } from '../components/user.js';
import { roomCard, suggestedCard, loadSuggested } from '../components/community.js';
import { titleList, titleLabel } from '../components/badges.js';
import { openDialog, closeDialog } from '../components/dialog.js';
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
  const suggested = (await loadSuggested()).filter((u) => u.id !== info.user.id);
  const ctl = createPostController({ posts: () => pager.items, replace: pager.replace, remove: (id) => { pager.remove(id); info.stats.posts = Math.max(0, info.stats.posts - 1); }, me: () => me });
  const stat = (v, l) => html`<span><b>${v}</b><small>${l}</small></span>`;
  return {
    title: info.user.displayName,
    aside: () => html`${roomCard()}${suggestedCard(suggested)}`,
    view: () => { const u = info.user; return html`<div class="stack"><section class="hero" aria-label="Profile"><div class="banner"><a class="ib back" href="/members" aria-label="Back to Explore">${icon('back')}</a></div><div class="hbody">
<div class="prof">${avatar(u, 104)}<div class="sp row">${info.isSelf ? html`<a class="btn sm ghost" href="/settings/profile">Edit profile</a>` : html`<button class="btn sm ${info.isFollowing ? 'ghost' : ''}" data-a="follow" aria-pressed="${info.isFollowing}">${info.isFollowing ? 'Following' : 'Follow'}</button>${!api.features.reports ? '' : html`<button class="ib" data-a="reportUser" aria-label="Report this member">${icon('flag')}</button>`}`}</div></div>
<div><h1>${nameWithBadge(u)}</h1><small>@${u.username} · Member #${u.id}</small></div>${u.bio ? html`<p class="bio">${u.bio}</p>` : info.isSelf ? html`<p class="mu">No bio yet. <a class="inline" href="/settings/profile">Add one</a>.</p>` : ''}${titleList(u)}
<div class="stats">${stat(num(info.stats.posts), info.stats.posts === 1 ? 'Post' : 'Posts')}${stat(num(info.stats.followers), info.stats.followers === 1 ? 'Follower' : 'Followers')}${stat(num(info.stats.following), 'Following')}<span class="joined">${icon('clock')} Joined ${formatMonthYear(u.joinedAt)}</span></div>
${info.manageableTitles.length ? html`<div class="row manage"><small>Manage titles</small>${info.manageableTitles.map((t) => html`<button class="btn sm mute" data-a="title" data-t="${t}">${u.titles.includes(t) ? 'Remove' : 'Give'} ${titleLabel(t)}</button>`)}</div>` : ''}
${u.verified ? note('shield', 'Verified is recognition of Haste’s official account. It does not give owner or moderator authority.') : ''}</div></section>
<h2 class="section">Posts</h2>${pager.items.length ? html`<div class="feed">${pager.items.map((p) => ctl.render(p))}</div>` : ''}${moreButton(pager, 'Load more posts')}${pager.done && !pager.items.length ? emptyState(info.isSelf ? 'You haven’t posted yet.' : 'No posts yet.') : ''}</div>`; },
    mount(el, { rerender }) {
      const offP = ctl.attach(el, rerender);
      const off = actions(el, {
        follow: (b) => busy(b, async () => { await api.members.follow(info.user.id, !info.isFollowing); info = await api.members.get(info.user.id); rerender(); }),
        title: (b) => {
          const t = b.dataset.t, on = !info.user.titles.includes(t), verb = on ? 'Give' : 'Remove';
          const d = openDialog({ title: `${verb} ${titleLabel(t)}`, render: () => html`<div class="stack"><p>${verb} the ${titleLabel(t)} title ${on ? 'to' : 'from'} @${info.user.username}?</p><div class="row"><button class="btn" data-a="confirm">${verb} title</button><button class="btn ghost" data-close>Cancel</button></div></div>` });
          d.listen('click', (e) => {
            const c = e.target.closest('[data-a=confirm]');
            if (c) busy(c, async () => {
              await api.titles.set(info.user.id, t, on);
              info = await api.members.get(info.user.id);
              closeDialog(); rerender(); toast(`${titleLabel(t)} ${on ? 'given' : 'removed'}.`);
            });
          });
        },
        more: (b) => busy(b, async () => { const [first] = await pager.more(); rerender(); ctl.focus(first); }),
        reportUser: () => openReportDialog({ type: 'user', id: String(info.user.id), label: `Member @${info.user.username}`, excerpt: info.user.bio.slice(0, 140) })
      });
      return () => { offP(); off(); };
    }
  };
}
