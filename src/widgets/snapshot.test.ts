import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MESSAGES } from "@/i18n/messages";
import { withDeadlines } from "@/server/care/missed";
import { computeOccurrences } from "@/server/care/occurrences";
import type { CarePlan, ClassifiedOccurrence } from "@/server/care/types";
import {
  buildWidgetSnapshot,
  entryTimes,
  WIDGET_HORIZON_MS,
  WIDGET_LOADING_MS,
  widgetSlotKey,
  type BuildSnapshotInput,
  type WidgetColors,
} from "./snapshot";

// The widgets count days on the device's clock; the tests run on UTC's.
process.env.TZ = "UTC";

const PET = "11111111-1111-4111-8111-111111111111";
const OTHER_PET = "22222222-2222-4222-8222-222222222222";

function plan(overrides: Partial<CarePlan>): CarePlan {
  return {
    id: "plan-feed",
    petId: PET,
    userId: "user-1",
    type: "feeding",
    title: "Breakfast",
    description: null,
    timesOfDay: ["08:00"],
    timezone: "UTC",
    repeatRule: { type: "daily" },
    startDate: "2026-10-01",
    extraDetails: null,
    remindBeforeMinutes: null,
    remindersEnabled: true,
    source: "user",
    isActive: true,
    createdAt: new Date("2026-10-01T00:00:00Z"),
    updatedAt: new Date("2026-10-01T00:00:00Z"),
    ...overrides,
  };
}

const PLANS = [
  plan({}),
  plan({ id: "plan-walk", type: "exercise", title: "Evening walk", timesOfDay: ["18:00"] }),
  plan({ id: "plan-pill", type: "medication", title: "Heart pill", timesOfDay: ["09:00"] }),
];

/** The cached week as Home has it: yesterday to a week ahead. */
function week(plans = PLANS, overrides: Parameters<typeof computeOccurrences>[3] = []): ClassifiedOccurrence[] {
  return computeOccurrences(plans, "2026-10-13", "2026-10-21", overrides).map(withDeadlines);
}

const COLORS = { background: "#fff" } as WidgetColors;

function input(overrides: Partial<BuildSnapshotInput> = {}): BuildSnapshotInput {
  return {
    now: Date.parse("2026-10-14T08:30:00Z"),
    userId: "user-1",
    pet: { id: PET, name: "Milo" },
    occurrences: week(),
    pendingKeys: new Set(),
    t: MESSAGES.en,
    language: "en",
    rtl: false,
    appearance: "system",
    colors: { light: COLORS, dark: COLORS },
    washes: () => ({ light: "#eee", dark: "#333" }),
    petImage: "pet-abc.img",
    careImage: (type) => `care-${type}.img`,
    backdrop: "backdrop-abc.img",
    logo: "logo-abc.img",
    ...overrides,
  };
}

