/**
 * Cryptography helpers built only on Web Crypto (available in Cloudflare Workers; no dependencies).
 *
 * Secrets (passwords, recovery PINs) are stored as:
 *   pbkdf2-sha256$<iterations>$<salt b64url>$<hash b64url>
 * where PBKDF2 runs over HMAC-SHA256(AUTH_PEPPER, "<purpose>\0<secret>"). The pepper lives only in the Worker
 * secret store, so a leaked database alone cannot be used to brute-force even a 6-digit PIN offline.
 *
 * Workers' Web Crypto caps PBKDF2 at 100,000 iterations (below the OWASP figure of 600,000 for SHA-256);
 * that limit is documented in docs/architecture.md. The iteration count is stored per hash so it can be
 * raised later without invalidating existing credentials.
 */
import { ApiError } from "./http";

export const PBKDF2_ITERATIONS = 100_000;
export const HASH_VERSION = "pbkdf2-sha256-v1";

const enc = new TextEncoder();

export type SecretPurpose = "password" | "pin";

export function b64uEncode(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64uDecode(text: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (text.length % 4)) % 4);
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const randomBytes = (n: number): Uint8Array<ArrayBuffer> => crypto.getRandomValues(new Uint8Array(new ArrayBuffer(n)));

const hex = (bytes: ArrayBuffer | Uint8Array): string =>
  [...new Uint8Array(bytes instanceof ArrayBuffer ? bytes : bytes.buffer, bytes instanceof ArrayBuffer ? 0 : bytes.byteOffset, bytes.byteLength)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

/** Constant-time comparison of two equal-purpose byte strings. */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

export function requirePepper(pepper: string | undefined): string {
  // Fail closed: never fall back to an unkeyed or default pepper.
  if (!pepper || pepper.length < 32) throw new ApiError(500, "server_misconfigured", "The server isn’t configured for sign-in yet.");
  return pepper;
}

async function hmac(pepper: string, message: string): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey("raw", enc.encode(pepper), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", key, enc.encode(message));
}

async function derive(pepper: string, purpose: SecretPurpose, secret: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const prehashed = await hmac(pepper, `${purpose}\0${secret}`);
  const key = await crypto.subtle.importKey("raw", prehashed, "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashSecret(pepper: string | undefined, purpose: SecretPurpose, secret: string): Promise<string> {
  const p = requirePepper(pepper);
  const salt = randomBytes(16);
  const hash = await derive(p, purpose, secret, salt, PBKDF2_ITERATIONS);
  return `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${b64uEncode(salt)}$${b64uEncode(hash)}`;
}

export async function verifySecret(pepper: string | undefined, purpose: SecretPurpose, secret: string, stored: string): Promise<boolean> {
  const p = requirePepper(pepper);
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2-sha256") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > PBKDF2_ITERATIONS) return false;
  try {
    const expected = b64uDecode(parts[3]);
    const actual = await derive(p, purpose, secret, b64uDecode(parts[2]), iterations);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// A well-formed hash of a random value nobody knows. Verifying against it makes "no such user" cost the same
// as "wrong password", so response time does not reveal which usernames exist.
const DUMMY_HASH = `pbkdf2-sha256$${PBKDF2_ITERATIONS}$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`;
export async function burnVerify(pepper: string | undefined, purpose: SecretPurpose, secret: string): Promise<void> {
  await verifySecret(pepper, purpose, secret, DUMMY_HASH);
}

/** 256-bit random session token (sent to the browser only in an HttpOnly cookie). */
export const newSessionToken = (): string => b64uEncode(randomBytes(32));

/** Only this digest of a session token is stored. Tokens are high-entropy, so a plain SHA-256 is appropriate. */
export async function sha256Hex(text: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}

/** Keyed, non-reversible identifier for rate-limit keys (raw IP addresses are never stored). */
export async function keyedId(pepper: string | undefined, label: string, value: string): Promise<string> {
  return hex(await hmac(requirePepper(pepper), `id:${label}\0${value}`)).slice(0, 32);
}
