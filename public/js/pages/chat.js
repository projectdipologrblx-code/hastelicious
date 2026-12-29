import { unavailable } from '../components/unavailable.js';
import { html, attr } from '../lib/html.js';
import { actions } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { api } from '../services/index.js';
import { num } from '../lib/number.js';
import { timeEl, dayLabel, formatMonthYear } from '../lib/time.js';
import { avatar } from '../components/avatar.js';
import { nameWithBadge } from '../components/user.js';
import { note } from '../components/ui.js';
import { openDialog } from '../components/dialog.js';
import { openReportDialog } from '../components/report-dialog.js';
import { busy } from '../components/states.js';
import { toast } from '../components/toast.js';
export default async function chat({ user: me }) {
  if (!api.features.chat) return unavailable('Chat', 'The Common Room', 'A shared room for live conversation. The room will stay, while messages fade after a short while and are not kept in the main database.');
  const [room, initial, members] = await Promise.all([api.chat.room(), api.chat.messages(), api.chat.members()]);
  let messages = initial, draft = '';
  const memberList = () => members.map((u) => html`<a class="row" href="/user/${u.id}" style="flex-wrap:nowrap">${avatar(u, 30)}<span style="flex:1;min-width:0"><b>${nameWithBadge(u)}</b></span><span class="${u.online ? 'on-dot' : 'off-dot'}" role="img" aria-label="${u.online ? 'online' : 'offline'}"></span></a>`);
  const message = (m, i, n) => html`<div class="msg${i < n / 3 ? ' old2' : i < (2 * n) / 3 ? ' old1' : ''}${m.author.id === me.id ? ' me' : ''}"><a href="/user/${m.author.id}">${avatar(m.author, 34)}</a><div class="bd"><small><b>${nameWithBadge(m.author)}</b> ${timeEl(m.createdAt)}</small><div class="bub"><p>${m.body}</p></div></div>${m.author.id !== me.id ? html`<button class="ib rb" style="min-width:36px;min-height:36px" data-a="report" data-id="${m.id}" aria-label="Report this message">${icon('flag')}</button>` : ''}</div>`;
  const feed = () => { let last = ''; return messages.map((m, i) => { const d = dayLabel(m.createdAt), head = d !== last ? html`<span class="day">${d}</span>` : ''; last = d; return html`${head}${message(m, i, messages.length)}`; }); };
  return {
    title: 'Chat', keepScroll: true,
    view: () => html`<section class="card chat"><div class="ct"><div class="chh"><div class="tt"><b># ${room.name}</b><small>${num(room.memberCount)} members · ${num(room.onlineCount)} online</small></div><button class="btn sm mute mlbtn" data-a="members" aria-label="Room members">${icon('users')}<span class="lb"> Members</span></button><button class="btn sm mute" data-a="info" aria-label="Room info">${icon('info')}<span class="lb"> Info</span></button></div>
<div style="padding:10px 12px 0">${note('lock', 'Messages here fade away and aren’t kept in any database. The room stays; the words don’t.')}</div>
<div class="msgs" id="msgs" tabindex="0" aria-label="Chat messages">${messages.length ? feed() : html`<p class="empty">It’s quiet. Say hello.</p>`}</div>
<div class="cin"><label class="vh" for="chat-input">Message</label><input class="in" id="chat-input" autocomplete="off" placeholder="Message ${room.name}…" value="${draft}"><button class="btn" data-a="send" aria-label="Send message">${icon('send')}</button></div></div><aside class="ml" aria-label="Room members"><b>Members</b>${memberList()}</aside></section>`,
    afterRender(el) { const m = el.querySelector('#msgs'); m.scrollTop = m.scrollHeight; },
    mount(el, { rerender }) {
      const off = actions(el, {
        send: (b) => draft.trim() && busy(b, async () => { const m = await api.chat.send(draft); if (!messages.some((x) => x.id === m.id)) messages.push(m); draft = ''; rerender(); el.querySelector('#chat-input').focus(); }),
        members: () => openDialog({ title: 'Room members', render: () => html`<div class="stack">${memberList()}</div>` }),
        info: () => openDialog({ title: room.name, render: () => html`<p>${room.description}</p>${note('lock', html`<b>Ephemeral by design.</b> The room and its member list persist, but message contents are only held briefly and then removed. They aren’t stored in the main database, logs or analytics. The exact expiry window is pending approval.`)}<div class="row"><div><b>${num(room.memberCount)}</b><br><small>Members</small></div><div><b>${formatMonthYear(room.createdAt)}</b><br><small>Created</small></div></div>${note('flag', 'See something wrong? Use the flag beside a message to report it privately.')}` }),
        report: (b) => { const m = messages.find((x) => x.id === b.dataset.id); openReportDialog({ type: 'chat_behavior', id: m.id, label: `Chat behavior · @${m.author.username}`, excerpt: 'Only this one message, its sender and time are meant to be attached. Evidence capture isn’t active yet.' }); }
      });
      const onInput = (e) => { if (e.target.id === 'chat-input') draft = e.target.value; };
      const onKey = (e) => { if (e.key === 'Enter' && e.target.id === 'chat-input') el.querySelector('[data-a=send]').click(); };
      el.addEventListener('input', onInput); el.addEventListener('keydown', onKey);
      return () => { off(); el.removeEventListener('input', onInput); el.removeEventListener('keydown', onKey); };
    }
  };
}
