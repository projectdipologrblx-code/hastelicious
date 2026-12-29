import { api } from '../services/index.js';
import { html, attr } from '../lib/html.js';
import { icon } from '../lib/icons.js';
import { REACTIONS, reactionEmoji, LIMITS } from '../lib/constants.js';
import { num } from '../lib/number.js';
import { timeEl } from '../lib/time.js';
import { avatar } from './avatar.js';
import { nameWithBadge } from './user.js';
import { skeleton, moreButton } from './states.js';
const rank = (k) => REACTIONS.findIndex((r) => r.key === k);
export const postDomId = (id) => `post-${id}`;
function commentItem(c, post, ui, me, isReply = false) {
  const open = ui.rep.has(c.id);
  return html`<li class="cm"><a href="/user/${c.author.id}">${avatar(c.author, 32)}</a><div class="cb">
<div class="cbody"><a class="nm" href="/user/${c.author.id}">${nameWithBadge(c.author)}</a><p>${c.body}</p></div>
<div class="ca">${timeEl(c.createdAt)}${isReply ? '' : html`<button class="lk" data-a="rto" data-p="${post.id}" data-id="${c.id}">Reply</button>`}${api.features.reports && c.author.id !== me.id ? html`<button class="lk" data-a="rep" data-t="comment" data-p="${post.id}" data-id="${c.id}">Report</button>` : ''}</div>
${!isReply && c.replies.length ? html`<button class="lk" data-a="tr" data-p="${post.id}" data-id="${c.id}" aria-expanded="${open}">${open ? 'Hide' : 'View'} ${c.replies.length} ${c.replies.length > 1 ? 'replies' : 'reply'}</button>` : ''}
${!isReply && (open || ui.replyTo === c.id) ? html`<ul class="cms">${open ? c.replies.map((r) => commentItem(r, post, ui, me, true)) : ''}${ui.replyTo === c.id ? html`<li class="cf">${avatar(me, 28)}<input class="in" data-dr="r${c.id}" value="${ui.drafts['r' + c.id] || ''}" placeholder="Reply to ${c.author.displayName}…" aria-label="Write a reply"><button class="btn sm" data-a="rp" data-p="${post.id}" data-id="${c.id}">Send</button></li>` : ''}</ul>` : ''}</div></li>`;
}
/** Shared post card. `ui` is the per-view UI state owned by createPostController. */
export function postCard(post, ui, me) {
  const top = Object.entries(post.reactions).filter((e) => e[1] > 0).sort((a, b) => b[1] - a[1] || rank(a[0]) - rank(b[0])).slice(0, 3);
  const total = Object.values(post.reactions).reduce((a, b) => a + b, 0);
  const editing = ui.editing.has(post.id), open = ui.open.has(post.id), mine = REACTIONS.find((r) => r.key === post.myReaction), list = ui.comments.get(post.id);
  const n = post.commentCount;
  const own = post.author.id === me.id;
  const href = `/user/${post.author.id}`;
  const menu = own ? (editing ? '' : html`<div class="menu"><button class="ib" type="button" data-a="menu" data-id="${post.id}" aria-expanded="false" aria-label="Post options">${icon('more')}</button><div class="pop" hidden><button type="button" data-a="pe" data-id="${post.id}">${icon('pen')} Edit post</button><button type="button" class="danger" data-a="pd" data-id="${post.id}">${icon('trash')} Delete post</button></div></div>`)
    : api.features.reports ? html`<button class="ib" data-a="rep" data-t="post" data-id="${post.id}" aria-label="Report this post">${icon('flag')}</button>` : '';
  return html`<article class="post" id="${postDomId(post.id)}" aria-label="Post by ${post.author.displayName}"><a class="pav" href="${href}" tabindex="-1" aria-hidden="true">${avatar(post.author, 44)}</a><div class="pmain">
<header class="ph"><div class="by"><a class="nm" href="${href}">${nameWithBadge(post.author)}</a><span class="meta">@${post.author.username} · ${timeEl(post.createdAt)}${post.editedAt ? ' · Edited' : ''}</span></div>${menu}</header>
${editing ? html`<div class="stack"><label class="vh" for="edit-${post.id}">Edit your post</label><textarea class="in" id="edit-${post.id}" data-dr="e${post.id}" maxlength="${LIMITS.post}">${ui.drafts['e' + post.id] ?? post.body}</textarea><div class="row"><small>Text only</small><span class="sp row"><button class="btn sm ghost" data-a="pc" data-id="${post.id}">Cancel</button><button class="btn sm" data-a="ps" data-id="${post.id}">Save</button></span></div></div>` : html`<p class="body ${post.body.length <= 90 && !post.body.includes('\n') ? 'short' : ''}">${post.body}</p>`}
<div class="acts"><div class="picker" role="group" aria-label="Choose a reaction">${REACTIONS.map((r) => html`<button type="button" data-a="rx" data-id="${post.id}" data-k="${r.key}" aria-pressed="${post.myReaction === r.key}" aria-label="${r.label}" title="${r.label}">${r.emoji}</button>`)}</div>
<button type="button" data-a="pick" aria-haspopup="true" class="act ${mine ? 'on' : ''}">${mine ? `${mine.emoji} ${mine.label}` : html`${icon('smile')} React`}</button><button type="button" class="act" data-a="tc" data-id="${post.id}" aria-expanded="${open}">${icon('comment')} ${n ? `${num(n)} ${n > 1 ? 'comments' : 'comment'}` : 'Comment'}</button>
${total ? html`<button class="sum" data-a="bd" data-id="${post.id}" aria-label="${total} reactions, open breakdown"><span class="em">${top.map((e) => html`<span>${reactionEmoji(e[0])}</span>`)}</span> ${num(total)}</button>` : ''}</div>
${open ? html`<ul class="cms">${list ? list.items.map((c) => commentItem(c, post, ui, me)) : ''}${!list || list.loading ? html`<li>${skeleton(1, 'Loading comments')}</li>` : html`<li class="stack">${list.done && !list.items.length ? html`<small>No comments yet. Start the conversation.</small>` : ''}${moreButton(list, 'Load more comments', 'cmore', post.id)}</li>`}<li class="cf">${avatar(me, 32)}<input class="in" data-dr="c${post.id}" value="${ui.drafts['c' + post.id] || ''}" placeholder="Write a comment…" aria-label="Write a comment"><button class="btn sm" data-a="cm" data-id="${post.id}">Send</button></li></ul>` : ''}</div></article>`;
}
