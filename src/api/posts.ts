/**
 * Text-only posts, comments with one level of replies, and one-reaction-per-member reactions.
 * Every handler resolves the member from the session cookie; client-supplied user IDs are never trusted.
 * All SQL is parameterised.
 */
import { assertNotSanctioned } from "../lib/enforce";
import type { Ctx } from "./types";
import { ApiError, json, readJson, str } from "../lib/http";
import { requireAuth, toPublicUser, type Auth, type PublicUser } from "../lib/session";
import { hit } from "../lib/ratelimit";
import { TITLE_COLS } from "../lib/titles";
import { decodeCursor, encodeCursor, pageLimit } from "../lib/cursor";
import { LIMITS, validBody } from "../lib/validate";
import type { Env } from "../env";

export const REACTION_KEYS = ["love", "like", "haha", "care", "sad", "wow"] as const;
type ReactionKey = (typeof REACTION_KEYS)[number];
const isReaction = (v: unknown): v is ReactionKey => typeof v === "string" && (REACTION_KEYS as readonly string[]).includes(v);

const MIN = 60;
const writeLimit = (env: Env, a: Auth) => hit(env, { key: `w:${a.user.id}`, max: 90, windowSec: MIN });
const placeholders = (n: number): string => Array.from({ length: n }, () => "?").join(",");
const zeroCounts = (): Record<ReactionKey, number> => ({ love: 0, like: 0, haha: 0, care: 0, sad: 0, wow: 0 });

interface AuthorCols {
  author_id: number;
  username: string;
  is_verified: number;
  display_name: string;
  avatar_key: string;
  titles: string | null;
  is_owner: number;
}
interface PostRow extends AuthorCols {
  id: string;
  body: string;
  created_at: string;
  updated_at: string | null;
  comments_count: number;
}
interface CommentRow extends AuthorCols {
  id: string;
  parent_comment_id: string | null;
  body: string;
  created_at: string;
}

const author = (r: AuthorCols): PublicUser => toPublicUser({ id: r.author_id, username: r.username, is_verified: r.is_verified, display_name: r.display_name, avatar_key: r.avatar_key, titles: r.titles, is_owner: r.is_owner });

const POST_SELECT = `SELECT p.id, p.author_id, p.body, p.created_at, p.updated_at, p.comments_count,
       u.username, u.is_verified, pr.display_name, pr.avatar_key, ${TITLE_COLS}
  FROM posts p
  JOIN users u ON u.id = p.author_id AND u.deleted_at IS NULL
  JOIN profiles pr ON pr.user_id = u.id`;

/** Adds per-type reaction counts and the viewer's own reaction to a page of posts (two queries total). */
async function hydratePosts(env: Env, rows: PostRow[], viewerId: number) {
  const ids = rows.map((r) => r.id);
  const counts = new Map<string, Record<ReactionKey, number>>();
  const mine = new Map<string, ReactionKey>();
  if (ids.length) {
    const grouped = await env.DB.prepare(`SELECT post_id, reaction_type, COUNT(*) AS c FROM reactions WHERE post_id IN (${placeholders(ids.length)}) GROUP BY post_id, reaction_type`)
      .bind(...ids)
      .all<{ post_id: string; reaction_type: ReactionKey; c: number }>();
    for (const g of grouped.results) {
      const m = counts.get(g.post_id) ?? zeroCounts();
      m[g.reaction_type] = g.c;
      counts.set(g.post_id, m);
    }
    const own = await env.DB.prepare(`SELECT post_id, reaction_type FROM reactions WHERE user_id = ? AND post_id IN (${placeholders(ids.length)})`)
      .bind(viewerId, ...ids)
      .all<{ post_id: string; reaction_type: ReactionKey }>();
    for (const o of own.results) mine.set(o.post_id, o.reaction_type);
  }
  return rows.map((r) => ({
    id: r.id,
    author: author(r),
    body: r.body,
    createdAt: r.created_at,
    editedAt: r.updated_at,
    reactions: counts.get(r.id) ?? zeroCounts(),
    myReaction: mine.get(r.id) ?? null,
    commentCount: r.comments_count
  }));
}

