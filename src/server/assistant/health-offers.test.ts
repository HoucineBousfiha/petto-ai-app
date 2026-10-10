import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { healthEntryForActivity, toHealthEntry, type RawHealthEntry } from "./health-offers";
import type { AssistantSuggestion } from "./types";

const EMPTY: Omit<RawHealthEntry, "kind"> = {
  name: null,
  date: null,
  dueDate: null,
  clinic: null,
  reason: null,
  notes: null,
  vetName: null,
  phone: null,
  address: null,
  number: null,
  spayed: null,
};
const raw = (kind: RawHealthEntry["kind"], fields: Partial<RawHealthEntry> = {}): RawHealthEntry => ({
  ...EMPTY,
  kind,
  ...fields,
});

describe("toHealthEntry", () => {
  it("keeps a vaccine with its dates and clinic", () => {
    assert.deepEqual(
      toHealthEntry(raw("vaccination", { name: " Rabies ", date: "2026-10-09", dueDate: "2027-10-09", clinic: "Vet Plus" })),
      { kind: "vaccination", data: { name: "Rabies", dateGiven: "2026-10-09", nextDue: "2027-10-09", clinic: "Vet Plus" } },
    );
  });

  it("drops a date it can't read instead of guessing one", () => {
    const entry = toHealthEntry(raw("vaccination", { name: "Rabies", dueDate: "next year" }));
    assert.deepEqual(entry?.data, { name: "Rabies", dateGiven: null, nextDue: null, clinic: null });
  });

  it("puts a visit's follow-up where reminders look for it", () => {
    const entry = toHealthEntry(raw("vet_visit", { date: "2026-10-05", reason: "Ear infection", dueDate: "2026-10-19" }));
    assert.equal(entry?.kind, "vet_visit");
    assert.equal((entry?.data as { followUpDate: string }).followUpDate, "2026-10-19");
  });

  it("gives up on an entry missing what its kind needs", () => {
    assert.equal(toHealthEntry(raw("vaccination")), null);
    assert.equal(toHealthEntry(raw("allergy", { notes: "itchy" })), null);
    assert.equal(toHealthEntry(raw("microchip", { number: "  " })), null);
    assert.equal(toHealthEntry(raw("spay_neuter", { date: "2025-01-01" })), null);
  });

  it("gives up on a vet visit with nothing in it", () => {
    assert.equal(toHealthEntry(raw("vet_visit")), null);
  });

  it("keeps only the fields its kind has", () => {
    const entry = toHealthEntry(raw("allergy", { name: "Chicken", notes: "Skin rash", clinic: "Vet Plus", number: "123" }));
    assert.deepEqual(entry, { kind: "allergy", data: { name: "Chicken", notes: "Skin rash" } });
  });

  it("reads spayed as yes or no", () => {
    assert.deepEqual(toHealthEntry(raw("spay_neuter", { spayed: true })), {
      kind: "spay_neuter",
      data: { status: "yes", date: null },
    });
  });
});

const activity = (fields: Partial<AssistantSuggestion>): AssistantSuggestion => ({
  type: "appointment",
  title: "Check-up",
  timesOfDay: ["15:00"],
  repeatRule: { type: "once" },
  startDate: "2026-10-16",
  ...fields,
});

describe("healthEntryForActivity", () => {
  it("keeps a vet appointment as a visit on its day", () => {
    assert.deepEqual(healthEntryForActivity(activity({ healthKind: "vet_visit", title: "Ear check" })), {
      kind: "vet_visit",
      data: { date: "2026-10-16", clinic: null, reason: "Ear check", notes: null, followUpDate: null },
    });
  });

  it("keeps a course of medicine from its first day to its last", () => {
    const entry = healthEntryForActivity(
      activity({
        type: "medication",
        healthKind: "medication",
        title: "Amoxicillin",
        repeatRule: { type: "daily", endDate: "2026-10-22" },
      }),
    );
    assert.deepEqual(entry?.data, { name: "Amoxicillin", instructions: null, startDate: "2026-10-16", endDate: "2026-10-22" });
  });

  it("leaves everyday care out of the health record", () => {
    assert.equal(healthEntryForActivity(activity({ type: "exercise", title: "Evening walk" })), null);
  });
});
