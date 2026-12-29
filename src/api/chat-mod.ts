/** Community Chat moderation. Grants no platform-wide authority. */
import type { Ctx } from "./types";
import { ApiError, json, readJson, str } from "../lib/http";
import { lookupSession, requireAuth, type Auth } from "../lib/session";
import { hit } from "../lib/ratelimit";
import { chatAccess } from "../lib/chat-access";
import { notifyRoom } from "./chat";
import type { Env } from "../env";

const deny = () => new ApiError(403, "forbidden", "You aren’t allowed to do that.");
const log = (env: Env, actor: number, target: number, what: string) =>
  env.DB.prepare("INSERT INTO moderation_events(id, event_type, category, actor_user_id, target_user_id, created_at) VALUES(?1, 'owner_action', ?2, ?3, ?4, ?5)").bind(crypto.randomUUID(), what, actor, target, new Date().toISOString());
const isStaff = async (env: Env, id: number) =>
  !!(await env.DB.prepare("SELECT 1 AS x FROM member_titles WHERE user_id = ?1 AND title_key = 'admin' UNION SELECT 1 FROM community_mods WHERE user_id = ?1 UNION SELECT 1 FROM owner_roles WHERE user_id = ?1").bind(id).first());
export const canModerateChat = async (env: Env, auth: Auth) => auth.isOwner || ((await isStaff(env, auth.user.id)) && (await chatAccess(env, auth.user.id)).send);

export async function setModerator(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  const id = Number(c.params.id);
  if (!auth.isOwner || id === auth.user.id) throw deny();
  const grant = (await readJson(c.request)).moderator === true;
  if (!(await c.env.DB.prepare("SELECT 1 AS x FROM users WHERE id = ?1 AND deleted_at IS NULL").bind(id).first())) throw new ApiError(404, "not_found", "That member doesn’t exist.");
  await c.env.DB.batch([
    grant
      ? c.env.DB.prepare("INSERT OR IGNORE INTO community_mods VALUES(?1, ?2, ?3)").bind(id, auth.user.id, new Date().toISOString())
      : c.env.DB.prepare("DELETE FROM community_mods WHERE user_id = ?1").bind(id),
    log(c.env, auth.user.id, id, grant ? "chat_mod_grant" : "chat_mod_revoke")
  ]);
  await notifyRoom(c.env); // badges refresh for open clients
  return json({ ok: true });
}

export async function moderate(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  if (!(await canModerateChat(c.env, auth))) throw deny();
  const b = await readJson(c.request), id = Number(b.userId), action = str(b, "action") ?? "";
  const minutes = Number(b.minutes), reason = (str(b, "reason") ?? "").trim();
  if (!["warn", "mute", "remove", "restore"].includes(action) || reason.length > 300 || (action === "warn" && !reason)) throw new ApiError(400, "validation_failed", "Check the action and reason.");
  if (action === "mute" && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440)) throw new ApiError(400, "validation_failed", "A mute lasts from 1 minute to 24 hours.");
  if (!(await c.env.DB.prepare("SELECT 1 AS x FROM users WHERE id = ?1 AND deleted_at IS NULL").bind(id).first())) throw new ApiError(404, "not_found", "That member doesn’t exist.");
  // Only the Owner may act on chat staff.
  if (id === auth.user.id || (!auth.isOwner && (await isStaff(c.env, id)))) throw deny();
  await hit(c.env, { key: `cm:${auth.user.id}`, max: 60, windowSec: 600 });
  const now = Date.now();
  const [col, value] = action === "warn" ? ["warning", reason] : action === "mute" ? ["muted_until", new Date(now + minutes * 60_000).toISOString()] : ["removed_at", action === "remove" ? new Date(now).toISOString() : null];
  await c.env.DB.batch([
    ...(action === "warn" ? [c.env.DB.prepare("INSERT INTO chat_warnings VALUES(?1, ?2, ?3, ?4, ?5)").bind(crypto.randomUUID(), id, reason, auth.user.id, new Date(now).toISOString())] : []),
    c.env.DB.prepare(`INSERT INTO chat_restrictions(user_id, ${col}) VALUES(?1, ?2) ON CONFLICT(user_id) DO UPDATE SET ${col} = ?2`).bind(id, value),
    log(c.env, auth.user.id, id, `chat_${action}${action === "mute" ? `:${minutes}m` : ""}${reason ? ` (${reason})` : ""}`)
  ]);
  await notifyRoom(c.env);
  return json({ ok: true });
}

/** The member's own warnings only; staff identity is not included. Uses the session alone so banned members can still read them. */
export async function myWarnings(c: Ctx): Promise<Response> {
  const s = await lookupSession(c.env, c.request, c.url);
  if (s.status !== "ok") throw new ApiError(401, "unauthenticated", "Please sign in.");
  const { results } = await c.env.DB.prepare("SELECT reason, issued_at AS issuedAt FROM chat_warnings WHERE user_id = ?1 ORDER BY issued_at DESC LIMIT 200").bind(s.auth.user.id).all();
  return json({ items: results });
}
