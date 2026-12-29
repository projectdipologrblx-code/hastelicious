import type { Env } from "../env";

/** Read from D1 on every check, so it holds across tabs, reconnects and restarts. Viewing and sending are separate. */
export async function chatAccess(env: Env, userId: number) {
  const now = new Date().toISOString();
  const active = (kind: string) => `EXISTS(SELECT 1 FROM sanctions WHERE user_id = ?1 AND kind = '${kind}' AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?2))`;
  const r = await env.DB.prepare(
    `SELECT ${active("ban")} AS banned, ${active("softban")} AS softbanned, c.muted_until, c.removed_at, c.warning
     FROM (SELECT 1) LEFT JOIN chat_restrictions c ON c.user_id = ?1`
  ).bind(userId, now).first<{ banned: number; softbanned: number; muted_until: string | null; removed_at: string | null; warning: string | null }>();
  const view = !r?.banned && !r?.removed_at;
  const mutedUntil = r?.muted_until && r.muted_until > now ? r.muted_until : null;
  return { view, send: view && !r?.softbanned && !mutedUntil, mutedUntil, warning: r?.warning ?? null };
}
