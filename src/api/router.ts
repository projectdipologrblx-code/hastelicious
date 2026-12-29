/** /api/* routing, CSRF origin check and uniform, non-leaking error handling. */
import * as chatMod from "./chat-mod";
import type { Env } from "../env";
import type { Ctx, Handler } from "./types";
import { ApiError, assertSameOrigin, errorResponse, json } from "../lib/http";
import * as auth from "./auth";
import * as posts from "./posts";
import * as members from "./members";
import * as titles from "./titles";
import * as reports from "./reports";
import * as sanctions from "./sanctions";
import * as chat from "./chat";
import * as owner from "./owner";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
interface Route {
  method: Method;
  re: RegExp;
  keys: string[];
  handler: Handler;
}

const route = (method: Method, path: string, handler: Handler): Route => ({
  method,
  re: new RegExp("^" + path.replace(/:[a-zA-Z]+/g, "([^/]+)") + "/?$"),
  keys: (path.match(/:[a-zA-Z]+/g) ?? []).map((k) => k.slice(1)),
  handler
});

const ROUTES: Route[] = [
  route("GET", "/api/auth/session", auth.getSession),
  route("POST", "/api/auth/register", auth.register),
  route("POST", "/api/auth/login", auth.login),
  route("POST", "/api/auth/logout", auth.logout),
  route("POST", "/api/auth/recover/begin", auth.recoverBegin),
  route("POST", "/api/auth/recover/reset", auth.recoverReset),
  route("PUT", "/api/auth/recovery-pin", auth.setRecoveryPin),
  route("POST", "/api/auth/password", auth.changePassword),

  route("GET", "/api/posts", posts.listPosts),
  route("POST", "/api/posts", posts.createPost),
  route("PATCH", "/api/posts/:id", posts.updatePost),
  route("DELETE", "/api/posts/:id", posts.deletePost),
  route("PUT", "/api/posts/:id/reaction", posts.setReaction),
  route("DELETE", "/api/posts/:id/reaction", posts.removeReaction),
  route("GET", "/api/posts/:id/reactions", posts.reactionBreakdown),
  route("GET", "/api/posts/:id/comments", posts.listComments),
  route("POST", "/api/posts/:id/comments", posts.addComment),

  route("GET", "/api/members", members.listMembers),
  route("GET", "/api/members/suggested", members.suggestedMembers),
  route("GET", "/api/members/:id", members.getMember),
  route("PUT", "/api/members/:id/follow", members.follow),
  route("DELETE", "/api/members/:id/follow", members.unfollow),
  route("PATCH", "/api/profile", members.updateProfile),
  route("PUT", "/api/members/:id/titles/:title", titles.grantTitle),
  route("DELETE", "/api/members/:id/titles/:title", titles.revokeTitle),

  route("POST", "/api/reports", reports.createReport),
  route("GET", "/api/reports", reports.listReports),
  route("GET", "/api/reports/counts", reports.reportCounts),
  route("GET", "/api/reports/:id", reports.getReport),
  route("PATCH", "/api/reports/:id", reports.updateReport),
  route("GET", "/api/owner/data/:view", owner.view),
  route("GET", "/api/owner/audit", reports.auditLog),
  route("PUT", "/api/platform-admins/:id", sanctions.setAdmin),
  route("POST", "/api/sanctions", sanctions.issue),
  route("GET", "/api/sanctions/mine", sanctions.mine),
  route("POST", "/api/sanctions/:id/appeal", sanctions.appeal),
  route("GET", "/api/appeals", sanctions.listAppeals),
  route("PATCH", "/api/appeals/:id", sanctions.decide),
  route("PUT", "/api/chat/moderators/:id", chatMod.setModerator),
  route("POST", "/api/chat/moderation", chatMod.moderate),
  route("GET", "/api/chat/warnings/mine", chatMod.myWarnings),
  route("GET", "/api/chat/room", chat.getRoom),
  route("GET", "/api/chat/members", chat.listChatMembers),
  route("GET", "/api/chat/messages", chat.listMessages),
  route("POST", "/api/chat/messages", chat.sendMessage),
  route("GET", "/api/chat/socket", chat.openSocket)
];

// Areas that belong to later approved phases answer clearly instead of pretending to work.
const LATER_PHASE = /^\/api\/(stats)(\/|$)/;

export async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  try {
    if (LATER_PHASE.test(url.pathname)) {
      throw new ApiError(501, "not_implemented", "This feature isn’t available yet.");
    }
    const path = url.pathname;
    const matches = ROUTES.filter((r) => r.re.test(path));
    if (matches.length === 0) throw new ApiError(404, "not_found", "Not found.");
    const method = request.method === "HEAD" ? "GET" : request.method;
    const hit = matches.find((r) => r.method === method);
    if (!hit) throw new ApiError(405, "method_not_allowed", "That method isn’t allowed.", {}, { Allow: matches.map((m) => m.method).join(", ") });
    if (method !== "GET") assertSameOrigin(request, url);
    const m = hit.re.exec(path)!;
    const params: Record<string, string> = {};
    hit.keys.forEach((k, i) => {
      try {
        params[k] = decodeURIComponent(m[i + 1]);
      } catch {
        throw new ApiError(400, "invalid_field", "That address isn’t valid.");
      }
    });
    const ctx: Ctx = { env, request, url, params };
    return await hit.handler(ctx);
  } catch (e) {
    if (e instanceof ApiError) return errorResponse(e);
    // Unexpected failure: log only the error type (never request data, SQL parameters or secrets) and return a generic body.
    console.error("api_error", e instanceof Error ? e.name : "unknown");
    return json({ error: "server_error", message: "Something went wrong. Please try again." }, 500);
  }
}
