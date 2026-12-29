import type { Env } from "../env";

export interface Ctx {
  env: Env;
  request: Request;
  url: URL;
  /** Path parameters captured by the router (already URL-decoded strings). */
  params: Record<string, string>;
}

export type Handler = (c: Ctx) => Promise<Response>;
