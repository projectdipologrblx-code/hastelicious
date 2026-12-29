/**
 * Native authentication: registration, login/logout, session info, recovery PIN, password reset/change.
 * No email or phone is collected. Passwords/PINs are never returned or logged.
 */
import type { Ctx } from "./types";
import { ApiError, clearSessionCookie, json, readJson, sessionCookie, str } from "../lib/http";
import { burnVerify, hashSecret, HASH_VERSION, requirePepper, verifySecret } from "../lib/crypto";
import { clear, clientKey, hit, tooMany } from "../lib/ratelimit";
import { createSession, lookupSession, requireAuth, revokeSessionByToken, revokeUserSessions, type Auth } from "../lib/session";
import { lookupUsername, validNewPin, validPassword, validPinFormat, validUsername, validDisplayName } from "../lib/validate";

const MIN = 60;
const PIN_FRESH_SESSION_MS = 15 * 60 * 1000;

const BAD_LOGIN = new ApiError(401, "invalid_credentials", "Incorrect username or password.");
const BAD_RECOVERY = new ApiError(400, "invalid_recovery", "That username and PIN don’t match. Check them and try again.");

const lc = (s: string): string => s.toLowerCase().slice(0, 64);

async function sessionPayload(c: Ctx, auth: Auth) {
  const pin = await c.env.DB.prepare("SELECT 1 AS x FROM recovery_credentials WHERE user_id = ?1").bind(auth.user.id).first();
  const hasRecoveryPin = !!pin;
  const fresh = Date.now() - Date.parse(auth.sessionCreatedAt) <= PIN_FRESH_SESSION_MS;
  return { user: auth.user, isOwner: auth.isOwner, hasRecoveryPin, pinNeedsPassword: hasRecoveryPin || !fresh };
}

export async function getSession(c: Ctx): Promise<Response> {
  const s = await lookupSession(c.env, c.request, c.url);
  if (s.status === "ok") return json(await sessionPayload(c, s.auth));
  if (s.status === "expired") return json({ user: null, expired: true }, 200, { "Set-Cookie": clearSessionCookie(c.url) });
  return json({ user: null });
}

export async function register(c: Ctx): Promise<Response> {
  const { env } = c;
  requirePepper(env.AUTH_PEPPER);
  const body = await readJson(c.request);
  await hit(env, { key: `reg:ip:${await clientKey(env, c.request)}`, max: 10, windowSec: 60 * MIN });
  const username = validUsername(body.username);
  const displayName = validDisplayName(body.displayName);
  const password = validPassword(body.password, "password", username);
  const hash = await hashSecret(env.AUTH_PEPPER, "password", password);

  try {
    // One transaction: the users insert allocates the permanent ID (AUTOINCREMENT, atomic in D1);
    // credentials and profile reference it. Any failure rolls back all three rows.
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users(username) VALUES(?1)").bind(username),
      env.DB.prepare("INSERT INTO user_credentials(user_id, password_hash, password_hash_version) VALUES((SELECT id FROM users WHERE username = ?1), ?2, ?3)").bind(username, hash, HASH_VERSION),
      env.DB.prepare("INSERT INTO profiles(user_id, display_name) VALUES((SELECT id FROM users WHERE username = ?1), ?2)").bind(username, displayName)
    ]);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (/UNIQUE constraint failed: users\.username/i.test(msg)) throw new ApiError(409, "username_taken", "That username is already taken.", { field: "username" });
    // Inputs were validated above, so a CHECK failure here means the 9,999,999 account-ID cap was reached.
    if (/CHECK constraint failed/i.test(msg)) throw new ApiError(503, "registration_closed", "New accounts can’t be created right now.");
    throw e;
  }

  const row = await env.DB.prepare("SELECT id FROM users WHERE username = ?1").bind(username).first<{ id: number }>();
  if (!row) throw new ApiError(500, "server_error", "Something went wrong.");
  const { token } = await createSession(env, row.id);
  return json({ ok: true, userId: row.id }, 201, { "Set-Cookie": sessionCookie(c.url, token) });
}

