import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyOccurrences, findMissedOccurrences, withDeadlines, type SweepPlan } from "./missed";
import { computeOccurrences, groupForHome, type Override } from "./occurrences";
import { effectiveDue, planReminders } from "./reminders";
import {
  applySnooze,
  scheduledInstant,
  snoozeChoices,
  snoozeSlot,
  snoozeTargetMs,
} from "./snooze";
import { snoozeActionId, snoozeMinutesOf } from "../notifications/care-reminder-payload";

const PARIS = "Europe/Paris";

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

/** The override a snooze writes (see the action route). */
function snoozed(occurrenceDate: string, target: { date: string; time: string }, time = "09:00"): Override {
  return {
    id: `snooze-${occurrenceDate}`,
    planId: "plan-1",
    occurrenceDate,
    occurrenceTime: time,
    status: "snoozed",
    completedAt: null,
    completedBy: null,
    rescheduledDate: target.date,
    rescheduledTime: target.time,
    snoozedUntil: target.time,
    notes: null,
    remindersEnabled: null,
    remindBeforeMinutes: null,
  };
}

/** One day's occurrence of `p`, classified, as Home has it. */
function occurrence(p: SweepPlan, date: string, overrides: Override[] = [], time = "09:00") {
  const occ = computeOccurrences([p], date, date, overrides).find((o) => o.time === time)!;
  return withDeadlines(occ);
}

describe("snoozeTargetMs and snoozeSlot", () => {
  it("rings at the minute of the tap plus the snooze, whatever the seconds", () => {
    const tapped = Date.parse("2026-10-10T07:03:41.500Z");
    assert.equal(new Date(snoozeTargetMs(tapped, 15)).toISOString(), "2026-10-10T07:18:00.000Z");
  });

  it("lands on the plan's clock, across midnight too", () => {
    // 09:03 in Paris (UTC+2 in October) + 15 min.
    assert.deepEqual(snoozeSlot(Date.parse("2026-10-10T07:03:00Z"), 15, PARIS), {
      date: "2026-10-10",
      time: "09:18",
    });
    // 23:55 in Paris + 15 min is 00:10 the next day.
    assert.deepEqual(snoozeSlot(Date.parse("2026-10-10T21:55:00Z"), 15, PARIS), {
      date: "2026-10-11",
      time: "00:10",
    });
  });
});

describe("snoozeChoices", () => {
  const p = plan();
  const due = occurrence(p, "2026-10-10"); // 09:00 Paris = 07:00Z

  it("offers every choice once the activity is overdue", () => {
    assert.deepEqual(snoozeChoices(due, Date.parse("2026-10-10T07:20:00Z")), [15, 30, 60, 180]);
  });

  it("offers only the choices that move it later when it's due soon", () => {
    // 08:30 Paris, due at 09:00: 15 and 30 minutes would bring it forward or keep it.
    assert.deepEqual(snoozeChoices(due, Date.parse("2026-10-10T06:30:00Z")), [60, 180]);
  });

  it("offers nothing for an activity due more than an hour away", () => {
    assert.deepEqual(snoozeChoices(due, Date.parse("2026-10-10T05:30:00Z")), []);
  });

  it("offers nothing once it's done or skipped", () => {
    const now = Date.parse("2026-10-10T07:20:00Z");
    assert.deepEqual(snoozeChoices({ ...due, status: "completed" }, now), []);
    assert.deepEqual(snoozeChoices({ ...due, status: "skipped" }, now), []);
  });

  it("lets a snoozed one be snoozed again", () => {
    const again = applySnooze(due, Date.parse("2026-10-10T07:20:00Z"), 15);
    assert.deepEqual(snoozeChoices(again, Date.parse("2026-10-10T07:40:00Z")), [15, 30, 60, 180]);
  });
});

