import { html, toHtml } from '../lib/html.js';
import { actions, debounce } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { api } from '../services/index.js';
import { num } from '../lib/number.js';
import { timeEl, dayLabel, formatMonthYear } from '../lib/time.js';
import { avatar } from '../components/avatar.js';
import { nameWithBadge } from '../components/user.js';
import { titlesOf, titleLabel } from '../components/badges.js';
import { note } from '../components/ui.js';
import { openDialog } from '../components/dialog.js';
import { openReportDialog } from '../components/report-dialog.js';
import { busy } from '../components/states.js';
import { toast } from '../components/toast.js';

const MAX_LENGTH = 1000; // mirrors the server limit
const STATUS = { connecting: 'Connecting…', reconnecting: 'Connection lost. Reconnecting…', offline: 'You’re offline. Messages can’t be sent.' };
let draft = ''; // survives leaving and returning to the page

export default async function chat({ user: me }) {
  let [room, messages, members] = await Promise.all([api.chat.room(), api.chat.messages(), api.chat.members()]);
  let status = 'connecting';

  const staff = (u) => { const t = titlesOf(u)[0]; return t === 'owner' || t === 'admin' ? html`<span class="staff ${t}">${titleLabel(t)}</span>` : ''; };
  const memberList = () => members.map((u) => html`<a class="row" href="/user/${u.id}" style="flex-wrap:nowrap">${avatar(u, 30)}<span style="flex:1;min-width:0"><b>${nameWithBadge(u)}</b></span><span class="${u.online ? 'on-dot' : 'off-dot'}" role="img" aria-label="${u.online ? 'online' : 'offline'}"></span></a>`);
  const counts = () => `${num(room.memberCount)} ${room.memberCount === 1 ? 'member' : 'members'} · ${num(members.filter((u) => u.online).length)} online`;
  const message = (m, prev) => {
    const grouped = prev && prev.author.id === m.author.id && new Date(m.createdAt) - new Date(prev.createdAt) < 5 * 60_000 && dayLabel(prev.createdAt) === dayLabel(m.createdAt);
    return html`<div class="msg${m.author.id === me.id ? ' me' : ''}${grouped ? ' grouped' : ''}">${grouped ? html`<span class="gap"></span>` : html`<a href="/user/${m.author.id}">${avatar(m.author, 34)}</a>`}<div class="bd">${grouped ? '' : html`<small><b>${nameWithBadge(m.author)}</b>${staff(m.author)} ${timeEl(m.createdAt)}</small>`}<div class="bub"><p>${m.body}</p></div></div>${api.features.reports && m.author.id !== me.id ? html`<button class="ib rb" style="min-width:36px;min-height:36px" data-a="report" data-id="${m.id}" aria-label="Report this message">${icon('flag')}</button>` : ''}</div>`;
  };
  const feed = () => messages.length ? messages.map((m, i) => {
    const prev = messages[i - 1], d = dayLabel(m.createdAt);
    return html`${!prev || dayLabel(prev.createdAt) !== d ? html`<span class="day">${d}</span>` : ''}${message(m, prev)}`;
  }) : html`<p class="empty">It’s quiet. Say hello.</p>`;

  return {
    title: 'Community Chat', keepScroll: true,
    view: () => html`<section class="card chat"><div class="ct"><div class="chh"><div class="tt"><h1>${room.name}</h1><small id="counts">${counts()}</small>${room.warning ? html`<small><a class="lk" href="/appeal">View your warnings</a></small>` : ''}${room.canSend ? '' : html`<small role="status">${room.mutedUntil ? `Muted until ${new Date(room.mutedUntil).toLocaleTimeString()}.` : 'You can read but not send messages right now.'}</small>`}</div><button class="btn sm mute mlbtn" data-a="members" aria-label="Room members">${icon('users')}<span class="lb"> Members</span></button><button class="btn sm mute" data-a="info" aria-label="Room info">${icon('info')}<span class="lb"> Info</span></button></div>
<div style="padding:10px 12px 0">${note('lock', 'Messages here are temporary. They’re removed 10 minutes after the last person leaves.')}</div>
<div class="msgs" id="msgs" tabindex="0" role="log" aria-label="Chat messages">${feed()}</div>
<p class="cstat" id="status" role="status">${STATUS[status] ?? ''}</p>
<div class="cin"><label class="vh" for="chat-input">Message</label><input class="in" id="chat-input" autocomplete="off" enterkeyhint="send" maxlength="${MAX_LENGTH}" placeholder="Message ${room.name}…" value="${draft}"><button class="btn" data-a="send" aria-label="Send message" ${status === 'open' ? '' : 'disabled'}>${icon('send')}</button></div></div><aside class="ml" aria-label="Room members"><b>Members</b><div class="stack" id="people">${memberList()}</div></aside></section>`,
    afterRender(el) { const m = el.querySelector('#msgs'); m.scrollTop = m.scrollHeight; },
    mount(el) {
      let dialog = null, gone = false, arrived = [];
      // Patch only what changed so the composer keeps its focus and caret.
      const paintMessages = (toEnd = false) => {
        const box = el.querySelector('#msgs');
        const stick = toEnd || box.scrollHeight - box.scrollTop - box.clientHeight < 80;
        const top = box.scrollTop;
        box.innerHTML = toHtml(feed());
        box.scrollTop = stick ? box.scrollHeight : top;
      };
      const paintPeople = () => {
        el.querySelector('#people').innerHTML = toHtml(memberList());
        el.querySelector('#counts').textContent = counts();
        if (dialog?.el.open && dialog.el.querySelector('[data-people]')) dialog.redraw();
      };
      const setStatus = (next) => {
        status = next;
        el.querySelector('#status').textContent = STATUS[next] ?? '';
        el.querySelector('[data-a=send]').disabled = next !== 'open';
      };
      const add = (m) => { if (!messages.some((x) => x.id === m.id)) { messages.push(m); paintMessages(m.author.id === me.id); } };
      const people = debounce(async () => {
        try { const [r, list] = await Promise.all([api.chat.room(), api.chat.members()]); if (gone) return; room = r; members = list; paintPeople(); } catch { /* next event retries */ }
      }, 250);
      // The server is authoritative: reload after (re)connecting, so expired messages disappear.
      const sync = async () => {
        arrived = [];
        try {
          const fresh = await api.chat.messages();
          if (gone) return;
          messages = [...fresh, ...arrived.filter((a) => !fresh.some((f) => f.id === a.id))];
          paintMessages();
        } catch (e) { if (!gone) toast(e.message); }
        people();
      };
      const disconnect = api.chat.connect((e) => {
        if (e.type === 'status') { setStatus(e.status); if (e.status === 'open') sync(); }
        else if (e.type === 'message') { arrived.push(e.message); add(e.message); }
        else if (e.type === 'presence') people();
        else if (e.type === 'refresh') sync();
      });
      const off = actions(el, {
        send: (b) => status === 'open' && draft.trim() && busy(b, async () => {
          const sent = draft, input = el.querySelector('#chat-input');
          const m = await api.chat.send(sent);
          if (draft === sent) { draft = ''; input.value = ''; }
          add(m); input.focus();
        }).then(() => { b.disabled = status !== 'open'; }),
        members: () => { dialog = openDialog({ title: 'Room members', render: () => html`<div class="stack" data-people>${memberList()}</div>` }); },
        info: () => { openDialog({ title: room.name, render: () => html`<p>${room.description}</p>${note('lock', html`<b>Temporary by design.</b> Messages stay while anyone is in the room. Ten minutes after the last person leaves, they’re removed. The room and member list remain, and message text is never kept in the main database.`)}<div class="row"><div><b>${num(room.memberCount)}</b><br><small>Members</small></div><div><b>${formatMonthYear(room.createdAt)}</b><br><small>Created</small></div></div>` }); },
        report: (b) => { const m = messages.find((x) => x.id === b.dataset.id); if (m) openReportDialog({ type: 'chat_behavior', id: m.id, label: `Chat behavior · @${m.author.username}`, excerpt: 'Only this one message, its sender and time are meant to be attached.' }); }
      });
      const onInput = (e) => { if (e.target.id === 'chat-input') draft = e.target.value; };
      const onKey = (e) => { if (e.key === 'Enter' && !e.isComposing && e.target.id === 'chat-input') { e.preventDefault(); el.querySelector('[data-a=send]').click(); } };
      el.addEventListener('input', onInput); el.addEventListener('keydown', onKey);
      return () => { gone = true; disconnect(); off(); el.removeEventListener('input', onInput); el.removeEventListener('keydown', onKey); };
    }
  };
}