export async function login(c: Ctx): Promise<Response> {
  const { env } = c;
  requirePepper(env.AUTH_PEPPER);
  const body = await readJson(c.request);
  const name = lookupUsername(body.username);
  const password = str(body, "password") ?? "";
  if (!name || !password) throw new ApiError(400, "validation_failed", "Enter your username and password.");
  if (password.length > 1024) throw BAD_LOGIN;

  // Every attempt is counted *before* the slow check so parallel guesses cannot slip past the limit.
  const userKey = `login:u:${lc(name)}`;
  await hit(env, { key: `login:ip:${await clientKey(env, c.request)}`, max: 60, windowSec: 15 * MIN });
  await hit(env, { key: userKey, max: 8, windowSec: 15 * MIN });

  const row = await env.DB.prepare(
    `SELECT u.id, u.account_status, u.deleted_at, c.password_hash
     FROM users u JOIN user_credentials c ON c.user_id = u.id
     WHERE u.username = ?1`
  )
    .bind(name)
    .first<{ id: number; account_status: string; deleted_at: string | null; password_hash: string }>();

  if (!row) {
    await burnVerify(env.AUTH_PEPPER, "password", password);
    throw BAD_LOGIN;
  }
  if (!(await verifySecret(env.AUTH_PEPPER, "password", password, row.password_hash))) throw BAD_LOGIN;
  if (row.account_status !== "active" || row.deleted_at) throw new ApiError(403, "account_unavailable", "This account can’t sign in right now.");

  await clear(env, userKey);
  const { token } = await createSession(env, row.id);
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(c.url, token) });
}

export async function logout(c: Ctx): Promise<Response> {
  await revokeSessionByToken(c.env, c.request, c.url);
  return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie(c.url) });
}

export async function recoverBegin(c: Ctx): Promise<Response> {
  const { env } = c;
  requirePepper(env.AUTH_PEPPER);
  const body = await readJson(c.request);
  await hit(env, { key: `rec:begin:${await clientKey(env, c.request)}`, max: 30, windowSec: 60 * MIN });
  if (!lookupUsername(body.username)) throw new ApiError(400, "validation_failed", "Enter your username.", { field: "username" });
  // Deliberately identical for existing and unknown usernames (no account enumeration); the PIN is checked in the reset step.
  return json({ ok: true });
}

/** Seconds a PIN lockout lasts after the nth consecutive failure (a lock is applied at every 5th): 15 min, 30 min, 1 h … capped at 24 h. */
const LOCK_SQL = "MIN(86400, 900 * (1 << ((failed_attempts + 1) / 5 - 1)))";

export async function recoverReset(c: Ctx): Promise<Response> {
  const { env } = c;
  requirePepper(env.AUTH_PEPPER);
  const body = await readJson(c.request);
  const name = lookupUsername(body.username);
  if (!name) throw new ApiError(400, "validation_failed", "Enter your username.", { field: "username" });
  const pin = validPinFormat(body.pin);
  const newPassword = validPassword(body.newPassword, "newPassword", name);

  await hit(env, { key: `rec:ip:${await clientKey(env, c.request)}`, max: 30, windowSec: 60 * MIN });
  const userKey = `rec:u:${lc(name)}`;
  await hit(env, { key: userKey, max: 5, windowSec: 30 * MIN });

  const row = await env.DB.prepare(
    `SELECT u.id, u.account_status, u.deleted_at, r.recovery_pin_hash
     FROM users u JOIN recovery_credentials r ON r.user_id = u.id
     WHERE u.username = ?1`
  )
    .bind(name)
    .first<{ id: number; account_status: string; deleted_at: string | null; recovery_pin_hash: string }>();

  if (!row || row.account_status !== "active" || row.deleted_at) {
    await burnVerify(env.AUTH_PEPPER, "pin", pin);
    throw BAD_RECOVERY;
  }

  // Reserve an attempt atomically *before* verifying (also refuses while a lockout is active). Parallel guesses
  // therefore each consume an attempt instead of all racing past a stale "not locked" read.
  const nowIso = new Date().toISOString();
  const reserved = await env.DB.prepare(
    `UPDATE recovery_credentials
     SET failed_attempts = failed_attempts + 1,
         locked_until = CASE WHEN (failed_attempts + 1) % 5 = 0
                             THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+' || ${LOCK_SQL} || ' seconds')
                             ELSE locked_until END
     WHERE user_id = ?1 AND (locked_until IS NULL OR locked_until <= ?2)
     RETURNING failed_attempts, locked_until`
  )
    .bind(row.id, nowIso)
    .all<{ failed_attempts: number; locked_until: string | null }>();

  if (reserved.results.length === 0) {
    const lock = await env.DB.prepare("SELECT locked_until FROM recovery_credentials WHERE user_id = ?1").bind(row.id).first<{ locked_until: string | null }>();
    const secs = lock?.locked_until ? (Date.parse(lock.locked_until) - Date.now()) / 1000 : 900;
    throw tooMany(secs, "Too many wrong PIN attempts. Recovery is locked for a while. Please try again later.");
  }

  if (!(await verifySecret(env.AUTH_PEPPER, "pin", pin, row.recovery_pin_hash))) {
    const st = reserved.results[0];
    if (st.locked_until && Date.parse(st.locked_until) > Date.now()) {
      throw tooMany((Date.parse(st.locked_until) - Date.now()) / 1000, "Too many wrong PIN attempts. Recovery is locked for a while. Please try again later.");
    }
    throw BAD_RECOVERY;
  }

  const hash = await hashSecret(env.AUTH_PEPPER, "password", newPassword);
  await env.DB.batch([
    env.DB.prepare("UPDATE user_credentials SET password_hash = ?2, password_hash_version = ?3, updated_at = ?4 WHERE user_id = ?1").bind(row.id, hash, HASH_VERSION, nowIso),
    env.DB.prepare("UPDATE recovery_credentials SET failed_attempts = 0, locked_until = NULL WHERE user_id = ?1").bind(row.id),
    env.DB.prepare("UPDATE sessions SET revoked_at = ?2 WHERE user_id = ?1 AND revoked_at IS NULL").bind(row.id, nowIso)
  ]);
  await clear(env, userKey);
  await clear(env, `login:u:${lc(name)}`);
  return json({ ok: true });
}

