/**
 * Community Chat API: one permanent room. D1 holds room and membership metadata only; message bodies live in the
 * ChatRoom Durable Object and are never written to D1 or logged.
 */
import { chatAccess } from "../lib/chat-access";
import type { Ctx } from "./types";
import type { Env } from "../env";
import { ApiError, assertSameOrigin, json, readJson } from "../lib/http";
import { requireAuth, toPublicUser, type PublicUser } from "../lib/session";
import { hit } from "../lib/ratelimit";
import { validBody } from "../lib/validate";
import { TITLE_COLS } from "../lib/titles";

export const CHAT_MAX_LENGTH = 1000;

interface Room { id: string; created_at: string; room_status: string }
interface UserRow { id: number; username: string; is_verified: number; display_name: string; avatar_key: string; titles: string | null; is_owner: number }
interface Stored { id: string; authorId: number; body: string; createdAt: string }

const USER_SELECT = `SELECT u.id, u.username, u.is_verified, pr.display_name, pr.avatar_key, ${TITLE_COLS}
  FROM users u JOIN profiles pr ON pr.user_id = u.id`;

async function findRoom(env: Env): Promise<Room> {
  const room = await env.DB.prepare("SELECT id, created_at, room_status FROM chat_rooms ORDER BY (room_key = 'community') DESC, created_at, id LIMIT 1").first<Room>();
  if (!room || room.room_status !== "active") throw new ApiError(503, "chat_closed", "Community Chat isn’t open right now.");
  return room;
}

const stub = (env: Env, roomId: string) => env.CHAT_ROOMS.get(env.CHAT_ROOMS.idFromName(roomId));
const ROOM_URL = "https://chat-room";

async function online(env: Env, roomId: string): Promise<Set<number>> {
  const res = await stub(env, roomId).fetch(`${ROOM_URL}/presence`);
  return new Set(((await res.json()) as { online: number[] }).online);
}

/** Records membership the first time a signed-in member opens the room. */
const join = (env: Env, roomId: string, userId: number) =>
  env.DB.prepare(
    `INSERT INTO chat_members(room_id, user_id, joined_at, last_active_at) VALUES(?1, ?2, ?3, ?3)
     ON CONFLICT(room_id, user_id) DO UPDATE SET last_active_at = ?3`
  ).bind(roomId, userId, new Date().toISOString()).run();

/** Tells open clients to reload server state (titles changed). Never fails the calling request. */
export async function notifyRoom(env: Env): Promise<void> {
  try {
    const room = await findRoom(env);
    await stub(env, room.id).fetch(`${ROOM_URL}/refresh`, { method: "POST" });
  } catch {
    /* clients pick up the change on their next load */
  }
}

async function viewer(c: Ctx) {
  const auth = await requireAuth(c.env, c.request, c.url);
  const access = await chatAccess(c.env, auth.user.id);
  if (!access.view) throw new ApiError(403, "chat_removed", "You’ve been removed from Community Chat until a staff member restores you.");
  return { auth, access };
}

export async function getRoom(c: Ctx): Promise<Response> {
  const { auth, access } = await viewer(c);
  const room = await findRoom(c.env);
  await join(c.env, room.id, auth.user.id);
  const count = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM chat_members m JOIN users u ON u.id = m.user_id AND u.deleted_at IS NULL AND u.account_status = 'active' WHERE m.room_id = ?1")
    .bind(room.id)
    .first<{ n: number }>();
  return json({
    name: "Community Chat",
    description: "The one shared room for everyone in Hastelicious.",
    createdAt: room.created_at,
    canSend: access.send,
    mutedUntil: access.mutedUntil,
    warning: access.warning,
    memberCount: count?.n ?? 0,
    onlineCount: (await online(c.env, room.id)).size
  });
}

export async function listChatMembers(c: Ctx): Promise<Response> {
  await viewer(c);
  const room = await findRoom(c.env);
  const here = await online(c.env, room.id);
  const rows = await c.env.DB.prepare(
    `${USER_SELECT} JOIN chat_members m ON m.user_id = u.id AND m.room_id = ?1
     WHERE u.deleted_at IS NULL AND u.account_status = 'active' ORDER BY m.last_active_at DESC, u.id LIMIT 200`
  )
    .bind(room.id)
    .all<UserRow>();
  const items = rows.results.map((r) => ({ ...toPublicUser(r), online: here.has(r.id) }));
  return json(items.sort((a, b) => Number(b.online) - Number(a.online)));
}

export async function listMessages(c: Ctx): Promise<Response> {
  await viewer(c);
  const room = await findRoom(c.env);
  const res = await stub(c.env, room.id).fetch(`${ROOM_URL}/messages`);
  const { messages } = (await res.json()) as { messages: Stored[] };
  // Authors are looked up at read time so badges always reflect current titles.
  const ids = [...new Set(messages.map((m) => m.authorId))];
  const authors = new Map<number, PublicUser>();
  for (let i = 0; i < ids.length; i += 90) {
    const part = ids.slice(i, i + 90);
    const rows = await c.env.DB.prepare(`${USER_SELECT} WHERE u.deleted_at IS NULL AND u.id IN (${part.map(() => "?").join(",")})`).bind(...part).all<UserRow>();
    for (const r of rows.results) authors.set(r.id, toPublicUser(r));
  }
  return json(messages.filter((m) => authors.has(m.authorId)).map((m) => ({ id: m.id, author: authors.get(m.authorId), body: m.body, createdAt: m.createdAt })));
}

export async function sendMessage(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  if (!(await chatAccess(c.env, auth.user.id)).send) throw new ApiError(403, "chat_restricted", "You can’t send messages right now.");
  const input = await readJson(c.request);
  const body = validBody(input.body, CHAT_MAX_LENGTH, "Messages");
  await hit(c.env, { key: `chat:${auth.user.id}`, max: 15, windowSec: 30 });
  const room = await findRoom(c.env);
  await join(c.env, room.id, auth.user.id);
  const message = { id: crypto.randomUUID(), author: auth.user, body, createdAt: new Date().toISOString() };
  const res = await stub(c.env, room.id).fetch(`${ROOM_URL}/messages`, { method: "POST", body: JSON.stringify(message) });
  if (res.status === 403) throw new ApiError(403, "chat_restricted", "You can’t send messages right now.");
  if (res.status === 409) throw new ApiError(409, "not_in_room", "You’re reconnecting to the room. Try again in a moment.");
  if (!res.ok) throw new ApiError(503, "chat_unavailable", "Your message couldn’t be sent. Please try again.");
  return json(message, 201);
}

/** WebSocket upgrade. Browsers don't apply CORS to sockets, so the Origin is checked explicitly. */
export async function openSocket(c: Ctx): Promise<Response> {
  assertSameOrigin(c.request, c.url);
  if (c.request.headers.get("Upgrade")?.toLowerCase() !== "websocket") throw new ApiError(426, "upgrade_required", "This address is for live chat connections.");
  const { auth } = await viewer(c);
  await hit(c.env, { key: `chatws:${auth.user.id}`, max: 30, windowSec: 60 });
  const room = await findRoom(c.env);
  await join(c.env, room.id, auth.user.id);
  // Built from scratch: nothing the browser sent can reach the room's identity headers.
  return stub(c.env, room.id).fetch(`${ROOM_URL}/socket`, { headers: { Upgrade: "websocket", "X-User-Id": String(auth.user.id), "X-Session-Id": auth.sessionId } });
}
