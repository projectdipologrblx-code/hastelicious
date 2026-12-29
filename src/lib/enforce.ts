import type { Env } from "../env";
import { ApiError } from "./http";

export async function assertNotSanctioned(env: Env, userId: number, kind: "ban" | "softban"): Promise<void> {
  const row = await env.DB.prepare("SELECT 1 AS x FROM sanctions WHERE user_id = ?1 AND kind = ?2 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?3)")
    .bind(userId, kind, new Date().toISOString()).first();
  if (row) throw kind === "ban"
    ? new ApiError(403, "account_banned", "Your account is banned. You can still submit an appeal.")
    : new ApiError(403, "softbanned", "You’re temporarily restricted from posting, commenting and reacting.");
}

/** Platform authority. Community Chat titles are never consulted here. */
export async function powers(env: Env, auth: { isOwner: boolean; user: { id: number } }) {
  if (auth.isOwner) return { reports: true, sanction: true, appeals: true };
  const r = await env.DB.prepare("SELECT can_reports, can_sanction, can_appeals FROM platform_admins WHERE user_id = ?1").bind(auth.user.id).first<Record<string, number>>();
  return { reports: !!r?.can_reports, sanction: !!r?.can_sanction, appeals: !!r?.can_appeals };
}
