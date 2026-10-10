import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fitsDailyReads, fitsPetDocuments } from "./caps";
import { checkConfirmation } from "./intake";
import { confirmationSchema, healthEntrySchema, type IntakeProposal } from "./types";
import { checkDocumentFile, MAX_DOCUMENT_BYTES } from "@/utils/document-limits";

describe("file checks", () => {
  it("takes photos and PDFs within the size limit", () => {
    assert.equal(checkDocumentFile({ mimeType: "image/jpeg", sizeBytes: 2_000_000 }, 0), null);
    assert.equal(checkDocumentFile({ mimeType: "application/pdf", sizeBytes: 900_000 }, 4), null);
    assert.equal(checkDocumentFile({ mimeType: "image/heic", sizeBytes: null }, 0), null);
  });

  it("refuses other types, big files and a sixth document", () => {
    assert.equal(checkDocumentFile({ mimeType: "application/zip", sizeBytes: 10 }, 0), "unsupported_type");
    assert.equal(checkDocumentFile({ mimeType: "image/svg+xml", sizeBytes: 10 }, 0), "unsupported_type");
    assert.equal(checkDocumentFile({ mimeType: undefined, sizeBytes: 10 }, 0), "unsupported_type");
    assert.equal(checkDocumentFile({ mimeType: "image/png", sizeBytes: MAX_DOCUMENT_BYTES + 1 }, 0), "too_large");
    assert.equal(checkDocumentFile({ mimeType: "image/png", sizeBytes: 10 }, 5), "too_many");
  });
});

describe("caps", () => {
  it("fits reads within the daily allowance", () => {
    assert.ok(fitsDailyReads(0, 5, 20));
    assert.ok(fitsDailyReads(15, 5, 20));
    assert.ok(!fitsDailyReads(16, 5, 20));
    assert.ok(fitsDailyReads(20, 0, 20));
  });

  it("fits documents within the per-pet limit", () => {
    assert.ok(fitsPetDocuments(3, 2, 5));
    assert.ok(!fitsPetDocuments(3, 3, 5));
  });
});

describe("health entry schema", () => {
  it("takes a well-formed entry", () => {
    const entry = healthEntrySchema.parse({
      kind: "vaccination",
      data: { name: "Rabies", dateGiven: "2026-03-25", nextDue: "2027-03-25", clinic: null },
    });
    assert.equal(entry.kind, "vaccination");
  });

  it("refuses an empty name, a bad date and an unknown kind", () => {
    assert.ok(!healthEntrySchema.safeParse({ kind: "allergy", data: { name: " " } }).success);
    assert.ok(!healthEntrySchema.safeParse({ kind: "vaccination", data: { name: "Rabies", nextDue: "25/03/2027" } }).success);
    assert.ok(!healthEntrySchema.safeParse({ kind: "diagnosis", data: { name: "x" } }).success);
    assert.ok(!healthEntrySchema.safeParse({ kind: "spay_neuter", data: { status: "maybe" } }).success);
  });
});

describe("confirmation", () => {
  const proposal = {
    health: [{ key: "vaccination-1" }],
    reminders: [{ key: "reminder-1" }],
  } as unknown as IntakeProposal;
  const base = { id: "00000000-0000-4000-8000-000000000000", healthItems: [], reminders: [] };

  it("takes items the proposal holds, on days from today", () => {
    const c = confirmationSchema.parse({
      ...base,
      healthItems: [{ key: "vaccination-1", entry: { kind: "allergy", data: { name: "Chicken" } } }],
      reminders: [{ key: "reminder-1", title: "Rabies due", date: "2027-03-25", times: ["10:00"] }],
    });
    assert.doesNotThrow(() => checkConfirmation(proposal, c, "2026-10-09"));
  });

  it("refuses an item the proposal never held", () => {
    const c = confirmationSchema.parse({
      ...base,
      healthItems: [{ key: "vaccination-9", entry: { kind: "allergy", data: { name: "Chicken" } } }],
    });
    assert.throws(() => checkConfirmation(proposal, c, "2026-10-09"));
  });

  it("refuses a reminder in the past", () => {
    const c = confirmationSchema.parse({
      ...base,
      reminders: [{ key: "reminder-1", title: "Rabies due", date: "2026-10-08", times: ["10:00"] }],
    });
    assert.throws(() => checkConfirmation(proposal, c, "2026-10-09"));
  });

  it("refuses bad times", () => {
    assert.ok(
      !confirmationSchema.safeParse({
        ...base,
        reminders: [{ key: "reminder-1", title: "x", date: "2027-01-01", times: ["25:00"] }],
      }).success,
    );
  });
});
