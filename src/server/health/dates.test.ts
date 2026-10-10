import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addDays, isRealDate, settleDocumentDate, todayIn } from "./dates";

const NOW = new Date("2026-10-08T12:00:00Z");
const settle = (raw: string | null, order: "DMY" | "MDY" | "YMD" | "unknown" = "unknown", iso: string | null = null) =>
  settleDocumentDate({ raw, iso }, order, NOW);

describe("settleDocumentDate", () => {
  it("reads ISO dates as written", () => {
    assert.deepEqual(settle("2025-03-12"), { iso: "2025-03-12", options: [], reasons: [], raw: "2025-03-12" });
  });

  it("never picks between day-first and month-first on its own", () => {
    const date = settle("04/05/2025");
    assert.equal(date.iso, null);
    assert.deepEqual(date.options, ["2025-04-05", "2025-05-04"]);
    assert.ok(date.reasons.includes("ambiguous_date"));
  });

  it("settles a day/month pair when the document shows its order", () => {
    assert.equal(settle("04/05/2025", "DMY").iso, "2025-05-04");
    assert.equal(settle("04/05/2025", "MDY").iso, "2025-04-05");
  });

  it("settles a pair that can only be read one way, whatever the stated order", () => {
    assert.equal(settle("25/03/2024").iso, "2024-03-25");
    assert.equal(settle("03/25/2024").iso, "2024-03-25");
    assert.equal(settle("25/03/2024", "MDY").iso, "2024-03-25");
  });

  it("treats the same day and month as one date", () => {
    assert.equal(settle("05/05/2025").iso, "2025-05-05");
  });

  it("flags two-digit years", () => {
    const date = settle("25/03/24");
    assert.equal(date.iso, "2024-03-25");
    assert.ok(date.reasons.includes("two_digit_year"));
  });

  it("puts a two-digit year far ahead in the last century (a birth date)", () => {
    assert.equal(settle("25/03/98").iso, "1998-03-25");
  });

  it("refuses impossible dates", () => {
    assert.equal(settle("2025-02-30").iso, null);
    assert.equal(settle("31/02/2025").iso, null);
  });

  it("reads month names in English, French and Arabic", () => {
    assert.equal(settle("12 March 2024").iso, "2024-03-12");
    assert.equal(settle("March 12, 2024").iso, "2024-03-12");
    assert.equal(settle("12-Mar-24").iso, "2024-03-12");
    assert.equal(settle("3 févr. 2025").iso, "2025-02-03");
    assert.equal(settle("1er août 2025").iso, "2025-08-01");
    assert.equal(settle("15 أكتوبر 2025").iso, "2025-10-15");
    assert.equal(settle("15 تشرين الأول 2025").iso, "2025-10-15");
    assert.equal(settle("2 جانفي 2026").iso, "2026-01-02");
  });

  it("reads Arabic-Indic digits", () => {
    assert.equal(settle("٢٠٢٥-٠٣-١٢").iso, "2025-03-12");
  });

  it("does not take a short Arabic month inside another word", () => {
    // "كتاب" contains "اب" (August in the Levant); it must not become a date.
    assert.equal(settle("كتاب 12 2025").iso, null);
  });

  it("never guesses a day for a month and year", () => {
    const date = settle("03/2025");
    assert.equal(date.iso, null);
    assert.deepEqual(date.options, []);
    assert.ok(date.reasons.includes("ambiguous_date"));
    assert.equal(settle("March 2025").iso, null);
  });

  it("flags the model's reading when it disagrees with the text", () => {
    const date = settle("25/03/2024", "unknown", "2024-03-24");
    assert.equal(date.iso, "2024-03-25");
    assert.ok(date.reasons.includes("date_mismatch"));
  });

  it("keeps but flags the model's reading of text it can't parse itself", () => {
    const date = settle("the twelfth of March", "unknown", "2024-03-12");
    assert.equal(date.iso, "2024-03-12");
    assert.ok(date.reasons.includes("date_mismatch"));
  });

  it("flags a date the model gave with nothing written behind it", () => {
    const date = settle(null, "unknown", "2024-03-12");
    assert.ok(date.reasons.includes("date_mismatch"));
  });

  it("returns nothing for no date", () => {
    assert.deepEqual(settle(null), { iso: null, options: [], reasons: [], raw: null });
  });
});

describe("todayIn", () => {
  it("is the owner's date, not the server's", () => {
    const lateEvening = new Date("2026-10-08T23:30:00Z");
    assert.equal(todayIn("UTC", lateEvening), "2026-10-08");
    assert.equal(todayIn("Asia/Tokyo", lateEvening), "2026-10-09");
    assert.equal(todayIn("America/Los_Angeles", lateEvening), "2026-10-08");
    assert.equal(todayIn("Pacific/Honolulu", new Date("2026-10-09T05:00:00Z")), "2026-10-08");
  });
});

describe("calendar helpers", () => {
  it("adds days across months, years and leap days", () => {
    assert.equal(addDays("2025-01-31", 1), "2025-02-01");
    assert.equal(addDays("2024-02-28", 1), "2024-02-29");
    assert.equal(addDays("2025-12-31", 1), "2026-01-01");
    // Calendar days, unaffected by a daylight-saving change.
    assert.equal(addDays("2026-03-28", 2), "2026-03-30");
  });

  it("knows real days", () => {
    assert.ok(isRealDate("2024-02-29"));
    assert.ok(!isRealDate("2025-02-29"));
    assert.ok(!isRealDate("2025-13-01"));
  });
});
