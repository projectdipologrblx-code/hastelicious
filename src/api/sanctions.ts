/** Platform Administrators, softbans, bans and appeals. */
import { notifyRoom } from "./chat";
import { canModerateChat } from "./chat-mod";
import type { Ctx } from "./types";
import { ApiError, json, readJson, str } from "../lib/http";
import { lookupSession, requireAuth } from "../lib/session";
import { hit } from "../lib/ratelimit";
import { powers } from "../lib/enforce";

const deny = () => new ApiError(403, "forbidden", "You aren’t allowed to do that.");
const bad = (m: string) => new ApiError(400, "validation_failed", m);
const iso = (ms = Date.now()) => new Date(ms).toISOString();
const DAY = 86400_000;
const REMOVED = "[Removed by moderation]";
type S = { id: string; user_id: number; kind: string; days: number | null; issued_by: number | null; issued_at: string; appeal_status: string | null };

const appealBy = (s: S) => s.kind === "ban" && s.days === null ? null : iso(Date.parse(s.issued_at) + (s.kind === "softban" || (s.days ?? 0) <= 3 ? 7 : s.days === 7 ? 14 : 30) * DAY);
const log = (c: Ctx, actor: number, target: number, what: string) =>
  c.env.DB.prepare("INSERT INTO moderation_events(id, event_type, category, actor_user_id, target_user_id, created_at) VALUES(?1, 'owner_action', ?2, ?3, ?4, ?5)").bind(crypto.randomUUID(), what, actor, target, iso());

export async function setAdmin(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  if (!auth.isOwner) throw deny();
  const b = await readJson(c.request), id = Number(c.params.id);
  if (id === auth.user.id || !(await c.env.DB.prepare("SELECT 1 AS x FROM users WHERE id = ?1 AND deleted_at IS NULL").bind(id).first())) throw bad("Choose another member.");
  const [r, s, a] = [b.reports, b.sanction, b.appeals].map((v) => (v === true ? 1 : 0));
  await c.env.DB.batch([
    r || s || a
      ? c.env.DB.prepare("INSERT OR REPLACE INTO platform_admins VALUES(?1, ?2, ?3, ?4, ?5, ?6)").bind(id, r, s, a, auth.user.id, iso())
      : c.env.DB.prepare("DELETE FROM platform_admins WHERE user_id = ?1").bind(id),
    log(c, auth.user.id, id, `platform_admin:${r}${s}${a}`)
  ]);
  return json({ ok: true });
}

export async function issue(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  if (!(await powers(c.env, auth)).sanction) throw deny();
  const b = await readJson(c.request), id = Number(b.userId), kind = str(b, "kind"), reason = (str(b, "reason") ?? "").trim();
  const permanent = kind === "ban" && b.days === null, days = kind === "ban" && !permanent ? Number(b.days) : null;
  if ((kind !== "softban" && kind !== "ban") || (days !== null && ![1, 3, 7, 30].includes(days)) || !reason || reason.length > 500) throw bad("Check the action, duration and reason.");
  if (permanent && !auth.isOwner) throw deny();
  const t = await c.env.DB.prepare("SELECT EXISTS(SELECT 1 FROM owner_roles WHERE user_id = u.id) AS o, EXISTS(SELECT 1 FROM platform_admins WHERE user_id = u.id) AS a FROM users u WHERE u.id = ?1 AND u.deleted_at IS NULL").bind(id).first<{ o: number; a: number }>();
  if (!t) throw bad("That member doesn’t exist.");
  if (id === auth.user.id || t.o || (t.a && !auth.isOwner)) throw deny();
  await hit(c.env, { key: `sn:${auth.user.id}`, max: 30, windowSec: 3600 });
  const now = Date.now(), ends = kind === "softban" ? iso(now + 3600_000) : days ? iso(now + days * DAY) : null;
  const db = c.env.DB, work = [
    db.prepare("INSERT INTO sanctions(id, user_id, kind, days, reason, issued_by, issued_at, expires_at) VALUES(?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)").bind(crypto.randomUUID(), id, kind, days, reason, auth.user.id, iso(now), ends),
    log(c, auth.user.id, id, `${kind}:${permanent ? "permanent" : days ?? "1h"}`)
  ];
  if (kind === "softban") work.push(
    db.prepare("DELETE FROM reactions WHERE user_id = ?1").bind(id),
    // Text is overwritten for good. A row stays visible only where other members replied beneath it.
    db.prepare("UPDATE comments SET body = ?2, deleted_at = CASE WHEN EXISTS(SELECT 1 FROM comments x WHERE x.parent_comment_id = comments.id AND x.author_id <> ?1 AND x.deleted_at IS NULL) THEN deleted_at ELSE COALESCE(deleted_at, ?3) END WHERE author_id = ?1").bind(id, REMOVED, iso(now)),
    db.prepare("UPDATE posts SET body = ?2, removed_at = ?3, deleted_at = CASE WHEN EXISTS(SELECT 1 FROM comments x WHERE x.post_id = posts.id AND x.author_id <> ?1 AND x.deleted_at IS NULL) THEN deleted_at ELSE COALESCE(deleted_at, ?3) END WHERE author_id = ?1").bind(id, REMOVED, iso(now))
  );
  await db.batch(work);
  await notifyRoom(c.env); // closes banned members’ live sockets now
  return json({ ok: true }, 201);
}

