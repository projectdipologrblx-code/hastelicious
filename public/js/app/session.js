import { api } from '../services/index.js';
import { createStore } from '../lib/store.js';
/** role: 'out' | 'member' | 'owner'. UI gating only; the server enforces authorization. */
export const session = createStore({ user: null, role: 'out' });
/** One-shot message for the sign-in page after the server ended the session (expiry, revocation, password reset). */
export const sessionNotice = { expired: false };
export async function refreshSession() {
  const s = await api.auth.session();
  const next = { user: s?.user ?? null, role: s ? (s.isOwner ? 'owner' : 'member') : 'out' };
  const cur = session.get();
  if (cur.user?.id !== next.user?.id || cur.role !== next.role || cur.user?.displayName !== next.user?.displayName || cur.user?.username !== next.user?.username || cur.user?.avatarKey !== next.user?.avatarKey || String(cur.user?.titles) !== String(next.user?.titles)) session.set(next);
}
// The API adapter reports a 401 on a protected call: drop to signed-out; the router then shows the sign-in page.
addEventListener('hl:session-ended', (e) => {
  if (e.detail?.expired) sessionNotice.expired = true;
  if (session.get().user) session.set({ user: null, role: 'out' });
});
