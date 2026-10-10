// History is read a page at a time, newest first, by (scheduled_at, id): the
// cursor is the last entry of a page, and the next page starts just after it.
// Ties on scheduled_at (two activities due at 09:00) are broken by id, so no
// entry is skipped or shown twice. Pure, so it can be tested.

export type LogCursor = { scheduledAt: Date; id: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** History pages are this long unless the caller asks for fewer. */
export const DEFAULT_LOG_PAGE = 50;
export const MAX_LOG_PAGE = 100;

export function encodeLogCursor(entry: { scheduledAt: Date | string; id: string }): string {
  const at = new Date(entry.scheduledAt).toISOString();
  return Buffer.from(`${at}|${entry.id}`, "utf8").toString("base64url");
}

/** The cursor, or null when it isn't one of ours. */
export function decodeLogCursor(cursor: string | null | undefined): LogCursor | null {
  if (!cursor) return null;
  let text: string;
  try {
    text = Buffer.from(cursor, "base64url").toString("utf8");
  } catch {
    return null;
  }
  const [at, id, ...rest] = text.split("|");
  if (rest.length || !at || !id || !UUID.test(id)) return null;
  const scheduledAt = new Date(at);
  if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.toISOString() !== at) return null;
  return { scheduledAt, id };
}

/** A page size from the query string: the default when missing, within 1–100. */
export function logPageSize(value: string | null): number {
  const n = value == null ? DEFAULT_LOG_PAGE : parseInt(value, 10);
  if (!Number.isFinite(n) || n < 1) return DEFAULT_LOG_PAGE;
  return Math.min(n, MAX_LOG_PAGE);
}

/**
 * From one extra row fetched past the page: the page itself, and the cursor
 * for the next one (null when this was the last).
 */
export function splitLogPage<T extends { scheduledAt: Date | string; id: string }>(
  rows: T[],
  pageSize: number,
): { page: T[]; nextCursor: string | null } {
  if (rows.length <= pageSize) return { page: rows, nextCursor: null };
  const page = rows.slice(0, pageSize);
  return { page, nextCursor: encodeLogCursor(page[page.length - 1]) };
}
