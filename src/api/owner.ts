/** Read-only Owner workspace data. Changes go through the existing sanctions, chat and title endpoints. */
import type { Ctx } from "./types";
import { ApiError, json } from "../lib/http";
import { requireAuth } from "../lib/session";

const U = "(SELECT username FROM users WHERE id = ";

export async function view(c: Ctx): Promise<Response> {
  if (!(await requireAuth(c.env, c.request, c.url)).isOwner) throw new ApiError(403, "forbidden", "Only the Platform Owner can do that.");
  const now = new Date().toISOString(), week = new Date(Date.now() - 7 * 86400_000).toISOString();
  const q = (c.url.searchParams.get("q") ?? "").trim().slice(0, 64);
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const all = async (sql: string, ...a: unknown[]) => (await c.env.DB.prepare(sql).bind(...a).all()).results;
  const audit = (n: number) => all(`SELECT m.created_at AS at, m.category AS action, m.event_type AS type, a.username AS actor, t.username AS target FROM moderation_events m
    LEFT JOIN users a ON a.id = m.actor_user_id LEFT JOIN users t ON t.id = m.target_user_id
    WHERE IFNULL(m.category,'') LIKE ?1 ESCAPE '\\' OR IFNULL(a.username,'') LIKE ?1 ESCAPE '\\' OR IFNULL(t.username,'') LIKE ?1 ESCAPE '\\' ORDER BY m.created_at DESC LIMIT ${n}`, like);

  switch (c.params.view) {
    case "overview": {
      const [totals] = await all(`SELECT (SELECT COUNT(*) FROM users WHERE deleted_at IS NULL) AS members,
        (SELECT COUNT(*) FROM users WHERE deleted_at IS NULL AND created_at >= ?2) AS newThisWeek,
        (SELECT COUNT(*) FROM posts WHERE deleted_at IS NULL) AS posts,
        (SELECT COUNT(*) FROM comments WHERE deleted_at IS NULL) AS commentsAndReplies,
        (SELECT COUNT(*) FROM reports WHERE report_status = 'new') AS newReports,
        (SELECT COUNT(*) FROM sanctions WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?1)) AS activeRestrictions`, now, week);
      return json({ totals, recent: await audit(10) });
    }
    case "members":
      return json({ items: await all(`SELECT u.id, u.username, p.display_name AS name, u.account_status AS status, u.created_at AS joined FROM users u JOIN profiles p ON p.user_id = u.id
        WHERE u.deleted_at IS NULL AND (u.username LIKE ?1 ESCAPE '\\' OR p.display_name LIKE ?1 ESCAPE '\\' OR CAST(u.id AS TEXT) = ?2) ORDER BY CAST(u.id AS TEXT) = ?2 DESC, u.id DESC LIMIT 50`, like, q) });
    case "member": {
      const id = Number(c.url.searchParams.get("id"));
      return json({
        restrictions: await all("SELECT kind, days, reason, issued_at AS at, expires_at AS expires, revoked_at AS revoked, appeal_status AS appeal FROM sanctions WHERE user_id = ?1 ORDER BY issued_at DESC LIMIT 50", id),
        warnings: await all("SELECT reason, issued_at AS at FROM chat_warnings WHERE user_id = ?1 ORDER BY issued_at DESC LIMIT 200", id),
        posts: await all("SELECT body, created_at AS at FROM posts WHERE author_id = ?1 AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 10", id)
      });
    }
    case "administrators":
      return json({ items: await all(`SELECT user_id AS id, ${U}user_id) AS username, can_reports AS reports, can_sanction AS sanction, can_appeals AS appeals FROM platform_admins`) });
    case "enforcement":
      return json({ items: await all(`SELECT ${U}user_id) AS username, user_id AS id, kind, days, reason, ${U}issued_by) AS issuer, issued_at AS at, expires_at AS expires, revoked_at AS revoked, appeal_status AS appeal FROM sanctions ORDER BY issued_at DESC LIMIT 100`) });
    case "community-chat":
      return json({ items: await all(`SELECT user_id AS id, ${U}user_id) AS username, muted_until AS mutedUntil, removed_at AS removed FROM chat_restrictions WHERE removed_at IS NOT NULL OR muted_until > ?1`, now),
        recent: (await audit(200)).filter((e) => String(e.action).startsWith("chat_")) });
    case "chat-staff":
      return json({ items: await all(`SELECT user_id AS id, ${U}user_id) AS username, 'Admin' AS role FROM member_titles WHERE title_key = 'admin' UNION ALL SELECT user_id, ${U}user_id), 'Moderator' FROM community_mods`) });
    case "audit-logs":
      return json({ items: await audit(100) });
    default:
      throw new ApiError(404, "not_found", "Not found.");
  }
}
