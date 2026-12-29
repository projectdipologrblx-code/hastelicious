/** Member reports and the Platform Owner inbox. A report never restricts anyone by itself. */
import type { Ctx } from "./types";
import { ApiError, json, readJson, str } from "../lib/http";
import { requireAuth } from "../lib/session";
import { hit } from "../lib/ratelimit";
import { decodeCursor, encodeCursor, pageLimit } from "../lib/cursor";
import { powers } from "../lib/enforce";
import { likePattern } from "../lib/validate";

const CATEGORIES = ["harassment", "spam", "inappropriate_language", "impersonation", "other"];
const STATUSES = ["new", "reviewing", "resolved", "dismissed"];
const SEVERITIES = ["unrated", "low", "medium", "high", "severe"];
const bad = (m: string) => new ApiError(400, "validation_failed", m);
const missing = () => new ApiError(404, "not_found", "That doesn’t exist.");

/** Authority comes only from owner_roles via the session; titles such as Admin grant nothing here. */
async function owner(c: Ctx) {
  const auth = await requireAuth(c.env, c.request, c.url);
  if (!(await powers(c.env, auth)).reports) throw new ApiError(403, "forbidden", "You don’t have access to reports.");
  return auth;
}

export async function createReport(c: Ctx): Promise<Response> {
  const auth = await requireAuth(c.env, c.request, c.url);
  const b = await readJson(c.request);
  const type = str(b, "targetType") ?? "", id = String(b.targetId ?? "").slice(0, 40);
  const category = str(b, "category") ?? "", explanation = (str(b, "explanation") ?? "").trim();
  if (!CATEGORIES.includes(category)) throw bad("Choose a category.");
  if (explanation.length > 2000) throw bad("Keep the explanation under 2000 characters.");
  const sql: Record<string, string> = {
    user: "SELECT id AS uid, NULL AS body FROM users WHERE CAST(id AS TEXT) = ?1 AND deleted_at IS NULL",
    post: "SELECT author_id AS uid, body FROM posts WHERE id = ?1 AND deleted_at IS NULL",
    comment: "SELECT author_id AS uid, body FROM comments WHERE id = ?1 AND deleted_at IS NULL"
  };
  if (!Object.hasOwn(sql, type)) throw bad("Reporting chat messages isn’t available yet.");
  await hit(c.env, { key: `rp:${auth.user.id}`, max: 20, windowSec: 3600 });
  const t = await c.env.DB.prepare(sql[type]).bind(id).first<{ uid: number; body: string | null }>();
  if (!t) throw missing();
  if (t.uid === auth.user.id) throw bad("You can’t report yourself.");
  const now = new Date(), since = new Date(now.getTime() - 3600_000).toISOString();
  // One statement, so parallel requests cannot both pass the cooldown.
  const res = await c.env.DB.prepare(
    `INSERT INTO reports(id, reporter_id, target_type, target_id, target_user_id, category, explanation, evidence_excerpt, created_at)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9 WHERE NOT EXISTS
     (SELECT 1 FROM reports WHERE reporter_id = ?2 AND target_user_id = ?5 AND category = ?6 AND created_at > ?10)`
  ).bind(crypto.randomUUID(), auth.user.id, type, id, t.uid, category, explanation || null, t.body?.slice(0, 500) ?? null, now.toISOString(), since).run();
  if (!res.meta.changes) throw new ApiError(429, "report_cooldown", "You already reported this member for that concern. Try again in an hour.");
  return json({ ok: true }, 201);
}

const SELECT = `SELECT r.*, a.username AS reporter, t.username AS target, v.username AS reviewer,
  (SELECT COUNT(*) FROM reports x WHERE x.target_type = r.target_type AND x.target_id = r.target_id AND x.id <> r.id) AS related,
  (SELECT COUNT(DISTINCT s.reporter_id) FROM reports s WHERE s.target_user_id = r.target_user_id AND s.severity = 'severe' AND s.report_status <> 'dismissed' AND s.created_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days')) AS severe_reporters
  FROM reports r JOIN users a ON a.id = r.reporter_id LEFT JOIN users t ON t.id = r.target_user_id LEFT JOIN users v ON v.id = r.reviewed_by`;
