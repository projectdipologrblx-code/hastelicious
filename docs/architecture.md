# Hastelicious — Initial Architecture

## Runtime boundaries
- **Workers:** HTTP entry point, API routing, authentication/authorization in later phases, validation, and D1 access.
- **D1:** durable relational records: users, credentials, sessions, profiles, posts, comments, reactions, follows, room/member metadata, reports, moderation metadata, settings, and owner roles.
- **Durable Objects:** room-scoped live connection coordination and ephemeral chat message storage. Use SQLite-backed DO namespaces.
- **R2:** intentionally disabled; no binding or bucket is configured.

## Account identifiers
`users.id` is `INTEGER PRIMARY KEY AUTOINCREMENT` with a 1–9,999,999 check. SQLite AUTOINCREMENT prevents reuse of previously allocated rowids after deletion. The ID is immutable and is the public profile route key (`/user/{id}`). Once the maximum is reached, inserts fail rather than wrapping or reusing IDs.

## Chat privacy boundary
D1 stores room and membership metadata only. Message bodies are not included in the D1 schema. `ChatRoom` (one instance) stores messages in DO SQLite. Members are "inside" while they hold a live WebSocket (ping every 30 s; silent for 150 s is dropped). Messages are deleted 10 minutes after the last one leaves; at most the newest 500 are kept. Sending is `POST /api/chat/messages` (session, Origin and rate limit checks) and requires a live socket; the socket only delivers. Do not log chat bodies or send them to analytics.

## Time
Persist authoritative timestamps in UTC. Store member time-zone preference as an IANA identifier in `profiles.timezone`. Convert only at display time. Never use localized display values to calculate message expiry.

## Reporting
Reports are stored in D1 for the private owner inbox. Server-side authorization must restrict inbox reads and review actions to the platform owner. A report submission does not automatically trigger punishment. Define evidence and retention policy before enabling report handling.

## Authentication and security (Phase 3)
- `/api/*` is handled by `src/api/router.ts`; every non-auth route needs a valid session and derives the member from the session cookie, never from request data.
- Passwords and recovery PINs: PBKDF2-HMAC-SHA256 (Web Crypto) over an HMAC of the secret keyed by the `AUTH_PEPPER` Worker secret, with a random salt per hash. Workers cap PBKDF2 at 100,000 iterations (below OWASP's 600,000); the peppered input and rate limits compensate, and the stored iteration count allows raising it later. Hashing is CPU-heavy: confirm the Workers plan's CPU limit (free plan 10 ms) before deploying.
- Sessions: opaque 256-bit token in an HttpOnly, SameSite=Strict cookie; only its SHA-256 digest is in D1. Absolute 30-day and idle 14-day expiry, explicit revocation.
- CSRF: Origin must match, JSON-only bodies, SameSite=Strict. Errors are generic JSON; unexpected errors log only the error type.
- Rate limiting is D1-based (`rate_limits`); no extra bindings were added.
- One user ID, many credentials: `users.id` is permanent; `user_credentials`, `recovery_credentials` and (Phase 5) `external_identities` reference it, so additional login methods attach to the same account and profile.
- Do not log password hashes, recovery hashes, session tokens, report evidence, or chat bodies.
- Later-phase API areas (`/api/reports`, `/api/stats`) answer 501.
