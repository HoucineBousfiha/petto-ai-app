import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyOccurrences,
  findMissedOccurrences,
  missedInstant,
  slotKey,
  type SweepPlan,
} from "./missed";
import { computeOccurrences, type Override } from "./occurrences";
import type { CarePlan, CareType } from "./types";

const PARIS = "Europe/Paris";
const TOKYO = "Asia/Tokyo";
const LOS_ANGELES = "America/Los_Angeles";

const HOUR_MS = 60 * 60 * 1000;

function plan(overrides: Partial<SweepPlan> = {}): SweepPlan {
  return {
    id: "plan-1",
    petId: "pet-1",
    userId: "user-1",
    type: "medication",
    title: "Heart pill",
    description: null,
    timesOfDay: ["09:00"],
    timezone: PARIS,
    repeatRule: { type: "daily" },
    startDate: "2026-10-01",
    extraDetails: null,
    remindBeforeMinutes: null,
    remindersEnabled: true,
    source: "user",
    isActive: true,
    createdAt: new Date("2026-10-01T00:00:00Z"),
    updatedAt: new Date("2026-10-01T00:00:00Z"),
    petArchivedAt: null,
    ...overrides,
  };
}

function override(fields: Partial<Override> & Pick<Override, "occurrenceDate" | "status">): Override {
  return {
    id: `override-${fields.occurrenceDate}`,
    planId: "plan-1",
    occurrenceTime: "09:00",
    completedAt: null,
    completedBy: null,
    rescheduledDate: null,
    rescheduledTime: null,
    snoozedUntil: null,
    notes: null,
    remindersEnabled: null,
    remindBeforeMinutes: null,
    ...fields,
  };
}

/** The slots ("date time") recorded missed at `now`. */
function sweep(
  now: string,
  plans: SweepPlan[],
  options: { overrides?: Override[]; recorded?: Set<string>; trackedSince?: Date } = {},
): string[] {
  return findMissedOccurrences({
    plans,
    overrides: options.overrides ?? [],
    recorded: options.recorded ?? new Set(),
    now: new Date(now),
    trackedSince: options.trackedSince ?? new Date("2026-01-01T00:00:00Z"),
  }).map((o) => `${o.date} ${o.time}`);
}

/** Home's groups at `now` for one day's occurrences of `p`. */
function home(now: string, p: CarePlan, date: string, overrides: Override[] = []) {
  const occurrences = computeOccurrences([p], date, date, overrides);
  const groups = classifyOccurrences(occurrences, new Date(now));
  const slots = (list: { date: string; time: string }[]) => list.map((o) => `${o.date} ${o.time}`);
  return {
    overdue: slots(groups.overdue),
    today: slots(groups.today),
    upcoming: slots(groups.upcoming),
  };
}

describe("medication and appointments: overdue for 48 hours, then missed", () => {
  // 09:00 in Paris on 2026-10-12 is 07:00 UTC.
  const med = plan({ startDate: "2026-10-12", repeatRule: { type: "once" } });

  it("stays in Overdue at +47 h, across two midnights", () => {
    assert.deepEqual(home("2026-10-14T06:00:00Z", med, "2026-10-12").overdue, ["2026-10-12 09:00"]);
    assert.deepEqual(sweep("2026-10-14T06:00:00Z", [med]), []);
  });

  it("is missed at +49 h, and gone from Home", () => {
    assert.deepEqual(home("2026-10-14T08:00:00Z", med, "2026-10-12"), {
      overdue: [],
      today: [],
      upcoming: [],
    });
    assert.deepEqual(sweep("2026-10-14T08:00:00Z", [med]), ["2026-10-12 09:00"]);
  });

  it("treats appointments the same way", () => {
    const vet = plan({ type: "appointment", title: "Vet", startDate: "2026-10-12", repeatRule: { type: "once" } });
    assert.deepEqual(home("2026-10-13T20:00:00Z", vet, "2026-10-12").overdue, ["2026-10-12 09:00"]);
    assert.deepEqual(sweep("2026-10-14T06:59:00Z", [vet]), []);
    assert.deepEqual(sweep("2026-10-14T07:00:00Z", [vet]), ["2026-10-12 09:00"]);
  });
});