type Row = Record<string, string | number | null>;
const LABEL: Record<string, string> = { user: "Member", post: "Post", comment: "Comment", chat_behavior: "Chat behavior" };
const view = (r: Row) => ({
  id: r.id, targetUserId: r.target_user_id, targetType: r.target_type, targetId: r.target_id, targetLabel: `${LABEL[String(r.target_type)]} by @${r.target ?? "unknown"}`,
  excerpt: r.evidence_excerpt ?? "No content captured.", category: r.category, severity: r.severity, explanation: r.explanation ?? "",
  status: r.report_status, createdAt: r.created_at, reporter: { username: r.reporter }, reviewer: r.reviewer, reviewedAt: r.reviewed_at,
  ownerNote: r.owner_note ?? "", relatedCount: r.related,
  // Policy: five distinct Severe reporters calls for an Owner review. It never restricts anyone by itself.
  severeReporters: r.severe_reporters, ownerReviewDue: Number(r.severe_reporters) >= 5
});

export async function listReports(c: Ctx): Promise<Response> {
  const me = await owner(c);
  const p = c.url.searchParams, where: string[] = [], args: (string | number)[] = [];
  if (!me.isOwner) { args.push(me.user.id); where.push("COALESCE(r.target_user_id, 0) <> ?1"); }
  const add = (sql: string, v: string) => { args.push(v); where.push(sql.replaceAll("?", `?${args.length}`)); };
  for (const [key, col, ok] of [["status", "r.report_status", STATUSES], ["category", "r.category", CATEGORIES], ["severity", "r.severity", SEVERITIES]] as const) {
    const v = p.get(key);
    if (v && v !== "all") { if (!ok.includes(v)) throw bad("That filter isn’t valid."); add(`${col} = ?`, v); }
  }
  const q = (p.get("q") ?? "").trim().slice(0, 60);
  if (q) add("(t.username LIKE ? ESCAPE '\\' OR a.username LIKE ? ESCAPE '\\' OR r.explanation LIKE ? ESCAPE '\\')", likePattern(q));
  const asc = p.get("sort") === "oldest", cur = decodeCursor(p.get("cursor"));
  if (cur) { args.push(cur.createdAt, cur.id); where.push(`(r.created_at, r.id) ${asc ? ">" : "<"} (?${args.length - 1}, ?${args.length})`); }
  const limit = pageLimit(p.get("limit"), 15), dir = asc ? "ASC" : "DESC";
  const { results } = await c.env.DB.prepare(`${SELECT} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY r.created_at ${dir}, r.id ${dir} LIMIT ${limit + 1}`).bind(...args).all<Row>();
  const page = results.slice(0, limit), last = page[page.length - 1];
  return json({ items: page.map(view), nextCursor: results.length > limit ? encodeCursor(String(last.created_at), String(last.id)) : null });
}

async function load(c: Ctx, me: { isOwner: boolean; user: { id: number } }) {
  const r = await c.env.DB.prepare(`${SELECT} WHERE r.id = ?1`).bind(c.params.id).first<Row>();
  if (!r || (!me.isOwner && r.target_user_id === me.user.id)) throw missing();
  return view(r);
}
export async function getReport(c: Ctx): Promise<Response> { const me = await owner(c); return json(await load(c, me)); }

export async function updateReport(c: Ctx): Promise<Response> {
  const auth = await owner(c);
  const b = await readJson(c.request), before = await load(c, auth);
  const status = str(b, "status") ?? String(before.status), severity = str(b, "severity") ?? String(before.severity);
  const note = str(b, "ownerNote") ?? before.ownerNote;
  if (!STATUSES.includes(status) || !SEVERITIES.includes(severity) || String(note).length > 2000) throw bad("Check the status, severity and note.");
  const now = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE reports SET report_status = ?1, severity = ?2, owner_note = ?3, reviewed_by = ?4, reviewed_at = ?5 WHERE id = ?6").bind(status, severity, note, auth.user.id, now, c.params.id),
    c.env.DB.prepare("INSERT INTO moderation_events(id, event_type, category, actor_user_id, report_id, created_at) VALUES(?1, 'report_review', ?2, ?3, ?4, ?5)").bind(crypto.randomUUID(), `${status}:${severity}`, auth.user.id, c.params.id, now)
  ]);
  return json(await load(c, auth));
}

export async function reportCounts(c: Ctx): Promise<Response> {
  await owner(c);
  const r = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM reports WHERE report_status = 'new'").first<{ n: number }>();
  return json({ new: r?.n ?? 0 });
}

export async function auditLog(c: Ctx): Promise<Response> {
  if (!(await requireAuth(c.env, c.request, c.url)).isOwner) throw new ApiError(403, "forbidden", "Only the Platform Owner can do that.");
  const { results } = await c.env.DB.prepare(
    `SELECT m.category AS action, m.created_at AS at, a.username AS actor, t.username AS target FROM moderation_events m
     LEFT JOIN users a ON a.id = m.actor_user_id LEFT JOIN users t ON t.id = m.target_user_id ORDER BY m.created_at DESC LIMIT 30`
  ).all();
  return json({ items: results });
}
