# Hastelicious — Database Notes

The initial schema is in `migrations/0001_initial_schema.sql`; `migrations/0002_integrity_guards.sql` adds integrity triggers.

## Table groups
- Identity: `users`, `user_credentials`, `recovery_credentials`, `sessions`, `profiles`, `owner_roles`.
- Social: `posts`, `comments`, `reactions`, `follows`.
- Community: `chat_rooms`, `chat_members` (metadata only).
- Safety/operations: `reports`, `moderation_events`, `platform_settings`.
- Optional future linking: `external_identities` (Phase 5 use only).

## Important constraints
- `users.id`: autoincrement, 1–9,999,999, immutable.
- `users.username`: case-insensitive unique.
- `reactions`: unique `(post_id, user_id)`; only six allowed reaction keys.
- `follows`: composite primary key and no self-follow.
- Report status/category/target type are constrained.
- Profile theme and appearance mode are constrained to approved values.

## Guards added in 0002
- A previously allocated account ID cannot be inserted again, and cannot be changed through `rowid`.
- A reply must be on the same post as its parent; a comment's post and parent cannot change.
- Not guarded: an explicit insert above the current sequence is still accepted and skips IDs. Application code must never supply `users.id`.

## Counting strategy
Only `posts.reactions_count` and `posts.comments_count` are stored; triggers in `0003` recompute them. Everything else is counted by query:
- Per reaction type: `SELECT reaction_type, COUNT(*) FROM reactions WHERE post_id = ? GROUP BY reaction_type`; top three adds `ORDER BY COUNT(*) DESC, reaction_type LIMIT 3`.
- Comments are rows with no `parent_comment_id`; replies are rows with one.
- Followers/following, reports by status or category, members per room and moderation events by type: `COUNT(*)` on their tables.

Approved rules (2026-12-16):
- Soft-deleted comments are excluded from `comments_count`; their live replies still count.
- Content of suspended or deactivated users still counts unless a separate exclusion rule applies.
- "Deleted accounts" means `deleted_at IS NOT NULL`. This assumes accounts are soft-deleted: hard-deleted rows cannot be counted.

Deferred: `chat_behavior` report targets are not validated until chat/reporting rules define what identifies them.

## Phase 3 adjustments (edited in `0001`, nothing was migrated yet)
- `users.username`: added a CHECK restricting characters to `A–Z a–z 0–9 . _` (length 3–32 unchanged; case-insensitive unique).
- `recovery_credentials`: added `failed_attempts` and `locked_until` for escalating PIN lockouts.
- New `rate_limits(key, count, expires_at)` for D1-backed fixed-window rate limiting; keys are keyed hashes, never raw IPs.
- Timestamps written by the Worker are ISO-8601 UTC with milliseconds; keyset cursors rely on `(created_at, id)`.

## Deliberate exclusions
- No chat message table in D1.
- No post media or profile-upload table.
- No R2 binding.
- No third-party OAuth implementation in Phase 1.

## Decisions still required
- Report evidence policy and retention.
- Username reserved-name list (a small list is enforced in `src/lib/validate.ts`; needs approval).
- Retention of soft-deleted posts and comments.
- Whether follows are part of the initial release.
- Account deletion/anonymization policy and any legal retention exceptions.

## Migration 0004: titles and Community Chat
- `member_titles(user_id, title_key, granted_by, granted_at)`: `admin`, `star_creator`, `vip`, `content_creator`. Owner stays in `owner_roles`; `member` is the unstored default.
- Seeds the single `chat_rooms` row if none exists.
- **Apply before deploying this code** (session, post and member queries read `member_titles`).
- Title changes are logged in `moderation_events` as `owner_action` with category `title_grant:<key>` / `title_revoke:<key>`; `actor_user_id` is the real actor, who may be an Admin.
- Owner provisioning is manual. Confirm the account's ID first: `SELECT id, username FROM users WHERE username = 'asta_kun117';` then `INSERT INTO owner_roles(user_id, role_key) VALUES(<id>, 'platform_owner');` (skip if the row exists).
