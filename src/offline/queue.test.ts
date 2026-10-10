import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { withDeadlines } from "@/server/care/missed";
import { computeOccurrences } from "@/server/care/occurrences";
import type { CarePlan } from "@/server/care/types";
import {
  applyPending,
  decide,
  enqueue,
  MAX_SERVER_ATTEMPTS,
  parseQueue,
  pendingTaps,
  retryDelayMs,
  slotKey,
  type QueuedAction,
} from "./queue";

function tap(overrides: Partial<QueuedAction> = {}): QueuedAction {
  return {
    key: "key-1",
    petId: "pet-1",
    planId: "plan-1",
    occurrenceDate: "2026-10-10",
    occurrenceTime: "09:00",
    action: "completed",
    recordedAt: "2026-10-10T07:05:00.000Z",
    attempts: 0,
    serverErrors: 0,
    nextAttemptAt: 0,
    ...overrides,
  };
}

describe("enqueue", () => {
  it("adds taps on different occurrences in the order they were made", () => {
    const a = tap({ key: "a" });
    const b = tap({ key: "b", occurrenceTime: "18:00" });
    const c = tap({ key: "c", planId: "plan-2" });
    assert.deepEqual(
      enqueue(enqueue(enqueue([], a), b), c).map((i) => i.key),
      ["a", "b", "c"],
    );
  });

  it("collapses complete-then-skip of one waiting occurrence to the skip", () => {
    const queue = enqueue([], tap({ key: "a", action: "completed" }));
    const next = enqueue(queue, tap({ key: "b", action: "skipped" }));
    assert.equal(next.length, 1);
    assert.equal(next[0].key, "b");
    assert.equal(next[0].action, "skipped");
  });

  it("keeps the slot's place in the queue when it collapses", () => {
    let queue = enqueue([], tap({ key: "a" }));
    queue = enqueue(queue, tap({ key: "b", planId: "plan-2" }));
    queue = enqueue(queue, tap({ key: "c", action: "skipped" }));
    assert.deepEqual(queue.map((i) => i.key), ["c", "b"]);
  });

  it("ignores the same action queued twice, keeping the first tap and its time", () => {
    const first = tap({ key: "a", recordedAt: "2026-10-10T07:05:00.000Z" });
    const queue = enqueue(
      [first],
      tap({ key: "b", recordedAt: "2026-10-10T07:06:00.000Z" }),
    );
    assert.deepEqual(queue, [first]);
  });

  it("queues a change of mind after an item already being sent, in order", () => {
    const sending = tap({ key: "a", action: "completed" });
    const queue = enqueue([sending], tap({ key: "b", action: "skipped" }), "a");
    assert.deepEqual(queue.map((i) => [i.key, i.action]), [
      ["a", "completed"],
      ["b", "skipped"],
    ]);
  });

  it("doesn't re-queue the action that's already being sent", () => {
    const sending = tap({ key: "a" });
    assert.deepEqual(enqueue([sending], tap({ key: "b" }), "a"), [sending]);
  });
});

describe("pendingTaps and applyPending", () => {
  it("shows the final state of each queued occurrence, for one pet", () => {
    const queue = [
      tap({ key: "a" }),
      tap({ key: "b", petId: "pet-2", planId: "plan-9" }),
    ];
    const taps = pendingTaps(queue, "pet-1");
    assert.equal(taps.size, 1);
    assert.equal(taps.get(slotKey(queue[0]))?.action, "completed");
  });

  it("marks queued occurrences without touching the rest", () => {
    const occurrences = [
      { planId: "plan-1", date: "2026-10-10", time: "09:00", status: "pending" },
      { planId: "plan-1", date: "2026-10-10", time: "18:00", status: "pending" },
    ];
    const shown = applyPending(occurrences, pendingTaps([tap({ action: "skipped" })]));
    assert.equal(shown[0].status, "skipped");
    assert.equal(shown[1], occurrences[1]);
  });
});

