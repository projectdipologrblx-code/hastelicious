export class ChatRoom {
  constructor(
    private readonly state: DurableObjectState,
    private readonly env: unknown
  ) {
    // Phase 4 will implement room membership, WebSocket delivery,
    // server-authoritative expiry, and ephemeral message cleanup.
    // No chat message content is written to D1.
  }

  async fetch(_request: Request): Promise<Response> {
    return Response.json(
      {
        error: "chat_not_implemented",
        message: "Chat behavior is reserved for Phase 4."
      },
      {
        status: 501,
        headers: { "Cache-Control": "no-store" }
      }
    );
  }
}
