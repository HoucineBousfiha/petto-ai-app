import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ComputedOccurrence } from "@/server/care/types";
import {
  localReminderId,
  planLocalReminders,
  type PetReminderSource,
} from "./local-reminders";

const PARIS = "Europe/Paris";
// 2026-10-10 07:00 in Paris (UTC+2).
const NOW = Date.parse("2026-10-10T05:00:00Z");

function occ(overrides: Partial<ComputedOccurrence> = {}): ComputedOccurrence {
  return {
    planId: "plan-1",
    petId: "pet-1",
    type: "medication",
    title: "Heart pill",
    date: "2026-10-10",
    time: "09:00",
    dueDate: "2026-10-10",
    dueTime: "09:00",
    timeZone: PARIS,
    repeatRule: { type: "daily" },
    extraDetails: null,
    remindBeforeMinutes: null,
    remindersEnabled: true,
    source: "user",
    status: "pending",
    completedAt: null,
    completedBy: null,
    overrideId: null,
    rescheduledDate: null,
    rescheduledTime: null,
    snoozedUntil: null,
    notes: null,
    ...overrides,
  };
}

function pet(occurrences: ComputedOccurrence[] | null, overrides: Partial<PetReminderSource> = {}) {
  return {
    petId: "pet-1",
    petName: "Max",
    occurrences,
    asOf: "2026-10-10T04:59:00.000Z",
    ...overrides,
  };
}

function plan(pets: PetReminderSource[], extra: { maxCount?: number } = {}) {
  return planLocalReminders({ pets, language: "en", now: NOW, ...extra });
}

describe("planLocalReminders", () => {
  it("schedules the reminder at the activity's time, in its plan's zone", () => {
    const { reminders } = plan([pet([occ()])]);
    assert.equal(reminders.length, 1);
    assert.equal(new Date(reminders[0].fireAt).toISOString(), "2026-10-10T07:00:00.000Z");
    assert.match(reminders[0].title, /Max/);
    assert.equal(reminders[0].data.planId, "plan-1");
    assert.equal(reminders[0].data.kind, "due");
  });

  it("adds the heads-up the activity asks for", () => {
    const { reminders } = plan([pet([occ({ remindBeforeMinutes: 30 })])]);
    assert.deepEqual(
      reminders.map((r) => [r.data.kind, new Date(r.fireAt).toISOString()]),
      [
        ["heads-up", "2026-10-10T06:30:00.000Z"],
        ["due", "2026-10-10T07:00:00.000Z"],
      ],
    );
  });

  it("says 'tomorrow' for a heads-up the evening before", () => {
    const { reminders } = plan([
      pet([occ({ date: "2026-10-11", dueDate: "2026-10-11", remindBeforeMinutes: 12 * 60 })]),
    ]);
    const headsUp = reminders.find((r) => r.data.kind === "heads-up")!;
    assert.match(headsUp.title, /tomorrow/i);
  });

  it("skips what's done or skipped (also a tap still in the offline queue), and reminders turned off", () => {
    const { reminders } = plan([
      pet([
        occ({ status: "completed" }),
        occ({ time: "12:00", dueTime: "12:00", status: "skipped" }),
        occ({ time: "18:00", dueTime: "18:00", remindersEnabled: false }),
      ]),
    ]);
    assert.equal(reminders.length, 0);
  });

  it("rings at the new time of a moved occurrence, keeping its slot", () => {
    const { reminders } = plan([
      pet([occ({ status: "rescheduled", rescheduledDate: "2026-10-10", rescheduledTime: "11:30" })]),
    ]);
    assert.equal(new Date(reminders[0].fireAt).toISOString(), "2026-10-10T09:30:00.000Z");
    assert.equal(reminders[0].id, localReminderId({ planId: "plan-1", date: "2026-10-10", time: "09:00" }, "due"));
  });

  it("leaves out the past and anything beyond 48 hours", () => {
    const { reminders } = plan([
      pet([
        occ({ time: "06:00", dueTime: "06:00" }),
        occ({ date: "2026-10-13", dueDate: "2026-10-13" }),
      ]),
    ]);
    assert.equal(reminders.length, 0);
  });

  it("tells the server it covers 48 hours, from the oldest pet's data", () => {
    const { coverage } = plan([
      pet([occ()]),
      pet([], { petId: "pet-2", asOf: "2026-10-10T04:00:00.000Z" }),
    ]);
    assert.deepEqual(coverage, {
      from: "2026-10-10T05:00:00.000Z",
      until: "2026-10-12T05:00:00.000Z",
      asOf: "2026-10-10T04:00:00.000Z",
    });
  });

  it("covers nothing while a pet's week was never loaded on this phone", () => {
    const { coverage, reminders } = plan([pet([occ()]), pet(null, { petId: "pet-2", asOf: null })]);
    assert.equal(coverage, null);
    assert.equal(reminders.length, 1);
  });

  it("keeps under the limit and leaves the rest, from the first left out, to the server", () => {
    const many = ["08:00", "09:00", "09:00", "10:00"].map((time, i) =>
      occ({ planId: `plan-${i}`, time, dueTime: time }),
    );
    const { reminders, coverage } = plan([pet(many)], { maxCount: 2 });
    // The two at 09:00 can't be split: neither is kept, and the server pushes both.
    assert.deepEqual(
      reminders.map((r) => r.data.planId),
      ["plan-0"],
    );
    assert.equal(coverage?.until, "2026-10-10T06:59:59.999Z");
  });
});