describe("snoozes in the queue", () => {
  const snooze = (key: string, minutes: number, recordedAt: string) =>
    tap({ key, action: "snoozed", snoozeMinutes: minutes, recordedAt });

  it("replaces a waiting snooze with a later one, which counts from its own tap", () => {
    const first = snooze("a", 15, "2026-10-10T07:05:00.000Z");
    const second = snooze("b", 60, "2026-10-10T07:21:00.000Z");
    assert.deepEqual(enqueue([first], second), [second]);
  });

  it("collapses snooze-then-Done to the Done", () => {
    const queue = enqueue([snooze("a", 15, "2026-10-10T07:05:00.000Z")], tap({ key: "b" }));
    assert.deepEqual(queue.map((i) => i.action), ["completed"]);
  });

  const plan: CarePlan = {
    id: "plan-1",
    petId: "pet-1",
    userId: "user-1",
    type: "medication",
    title: "Heart pill",
    description: null,
    timesOfDay: ["09:00"],
    timezone: "Europe/Paris",
    repeatRule: { type: "daily" },
    startDate: "2026-10-01",
    extraDetails: null,
    remindBeforeMinutes: null,
    remindersEnabled: true,
    source: "user",
    isActive: true,
    createdAt: new Date("2026-10-01T00:00:00Z"),
    updatedAt: new Date("2026-10-01T00:00:00Z"),
  };
  const cached = () => [withDeadlines(computeOccurrences([plan], "2026-10-10", "2026-10-10", [])[0])];

  it("moves the cached activity to its snooze time at once, offline too", () => {
    const [shown] = applyPending(cached(), pendingTaps([snooze("a", 15, "2026-10-10T07:05:20.000Z")]));
    assert.equal(shown.status, "snoozed");
    assert.equal(shown.dueTime, "09:20");
    assert.equal(shown.dueAt, "2026-10-10T07:20:00.000Z");
  });

  it("doesn't snooze what the server since marked done", () => {
    const done = cached().map((o) => ({ ...o, status: "completed" as const }));
    const [shown] = applyPending(done, pendingTaps([snooze("a", 15, "2026-10-10T07:05:00.000Z")]));
    assert.equal(shown.status, "completed");
    assert.equal(shown.dueTime, "09:00");
  });
});

describe("decide", () => {
  it("removes an item the server took", () => {
    assert.equal(decide({ ok: true }, 0), "done");
  });

  it("retries when there was no answer (network error, no token), however often", () => {
    assert.equal(decide({ ok: false }, 0), "retry");
    assert.equal(decide({ ok: false }, MAX_SERVER_ATTEMPTS + 5), "retry");
  });

  it("retries 503 user_provisioning, other 5xx, 408 and 429", () => {
    assert.equal(decide({ ok: false, status: 503, code: "user_provisioning" }, 0), "retry");
    assert.equal(decide({ ok: false, status: 500 }, 0), "retry");
    assert.equal(decide({ ok: false, status: 429 }, 0), "retry");
    assert.equal(decide({ ok: false, status: 408 }, 0), "retry");
  });

  it("gives up on server errors after MAX_SERVER_ATTEMPTS", () => {
    assert.equal(decide({ ok: false, status: 500 }, MAX_SERVER_ATTEMPTS - 1), "drop");
  });

  it("asks for a fresh token on a 401", () => {
    assert.equal(decide({ ok: false, status: 401 }, 0), "reauth");
  });

  it("drops what the server refused for good: the server wins", () => {
    for (const status of [400, 403, 404, 409, 422]) {
      assert.equal(decide({ ok: false, status }, 0), "drop", String(status));
    }
  });
});

describe("retryDelayMs", () => {
  it("doubles from 2 s up to 5 minutes", () => {
    assert.equal(retryDelayMs(0), 2_000);
    assert.equal(retryDelayMs(1), 4_000);
    assert.equal(retryDelayMs(3), 16_000);
    assert.equal(retryDelayMs(30), 300_000);
  });
});

describe("parseQueue", () => {
  it("reads back what was saved", () => {
    const queue = [tap({ key: "a" }), tap({ key: "b", action: "skipped" })];
    assert.deepEqual(parseQueue(JSON.stringify(queue)), queue);
  });

  it("survives a missing, broken or foreign value", () => {
    assert.deepEqual(parseQueue(null), []);
    assert.deepEqual(parseQueue("{not json"), []);
    assert.deepEqual(parseQueue(JSON.stringify({ items: [] })), []);
    assert.deepEqual(parseQueue(JSON.stringify([{ key: "x", action: "deleted" }])), []);
  });

  it("keeps a snooze with its minutes, and drops one without", () => {
    const kept = tap({ action: "snoozed", snoozeMinutes: 15 });
    const broken = tap({ key: "b", action: "snoozed" });
    assert.deepEqual(parseQueue(JSON.stringify([kept, broken])), [kept]);
  });
});
