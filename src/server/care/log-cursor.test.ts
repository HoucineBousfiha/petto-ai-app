import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_LOG_PAGE,
  decodeLogCursor,
  encodeLogCursor,
  logPageSize,
  MAX_LOG_PAGE,
  splitLogPage,
} from "./log-cursor";

const ID = "3f2b8c1e-9a4d-4c2b-8e7f-1a2b3c4d5e6f";

/** care_logs newest first by (scheduled_at, id), as the route orders them. */
function logs(n: number) {
  const rows = Array.from({ length: n }, (_, i) => ({
    // Two entries per minute, so ties on scheduled_at are common.
    scheduledAt: new Date(Date.UTC(2026, 9, 10, 9, Math.floor(i / 2))),
    id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
  }));
  return rows.sort((a, b) => b.scheduledAt.getTime() - a.scheduledAt.getTime() || b.id.localeCompare(a.id));
}

/** The route's WHERE: strictly after the cursor in that order. */
function after(rows: ReturnType<typeof logs>, cursor: string | null) {
  const c = decodeLogCursor(cursor);
  if (!c) return rows;
  return rows.filter(
    (r) =>
      r.scheduledAt.getTime() < c.scheduledAt.getTime() ||
      (r.scheduledAt.getTime() === c.scheduledAt.getTime() && r.id < c.id),
  );
}

describe("log cursor", () => {
  it("round-trips", () => {
    const at = new Date("2026-10-10T07:30:00.000Z");
    assert.deepEqual(decodeLogCursor(encodeLogCursor({ scheduledAt: at, id: ID })), { scheduledAt: at, id: ID });
  });

  it("accepts the date as the database returns it (a string)", () => {
    const c = decodeLogCursor(encodeLogCursor({ scheduledAt: "2026-10-10T07:30:00.000Z", id: ID }));
    assert.equal(c?.scheduledAt.toISOString(), "2026-10-10T07:30:00.000Z");
  });

  it("refuses anything that isn't one of ours", () => {
    for (const bad of ["", "not-a-cursor", Buffer.from("2026-10-10|x").toString("base64url"),
      Buffer.from(`yesterday|${ID}`).toString("base64url"),
      Buffer.from(`2026-10-10T07:30:00.000Z|${ID}|extra`).toString("base64url")]) {
      assert.equal(decodeLogCursor(bad), null, bad);
    }
    assert.equal(decodeLogCursor(null), null);
  });
});

describe("logPageSize", () => {
  it("defaults, and stays within 1–100", () => {
    assert.equal(logPageSize(null), DEFAULT_LOG_PAGE);
    assert.equal(logPageSize("20"), 20);
    assert.equal(logPageSize("500"), MAX_LOG_PAGE);
    assert.equal(logPageSize("0"), DEFAULT_LOG_PAGE);
    assert.equal(logPageSize("abc"), DEFAULT_LOG_PAGE);
  });
});

describe("paging through History", () => {
  it("shows every entry exactly once, ties on the same minute included", () => {
    const all = logs(237);
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      // The route fetches one row past the page to know if there's another.
      const next: { page: { id: string }[]; nextCursor: string | null } = splitLogPage(after(all, cursor).slice(0, 51), 50);
      seen.push(...next.page.map((r) => r.id));
      cursor = next.nextCursor;
      pages++;
    } while (cursor && pages < 20);
    assert.equal(pages, 5);
    assert.equal(seen.length, all.length);
    assert.equal(new Set(seen).size, all.length);
    assert.deepEqual(seen, all.map((r) => r.id));
  });

  it("has no next page when the last one is exactly full", () => {
    const { page, nextCursor } = splitLogPage(logs(50), 50);
    assert.equal(page.length, 50);
    assert.equal(nextCursor, null);
  });
});