/** Works for banned members too: it needs a session only, and exposes nothing but their own actions. */
async function signedIn(c: Ctx) {
  const s = await lookupSession(c.env, c.request, c.url);
  if (s.status !== "ok") throw new ApiError(401, "unauthenticated", "Please sign in.");
  return s.auth;
}

export async function mine(c: Ctx): Promise<Response> {
  const auth = await signedIn(c);
  const { results } = await c.env.DB.prepare("SELECT * FROM sanctions WHERE user_id = ?1 ORDER BY issued_at DESC LIMIT 20").bind(auth.user.id).all<S & Record<string, unknown>>();
  return json({ items: results.map((s) => ({ id: s.id, kind: s.kind, days: s.days, reason: s.reason, issuedAt: s.issued_at, expiresAt: s.expires_at, revoked: !!s.revoked_at, appealStatus: s.appeal_status, appealBy: appealBy(s),
    canAppeal: (appealBy(s) === null ? s.appeal_status !== "pending" && !s.revoked_at : !s.appeal_status && appealBy(s)! > iso()) })) });
}

export async function appeal(c: Ctx): Promise<Response> {
  const auth = await signedIn(c);
  const b = await readJson(c.request), text = (str(b, "text") ?? "").trim(), evidence = (str(b, "evidence") ?? "").trim();
  if (!text || text.length > 2000 || evidence.length > 2000) throw bad("Explain your case in up to 2000 characters.");
  await hit(c.env, { key: `ap:${auth.user.id}`, max: 10, windowSec: 3600 });
  const s = await c.env.DB.prepare("SELECT * FROM sanctions WHERE id = ?1 AND user_id = ?2").bind(c.params.id, auth.user.id).first<S & { revoked_at: string | null }>();
  if (!s) throw new ApiError(404, "not_found", "That doesn’t exist.");
  const due = appealBy(s);
  if (due === null ? s.appeal_status === "pending" || s.revoked_at : s.appeal_status || due <= iso()) throw bad("This action can’t be appealed now.");
  await c.env.DB.prepare("UPDATE sanctions SET appeal_text = ?2, appeal_evidence = ?3, appealed_at = ?4, appeal_status = 'pending', decided_by = NULL, decided_at = NULL WHERE id = ?1").bind(s.id, text, evidence || null, iso()).run();
  return json({ ok: true }, 201);
}

export async function listAppeals(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  const p = await powers(c.env, auth);
  const chat = await canModerateChat(c.env, auth);
  if (!p.appeals && !p.sanction && !p.reports && !chat) throw deny();
  const { results } = p.appeals
    ? await c.env.DB.prepare("SELECT s.*, u.username FROM sanctions s JOIN users u ON u.id = s.user_id WHERE s.appeal_status = 'pending' AND s.user_id <> ?1 ORDER BY s.appealed_at LIMIT 50").bind(auth.user.id).all()
    : { results: [] };
  return json({ items: results, powers: { ...p, chat }, isOwner: auth.isOwner });
}

export async function decide(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  if (!(await powers(c.env, auth)).appeals) throw deny();
  const b = await readJson(c.request), outcome = str(b, "outcome") ?? "", days = Number(b.days);
  const s = await c.env.DB.prepare("SELECT * FROM sanctions WHERE id = ?1 AND appeal_status = 'pending'").bind(c.params.id).first<S>();
  if (!s || s.user_id === auth.user.id) throw deny();
  const permanent = s.kind === "ban" && s.days === null;
  if (permanent && !auth.isOwner) throw deny();
  if (!permanent && s.issued_by === auth.user.id) {
    const other = await c.env.DB.prepare("SELECT 1 AS x FROM platform_admins WHERE can_appeals = 1 AND user_id NOT IN (?1, ?2)").bind(auth.user.id, s.user_id).first();
    if (other || !auth.isOwner) throw new ApiError(403, "independent_review", "A different reviewer must decide this appeal.");
  }
  if (!["upheld", "reduced", "reversed"].includes(outcome)) throw bad("Choose an outcome.");
  if (outcome === "reduced" && (s.kind !== "ban" || ![1, 3, 7, 30].includes(days) || (s.days !== null && days >= s.days))) throw bad("Choose a shorter standard duration.");
  const now = iso();
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE sanctions SET appeal_status = ?2, decided_by = ?3, decided_at = ?4 WHERE id = ?1").bind(s.id, outcome, auth.user.id, now),
    ...(outcome === "reversed" ? [c.env.DB.prepare("UPDATE sanctions SET revoked_at = ?2 WHERE id = ?1").bind(s.id, now)] : []),
    ...(outcome === "reduced" ? [c.env.DB.prepare("UPDATE sanctions SET days = ?2, expires_at = ?3 WHERE id = ?1").bind(s.id, days, iso(Date.parse(s.issued_at) + days * DAY))] : []),
    log(c, auth.user.id, s.user_id, `appeal:${outcome}`)
  ]);
  return json({ ok: true });
}