async function loadPost(env: Env, id: string, viewerId: number) {
  const row = await env.DB.prepare(`${POST_SELECT} WHERE p.id = ?1 AND p.deleted_at IS NULL`).bind(id).first<PostRow>();
  if (!row) throw new ApiError(404, "not_found", "That post doesn’t exist.");
  return (await hydratePosts(env, [row], viewerId))[0];
}

async function assertPostVisible(env: Env, id: string): Promise<void> {
  const row = await env.DB.prepare("SELECT 1 AS x FROM posts p JOIN users u ON u.id = p.author_id AND u.deleted_at IS NULL WHERE p.id = ?1 AND p.deleted_at IS NULL").bind(id).first();
  if (!row) throw new ApiError(404, "not_found", "That post doesn’t exist.");
}

export async function listPosts(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  const limit = pageLimit(c.url.searchParams.get("limit"), 15);
  const cursor = decodeCursor(c.url.searchParams.get("cursor"));
  const authorParam = c.url.searchParams.get("authorId");
  let authorId: number | null = null;
  if (authorParam !== null) {
    authorId = Number(authorParam);
    if (!Number.isInteger(authorId) || authorId < 1 || authorId > 9_999_999) throw new ApiError(400, "invalid_field", "That member isn’t valid.");
  }
  const where = ["p.deleted_at IS NULL"];
  const args: unknown[] = [];
  if (authorId !== null) { where.push("p.author_id = ?"); args.push(authorId); }
  if (cursor) { where.push("(p.created_at, p.id) < (?, ?)"); args.push(cursor.createdAt, cursor.id); }
  const res = await c.env.DB.prepare(`${POST_SELECT} WHERE ${where.join(" AND ")} ORDER BY p.created_at DESC, p.id DESC LIMIT ?`)
    .bind(...args, limit + 1)
    .all<PostRow>();
  const more = res.results.length > limit;
  const page = res.results.slice(0, limit);
  const last = page.at(-1);
  return json({ items: await hydratePosts(c.env, page, auth.user.id), nextCursor: more && last ? encodeCursor(last.created_at, last.id) : null });
}

export async function createPost(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  await assertNotSanctioned(c.env, auth.user.id, "softban");
  const body = validBody((await readJson(c.request)).body, LIMITS.post, "Posts");
  await writeLimit(c.env, auth);
  await hit(c.env, { key: `post:${auth.user.id}`, max: 12, windowSec: 10 * MIN });
  const id = crypto.randomUUID();
  await c.env.DB.prepare("INSERT INTO posts(id, author_id, body, created_at) VALUES(?1, ?2, ?3, ?4)").bind(id, auth.user.id, body, new Date().toISOString()).run();
  return json(await loadPost(c.env, id, auth.user.id), 201);
}

/** Loads the post and enforces that the signed-in member is its author (404 if missing, 403 if someone else's). */
async function ownPost(env: Env, id: string, auth: Auth): Promise<void> {
  const row = await env.DB.prepare("SELECT author_id FROM posts WHERE id = ?1 AND deleted_at IS NULL").bind(id).first<{ author_id: number }>();
  if (!row) throw new ApiError(404, "not_found", "That post doesn’t exist.");
  if (row.author_id !== auth.user.id) throw new ApiError(403, "forbidden", "You can only change your own posts.");
}