describe("feeding, walks, grooming and custom: missed at midnight", () => {
  for (const type of ["feeding", "exercise", "grooming", "custom"] as CareType[]) {
    it(`a ${type} leaves Home and is missed when its day ends`, () => {
      const p = plan({ type, startDate: "2026-10-12", repeatRule: { type: "once" } });
      // Midnight in Paris (CEST, UTC+2) is 22:00 UTC the day before.
      assert.deepEqual(home("2026-10-12T21:59:00Z", p, "2026-10-12").overdue, ["2026-10-12 09:00"]);
      assert.deepEqual(sweep("2026-10-12T21:59:00Z", [p]), []);
      assert.deepEqual(home("2026-10-12T22:01:00Z", p, "2026-10-12").overdue, []);
      assert.deepEqual(sweep("2026-10-12T22:01:00Z", [p]), ["2026-10-12 09:00"]);
    });
  }

  it("uses midnight in the plan's time zone, not the server's", () => {
    const tokyo = plan({ type: "feeding", timezone: TOKYO, startDate: "2026-10-12", repeatRule: { type: "once" } });
    const la = plan({ type: "feeding", timezone: LOS_ANGELES, startDate: "2026-10-12", repeatRule: { type: "once" } });
    // Tokyo (UTC+9): midnight after 2026-10-12 is 2026-10-12T15:00Z.
    assert.equal(missedInstant({ ...tokyo, dueDate: "2026-10-12", dueTime: "09:00", timeZone: TOKYO }).toISOString(), "2026-10-12T15:00:00.000Z");
    assert.deepEqual(sweep("2026-10-12T14:59:00Z", [tokyo]), []);
    assert.deepEqual(sweep("2026-10-12T15:01:00Z", [tokyo]), ["2026-10-12 09:00"]);
    // Los Angeles (UTC-7): midnight after 2026-10-12 is 2026-10-13T07:00Z.
    assert.deepEqual(sweep("2026-10-13T06:59:00Z", [la]), []);
    assert.deepEqual(sweep("2026-10-13T07:01:00Z", [la]), ["2026-10-12 09:00"]);
  });

  it("never carries over to the next day's Home", () => {
    const p = plan({ type: "feeding", startDate: "2026-10-12", repeatRule: { type: "once" } });
    // 08:00 in Paris the next morning.
    assert.deepEqual(home("2026-10-13T06:00:00Z", p, "2026-10-12"), { overdue: [], today: [], upcoming: [] });
  });
});

describe("daylight saving", () => {
  it("spring forward: midnight after the short day, and 48 real hours", () => {
    // Paris skips 02:00–03:00 on 2026-03-29.
    const feeding = plan({ type: "feeding", startDate: "2026-03-29", repeatRule: { type: "once" }, createdAt: new Date("2026-03-01T00:00:00Z"), updatedAt: new Date("2026-03-01T00:00:00Z") });
    // Midnight after it is in CEST (UTC+2).
    assert.equal(
      missedInstant({ type: "feeding", dueDate: "2026-03-29", dueTime: "09:00", timeZone: PARIS }).toISOString(),
      "2026-03-29T22:00:00.000Z",
    );
    assert.deepEqual(sweep("2026-03-29T21:59:00Z", [feeding]), []);
    assert.deepEqual(sweep("2026-03-29T22:00:00Z", [feeding]), ["2026-03-29 09:00"]);

    // 09:00 CET on the 28th is 08:00Z; 48 hours later it's 10:00 CEST on the 30th.
    assert.equal(
      missedInstant({ type: "medication", dueDate: "2026-03-28", dueTime: "09:00", timeZone: PARIS }).toISOString(),
      "2026-03-30T08:00:00.000Z",
    );
  });

  it("fall back: midnight after the long day, and 48 real hours", () => {
    // Paris repeats 02:00–03:00 on 2026-10-25.
    assert.equal(
      missedInstant({ type: "grooming", dueDate: "2026-10-25", dueTime: "09:00", timeZone: PARIS }).toISOString(),
      "2026-10-25T23:00:00.000Z",
    );
    // A dose at 02:30, which happens twice that night, counts from the first.
    assert.equal(
      missedInstant({ type: "medication", dueDate: "2026-10-25", dueTime: "02:30", timeZone: PARIS }).toISOString(),
      "2026-10-27T00:30:00.000Z",
    );
    const feeding = plan({ type: "feeding", startDate: "2026-10-25", repeatRule: { type: "once" } });
    assert.deepEqual(sweep("2026-10-25T22:30:00Z", [feeding]), []);
    assert.deepEqual(sweep("2026-10-25T23:00:00Z", [feeding]), ["2026-10-25 09:00"]);
  });

  it("a night where midnight itself is skipped counts from the first minute after it", () => {
    // Santiago springs forward at midnight on 2026-09-06: 00:00 (UTC-4) becomes 01:00 (UTC-3).
    assert.equal(
      missedInstant({ type: "feeding", dueDate: "2026-09-05", dueTime: "09:00", timeZone: "America/Santiago" }).toISOString(),
      "2026-09-06T04:00:00.000Z",
    );
  });
});

