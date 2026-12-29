/** Member discovery, profiles, follow/unfollow, and the signed-in member's own profile editing. */
import type { Ctx } from "./types";
import { ApiError, json, readJson, str } from "../lib/http";
import { requireAuth, toPublicUser, type PublicUser } from "../lib/session";
import { hit } from "../lib/ratelimit";
import { TITLE_COLS } from "../lib/titles";
import { manageableTitles } from "./titles";
import { LIMITS, likePattern, validAvatarKey, validBio, validDisplayName, validUsername } from "../lib/validate";

interface MemberRow {
  id: number;
  username: string;
  is_verified: number;
  display_name: string;
  avatar_key: string;
  is_following?: number;
  titles: string | null;
  is_owner: number;
}

const memberId = (raw: string): number => {
  const n = Number(raw);
  if (!/^\d{1,7}$/.test(raw) || n < 1 || n > 9_999_999) throw new ApiError(404, "not_found", "That member doesn’t exist.");
  return n;
};

const MEMBER_COLS = `u.id, u.username, u.is_verified, pr.display_name, pr.avatar_key, ${TITLE_COLS}`;
const MEMBER_FROM = "FROM users u JOIN profiles pr ON pr.user_id = u.id";
const ACTIVE = "u.deleted_at IS NULL AND u.account_status = 'active'";

export async function listMembers(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  const q = (c.url.searchParams.get("query") ?? "").trim().slice(0, LIMITS.search);
  const followingOnly = c.url.searchParams.get("following") === "1";
  const where = [ACTIVE, "u.id <> ?1"];
  const args: unknown[] = [auth.user.id];
  if (followingOnly) where.push("EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ?1 AND f.followed_id = u.id)");
  if (q) {
    where.push("(u.username LIKE ? ESCAPE '\\' OR pr.display_name LIKE ? ESCAPE '\\')");
    args.push(likePattern(q), likePattern(q));
  }
  const rows = await c.env.DB.prepare(
    `SELECT ${MEMBER_COLS}, EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ?1 AND f.followed_id = u.id) AS is_following
     ${MEMBER_FROM} WHERE ${where.join(" AND ")} ORDER BY pr.display_name COLLATE NOCASE, u.id LIMIT 100`
  )
    .bind(...args)
    .all<MemberRow>();
  const fc = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM follows WHERE follower_id = ?1").bind(auth.user.id).first<{ n: number }>();
  return json({ items: rows.results.map((r) => ({ ...toPublicUser(r), isFollowing: r.is_following === 1 })), followingCount: fc?.n ?? 0 });
}

export async function suggestedMembers(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  const rows = await c.env.DB.prepare(
    `SELECT ${MEMBER_COLS} ${MEMBER_FROM}
     WHERE ${ACTIVE} AND u.id <> ?1 AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ?1 AND f.followed_id = u.id)
     ORDER BY u.is_verified DESC, u.created_at DESC, u.id DESC LIMIT 3`
  )
    .bind(auth.user.id)
    .all<MemberRow>();
  return json(rows.results.map(toPublicUser));
}

export async function getMember(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  const id = memberId(c.params.id);
  const row = await c.env.DB.prepare(`SELECT ${MEMBER_COLS}, pr.bio, u.created_at FROM users u JOIN profiles pr ON pr.user_id = u.id WHERE u.id = ?1 AND u.deleted_at IS NULL`)
    .bind(id)
    .first<MemberRow & { bio: string; created_at: string }>();
  if (!row) throw new ApiError(404, "not_found", "That member doesn’t exist.");
  const stats = await c.env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM posts WHERE author_id = ?1 AND deleted_at IS NULL) AS posts,
            (SELECT COUNT(*) FROM follows WHERE followed_id = ?1) AS followers,
            (SELECT COUNT(*) FROM follows WHERE follower_id = ?1) AS following,
            EXISTS (SELECT 1 FROM follows WHERE follower_id = ?2 AND followed_id = ?1) AS is_following`
  )
    .bind(id, auth.user.id)
    .first<{ posts: number; followers: number; following: number; is_following: number }>();
  return json({
    user: { ...toPublicUser(row), bio: row.bio, joinedAt: row.created_at },
    stats: { posts: stats?.posts ?? 0, followers: stats?.followers ?? 0, following: stats?.following ?? 0 },
    isFollowing: stats?.is_following === 1,
    isSelf: id === auth.user.id,
    manageableTitles: manageableTitles(auth, { id, isOwner: row.is_owner === 1 })
  });
}

async function followTarget(c: Ctx): Promise<{ me: number; target: number }> {
  const auth = await requireAuth(c.env, c.request, c.url);
  const target = memberId(c.params.id);
  if (target === auth.user.id) throw new ApiError(400, "validation_failed", "You can’t follow yourself.");
  await hit(c.env, { key: `w:${auth.user.id}`, max: 90, windowSec: 60 });
  const exists = await c.env.DB.prepare(`SELECT 1 AS x FROM users u WHERE u.id = ?1 AND ${ACTIVE}`).bind(target).first();
  if (!exists) throw new ApiError(404, "not_found", "That member doesn’t exist.");
  return { me: auth.user.id, target };
}

export async function follow(c: Ctx): Promise<Response> {
  const { me, target } = await followTarget(c);
  await c.env.DB.prepare("INSERT OR IGNORE INTO follows(follower_id, followed_id, created_at) VALUES(?1, ?2, ?3)").bind(me, target, new Date().toISOString()).run();
  return json({ ok: true, isFollowing: true });
}

export async function unfollow(c: Ctx): Promise<Response> {
  const { me, target } = await followTarget(c);
  await c.env.DB.prepare("DELETE FROM follows WHERE follower_id = ?1 AND followed_id = ?2").bind(me, target).run();
  return json({ ok: true, isFollowing: false });
}

export async function updateProfile(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  const body = await readJson(c.request);
  // The member being edited is always the signed-in one: no user ID is accepted from the client.
  const displayName = validDisplayName(body.displayName);
  const username = validUsername(str(body, "username") ?? auth.user.username);
  const bio = validBio(body.bio);
  const avatarKey = validAvatarKey(body.avatarKey);
  await hit(c.env, { key: `w:${auth.user.id}`, max: 90, windowSec: 60 });
  const now = new Date().toISOString();
  const statements = [
    c.env.DB.prepare("UPDATE profiles SET display_name = ?2, bio = ?3, avatar_key = ?4, updated_at = ?5 WHERE user_id = ?1").bind(auth.user.id, displayName, bio, avatarKey, now)
  ];
  if (username !== auth.user.username) {
    // Only the username changes; users.id (and the /user/{id} URL) is permanent.
    statements.unshift(c.env.DB.prepare("UPDATE users SET username = ?2, updated_at = ?3 WHERE id = ?1").bind(auth.user.id, username, now));
  }
  try {
    await c.env.DB.batch(statements);
  } catch (e) {
    if (e instanceof Error && /UNIQUE constraint failed: users\.username/i.test(e.message)) throw new ApiError(409, "username_taken", "That username is already taken.", { field: "username" });
    throw e;
  }
  const user: PublicUser = { id: auth.user.id, username, displayName, avatarKey, verified: auth.user.verified, titles: auth.user.titles };
  return json(user);
}
