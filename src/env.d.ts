export interface Env {
  DB: D1Database;
  CHAT_ROOMS: DurableObjectNamespace<import("./durable-objects/ChatRoom").ChatRoom>;
  ENVIRONMENT?: string;
  /**
   * Secret (never in source control): `wrangler secret put AUTH_PEPPER` (or `.dev.vars` locally).
   * At least 32 random characters. Keys the HMAC applied to passwords, recovery PINs and rate-limit
   * identifiers. Authentication fails closed (HTTP 500) when it is missing.
   */
  AUTH_PEPPER?: string;
}
