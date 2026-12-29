/**
 * Real API adapter: implements the contract in ./contract.js against the Worker's /api/* endpoints (D1-backed).
 * Authentication is an HttpOnly session cookie set by the server; this code never sees or stores tokens or hashes.
 * Reporting and owner statistics belong to later phases and reject with a clear message instead of faking data.
 */
const OFFLINE = 'You’re offline. Reconnect and try again.';

/** Fired when the server says the session is gone, so the UI can return to sign-in (see app/session.js). */
const sessionEnded = (expired) => dispatchEvent(new CustomEvent('hl:session-ended', { detail: { expired } }));

async function call(method, path, { query, body } = {}) {
  const url = path + (query ? '?' + new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '')) : '');
  let res;
  try {
    res = await fetch(url, { method, credentials: 'same-origin', headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error(navigator.onLine === false ? OFFLINE : 'Couldn’t reach the server. Check your connection and try again.');
  }
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON error page */ }
  if (res.ok) return data;
  if (res.status === 401 && !path.startsWith('/api/auth/login')) sessionEnded(data?.error === 'session_expired');
  if (data?.error === 'account_banned' && location.pathname !== '/appeal') location.assign('/appeal');
  let message = data?.message || 'Something went wrong. Please try again.';
  if (res.status === 429 && data?.retryAfter) {
    const m = Math.ceil(data.retryAfter / 60);
    message += m > 1 ? ` (try again in about ${m} minutes)` : ' (try again in a minute)';
  }
  const err = new Error(message);
  err.status = res.status; err.code = data?.error; err.field = data?.field;
  throw err;
}

/**
 * Live room socket (receive only). Reconnects with backoff and pings every 30 s so the server knows we're still here.
 * Returns a function that leaves the room.
 */
