import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { entryReminders, sameReminder, stillAhead } from "./entry-reminders";

const TODAY = "2026-10-09";

describe("entryReminders", () => {
  it("reminds of a vaccination still ahead and of its next dose", () => {
    const reminders = entryReminders(
      { kind: "vaccination", data: { name: "Rabies", dateGiven: "2026-10-14", nextDue: "2027-10-14", clinic: "Vet Plus" } },
      TODAY,
      "en",
    );
    assert.deepEqual(
      reminders.map((r) => [r.date, r.title, r.primary]),
      [
        ["2026-10-14", "Rabies vaccination", false],
        ["2027-10-14", "Rabies due", true],
      ],
    );
    assert.equal(reminders[0].clinic, "Vet Plus");
  });

  it("reminds of a vaccination given in the past by its next dose only", () => {
    const reminders = entryReminders(
      { kind: "vaccination", data: { name: "Rabies", dateGiven: "2026-01-02", nextDue: "2027-01-02" } },
      TODAY,
      "en",
    );
    assert.deepEqual(reminders.map((r) => r.date), ["2027-01-02"]);
  });

  it("makes the appointment the main reminder when there's no next dose", () => {
    const [only] = entryReminders({ kind: "vaccination", data: { name: "DHPP", dateGiven: "2026-10-20" } }, TODAY, "en");
    assert.equal(only.date, "2026-10-20");
    assert.equal(only.primary, true);
  });

  it("reminds of a vet visit ahead and of its follow-up, in the owner's language", () => {
    const reminders = entryReminders(
      { kind: "vet_visit", data: { date: "2026-10-12", clinic: "Clinique des Lilas", followUpDate: "2026-10-26" } },
      TODAY,
      "fr",
    );
    assert.deepEqual(
      reminders.map((r) => r.title),
      ["Visite chez Clinique des Lilas", "Visite de contrôle chez Clinique des Lilas"],
    );
  });

  it("has nothing for dates that have passed, or for kinds without dates", () => {
    assert.deepEqual(entryReminders({ kind: "vaccination", data: { name: "Rabies", nextDue: "2026-10-01" } }, TODAY, "en"), []);
    assert.deepEqual(entryReminders({ kind: "allergy", data: { name: "Chicken" } }, TODAY, "en"), []);
    assert.deepEqual(entryReminders({ kind: "microchip", data: { number: "250269606123456" } }, TODAY, "en"), []);
  });

  it("counts today as ahead", () => {
    const [only] = entryReminders({ kind: "vet_visit", data: { date: TODAY } }, TODAY, "ar");
    assert.equal(only.date, TODAY);
    assert.equal(only.title, "زيارة الطبيب البيطري");
  });

  it("makes one reminder of two on the same day", () => {
    const reminders = entryReminders(
      { kind: "vaccination", data: { name: "Rabies", dateGiven: "2026-10-14", nextDue: "2026-10-14" } },
      TODAY,
      "en",
    );
    assert.equal(reminders.length, 1);
    assert.equal(reminders[0].primary, true);
  });

  it("reminds of a spay or neuter surgery booked ahead", () => {
    const [only] = entryReminders({ kind: "spay_neuter", data: { status: "yes", date: "2026-10-17" } }, TODAY, "en");
    assert.deepEqual([only.date, only.title, only.time, only.type], ["2026-10-17", "Spay or neuter surgery", "10:00", "appointment"]);
    assert.deepEqual(entryReminders({ kind: "spay_neuter", data: { status: "no", date: "2026-10-17" } }, TODAY, "en"), []);
  });

  it("reminds of a course of medicine every day until it ends", () => {
    const [course] = entryReminders(
      { kind: "medication", data: { name: "Otomax", startDate: "2026-10-12", endDate: "2026-10-18" } },
      TODAY,
      "en",
    );
    assert.deepEqual(
      [course.date, course.title, course.type, course.time, course.repeat],
      ["2026-10-12", "Otomax", "medication", "08:00", { type: "daily", endDate: "2026-10-18" }],
    );
  });

  it("carries a course already under way on from today, so no past day shows as missed", () => {
    const [course] = entryReminders(
      { kind: "medication", data: { name: "Otomax", startDate: "2026-10-01", endDate: "2026-10-15" } },
      TODAY,
      "en",
    );
    assert.equal(course.date, TODAY);
    assert.deepEqual(course.repeat, { type: "daily", endDate: "2026-10-15" });
  });

  it("reminds of a medicine's first day when only that's known, and of nothing once a course is over", () => {
    const [start] = entryReminders({ kind: "medication", data: { name: "Otomax", startDate: "2026-10-12" } }, TODAY, "fr");
    assert.deepEqual([start.date, start.title, start.repeat], ["2026-10-12", "Début du traitement : Otomax", { type: "once" }]);
    assert.deepEqual(
      entryReminders({ kind: "medication", data: { name: "Otomax", startDate: "2026-09-01", endDate: "2026-09-10" } }, TODAY, "en"),
      [],
    );
  });
});

describe("sameReminder and stillAhead", () => {
  it("matches a one-off by its day, and a course by its end", () => {
    const once = { date: "2026-10-14", repeat: { type: "once" as const } };
    assert.ok(sameReminder({ startDate: "2026-10-14", repeatRule: { type: "once" } }, once));
    assert.ok(!sameReminder({ startDate: "2026-10-16", repeatRule: { type: "once" } }, once));
    // A course saved yesterday still matches today's wish for it.
    const course = { date: TODAY, repeat: { type: "daily" as const, endDate: "2026-10-15" } };
    assert.ok(sameReminder({ startDate: "2026-10-08", repeatRule: { type: "daily", endDate: "2026-10-15" } }, course));
    assert.ok(!sameReminder({ startDate: "2026-10-08", repeatRule: { type: "daily", endDate: "2026-10-20" } }, course));
  });

  it("counts a course still running as ahead, and a past one-off as history", () => {
    assert.ok(stillAhead({ startDate: "2026-10-01", repeatRule: { type: "daily", endDate: "2026-10-15" } }, TODAY));
    assert.ok(!stillAhead({ startDate: "2026-10-01", repeatRule: { type: "once" } }, TODAY));
  });

  it("counts a repeating reminder the owner set up as covering a day it runs on", () => {
    const start = { date: "2026-10-12", repeat: { type: "once" as const } };
    assert.ok(sameReminder({ startDate: "2026-10-12", repeatRule: { type: "daily" } }, start));
    assert.ok(!sameReminder({ startDate: "2026-10-13", repeatRule: { type: "daily" } }, start));
    assert.ok(!sameReminder({ startDate: "2026-10-01", repeatRule: { type: "daily", endDate: "2026-10-05" } }, start));
  });
});