describe("done and skipped activities", () => {
  const med = plan({ startDate: "2026-10-12", repeatRule: { type: "once" } });
  const late = "2026-10-15T12:00:00Z";

  it("are never marked missed", () => {
    for (const status of ["completed", "skipped"]) {
      assert.deepEqual(
        sweep(late, [med], { overrides: [override({ occurrenceDate: "2026-10-12", status })] }),
        [],
      );
    }
  });

  it("are not overdue on Home either", () => {
    const done = [override({ occurrenceDate: "2026-10-12", status: "completed" })];
    assert.deepEqual(home("2026-10-13T08:00:00Z", med, "2026-10-12", done).overdue, []);
  });

  it("a late Done on a missed one leaves nothing for the sweep to mark again", () => {
    const recorded = new Set([slotKey("plan-1", "2026-10-12", "09:00")]);
    // Marked missed, then done from History: the slot has its log row and a completed override.
    assert.deepEqual(sweep(late, [med], { recorded }), []);
    assert.deepEqual(
      sweep(late, [med], { overrides: [override({ occurrenceDate: "2026-10-12", status: "completed" })] }),
      [],
    );
  });
});

describe("moved occurrences", () => {
  const feeding = plan({ type: "feeding", startDate: "2026-10-12", repeatRule: { type: "once" } });
  const moved = [
    override({
      occurrenceDate: "2026-10-12",
      status: "rescheduled",
      rescheduledDate: "2026-10-13",
      rescheduledTime: "20:00",
    }),
  ];

  it("count at their new date and time", () => {
    // Past midnight after the 12th: not missed, it's due on the 13th.
    assert.deepEqual(sweep("2026-10-12T23:00:00Z", [feeding], { overrides: moved }), []);
    assert.deepEqual(home("2026-10-13T17:00:00Z", feeding, "2026-10-12", moved), {
      overdue: [],
      today: ["2026-10-12 09:00"],
      upcoming: [],
    });
    // Midnight after the 13th (22:00Z): missed, under its original slot.
    assert.deepEqual(sweep("2026-10-13T21:59:00Z", [feeding], { overrides: moved }), []);
    const missed = findMissedOccurrences({
      plans: [feeding],
      overrides: moved,
      recorded: new Set(),
      now: new Date("2026-10-13T22:01:00Z"),
      trackedSince: new Date("2026-01-01T00:00:00Z"),
    });
    assert.deepEqual(
      missed.map((o) => [o.date, o.time, o.dueDate, o.dueTime, o.dueAt.toISOString()]),
      [["2026-10-12", "09:00", "2026-10-13", "20:00", "2026-10-13T18:00:00.000Z"]],
    );
  });

  it("moved earlier, is missed at its new day's midnight", () => {
    const daily = plan({ type: "feeding", startDate: "2026-10-12", repeatRule: { type: "once" } });
    const earlier = [
      override({ occurrenceDate: "2026-10-12", status: "rescheduled", rescheduledDate: "2026-10-11", rescheduledTime: "18:00" }),
    ];
    assert.deepEqual(sweep("2026-10-11T22:01:00Z", [daily], { overrides: earlier }), ["2026-10-12 09:00"]);
  });
});

