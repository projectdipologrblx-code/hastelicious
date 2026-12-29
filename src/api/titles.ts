/** Title assignment. The actor, their authority and the target are all resolved from the database. */
import type { Ctx } from "./types";
import { ApiError, json } from "../lib/http";
import { requireAuth, type Auth } from "../lib/session";
import { hit } from "../lib/ratelimit";
import { orderTitles, TITLE_COLS } from "../lib/titles";
import { notifyRoom } from "./chat";

const KNOWN = ["owner", "admin", "star_creator", "vip", "content_creator", "member"];

/**
 * Which titles the actor may award or revoke on a target. Owner: Admin, Star Creator, VIP and Content Creator.
 * Admin: Star Creator only.
 * Nobody changes their own titles, and Admins cannot touch the Owner.
 */
export function manageableTitles(actor: Auth, target: { id: number; isOwner: boolean }): string[] {
  if (target.id === actor.user.id || target.isOwner) return [];
  if (actor.isOwner) return ["admin", "star_creator", "vip", "content_creator"];
  return actor.user.titles.includes("admin") ? ["star_creator"] : [];
}

async function change(c: Ctx, grant: boolean): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  const title = c.params.title;
  if (!KNOWN.includes(title)) throw new ApiError(400, "validation_failed", "That title doesn’t exist.");
  const forbidden = new ApiError(403, "forbidden", "You aren’t allowed to change that title.");
  if (!auth.isOwner && !auth.user.titles.includes("admin")) throw forbidden;
  if (!/^\d{1,7}$/.test(c.params.id)) throw new ApiError(404, "not_found", "That member doesn’t exist.");
  const id = Number(c.params.id);
  const row = await c.env.DB.prepare(`SELECT u.id, ${TITLE_COLS} FROM users u WHERE u.id = ?1 AND u.deleted_at IS NULL AND u.account_status = 'active'`)
    .bind(id)
    .first<{ id: number; titles: string | null; is_owner: number }>();
  if (!row) throw new ApiError(404, "not_found", "That member doesn’t exist.");
  if (!manageableTitles(auth, { id, isOwner: row.is_owner === 1 }).includes(title)) throw forbidden;
  await hit(c.env, { key: `w:${auth.user.id}`, max: 90, windowSec: 60 });

  const now = new Date().toISOString();
  const res = grant
    ? await c.env.DB.prepare("INSERT OR IGNORE INTO member_titles(user_id, title_key, granted_by, granted_at) VALUES(?1, ?2, ?3, ?4)").bind(id, title, auth.user.id, now).run()
    : await c.env.DB.prepare("DELETE FROM member_titles WHERE user_id = ?1 AND title_key = ?2").bind(id, title).run();
  if (res.meta.changes > 0) {
    // moderation_events only allows 'owner_action' for staff actions; actor_user_id records who really acted (Owner or Admin).
    await c.env.DB.prepare("INSERT INTO moderation_events(id, event_type, category, actor_user_id, target_user_id, created_at) VALUES(?1, 'owner_action', ?2, ?3, ?4, ?5)")
      .bind(crypto.randomUUID(), `${grant ? "title_grant" : "title_revoke"}:${title}`, auth.user.id, id, now)
      .run();
    await notifyRoom(c.env);
  }
  const after = await c.env.DB.prepare(`SELECT ${TITLE_COLS} FROM users u WHERE u.id = ?1`).bind(id).first<{ titles: string | null; is_owner: number }>();
  return json({ ok: true, titles: orderTitles(after?.titles ?? null, after?.is_owner ?? 0) });
}

export const grantTitle = (c: Ctx): Promise<Response> => change(c, true);
export const revokeTitle = (c: Ctx): Promise<Response> => change(c, false);
