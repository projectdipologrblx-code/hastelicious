/**
 * D1-backed fixed-window rate limiting (no extra bindings or services). One atomic UPSERT per hit, so
 * concurrent requests cannot undercount. Keys are keyed hashes or opaque ids, never raw IPs or secrets.
 */
import { ApiError } from "./http";
import { keyedId } from "./crypto";
import type { Env } from "../env";

const nowSec = (): number => Math.floor(Date.now() / 1000);

export interface Limit {
  key: string;
  max: number;
  windowSec: number;
}

function tooMany(retryAfter: number, message = "Too many attempts. Please wait a bit and try again."): ApiError {
  const secs = Math.max(1, Math.ceil(retryAfter));
  return new ApiError(429, "rate_limited", message, { retryAfter: secs }, { "Retry-After": String(secs) });
}

/** Read-only check: throws 429 when the key has already reached its maximum in the current window. */
export async function assertBelow(env: Env, l: Limit): Promise<void> {
  const row = await env.DB.prepare("SELECT count, expires_at FROM rate_limits WHERE key = ?1").bind(l.key).first<{ count: number; expires_at: number }>();
  const now = nowSec();
  if (row && row.expires_at > now && row.count >= l.max) throw tooMany(row.expires_at - now);
}

/** Counts one event against the key and returns the new count in the active window. */
export async function record(env: Env, l: Limit): Promise<{ count: number; retryAfter: number }> {
  const now = nowSec();
  const res = await env.DB.prepare(
    `INSERT INTO rate_limits(key, count, expires_at) VALUES(?1, 1, ?2)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN expires_at <= ?3 THEN 1 ELSE count + 1 END,
       expires_at = CASE WHEN expires_at <= ?3 THEN ?2 ELSE expires_at END
     RETURNING count, expires_at`
  )
    .bind(l.key, now + l.windowSec, now)
    .all<{ count: number; expires_at: number }>();
  const row = res.results[0];
  // Opportunistic cleanup of expired rows (cheap, indexed).
  if (Math.random() < 0.02) await env.DB.prepare("DELETE FROM rate_limits WHERE expires_at <= ?1").bind(now).run();
  return { count: row.count, retryAfter: Math.max(1, row.expires_at - now) };
}

/** Counts an event and throws 429 once it exceeds the maximum (use for "every attempt counts" limits). */
export async function hit(env: Env, l: Limit): Promise<void> {
  const r = await record(env, l);
  if (r.count > l.max) throw tooMany(r.retryAfter);
}

export async function clear(env: Env, key: string): Promise<void> {
  await env.DB.prepare("DELETE FROM rate_limits WHERE key = ?1").bind(key).run();
}

/** Keyed hash of the client IP (Cloudflare supplies CF-Connecting-IP); 'unknown' locally. */
export async function clientKey(env: Env, request: Request): Promise<string> {
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  return keyedId(env.AUTH_PEPPER, "ip", ip);
}

export { tooMany };