describe("a snoozed occurrence", () => {
  const p = plan();
  const target = { date: "2026-10-10", time: "09:15" };

  it("is due at its snooze time, as the server computes it", () => {
    const occ = computeOccurrences([p], "2026-10-10", "2026-10-10", [snoozed("2026-10-10", target)])[0];
    assert.equal(occ.status, "snoozed");
    assert.equal(occ.dueDate, "2026-10-10");
    assert.equal(occ.dueTime, "09:15");
    assert.deepEqual(effectiveDue(occ), target);
  });

  it("is the same when the app applies a queued snooze itself", () => {
    const server = occurrence(p, "2026-10-10", [snoozed("2026-10-10", target)]);
    const app = applySnooze(occurrence(p, "2026-10-10"), Date.parse("2026-10-10T07:00:30Z"), 15);
    for (const key of ["status", "dueDate", "dueTime", "dueAt", "missedAt", "rescheduledDate", "rescheduledTime"] as const) {
      assert.equal(app[key], server[key], key);
    }
  });

  it("leaves Overdue until its snooze time, then comes back", () => {
    const occ = occurrence(p, "2026-10-10", [snoozed("2026-10-10", target)]);
    const at = (iso: string) => groupForHome([occ], Date.parse(iso), () => "2026-10-10");
    assert.equal(at("2026-10-10T07:05:00Z").today.length, 1);
    assert.equal(at("2026-10-10T07:16:00Z").overdue.length, 1);
  });

  it("still reads an older snooze that stored only a clock time", () => {
    const occ = computeOccurrences([p], "2026-10-10", "2026-10-10", [])[0];
    assert.deepEqual(effectiveDue({ ...occ, status: "snoozed", snoozedUntil: "09:40" }), {
      date: "2026-10-10",
      time: "09:40",
    });
  });

  it("is shown in History at the time it was first due", () => {
    const occ = occurrence(p, "2026-10-10", [snoozed("2026-10-10", target)]);
    assert.equal(scheduledInstant(occ).toISOString(), "2026-10-10T07:00:00.000Z");
    // A moved (edited) one is shown at its new time, as before.
    const moved = occurrence(p, "2026-10-10", [{ ...snoozed("2026-10-10", target), status: "rescheduled" }]);
    assert.equal(scheduledInstant(moved).toISOString(), "2026-10-10T07:15:00.000Z");
  });
});

describe("reminders after a snooze", () => {
  it("plans a new reminder at the snooze time, with its own key and no heads-up", () => {
    const p = plan({ remindBeforeMinutes: 30 });
    const overrides = [snoozed("2026-10-10", { date: "2026-10-10", time: "09:15" })];
    const planned = planReminders([p], overrides, new Date("2026-10-10T07:01:00Z"));
    const forSlot = planned.filter((r) => r.occurrenceDate === "2026-10-10");
    assert.equal(forSlot.length, 1);
    assert.equal(forSlot[0].kind, "due");
    assert.equal(forSlot[0].remindAt, "2026-10-10T07:15:00.000Z");
    assert.match(forSlot[0].reminderKey, /@2026-10-10T07:15:00\.000Z$/);
  });

  it("follows a snooze that carries yesterday's medication into today", () => {
    // Yesterday's 09:00 pill, still overdue this morning, snoozed at 08:00 for an hour.
    const overrides = [snoozed("2026-10-09", { date: "2026-10-10", time: "09:00" })];
    const planned = planReminders([plan()], overrides, new Date("2026-10-10T06:00:00Z"));
    const carried = planned.find((r) => r.occurrenceDate === "2026-10-09");
    assert.equal(carried?.remindAt, "2026-10-10T07:00:00.000Z");
  });
});

describe("missed after a snooze", () => {
  const sweep = (now: string, p: SweepPlan, overrides: Override[]) =>
    findMissedOccurrences({
      plans: [p],
      overrides,
      recorded: new Set(),
      now: new Date(now),
      trackedSince: new Date("2026-01-01T00:00:00Z"),
    }).map((o) => `${o.date} ${o.time}`);

  it("counts a feeding snoozed past midnight at its new day", () => {
    const p = plan({ type: "feeding", title: "Dinner", timesOfDay: ["23:50"], startDate: "2026-10-10", repeatRule: { type: "once" } });
    const overrides = [snoozed("2026-10-10", { date: "2026-10-11", time: "00:05" }, "23:50")];
    // Just after midnight in Paris: the snoozed dinner isn't missed with its old day.
    assert.deepEqual(sweep("2026-10-10T22:30:00Z", p, overrides), []);
    // At the end of its new day, it is.
    assert.deepEqual(sweep("2026-10-11T22:30:00Z", p, overrides), ["2026-10-10 23:50"]);
  });

  it("keeps a snoozed medication overdue for 48 hours from its snooze time", () => {
    const overrides = [snoozed("2026-10-10", { date: "2026-10-10", time: "12:00" })];
    const { overdue } = classifyOccurrences(
      computeOccurrences([plan()], "2026-10-10", "2026-10-10", overrides),
      new Date("2026-10-12T09:30:00Z"),
    );
    // 47.5 hours after 12:00 Paris; it would have been missed by now from 09:00.
    assert.equal(overdue.length, 1);
  });
});

describe("Snooze button ids", () => {
  it("carry their minutes", () => {
    assert.equal(snoozeActionId(15), "snooze15");
    assert.equal(snoozeMinutesOf("snooze15"), 15);
    assert.equal(snoozeMinutesOf("snooze60"), 60);
  });

  it("ignore other actions", () => {
    assert.equal(snoozeMinutesOf("expo.modules.notifications.actions.DEFAULT"), null);
    assert.equal(snoozeMinutesOf("snooze"), null);
    assert.equal(snoozeMinutesOf("snooze0"), null);
    assert.equal(snoozeMinutesOf(null), null);
  });
});