export async function updatePost(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  const body = validBody((await readJson(c.request)).body, LIMITS.post, "Posts");
  await writeLimit(c.env, auth);
  await ownPost(c.env, c.params.id, auth);
  // author_id in the WHERE clause keeps the ownership rule atomic with the write.
  const res = await c.env.DB.prepare("UPDATE posts SET body = ?3, updated_at = ?4 WHERE id = ?1 AND author_id = ?2 AND deleted_at IS NULL AND removed_at IS NULL")
    .bind(c.params.id, auth.user.id, body, new Date().toISOString())
    .run();
  if (!res.meta.changes) throw new ApiError(404, "not_found", "That post doesn’t exist.");
  return json(await loadPost(c.env, c.params.id, auth.user.id));
}

export async function deletePost(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  await writeLimit(c.env, auth);
  await ownPost(c.env, c.params.id, auth);
  await c.env.DB.prepare("UPDATE posts SET deleted_at = ?3 WHERE id = ?1 AND author_id = ?2 AND deleted_at IS NULL").bind(c.params.id, auth.user.id, new Date().toISOString()).run();
  return json({ ok: true });
}

// ---- reactions ---------------------------------------------------------------------------------------------

export async function setReaction(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  await assertNotSanctioned(c.env, auth.user.id, "softban");
  const body = await readJson(c.request);
  if (!isReaction(body.reaction)) throw new ApiError(400, "validation_failed", "Choose one of the six reactions.", { field: "reaction" });
  await writeLimit(c.env, auth);
  await assertPostVisible(c.env, c.params.id);
  // One row per (post, member): inserting again just changes the type. The UNIQUE constraint enforces it.
  await c.env.DB.prepare(
    `INSERT INTO reactions(id, post_id, user_id, reaction_type, created_at) VALUES(?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(post_id, user_id) DO UPDATE SET reaction_type = excluded.reaction_type`
  )
    .bind(crypto.randomUUID(), c.params.id, auth.user.id, body.reaction, new Date().toISOString())
    .run();
  return json(await loadPost(c.env, c.params.id, auth.user.id));
}

export async function removeReaction(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  await writeLimit(c.env, auth);
  await assertPostVisible(c.env, c.params.id);
  await c.env.DB.prepare("DELETE FROM reactions WHERE post_id = ?1 AND user_id = ?2").bind(c.params.id, auth.user.id).run();
  return json(await loadPost(c.env, c.params.id, auth.user.id));
}

export async function reactionBreakdown(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  await assertPostVisible(c.env, c.params.id);
  const counts = await c.env.DB.prepare("SELECT reaction_type, COUNT(*) AS c FROM reactions WHERE post_id = ?1 GROUP BY reaction_type").bind(c.params.id).all<{ reaction_type: ReactionKey; c: number }>();
  // A sample of the most recent reactors per type (up to 20 each); the viewer is shown separately as “You”.
  const sample = await c.env.DB.prepare(
    `SELECT reaction_type, id AS author_id, username, is_verified, display_name, avatar_key, titles, is_owner FROM (
       SELECT r.reaction_type, u.id, u.username, u.is_verified, pr.display_name, pr.avatar_key, ${TITLE_COLS},
              ROW_NUMBER() OVER (PARTITION BY r.reaction_type ORDER BY r.created_at DESC, r.id DESC) AS rn
       FROM reactions r
       JOIN users u ON u.id = r.user_id AND u.deleted_at IS NULL
       JOIN profiles pr ON pr.user_id = u.id
       WHERE r.post_id = ?1 AND r.user_id <> ?2
     ) WHERE rn <= 20 ORDER BY reaction_type, rn`
  )
    .bind(c.params.id, auth.user.id)
    .all<AuthorCols & { reaction_type: ReactionKey }>();
  const mine = await c.env.DB.prepare("SELECT reaction_type FROM reactions WHERE post_id = ?1 AND user_id = ?2").bind(c.params.id, auth.user.id).first<{ reaction_type: ReactionKey }>();
  const byType: Record<string, { count: number; users: PublicUser[] }> = {};
  let total = 0;
  for (const k of REACTION_KEYS) {
    const row = counts.results.find((r) => r.reaction_type === k);
    if (!row) continue;
    total += row.c;
    byType[k] = { count: row.c, users: sample.results.filter((s) => s.reaction_type === k).map(author) };
  }
  return json({ total, byType, mine: mine?.reaction_type ?? null });
}

