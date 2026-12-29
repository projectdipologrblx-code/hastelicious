/**
 * Real API adapter: implements the contract in ./contract.js against the Worker's /api/* endpoints (D1-backed).
 * Authentication is an HttpOnly session cookie set by the server; this code never sees or stores tokens or hashes.
 * Chat, reporting and owner statistics belong to later phases and reject with a clear message instead of faking data.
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
  let message = data?.message || 'Something went wrong. Please try again.';
  if (res.status === 429 && data?.retryAfter) {
    const m = Math.ceil(data.retryAfter / 60);
    message += m > 1 ? ` (try again in about ${m} minutes)` : ' (try again in a minute)';
  }
  const err = new Error(message);
  err.status = res.status; err.code = data?.error; err.field = data?.field;
  throw err;
}

const later = (what) => async () => { throw new Error(`${what} isn’t available yet.`); };
const enc = encodeURIComponent;

export function createHttpAdapter() {
  return {
    isMock: false,
    // Which later-phase areas have a working back end. Flip when the API stops answering 501.
    features: { chat: false, reports: false, stats: false },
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
    // Later phases: Phase 4 (chat), Phase 5 (reporting back end, owner inbox/statistics).
    chat: { room: later('Community chat'), messages: later('Community chat'), members: later('Community chat'), send: later('Community chat') },
    reports: { create: later('Reporting'), list: later('The report inbox'), get: later('The report inbox'), update: later('The report inbox'), counts: later('The report inbox') },
    stats: { overview: later('The owner dashboard') }
  };
}
