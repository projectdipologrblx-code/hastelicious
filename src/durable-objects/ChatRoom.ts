/**
 * The single Community Chat room: live WebSocket delivery, presence and ephemeral messages (DO SQLite only).
 * "Inside the room" means holding a live socket. While anyone is inside there is no expiry countdown. When the last
 * one leaves, messages are removed 10 minutes later unless someone returns. The room itself is never removed.
 * Reached only through the Worker, which has already authenticated the member.
 */
import { chatAccess } from "../lib/chat-access";
import type { Env } from "../env";

export const IDLE_MS = 10 * 60_000;
const SWEEP_MS = 60_000;
const STALE_MS = 150_000; // clients ping every 30 s; background tabs may be throttled to once a minute
const MAX_MESSAGES = 500;
const MAX_SOCKETS_PER_USER = 5;

interface Attachment { userId: number; sessionId: string; joinedAt: number }

export class ChatRoom {
  constructor(
    private readonly state: DurableObjectState,
    private readonly env: Env
  ) {
    state.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS messages (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, author_id INTEGER NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL)"
    );
    // Answers pings without waking a hibernated object, and records when each socket was last heard from.
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === "/socket") return this.connect(request);
    await this.settle();
    if (path === "/presence") return Response.json({ online: [...new Set(this.live().map((ws) => this.info(ws).userId))] });
    if (path === "/refresh") {
      await this.broadcast({ type: "refresh" });
      return Response.json({ ok: true });
    }
    if (path === "/messages" && request.method === "GET") {
      const rows = this.state.storage.sql.exec("SELECT id, author_id AS authorId, body, created_at AS createdAt FROM messages ORDER BY seq").toArray();
      return Response.json({ messages: rows });
    }
    if (path === "/messages" && request.method === "POST") {
      const m = (await request.json()) as { id: string; author: { id: number }; body: string; createdAt: string };
      if (!this.live().some((ws) => this.info(ws).userId === m.author.id)) return Response.json({ error: "not_in_room" }, { status: 409 });
      if (!(await chatAccess(this.env, m.author.id)).send) {
        await this.broadcast(null); // drops anyone who may no longer be here
        return Response.json({ error: "restricted" }, { status: 403 });
      }
      this.state.storage.sql.exec("INSERT INTO messages (id, author_id, body, created_at) VALUES (?, ?, ?, ?)", m.id, m.author.id, m.body, m.createdAt);
      this.state.storage.sql.exec("DELETE FROM messages WHERE seq <= (SELECT MAX(seq) FROM messages) - ?", MAX_MESSAGES);
      await this.broadcast({ type: "message", message: m });
      return Response.json({ ok: true });
    }
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  private async connect(request: Request): Promise<Response> {
    const userId = Number(request.headers.get("X-User-Id"));
    const sessionId = request.headers.get("X-Session-Id");
    if (!userId || !sessionId) return Response.json({ error: "forbidden" }, { status: 403 });
    await this.settle(); // purge first if the deadline passed before this member returned
    const mine = this.live().filter((ws) => this.info(ws).userId === userId).sort((a, b) => this.info(a).joinedAt - this.info(b).joinedAt);
    for (const old of mine.slice(0, Math.max(0, mine.length - MAX_SOCKETS_PER_USER + 1))) old.close(4000, "replaced");
    const pair = new WebSocketPair();
    this.state.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ userId, sessionId, joinedAt: Date.now() } satisfies Attachment);
    await this.settle(); // someone is inside: cancel any countdown
    await this.broadcast({ type: "presence" });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  private info(ws: WebSocket): Attachment {
    return ws.deserializeAttachment() as Attachment;
  }

  /** Open sockets heard from recently. Silent ones (dead phones, lost networks) are closed here. */
  private live(leaving?: WebSocket): WebSocket[] {
    const now = Date.now();
    return this.state.getWebSockets().filter((ws) => {
      if (ws === leaving || ws.readyState !== 1) return false;
      const seen = this.state.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? this.info(ws).joinedAt;
      if (now - Math.max(seen, this.info(ws).joinedAt) <= STALE_MS) return true;
      ws.close(4000, "stale");
      return false;
    });
  }

  /** Brings the countdown and alarm in line with who is inside. Safe to call at any time, including after restarts. */
  private async settle(leaving?: WebSocket): Promise<void> {
    const storage = this.state.storage;
    const now = Date.now();
    if (this.live(leaving).length) {
      await storage.delete("deadline");
      const alarm = await storage.getAlarm();
      if (alarm === null || alarm > now + SWEEP_MS) await storage.setAlarm(now + SWEEP_MS);
      return;
    }
    const empty = storage.sql.exec("SELECT 1 FROM messages LIMIT 1").toArray().length === 0;
    let deadline = await storage.get<number>("deadline");
    if (!empty && deadline === undefined) {
      deadline = now + IDLE_MS;
      await storage.put("deadline", deadline);
    }
    if (empty || now >= deadline!) {
      storage.sql.exec("DELETE FROM messages");
      await storage.delete("deadline");
      await storage.deleteAlarm();
      return;
    }
    await storage.setAlarm(deadline!);
  }

  /** Delivers only to sockets whose session is still valid; signed-out, reset or suspended members are dropped. */
  private async broadcast(payload: unknown, leaving?: WebSocket): Promise<void> {
    const sockets = this.live(leaving);
    const ids = [...new Set(sockets.map((ws) => this.info(ws).sessionId))];
    const valid = new Set<string>();
    for (let i = 0; i < ids.length; i += 90) {
      const part = ids.slice(i, i + 90);
      const rows = await this.env.DB.prepare(
        `SELECT s.id FROM sessions s JOIN users u ON u.id = s.user_id AND u.deleted_at IS NULL AND u.account_status = 'active'
         WHERE s.revoked_at IS NULL AND s.expires_at > ?1
           AND NOT EXISTS (SELECT 1 FROM sanctions x WHERE x.user_id = u.id AND x.kind = 'ban' AND x.revoked_at IS NULL AND (x.expires_at IS NULL OR x.expires_at > ?1))
           AND NOT EXISTS (SELECT 1 FROM chat_restrictions r WHERE r.user_id = u.id AND r.removed_at IS NOT NULL)
           AND s.id IN (${part.map(() => "?").join(",")})`
      ).bind(new Date().toISOString(), ...part).all<{ id: string }>();
      for (const r of rows.results) valid.add(r.id);
    }
    const text = payload === null ? null : JSON.stringify(payload);
    for (const ws of sockets) {
      if (!valid.has(this.info(ws).sessionId)) ws.close(4001, "session ended");
      else if (text) ws.send(text);
    }
  }

  async alarm(): Promise<void> {
    await this.broadcast(null); // periodic session check
    await this.settle();
  }

  async webSocketMessage(): Promise<void> {
    // Sending goes through the authenticated HTTP API; the socket only delivers.
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.left(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.left(ws);
  }

  private async left(ws: WebSocket): Promise<void> {
    try {
      ws.close(1000, "closed");
    } catch {
      /* already closed */
    }
    await this.settle(ws);
    await this.broadcast({ type: "presence" }, ws);
  }
}
