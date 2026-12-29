/** HTTP plumbing for the JSON API: errors, body parsing, CSRF origin check and the session cookie. */

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly extra: Record<string, unknown> = {},
    public readonly headers: Record<string, string> = {}
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const BASE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

export function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return Response.json(data, { status, headers: { ...BASE_HEADERS, ...extraHeaders } });
}

export function errorResponse(e: ApiError): Response {
  const headers = { ...e.headers };
  return json({ error: e.code, message: e.message, ...e.extra }, e.status, headers);
}

const MAX_BODY_BYTES = 16 * 1024;

/** Parses a small JSON object body. Rejects other content types, oversized bodies and non-objects. */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const type = request.headers.get("Content-Type") ?? "";
  if (!/^application\/json\s*(;|$)/i.test(type)) throw new ApiError(415, "unsupported_media_type", "Send JSON.");
  const declared = Number(request.headers.get("Content-Length") ?? "0");
  if (declared > MAX_BODY_BYTES) throw new ApiError(413, "payload_too_large", "That request is too large.");
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new ApiError(413, "payload_too_large", "That request is too large.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ApiError(400, "invalid_json", "That request couldn’t be read.");
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new ApiError(400, "invalid_json", "That request couldn’t be read.");
  return parsed as Record<string, unknown>;
}

/** String field accessor: absent → undefined; present but not a string → 400. */
export function str(body: Record<string, unknown>, key: string): string | undefined {
  const v = body[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string") throw new ApiError(400, "invalid_field", `“${key}” must be text.`, { field: key });
  return v;
}

/**
 * CSRF defence for cookie-authenticated, state-changing requests (in addition to SameSite=Strict cookies and
 * the JSON-only content type, which forces a CORS preflight for cross-site pages): the browser-supplied
 * Origin header must be this site.
 */
export function assertSameOrigin(request: Request, url: URL): void {
  const origin = request.headers.get("Origin");
  if (origin !== url.origin) throw new ApiError(403, "bad_origin", "That request wasn’t allowed.");
}

export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

/** `__Host-` cookie (HTTPS only, no Domain, Path=/) in production; plain name on http://localhost dev. */
export function cookieName(url: URL): string {
  return url.protocol === "https:" ? "__Host-hl_session" : "hl_session";
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("Cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

export function sessionCookie(url: URL, token: string): string {
  const secure = url.protocol === "https:" ? "; Secure" : "";
  return `${cookieName(url)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_MAX_AGE_SECONDS}${secure}`;
}

export function clearSessionCookie(url: URL): string {
  const secure = url.protocol === "https:" ? "; Secure" : "";
  return `${cookieName(url)}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`;
}

export const nowIso = (d: Date = new Date()): string => d.toISOString();