function connectChat(onEvent) {
  let ws = null, left = false, delay = 1000, retry = 0, ping = 0, heard = 0;
  const open = () => {
    if (left) return;
    retry = 0;
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/chat/socket`);
    ws.onopen = () => {
      delay = 1000; heard = Date.now();
      ping = setInterval(() => { if (Date.now() - heard > 130000) ws.close(); else if (ws.readyState === 1) ws.send('ping'); }, 30000);
      onEvent({ type: 'status', status: 'open' });
    };
    ws.onmessage = (e) => {
      heard = Date.now();
      if (e.data === 'pong') return;
      try { onEvent(JSON.parse(e.data)); } catch { /* ignore malformed frames */ }
    };
    ws.onclose = () => {
      clearInterval(ping);
      if (left) return;
      onEvent({ type: 'status', status: navigator.onLine === false ? 'offline' : 'reconnecting' });
      // The HTTP call surfaces an ended session (401), which signs the member out.
      retry = setTimeout(async () => { try { await call('GET', '/api/chat/room'); } catch { /* try the socket anyway */ } open(); }, delay);
      delay = Math.min(delay * 2, 15000);
    };
  };
  const wake = () => { if (retry) { clearTimeout(retry); open(); } };
  addEventListener('online', wake);
  open();
  return () => { left = true; clearTimeout(retry); clearInterval(ping); removeEventListener('online', wake); ws?.close(1000); };
}

const later = (what) => async () => { throw new Error(`${what} isn’t available yet.`); };
const enc = encodeURIComponent;

export function createHttpAdapter() {
  return {
    isMock: false,
    // Which later-phase areas have a working back end. Flip when the API stops answering 501.
    features: { chat: true, reports: true, stats: false },
    auth: {
      async session() {
        const d = await call('GET', '/api/auth/session');
        if (!d.user) { if (d.expired) sessionEnded(true); return null; }
        return { user: d.user, isOwner: d.isOwner, hasRecoveryPin: d.hasRecoveryPin, pinNeedsPassword: d.pinNeedsPassword };
      },
      login: ({ username, password }) => call('POST', '/api/auth/login', { body: { username, password } }).then(() => {}),
      logout: () => call('POST', '/api/auth/logout', { body: {} }).then(() => {}),
      register: ({ username, displayName, password }) => call('POST', '/api/auth/register', { body: { username, displayName, password } }).then(() => {}),
      recoverBegin: ({ username }) => call('POST', '/api/auth/recover/begin', { body: { username } }).then(() => {}),
      recoverReset: ({ username, pin, newPassword }) => call('POST', '/api/auth/recover/reset', { body: { username, pin, newPassword } }).then(() => {}),
      setRecoveryPin: ({ pin, password }) => call('PUT', '/api/auth/recovery-pin', { body: { pin, password } }).then(() => {}),
      changePassword: ({ current, next }) => call('POST', '/api/auth/password', { body: { current, next } }).then(() => {})
    },
    posts: {
      page: ({ authorId, cursor, limit = 15 } = {}) => call('GET', '/api/posts', { query: { authorId, cursor, limit } }),
      create: ({ body }) => call('POST', '/api/posts', { body: { body } }),
      update: (id, { body }) => call('PATCH', `/api/posts/${enc(id)}`, { body: { body } }),
      remove: (id) => call('DELETE', `/api/posts/${enc(id)}`).then(() => {}),
      react: (id, key) => (key ? call('PUT', `/api/posts/${enc(id)}/reaction`, { body: { reaction: key } }) : call('DELETE', `/api/posts/${enc(id)}/reaction`)),
      reactions: (id) => call('GET', `/api/posts/${enc(id)}/reactions`)
    },
    comments: {
      page: ({ postId, cursor, limit = 10 }) => call('GET', `/api/posts/${enc(postId)}/comments`, { query: { cursor, limit } }),
      add: ({ postId, parentId, body }) => call('POST', `/api/posts/${enc(postId)}/comments`, { body: { body, parentId } })
    },
    members: {
      list: ({ query = '', followingOnly = false } = {}) => call('GET', '/api/members', { query: { query: query.trim(), following: followingOnly ? '1' : undefined } }),
      suggested: () => call('GET', '/api/members/suggested'),
      async get(id) {
        try { return await call('GET', `/api/members/${enc(id)}`); } catch (e) { if (e.status === 404) return null; throw e; }
      },
      follow: (id, on) => call(on ? 'PUT' : 'DELETE', `/api/members/${enc(id)}/follow`, on ? { body: {} } : undefined).then(() => {})
    },
    profile: {
      update: ({ displayName, username, bio, avatarKey }) => call('PATCH', '/api/profile', { body: { displayName, username, bio, avatarKey } })
    },
    titles: {
      set: (userId, title, on) => call(on ? 'PUT' : 'DELETE', `/api/members/${enc(userId)}/titles/${enc(title)}`, on ? { body: {} } : undefined)
    },
    chat: {
      room: () => call('GET', '/api/chat/room'),
      messages: () => call('GET', '/api/chat/messages'),
      members: () => call('GET', '/api/chat/members'),
      send: (body) => call('POST', '/api/chat/messages', { body: { body } }),
      connect: connectChat
    },
    // Later phase: Phase 5 (reporting back end, owner inbox/statistics).
    owner: {
      get: (view, params) => call('GET', `/api/owner/data/${view}?${new URLSearchParams(params)}`),
      adminTitle: (id, on) => call(on ? 'PUT' : 'DELETE', `/api/members/${encodeURIComponent(id)}/titles/admin`)
    },
    mod: {
      warnings: () => call('GET', '/api/chat/warnings/mine'),
      chat: (body) => call('POST', '/api/chat/moderation', { body }),
      setModerator: (id, body) => call('PUT', `/api/chat/moderators/${encodeURIComponent(id)}`, { body }),
      mine: () => call('GET', '/api/sanctions/mine'),
      appeal: (id, body) => call('POST', `/api/sanctions/${id}/appeal`, { body }),
      issue: (body) => call('POST', '/api/sanctions', { body }),
      appeals: () => call('GET', '/api/appeals'),
      decide: (id, body) => call('PATCH', `/api/appeals/${id}`, { body }),
      setAdmin: (id, body) => call('PUT', `/api/platform-admins/${encodeURIComponent(id)}`, { body })
    },
    reports: {
      create: (body) => call('POST', '/api/reports', { body }),
      list: (query) => call('GET', '/api/reports', { query }),
      get: (id) => call('GET', `/api/reports/${encodeURIComponent(id)}`),
      update: (id, body) => call('PATCH', `/api/reports/${encodeURIComponent(id)}`, { body }),
      counts: () => call('GET', '/api/reports/counts'),
      audit: () => call('GET', '/api/owner/audit')
    },
    stats: { overview: later('The owner dashboard') }
  };
}