// ---- comments ----------------------------------------------------------------------------------------------

const COMMENT_SELECT = `SELECT c.id, c.parent_comment_id, c.body, c.created_at, c.author_id,
       u.username, u.is_verified, pr.display_name, pr.avatar_key, ${TITLE_COLS}
  FROM comments c
  JOIN users u ON u.id = c.author_id AND u.deleted_at IS NULL
  JOIN profiles pr ON pr.user_id = u.id`;

const commentOut = (r: CommentRow) => ({ id: r.id, author: author(r), body: r.body, createdAt: r.created_at, replies: [] as unknown[] });

export async function listComments(c: Ctx): Promise<Response> {
  await requireAuth(c.env, c.request, c.url);
  await assertPostVisible(c.env, c.params.id);
  const limit = pageLimit(c.url.searchParams.get("limit"), 10);
  const cursor = decodeCursor(c.url.searchParams.get("cursor"));
  const where = ["c.post_id = ?", "c.parent_comment_id IS NULL", "c.deleted_at IS NULL"];
  const args: unknown[] = [c.params.id];
  if (cursor) { where.push("(c.created_at, c.id) > (?, ?)"); args.push(cursor.createdAt, cursor.id); }
  const res = await c.env.DB.prepare(`${COMMENT_SELECT} WHERE ${where.join(" AND ")} ORDER BY c.created_at ASC, c.id ASC LIMIT ?`)
    .bind(...args, limit + 1)
    .all<CommentRow>();
  const more = res.results.length > limit;
  const page = res.results.slice(0, limit);
  const items = page.map(commentOut);
  if (page.length) {
    const replies = await c.env.DB.prepare(`${COMMENT_SELECT} WHERE c.parent_comment_id IN (${placeholders(page.length)}) AND c.deleted_at IS NULL ORDER BY c.created_at ASC, c.id ASC`)
      .bind(...page.map((p) => p.id))
      .all<CommentRow>();
    for (const r of replies.results) items[page.findIndex((p) => p.id === r.parent_comment_id)]?.replies.push(commentOut(r));
  }
  const last = page.at(-1);
  return json({ items, nextCursor: more && last ? encodeCursor(last.created_at, last.id) : null });
}

export async function addComment(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  await assertNotSanctioned(c.env, auth.user.id, "softban");
  const input = await readJson(c.request);
  const body = validBody(input.body, LIMITS.comment, "Comments");
  const parentId = str(input, "parentId") ?? null;
  await writeLimit(c.env, auth);
  await hit(c.env, { key: `cm:${auth.user.id}`, max: 40, windowSec: 10 * MIN });
  await assertPostVisible(c.env, c.params.id);
  if (parentId !== null) {
    const parent = await c.env.DB.prepare("SELECT post_id, parent_comment_id FROM comments WHERE id = ?1 AND deleted_at IS NULL").bind(parentId).first<{ post_id: string; parent_comment_id: string | null }>();
    if (!parent || parent.post_id !== c.params.id) throw new ApiError(404, "not_found", "That comment doesn’t exist.");
    // Threads are one level deep (comment → replies), matching the approved UI.
    if (parent.parent_comment_id !== null) throw new ApiError(400, "validation_failed", "Reply to the original comment instead.", { field: "parentId" });
  }
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await c.env.DB.prepare("INSERT INTO comments(id, post_id, author_id, parent_comment_id, body, created_at) VALUES(?1, ?2, ?3, ?4, ?5, ?6)").bind(id, c.params.id, auth.user.id, parentId, body, createdAt).run();
  return json({ id, author: auth.user, body, createdAt, replies: [] }, 201);
}
