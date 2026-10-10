import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MESSAGES } from "@/i18n/messages";
import { renderHealthReport, type ReportInput } from "./report";

const base = (overrides: Partial<ReportInput> = {}): ReportInput => ({
  t: MESSAGES.en,
  language: "en",
  today: "2026-10-09",
  reference: "PET-TEST0001",
  pet: { name: "Max", species: "dog", breed: null, sex: null, birthdate: null, ageEstimate: null, weightKg: null },
  ownerName: null,
  entries: [],
  documents: [],
  images: { logo: null, pet: null },
  ...overrides,
});

describe("renderHealthReport", () => {
  it("escapes what the owner wrote", () => {
    const html = renderHealthReport(
      base({ entries: [{ id: "a", kind: "allergy", data: { name: "<script>x</script>", notes: null }, fromDocument: false }] }),
    );
    assert.ok(!html.includes("<script>x</script>"));
    assert.ok(html.includes("&lt;script&gt;x&lt;/script&gt;"));
  });

  it("lays Arabic out right to left, in Arabic", () => {
    const html = renderHealthReport(base({ t: MESSAGES.ar, language: "ar" }));
    assert.ok(html.includes('<html lang="ar" dir="rtl">'));
    assert.ok(html.includes(MESSAGES.ar.healthRecords.report.documentTitle));
  });

  it("gives a status to a vaccine's latest dose only", () => {
    const html = renderHealthReport(
      base({
        entries: [
          { id: "new", kind: "vaccination", data: { name: "Rabies", dateGiven: "2026-01-01", nextDue: "2027-01-01" }, fromDocument: false },
          { id: "old", kind: "vaccination", data: { name: "Rabies", dateGiven: "2024-01-01", nextDue: "2025-01-01" }, fromDocument: false },
        ],
      }),
    );
    assert.equal((html.match(/class="pill pill-/g) ?? []).length, 1);
    assert.ok(html.includes("pill-upToDate"));
  });

  it("says when a section has nothing", () => {
    const html = renderHealthReport(base());
    assert.ok(html.includes(MESSAGES.en.healthRecords.report.none));
  });
});
