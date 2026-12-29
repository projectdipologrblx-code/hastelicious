/** Title hierarchy, highest first. OWNER comes from owner_roles; the rest from member_titles. MEMBER is the fallback. */
export const TITLE_ORDER = ["owner", "admin", "moderator", "star_creator", "vip", "content_creator"] as const;
export type Title = (typeof TITLE_ORDER)[number] | "member";

/** Extra columns for any query that builds a PublicUser and aliases the users table as `u`. */
export const TITLE_COLS = `COALESCE((SELECT group_concat(t.title_key) FROM member_titles t WHERE t.user_id = u.id), '') ||
  CASE WHEN EXISTS(SELECT 1 FROM community_mods cm WHERE cm.user_id = u.id) THEN ',moderator' ELSE '' END AS titles,
  EXISTS(SELECT 1 FROM owner_roles o WHERE o.user_id = u.id) AS is_owner`;

export function orderTitles(titles: string | null, isOwner: number): Title[] {
  const held = new Set((titles ?? "").split(","));
  if (isOwner === 1) held.add("owner");
  const list: Title[] = TITLE_ORDER.filter((t) => held.has(t));
  return list.length ? list : ["member"];
}
