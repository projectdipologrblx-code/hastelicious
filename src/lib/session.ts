/**
 * Server-side sessions. The browser holds an opaque random token in an HttpOnly cookie; D1 holds only its
 * SHA-256 digest, so a database leak cannot be replayed as a login. Sessions have an absolute lifetime
 * (expires_at), an idle timeout (last_seen_at) and can be revoked (logout, password change/reset).
 */
import { assertNotSanctioned } from "./enforce";
import type { Env } from "../env";
import { ApiError, cookieName, readCookie, SESSION_MAX_AGE_SECONDS } from "./http";
import { newSessionToken, sha256Hex } from "./crypto";
import { orderTitles, TITLE_COLS, type Title } from "./titles";

const IDLE_TIMEOUT_MS = 14 * 24 * 60 * 60 * 1000;
const TOUCH_INTERVAL_MS = 60 * 60 * 1000;
const MAX_ACTIVE_SESSIONS = 10;

export interface PublicUser {
  id: number;
  username: string;
  displayName: string;
  avatarKey: string;
  verified: boolean;
  /** Highest first; ["member"] when no other title applies. */
  titles: Title[];
}

export interface Auth {
  user: PublicUser;
  isOwner: boolean;
  sessionId: string;
  sessionCreatedAt: string;
}

export type SessionLookup = { status: "ok"; auth: Auth } | { status: "none" } | { status: "expired" };

interface SessionRow {
  sid: string;
  token_created_at: string;
  expires_at: string;
  last_seen_at: string | null;
  revoked_at: string | null;
  user_id: number;
  username: string;
  account_status: string;
  is_verified: number;
  deleted_at: string | null;
  display_name: string;
  avatar_key: string;
  is_owner: number;
  titles: string | null;
}

export const toPublicUser = (r: { id: number; username: string; display_name: string; avatar_key: string; is_verified: number; titles: string | null; is_owner: number }): PublicUser => ({
  id: r.id,
  username: r.username,
  displayName: r.display_name,
  avatarKey: r.avatar_key,
  verified: r.is_verified === 1,
  titles: orderTitles(r.titles, r.is_owner)
});

export async function createSession(env: Env, userId: number): Promise<{ token: string; expiresAt: string }> {
  const token = newSessionToken();
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_MAX_AGE_SECONDS * 1000).toISOString();
  const nowIso = now.toISOString();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?1 AND (revoked_at IS NOT NULL OR expires_at <= ?2)").bind(userId, nowIso),
    env.DB.prepare("INSERT INTO sessions(id, user_id, token_hash, created_at, expires_at, last_seen_at) VALUES(?1, ?2, ?3, ?4, ?5, ?4)").bind(crypto.randomUUID(), userId, tokenHash, nowIso, expiresAt),
    // Keep at most MAX_ACTIVE_SESSIONS live sessions per account: revoke the oldest extras.
    env.DB.prepare(
      `UPDATE sessions SET revoked_at = ?2
       WHERE user_id = ?1 AND revoked_at IS NULL
         AND id NOT IN (SELECT id FROM sessions WHERE user_id = ?1 AND revoked_at IS NULL ORDER BY created_at DESC, id DESC LIMIT ${MAX_ACTIVE_SESSIONS})`
    ).bind(userId, nowIso)
  ]);
  return { token, expiresAt };
}

export async function lookupSession(env: Env, request: Request, url: URL): Promise<SessionLookup> {
  const token = readCookie(request, cookieName(url));
  if (!token || token.length > 200) return { status: "none" };
  const row = await env.DB.prepare(
    `SELECT s.id AS sid, s.created_at AS token_created_at, s.expires_at, s.last_seen_at, s.revoked_at,
            u.id AS user_id, u.username, u.account_status, u.is_verified, u.deleted_at,
            p.display_name, p.avatar_key,
            ${TITLE_COLS}
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     JOIN profiles p ON p.user_id = u.id
     WHERE s.token_hash = ?1`
  )
    .bind(await sha256Hex(token))
    .first<SessionRow>();
  if (!row) return { status: "expired" };
  const now = Date.now();
  const lastSeen = Date.parse(row.last_seen_at ?? row.token_created_at);
  if (row.revoked_at || Date.parse(row.expires_at) <= now || now - lastSeen > IDLE_TIMEOUT_MS) return { status: "expired" };
  if (row.account_status !== "active" || row.deleted_at) return { status: "expired" };
  if (now - lastSeen > TOUCH_INTERVAL_MS) {
    await env.DB.prepare("UPDATE sessions SET last_seen_at = ?2 WHERE id = ?1").bind(row.sid, new Date(now).toISOString()).run();
  }
  return {
    status: "ok",
    auth: {
      user: toPublicUser({ id: row.user_id, username: row.username, display_name: row.display_name, avatar_key: row.avatar_key, is_verified: row.is_verified, titles: row.titles, is_owner: row.is_owner }),
      isOwner: row.is_owner === 1,
      sessionId: row.sid,
      sessionCreatedAt: row.token_created_at
    }
  };
}

/** Resolves the session or throws 401 (distinguishing "never signed in" from "session ended"). */
export async function requireAuth(env: Env, request: Request, url: URL): Promise<Auth> {
  const s = await lookupSession(env, request, url);
  if (s.status === "ok") {
    await assertNotSanctioned(env, s.auth.user.id, "ban");
    return s.auth;
  }
  if (s.status === "expired") throw new ApiError(401, "session_expired", "Your session has ended. Please sign in again.");
  throw new ApiError(401, "unauthenticated", "Please sign in.");
}

export async function revokeSession(env: Env, sessionId: string): Promise<void> {
  await env.DB.prepare("UPDATE sessions SET revoked_at = ?2 WHERE id = ?1 AND revoked_at IS NULL").bind(sessionId, new Date().toISOString()).run();
}

export async function revokeSessionByToken(env: Env, request: Request, url: URL): Promise<void> {
  const token = readCookie(request, cookieName(url));
  if (!token || token.length > 200) return;
  await env.DB.prepare("UPDATE sessions SET revoked_at = ?2 WHERE token_hash = ?1 AND revoked_at IS NULL").bind(await sha256Hex(token), new Date().toISOString()).run();
}

/** Revokes every live session of a user, optionally keeping one (the current device on password change). */
export async function revokeUserSessions(env: Env, userId: number, exceptSessionId?: string): Promise<void> {
  await env.DB.prepare("UPDATE sessions SET revoked_at = ?3 WHERE user_id = ?1 AND revoked_at IS NULL AND id <> ?2")
    .bind(userId, exceptSessionId ?? "", new Date().toISOString())
    .run();
}
