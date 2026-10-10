import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { proposeReminders, type ReminderTitles } from "./reminders";
import type { ProposedHealthItem } from "./types";

const titles: ReminderTitles = {
  vaccineDue: (v) => `${v} vaccine due`,
  followUpVisit: (c) => (c ? `Follow-up at ${c}` : "Vet follow-up"),
  medicine: (n) => n,
  instructionsLabel: "Instructions",
  clinicLabel: "Clinic",
};
const TODAY = "2026-10-08";

function vaccine(nextDue: string | null, extra: Partial<ProposedHealthItem> = {}): ProposedHealthItem {
  return {
    key: "vaccination-1",
    entry: { kind: "vaccination", data: { name: "Rabies", dateGiven: "2025-10-08", nextDue, clinic: "Vet Co" } },
    source: { documentId: "doc1", confidence: "high", location: null },
    needsReview: false,
    reviewReasons: [],
    ...extra,
  };
}

function medicine(startDate: string | null): ProposedHealthItem {
  return {
    key: "medication-1",
    entry: { kind: "medication", data: { name: "Amoxicillin", instructions: "1 tab twice daily for 7 days", startDate, endDate: null } },
    source: { documentId: "doc1", confidence: "high", location: null },
    needsReview: false,
    reviewReasons: [],
  };
}

const propose = (health: ProposedHealthItem[], schedules = [] as Parameters<typeof proposeReminders>[0]["schedules"]) =>
  proposeReminders({ health, schedules, today: TODAY, titles });

describe("reminder proposals", () => {
  it("proposes a vaccine's next dose on its due date, ticked", () => {
    const [r] = propose([vaccine("2027-03-12")]);
    assert.equal(r.date, "2027-03-12");
    assert.deepEqual(r.times, ["10:00"]);
    assert.equal(r.type, "appointment");
    assert.equal(r.title, "Rabies vaccine due");
    assert.equal(r.preselected, true);
    assert.equal(r.healthItemKey, "vaccination-1");
  });

  it("proposes a dose due today", () => {
    assert.equal(propose([vaccine(TODAY)])[0].date, TODAY);
  });

  it("never moves a past due date to today", () => {
    assert.deepEqual(propose([vaccine("2026-10-07")]), []);
  });

  it("leaves an ambiguous due date for the owner to pick, unticked", () => {
    const [r] = propose([
      vaccine(null, {
        needsReview: true,
        reviewReasons: ["ambiguous_date"],
        unsettledDates: { nextDue: { raw: "04/05/2027", options: ["2027-04-05", "2027-05-04"] } },
      }),
    ]);
    assert.equal(r.date, null);
    assert.deepEqual(r.dateOptions, ["2027-04-05", "2027-05-04"]);
    assert.equal(r.preselected, false);
    assert.ok(r.needsReview);
  });

  it("drops options that are already past", () => {
    const [r] = propose([
      vaccine(null, { unsettledDates: { nextDue: { raw: "09/11/2026", options: ["2026-09-11", "2026-11-09"] } } }),
    ]);
    assert.deepEqual(r.dateOptions, ["2026-11-09"]);
  });

  it("does not tick an item that needs checking", () => {
    const [r] = propose([vaccine("2027-03-12", { needsReview: true, reviewReasons: ["low_confidence"] })]);
    assert.equal(r.preselected, false);
  });

  it("proposes a follow-up visit", () => {
    const [r] = propose([
      {
        key: "vet_visit-1",
        entry: { kind: "vet_visit", data: { date: "2026-10-01", clinic: "Vet Co", reason: "Limp", notes: null, followUpDate: "2026-10-15" } },
        source: null,
        needsReview: false,
        reviewReasons: [],
      },
    ]);
    assert.equal(r.title, "Follow-up at Vet Co");
    assert.equal(r.date, "2026-10-15");
  });

  it("proposes a running course of medicine from today, with its end, never ticked", () => {
    const [r] = propose([medicine("2026-10-06")], [
      { key: "medication-1", timesPerDay: 2, everyNDays: null, durationDays: 7 },
    ]);
    assert.equal(r.type, "medication");
    assert.equal(r.date, TODAY);
    assert.deepEqual(r.times, ["08:00", "20:00"]);
    assert.deepEqual(r.repeat, { type: "daily", endDate: "2026-10-12" });
    assert.equal(r.details.Instructions, "1 tab twice daily for 7 days");
    assert.equal(r.preselected, false);
    assert.ok(r.needsReview);
  });

  it("keeps an every-N-days medicine on its own rhythm", () => {
    const [r] = propose([medicine("2026-10-01")], [
      { key: "medication-1", timesPerDay: null, everyNDays: 3, durationDays: null },
    ]);
    // Oct 1, 4, 7, 10…: the next one from today is Oct 10.
    assert.equal(r.date, "2026-10-10");
    assert.deepEqual(r.repeat, { type: "interval", intervalDays: 3 });
  });

  it("proposes nothing for a finished course", () => {
    assert.deepEqual(
      propose([medicine("2026-09-01")], [{ key: "medication-1", timesPerDay: 2, everyNDays: null, durationDays: 7 }]),
      [],
    );
  });

  it("proposes nothing for a medicine without a written schedule or start date", () => {
    assert.deepEqual(propose([medicine("2026-10-06")]), []);
    assert.deepEqual(
      propose([medicine(null)], [{ key: "medication-1", timesPerDay: 2, everyNDays: null, durationDays: 7 }]),
      [],
    );
  });
});
