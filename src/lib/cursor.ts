/**
 * Opaque keyset cursors: (created_at, id) of the last item returned. Keyset (not OFFSET) paging means rows
 * inserted or deleted between requests can never shift a page and cause duplicates or gaps.
 */
import { ApiError } from "./http";
import { b64uDecode, b64uEncode } from "./crypto";

const SHAPE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z\|[0-9a-f-]{36}$/;

export const encodeCursor = (createdAt: string, id: string): string => b64uEncode(new TextEncoder().encode(`${createdAt}|${id}`));

export function decodeCursor(raw: string | null): { createdAt: string; id: string } | null {
  if (!raw) return null;
  try {
    const text = new TextDecoder().decode(b64uDecode(raw.slice(0, 200)));
    if (!SHAPE.test(text)) throw new Error("shape");
    const [createdAt, id] = text.split("|");
    return { createdAt, id };
  } catch {
    throw new ApiError(400, "invalid_cursor", "That page marker isn’t valid. Reload and try again.");
  }
}

export function pageLimit(raw: string | null, fallback: number, max = 50): number {
  if (raw === null) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) throw new ApiError(400, "invalid_limit", "That page size isn’t valid.");
  return Math.min(n, max);
}