describe("buildWidgetSnapshot", () => {
  it("lists overdue first, then today's open activities, then the ones done", () => {
    const occurrences = week(PLANS, [
      { planId: "plan-feed", occurrenceDate: "2026-10-14", occurrenceTime: "08:00", status: "completed" } as never,
    ]);
    const snap = buildWidgetSnapshot(input({ occurrences }));
    assert.equal(snap.state, "ready");
    const [first] = snap.entries;
    assert.deepEqual(
      first.rows.map((r) => [r.key.split("|")[0], r.group]),
      [
        // Yesterday's heart pill carries over (medication); today's is due later.
        ["plan-pill", "overdue"],
        ["plan-pill", "today"],
        ["plan-walk", "today"],
        ["plan-feed", "today"],
      ],
    );
    assert.equal(first.rows[0].label, "Yesterday, 9:00 AM");
    assert.equal(first.rows[1].label, "9:00 AM");
  });

  it("counts today's activities as Home does, worded for every count the widget can reach", () => {
    const snap = buildWidgetSnapshot(input());
    const [first] = snap.entries;
    // 8:30: breakfast is overdue, so out of the count until it's done; yesterday's pill never counts.
    const counts = Object.fromEntries(first.rows.map((r) => [r.key, r.counts]));
    assert.equal(counts["plan-feed|2026-10-14|08:00"], "whenDone");
    assert.equal(counts["plan-pill|2026-10-13|09:00"], "never");
    assert.equal(counts["plan-walk|2026-10-14|18:00"], "always");
    assert.equal(first.rows.filter((r) => r.counts === "always").length, 2);
    assert.equal(first.progress["0/2"], "0 of 2 done");
    // Ticking breakfast on the widget makes it 1 of 3, as Home will show.
    assert.equal(first.progress["1/3"], "1 of 3 done");
    assert.equal(first.progress["0/4"], undefined);
  });

  it("has an entry each time an activity falls due or is missed, and at midnight", () => {
    const now = Date.parse("2026-10-14T08:30:00Z");
    const times = entryTimes(week(), now);
    assert.equal(times[0], now);
    assert.ok(times.includes(Date.parse("2026-10-14T09:00:00Z")), "the pill falls due");
    assert.ok(times.includes(Date.parse("2026-10-15T00:00:00Z")), "midnight");
    assert.ok(times.every((t) => t <= now + WIDGET_HORIZON_MS));
    assert.deepEqual([...times].sort((a, b) => a - b), times);
  });

  it("moves an activity to Overdue once its time has passed", () => {
    const snap = buildWidgetSnapshot(input());
    const atNine = snap.entries.find((e) => e.at === Date.parse("2026-10-14T09:00:00Z"));
    assert.ok(atNine);
    const pill = atNine.rows.find((r) => r.key === "plan-pill|2026-10-14|09:00");
    assert.equal(pill?.group, "overdue");
  });

  it("starts the next day's list at midnight", () => {
    const snap = buildWidgetSnapshot(input());
    const midnight = snap.entries.find((e) => e.at === Date.parse("2026-10-15T00:00:00Z"));
    assert.ok(midnight);
    const today = midnight.rows.filter((r) => r.group === "today").map((r) => r.key);
    assert.ok(today.every((k) => k.includes("2026-10-15")));
  });

  it("points to tomorrow's first activity as next", () => {
    const snap = buildWidgetSnapshot(input({ now: Date.parse("2026-10-14T20:00:00Z") }));
    assert.equal(snap.entries[0].upcoming?.key, "plan-feed|2026-10-15|08:00");
    assert.equal(snap.entries[0].upcoming?.label, "Tomorrow, 8:00 AM");
  });

  it("marks activities still waiting in the offline queue", () => {
    const key = "plan-walk|2026-10-14|18:00";
    const snap = buildWidgetSnapshot(input({ pendingKeys: new Set([key]) }));
    assert.equal(snap.items.find((i) => i.key === key)?.pending, true);
    assert.equal(snap.items.find((i) => i.key === "plan-feed|2026-10-14|08:00")?.pending, false);
  });

  it("only ever shows the pet on show's activities", () => {
    const mixed = [...week(), ...week([plan({ id: "plan-other", petId: OTHER_PET, title: "Other pet" })])];
    const snap = buildWidgetSnapshot(input({ occurrences: mixed }));
    assert.ok(snap.items.length > 0);
    assert.ok(snap.items.every((i) => i.petId === PET));
  });

  it("names every item a row or Next points to", () => {
    const snap = buildWidgetSnapshot(input());
    const keys = new Set(snap.items.map((i) => i.key));
    for (const e of snap.entries) {
      for (const r of e.rows) assert.ok(keys.has(r.key));
      if (e.upcoming) assert.ok(keys.has(e.upcoming.key));
    }
  });

  it("keeps nothing about any pet when signed out", () => {
    const snap = buildWidgetSnapshot(input({ userId: null }));
    assert.equal(snap.state, "signedOut");
    assert.equal(snap.pet, null);
    assert.deepEqual(snap.items, []);
    assert.equal(snap.strings.message, MESSAGES.en.widget.signedOut);
    // The sign-in screen's photo and a way in, rather than an empty card.
    assert.equal(snap.backdrop, "backdrop-abc.img");
    assert.equal(snap.strings.signInAction, "Sign in");
  });

  it("asks for the app when the pet's day was never loaded, without another pet's activities", () => {
    const snap = buildWidgetSnapshot(input({ occurrences: null }));
    assert.equal(snap.state, "notLoaded");
    assert.equal(snap.pet?.name, "Milo");
    assert.deepEqual(snap.entries, []);
    assert.equal(snap.strings.message, "Open PETTO to load Milo's day.");
  });

  it("shows a skeleton while another account's pets or the pet's day are fetched, for a short while", () => {
    const now = Date.parse("2026-10-14T08:30:00Z");
    const noPet = buildWidgetSnapshot(input({ pet: null, occurrences: null, loading: true }));
    assert.equal(noPet.state, "loading");
    assert.equal(noPet.pet, null);
    assert.equal(noPet.userId, "user-1");
    assert.equal(noPet.strings.message, "Loading your pet's day…");
    assert.equal(noPet.staleAt, now + WIDGET_LOADING_MS);

    const withPet = buildWidgetSnapshot(input({ occurrences: null, loading: true }));
    assert.equal(withPet.state, "loading");
    assert.equal(withPet.pet?.name, "Milo");
    assert.deepEqual(withPet.items, []);
    assert.equal(withPet.strings.message, "Loading Milo's day…");

    // Once the day is in, it's the day, even if a refetch is still running.
    assert.equal(buildWidgetSnapshot(input({ loading: true })).state, "ready");
  });

  it("says so when there's no pet yet", () => {
    assert.equal(buildWidgetSnapshot(input({ pet: null })).state, "noPet");
  });

  it("words everything in the app's language, Arabic counts included", () => {
    const snap = buildWidgetSnapshot(input({ t: MESSAGES.ar, language: "ar", rtl: true }));
    assert.equal(snap.rtl, true);
    assert.equal(snap.strings.todaysCare, MESSAGES.ar.widget.todaysCare);
    assert.equal(snap.entries[0].progress["1/2"], MESSAGES.ar.home.doneCount(1, 2));
    assert.equal(snap.entries[0].rows.find((r) => r.key === "plan-pill|2026-10-14|09:00")?.label, "9:00 ص");
    const pill = snap.items.find((i) => i.planId === "plan-pill");
    assert.equal(pill?.a11y.open, MESSAGES.ar.widget.markDone("Heart pill"));
  });

  it("fills the task link's slots from the item", () => {
    const snap = buildWidgetSnapshot(input());
    for (const field of ["{petId}", "{planId}", "{date}", "{time}"]) assert.ok(snap.links.task.includes(field));
    assert.equal(widgetSlotKey({ planId: "p", date: "2026-10-14", time: "08:00" }), "p|2026-10-14|08:00");
  });
});
