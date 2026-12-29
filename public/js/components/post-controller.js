import { toHtml } from '../lib/html.js';
import { actions } from '../lib/dom.js';
import { api } from '../services/index.js';
import { postCard, postDomId } from './post-card.js';
import { openReportDialog } from './report-dialog.js';
import { openReactionsDialog } from './reactions-dialog.js';
import { createPager } from '../lib/paginate.js';
import { openDialog, closeDialog } from './dialog.js';
import { html } from '../lib/html.js';
import { busy } from './states.js';
import { toast } from './toast.js';
/**
 * Shared behavior for post cards (feed, profile): reactions, comments, replies, reports.
 * The host view owns the posts array; it passes `posts()` and `replace(post)`.
 */
export function createPostController({ posts, replace, remove, me }) {
  const ui = { open: new Set(), rep: new Set(), editing: new Set(), replyTo: null, drafts: {}, comments: new Map() };
  const pagerFor = (id) => { if (!ui.comments.has(id)) ui.comments.set(id, createPager((q) => api.comments.page({ ...q, postId: id }), 10)); return ui.comments.get(id); };
  const load = async (id) => { const p = pagerFor(id), job = p.more(); draw(id); await job; draw(id); };
  const byId = (id) => posts().find((p) => p.id === id);
  const draw = (id) => { const p = byId(id), e = document.getElementById(postDomId(id)); if (!p || !e) return;
    const f = e.contains(document.activeElement) ? { ...document.activeElement.dataset } : null;
    e.outerHTML = toHtml(postCard(p, ui, me()));
    if (f?.dr) document.querySelector(`#${postDomId(id)} [data-dr="${f.dr}"]`)?.focus({ preventScroll: true });
    if (f?.a) document.querySelector(`#${postDomId(id)} [data-a="${f.a}"]${f.id ? `[data-id="${f.id}"]` : ''}`)?.focus({ preventScroll: true }); };
  const run = async (fn) => { try { await fn(); } catch (e) { toast(e.message || 'Something went wrong.'); } };
  const closePickers = () => document.querySelectorAll('.picker.open').forEach((p) => p.classList.remove('open'));
  const closeMenus = () => document.querySelectorAll('.menu .pop:not([hidden])').forEach((p) => { p.hidden = true; p.previousElementSibling.setAttribute('aria-expanded', 'false'); });
  async function addComment(postId, parentId, body) {
    const c = await api.comments.add({ postId, parentId, body });
    const pager = pagerFor(postId), list = pager.items;
    if (parentId) { const par = list.find((x) => x.id === parentId); if (!par.replies.some((r) => r.id === c.id)) par.replies.push(c); } else pager.add([c]);
    const p = byId(postId); replace({ ...p, commentCount: p.commentCount + 1 });
  }
  const findComment = (postId, id) => { let f; (ui.comments.get(postId)?.items || []).forEach((c) => { if (c.id === id) f = c; c.replies.forEach((r) => { if (r.id === id) f = r; }); }); return f; };
  function confirmDelete(id, root, rerender) {
    const d = openDialog({ title: 'Delete this post?', render: () => html`<p>It will be removed from the feed for everyone. This can’t be undone.</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-close>Cancel</button><button class="btn" data-a="confirm">Delete post</button></div>` });
    d.listen('click', (e) => {
      const b = e.target.closest('[data-a=confirm]'); if (!b) return;
      busy(b, async () => { await api.posts.remove(id); remove(id); closeDialog(); toast('Post deleted'); if (rerender) { rerender(); root.focus({ preventScroll: true }); } else document.getElementById(postDomId(id))?.remove(); });
    });
  }
  function attach(root, rerender) {
    const off = actions(root, {
      pe(el) { const id = el.dataset.id; ui.editing.add(id); ui.drafts['e' + id] = byId(id).body; draw(id); document.getElementById(`edit-${id}`)?.focus(); },
      pc(el) { const id = el.dataset.id; ui.editing.delete(id); delete ui.drafts['e' + id]; draw(id); document.querySelector(`#${postDomId(id)} [data-a="menu"]`)?.focus(); },
      menu(el) { const pop = el.nextElementSibling, was = !pop.hidden; closeMenus(); closePickers(); if (!was) { pop.hidden = false; el.setAttribute('aria-expanded', 'true'); pop.querySelector('button').focus(); } },
      ps: (el) => busy(el, async () => {
        const id = el.dataset.id, v = (ui.drafts['e' + id] || '').trim(); if (!v) throw new Error('A post can’t be empty.');
        replace(await api.posts.update(id, { body: v })); ui.editing.delete(id); delete ui.drafts['e' + id]; draw(id); toast('Post updated');
      }),
      pd: (el) => { closeMenus(); confirmDelete(el.dataset.id, root, rerender); },
      pick(el) { const pk = el.closest('.acts').querySelector('.picker'), was = pk.classList.contains('open'); closePickers(); if (!was) { pk.classList.add('open'); pk.querySelector('button').focus(); } },
      rx: (el) => run(async () => { const p = byId(el.dataset.id); replace(await api.posts.react(p.id, p.myReaction === el.dataset.k ? null : el.dataset.k)); draw(p.id); }),
      tc: (el) => run(async () => { const id = el.dataset.id; if (ui.open.has(id)) ui.open.delete(id); else ui.open.add(id); draw(id); if (ui.open.has(id) && !ui.comments.has(id)) await load(id); }),
      cmore: (el) => load(el.dataset.id),
      tr(el) { const id = el.dataset.id; if (ui.rep.has(id)) ui.rep.delete(id); else ui.rep.add(id); draw(el.dataset.p); },
      rto(el) { ui.replyTo = ui.replyTo === el.dataset.id ? null : el.dataset.id; draw(el.dataset.p); root.querySelector(`[data-dr="r${el.dataset.id}"]`)?.focus(); },
      cm: (el) => busy(el, async () => { const id = el.dataset.id, v = (ui.drafts['c' + id] || '').trim(); if (!v) return; await addComment(id, null, v); ui.drafts['c' + id] = ''; draw(id); }),
      rp: (el) => busy(el, async () => { const id = el.dataset.id, pid = el.dataset.p, v = (ui.drafts['r' + id] || '').trim(); if (!v) return; await addComment(pid, id, v); ui.drafts['r' + id] = ''; ui.replyTo = null; ui.rep.add(id); draw(pid); }),
      bd: (el) => openReactionsDialog(byId(el.dataset.id), me()),
      rep(el) {
        const { t, id, p: pid } = el.dataset;
        if (t === 'post') { const p = byId(id); openReportDialog({ type: 'post', id, label: `Post by @${p.author.username}`, excerpt: p.body.slice(0, 140) }); }
        else { const c = findComment(pid, id); if (c) openReportDialog({ type: 'comment', id, label: `Comment by @${c.author.username}`, excerpt: c.body.slice(0, 140) }); }
      }
    });
    const onInput = (e) => { if (e.target.dataset?.dr) ui.drafts[e.target.dataset.dr] = e.target.value; };
    const onKey = (e) => { if (e.key === 'Enter' && !e.isComposing && e.target.matches('input[data-dr]')) e.target.closest('.cf')?.querySelector('[data-a]')?.click(); if (e.key === 'Escape') { const open = e.target.closest('.picker.open'); closePickers(); open?.closest('.acts').querySelector('[data-a=pick]').focus(); const menu = e.target.closest('.menu'); closeMenus(); menu?.querySelector('[data-a=menu]').focus(); } };
    const onDoc = (e) => { if (!e.target.closest('.picker, [data-a=pick]')) closePickers(); if (!e.target.closest('.menu')) closeMenus(); };
    root.addEventListener('input', onInput); root.addEventListener('keydown', onKey); document.addEventListener('click', onDoc);
    return () => { off(); root.removeEventListener('input', onInput); root.removeEventListener('keydown', onKey); document.removeEventListener('click', onDoc); };
  }
  const focus = (p) => { const e = p && document.getElementById(postDomId(p.id)); if (e) { e.tabIndex = -1; e.focus({ preventScroll: true }); } };
  return { render: (p) => postCard(p, ui, me()), attach, focus };
}
