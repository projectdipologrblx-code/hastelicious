/** Server-side input validation. Every function throws ApiError(400/422-style) with a user-safe message. */
import { ApiError } from "./http";

const fail = (field: string, message: string): never => {
  throw new ApiError(400, "validation_failed", message, { field });
};

export const LIMITS = {
  usernameMin: 3,
  usernameMax: 32,
  displayName: 50,
  bio: 280,
  post: 5000,
  comment: 3000,
  passwordMin: 8,
  passwordMax: 128,
  search: 50
} as const;

/** Approved preset avatar keys (profiles.avatar_key). Mirrors public/js/components/avatar.js. */
export const AVATAR_KEYS: readonly string[] = ["default-01", "default-02", "default-03", "default-04", "default-05", "default-06", "default-07", "default-08"];

// Names that could be mistaken for the platform, staff or system routes. Pending user approval (docs/database.md).
const RESERVED_USERNAMES = new Set([
  "admin", "administrator", "owner", "moderator", "mod", "staff", "support", "help", "system", "root", "official",
  "hastelicious", "haste", "api", "www", "null", "undefined", "anonymous", "everyone", "deleted"
]);

// C0/C1 controls (tab and newline are normalised elsewhere), line/paragraph separators and bidi override characters.
const CONTROL_CHARS = new RegExp(String.raw`[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u2028\u2029\u202A-\u202E\u2066-\u2069]`);

export function validUsername(value: unknown, field = "username"): string {
  if (typeof value !== "string") return fail(field, "Enter a username.");
  const name = value.trim();
  if (name.length < LIMITS.usernameMin || name.length > LIMITS.usernameMax) return fail(field, `Username must be ${LIMITS.usernameMin}–${LIMITS.usernameMax} characters.`);
  if (!/^[A-Za-z0-9._]+$/.test(name)) return fail(field, "Usernames can use letters, numbers, dots and underscores only.");
  if (!/^[A-Za-z0-9].*[A-Za-z0-9]$/.test(name)) return fail(field, "Usernames must start and end with a letter or number.");
  if (/[._]{2}/.test(name)) return fail(field, "Usernames can’t have two dots or underscores in a row.");
  if (RESERVED_USERNAMES.has(name.toLowerCase())) return fail(field, "That username isn’t available.");
  return name;
}

/** Lenient form used only to look an account up (sign-in / recovery): never reveals format rules. */
export function lookupUsername(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, 64);
}

export function validDisplayName(value: unknown): string {
  if (typeof value !== "string") return fail("displayName", "Enter a display name.");
  const v = value.normalize("NFC").trim().replace(/\s+/g, " ");
  if (!v) return fail("displayName", "Enter a display name.");
  if (v.length > LIMITS.displayName) return fail("displayName", `Display name needs 1–${LIMITS.displayName} characters.`);
  if (CONTROL_CHARS.test(v)) return fail("displayName", "Display name contains characters that aren’t allowed.");
  return v;
}

export function validBio(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return fail("bio", "Bio must be text.");
  const v = value.normalize("NFC").replace(/\r\n?/g, "\n").trim();
  if (v.length > LIMITS.bio) return fail("bio", `Bio is limited to ${LIMITS.bio} characters.`);
  if (CONTROL_CHARS.test(v)) return fail("bio", "Bio contains characters that aren’t allowed.");
  return v;
}

export function validAvatarKey(value: unknown): string {
  if (typeof value !== "string" || !AVATAR_KEYS.includes(value)) return fail("avatarKey", "Choose one of the preset avatars.");
  return value;
}

export function validPassword(value: unknown, field = "password", username?: string): string {
  if (typeof value !== "string" || !value) return fail(field, "Choose a password.");
  if (value.length < LIMITS.passwordMin) return fail(field, `Use at least ${LIMITS.passwordMin} characters.`);
  if (value.length > LIMITS.passwordMax) return fail(field, `Use at most ${LIMITS.passwordMax} characters.`);
  if (username && value.toLowerCase() === username.toLowerCase()) return fail(field, "Your password can’t be the same as your username.");
  return value;
}

/** Text of a post/comment: trimmed, CRLF-normalised, 1..max characters, no control characters. */
export function validBody(value: unknown, max: number, noun: string): string {
  if (typeof value !== "string") return fail("body", `Write something first.`);
  const v = value.normalize("NFC").replace(/\r\n?/g, "\n").trim();
  if (!v || v.length > max) return fail("body", `${noun} need 1–${max} characters.`);
  if (CONTROL_CHARS.test(v)) return fail("body", `${noun} contain characters that aren’t allowed.`);
  return v;
}

export const PIN_PATTERN = /^\d{6}$/;

export function validPinFormat(value: unknown, field = "pin"): string {
  if (typeof value !== "string" || !PIN_PATTERN.test(value)) return fail(field, "Your PIN must be exactly 6 digits.");
  return value;
}

/** Rejects the most guessable PINs when one is being *set* (not when verifying). */
export function validNewPin(value: unknown): string {
  const pin = validPinFormat(value);
  const digits = [...pin].map(Number);
  const step = (d: number) => digits.every((x, i) => i === 0 || x - digits[i - 1] === d);
  if (digits.every((d) => d === digits[0]) || step(1) || step(-1)) return fail("pin", "That PIN is too easy to guess. Pick a less predictable one.");
  return pin;
}

/** Escape LIKE wildcards so user text is matched literally (used with ESCAPE '\'). */
export const likePattern = (text: string): string => `%${text.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