describe("never marked missed", () => {
  const now = "2026-10-15T12:00:00Z";

  it("before the plan's start date", () => {
    const p = plan({ type: "feeding", startDate: "2026-10-14" });
    assert.deepEqual(sweep(now, [p]), ["2026-10-14 09:00"]);
  });

  it("after the plan's end date", () => {
    const p = plan({ type: "feeding", repeatRule: { type: "daily", endDate: "2026-10-12" } });
    assert.deepEqual(sweep(now, [p]), ["2026-10-12 09:00"]);
  });

  it("for an inactive plan", () => {
    assert.deepEqual(sweep(now, [plan({ type: "feeding", isActive: false })]), []);
  });

  it("once the pet is archived", () => {
    // Archived on the 13th at noon: the 12th's feeding was missed before, the 13th's after.
    const p = plan({ type: "feeding", petArchivedAt: new Date("2026-10-13T10:00:00Z") });
    assert.deepEqual(sweep(now, [p]), ["2026-10-12 09:00"]);
    // As the database hands it over, a string.
    const s = plan({ type: "feeding", petArchivedAt: "2026-10-13T10:00:00.000Z" });
    assert.deepEqual(sweep(now, [s]), ["2026-10-12 09:00"]);
  });

  it("from before the feature shipped, so the first run doesn't flood History", () => {
    const p = plan({ type: "feeding", startDate: "2026-01-01", createdAt: new Date("2026-01-01T00:00:00Z") });
    const missed = findMissedOccurrences({
      plans: [p],
      overrides: [],
      recorded: new Set(),
      now: new Date("2026-10-11T12:00:00Z"),
    });
    // Launch day only (2026-10-10), never the months before.
    assert.deepEqual(missed.map((o) => o.date), ["2026-10-10"]);
  });

  it("more than a few days back, even if the sweep was down", () => {
    const p = plan({ type: "feeding", startDate: "2026-10-01" });
    // Three days back from the 15th reaches the 12th's midnight, not the 11th's.
    assert.deepEqual(sweep(now, [p]), ["2026-10-12 09:00", "2026-10-13 09:00", "2026-10-14 09:00"]);
  });

  it("due before the plan was created", () => {
    // Created at 15:00 on the 14th with a 09:00 feeding: that morning's wasn't missed.
    const p = plan({
      type: "feeding",
      startDate: "2026-10-14",
      createdAt: new Date("2026-10-14T13:00:00Z"),
      updatedAt: new Date("2026-10-14T13:00:00Z"),
    });
    assert.deepEqual(sweep(now, [p]), []);
  });

  it("missed before the plan was last changed", () => {
    // Its time changed on the 14th: past slots are recomputed and could look open.
    const p = plan({ type: "feeding", updatedAt: new Date("2026-10-14T08:00:00Z") });
    assert.deepEqual(sweep(now, [p]), ["2026-10-14 09:00"]);
  });

  it("for an activity still open: before its deadline", () => {
    const med = plan({ startDate: "2026-10-14" });
    assert.deepEqual(sweep(now, [med]), []);
  });
});

describe("running the sweep again", () => {
  it("changes nothing", () => {
    const p = plan({ type: "feeding", startDate: "2026-10-12" });
    const at = new Date("2026-10-15T12:00:00Z");
    const first = findMissedOccurrences({ plans: [p], overrides: [], recorded: new Set(), now: at });
    assert.equal(first.length, 3);
    const recorded = new Set(first.map((o) => slotKey(o.planId, o.date, o.time)));
    assert.deepEqual(findMissedOccurrences({ plans: [p], overrides: [], recorded, now: at }), []);
    // Nor half an hour later.
    const later = new Date(at.getTime() + HOUR_MS / 2);
    assert.deepEqual(findMissedOccurrences({ plans: [p], overrides: [], recorded, now: later }), []);
  });
});