/** Checks the signed-in user's current password, rate limited per account. */
async function confirmPassword(c: Ctx, auth: Auth, password: string | undefined, field: string): Promise<void> {
  if (!password) throw new ApiError(400, "validation_failed", "Enter your current password.", { field });
  const key = `pw:u:${auth.user.id}`;
  await hit(c.env, { key, max: 8, windowSec: 15 * MIN });
  const row = await c.env.DB.prepare("SELECT password_hash FROM user_credentials WHERE user_id = ?1").bind(auth.user.id).first<{ password_hash: string }>();
  if (!row || password.length > 1024 || !(await verifySecret(c.env.AUTH_PEPPER, "password", password, row.password_hash))) {
    throw new ApiError(403, "wrong_password", "That password isn’t correct.", { field });
  }
  await clear(c.env, key);
}

export async function setRecoveryPin(c: Ctx): Promise<Response> {
  const { env } = c;
  requirePepper(env.AUTH_PEPPER);
  const auth = await requireAuth(env, c.request, c.url);
  const body = await readJson(c.request);
  const pin = validNewPin(body.pin);

  const existing = await env.DB.prepare("SELECT 1 AS x FROM recovery_credentials WHERE user_id = ?1").bind(auth.user.id).first();
  const fresh = Date.now() - Date.parse(auth.sessionCreatedAt) <= PIN_FRESH_SESSION_MS;
  // First-time setup right after registering/signing in needs no password; changing a PIN later does, because a PIN
  // can reset the password and must not be settable from a hijacked session alone.
  if (existing || !fresh) await confirmPassword(c, auth, str(body, "password"), "password");

  const hash = await hashSecret(env.AUTH_PEPPER, "pin", pin);
  const nowIso = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO recovery_credentials(user_id, recovery_pin_hash, hash_version, failed_attempts, locked_until, updated_at)
     VALUES(?1, ?2, ?3, 0, NULL, ?4)
     ON CONFLICT(user_id) DO UPDATE SET recovery_pin_hash = excluded.recovery_pin_hash, hash_version = excluded.hash_version,
       failed_attempts = 0, locked_until = NULL, updated_at = excluded.updated_at`
  )
    .bind(auth.user.id, hash, HASH_VERSION, nowIso)
    .run();
  return json({ ok: true });
}

export async function changePassword(c: Ctx): Promise<Response> {
  const { env } = c;
  requirePepper(env.AUTH_PEPPER);
  const auth = await requireAuth(env, c.request, c.url);
  const body = await readJson(c.request);
  const next = validPassword(body.next, "next", auth.user.username);
  await confirmPassword(c, auth, str(body, "current"), "current");
  const hash = await hashSecret(env.AUTH_PEPPER, "password", next);
  await env.DB.prepare("UPDATE user_credentials SET password_hash = ?2, password_hash_version = ?3, updated_at = ?4 WHERE user_id = ?1")
    .bind(auth.user.id, hash, HASH_VERSION, new Date().toISOString())
    .run();
  await revokeUserSessions(env, auth.user.id, auth.sessionId); // sign out every other device
  return json({ ok: true });
}
