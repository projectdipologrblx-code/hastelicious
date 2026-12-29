import { html } from '../lib/html.js';
import { REACTIONS, reactionEmoji } from '../lib/constants.js';
import { num } from '../lib/number.js';
import { api } from '../services/index.js';
import { openDialog } from './dialog.js';
import { avatar } from './avatar.js';
import { nameWithBadge } from './user.js';
import { segmented } from './ui.js';
import { toast } from './toast.js';
export async function openReactionsDialog(post, me) {
  let data;
  try { data = await api.posts.reactions(post.id); } catch (e) { return toast(e.message); }
  let tab = 'all';
  const rows = () => (tab === 'all' ? Object.entries(data.byType).flatMap(([k, v]) => v.users.slice(0, 2).map((u) => [u, k])) : (data.byType[tab]?.users || []).map((u) => [u, tab]));
  const shown = () => (tab === 'all' ? data.total : data.byType[tab]?.count || 0);
  const d = openDialog({
    title: 'Reactions',
    render: () => html`${segmented({ label: 'Reaction type', active: tab, action: 'tab', items: [{ key: 'all', label: `All ${num(data.total)}` }, ...REACTIONS.filter((r) => data.byType[r.key]).map((r) => ({ key: r.key, label: `${r.emoji} ${num(data.byType[r.key].count)}` }))] })}
<div class="stack">${data.mine && (tab === 'all' || tab === data.mine) ? html`<div class="row">${avatar(me, 34)}<b>You</b><span class="sp">${reactionEmoji(data.mine)}</span></div>` : ''}${rows().map(([u, k]) => html`<a class="row" href="/user/${u.id}">${avatar(u, 34)}<b>${nameWithBadge(u)}</b><span class="sp">${reactionEmoji(k)}</span></a>`)}<small>Showing a sample of ${num(shown())}.</small></div>`
  });
  d.listen('click', (e) => { const b = e.target.closest('[data-a=tab]'); if (b) { tab = b.dataset.v; d.redraw(); } if (e.target.closest('a[href]')) d.close(); });
}
