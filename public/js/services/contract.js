/**
 * Frontend ↔ backend contract. Pages and components talk ONLY to `api` (see ./index.js).
 * Phase 3: implemented by ./http-adapter.js against the Worker's /api/* endpoints (D1-backed).
 *
 * @typedef {{id:number, username:string, displayName:string, avatarKey:string, verified:boolean, titles:string[]}} PublicUser
 * @typedef {{id:string, author:PublicUser, body:string, createdAt:string, editedAt:string|null, reactions:Record<string,number>, myReaction:string|null, commentCount:number}} Post
 * @typedef {{id:string, author:PublicUser, body:string, createdAt:string, replies:Comment[]}} Comment
 * @typedef {{id:string, targetType:'post'|'comment'|'user'|'chat_behavior', targetId:string, targetLabel:string, excerpt:string, category:string, explanation:string, status:'new'|'reviewing'|'resolved'|'dismissed', createdAt:string, reporter:PublicUser, ownerNote:string, relatedCount:number}} Report
 *
 * Adapter methods (all async; reject with Error(message) on failure; timestamps are UTC ISO strings):
 *   isMock: boolean
 *   auth.session() → {user: PublicUser, isOwner: boolean, hasRecoveryPin: boolean, pinNeedsPassword: boolean} | null
 *   auth.login({username,password}) · auth.logout() · auth.register({username,displayName,password})
 *   auth.recoverBegin({username}) · auth.recoverReset({username,pin,newPassword})
 *   auth.setRecoveryPin({pin, password?}) (password required when pinNeedsPassword) · auth.changePassword({current,next})
 *   posts.page({authorId?,cursor?,limit=15}) → {items:Post[], nextCursor:string|null} · posts.create({body}) → Post · posts.update(id,{body}) → Post · posts.remove(id) → void   (own posts only; server-enforced)
 *   posts.react(postId, key|null) → Post   (updates or removes the member's single reaction) · posts.reactions(postId) → {total, byType:{[key]:{count, users:PublicUser[]}}}
 *   comments.page({postId,cursor?,limit=10}) → {items:Comment[], nextCursor:string|null} · comments.add({postId,parentId?,body}) → Comment
 *   members.list({query,followingOnly}) → {items:(PublicUser & {isFollowing})[], followingCount}
 *   members.suggested() → PublicUser[] · members.get(id) → {user:PublicUser&{bio,joinedAt}, stats:{posts,followers,following}, isFollowing, isSelf} | null
 *   members.follow(id,on) → void · profile.update({displayName,username,bio,avatarKey}) → PublicUser
 *   chat.room() → {name,description,createdAt,memberCount,onlineCount} · chat.messages() → {id,author,body,createdAt}[]
 *   chat.members() → (PublicUser & {online:boolean})[] · chat.send(body) → message
 *   chat.connect(onEvent) → leave()   (events: status, message, presence, refresh)
 *   titles.set(userId, title, on) → {titles}   (server-authorized); members.get also returns manageableTitles:string[]
 *   reports.create({targetType,targetId,label,excerpt,category,explanation}) → Report   (owner-visible only)
 *   reports.list({status,category}) → Report[] · reports.get(id) → Report|null · reports.update(id,{status?,ownerNote?}) → Report · reports.counts() → {new:number}
 *   Report.snapshot (chat reports): {sender:PublicUser, body, sentAt}|null — Message Evidence Snapshot, one message only, captured server-side from targetId; never sent by the client
 *   stats.overview(days) → aggregate counters/series (later phase)
 *
 * Phase 3 implements auth, posts, comments, members and profile. chat.* and titles.* are live (Phase 4); reports.* and stats.* reject with "…isn’t available yet." until their phases.
 */
export const REQUIRED_NAMESPACES = ['auth', 'posts', 'comments', 'members', 'profile', 'titles', 'chat', 'reports', 'stats'];
export function assertContract(adapter) {
  const missing = REQUIRED_NAMESPACES.filter((n) => !adapter[n]);
  if (missing.length) throw new Error('API adapter missing: ' + missing.join(', '));
  return adapter;
}
