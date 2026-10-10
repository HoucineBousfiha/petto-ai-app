import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ActionQueue, type ActionQueueDeps, type NewQueuedAction } from "./action-queue";
import type { QueuedAction, SendOutcome } from "./queue";
import { userKey, type KeyValueStorage } from "./user-storage";

class MemoryStorage implements KeyValueStorage {
  data = new Map<string, string>();
  async getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  async setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  async removeItem(key: string) {
    this.data.delete(key);
  }
}

/** A server that applies each key once, like the action route with its idempotency table. */
class FakeServer {
  applied = new Map<string, QueuedAction>();
  /** One row per occurrence, like care_logs. */
  logs = new Map<string, { status: string; recordedAt: string }>();
  received: string[] = [];
  answers: SendOutcome[] = [];

  send = async (item: QueuedAction): Promise<SendOutcome> => {
    this.received.push(item.key);
    const scripted = this.answers.shift();
    if (scripted) return scripted;
    if (!this.applied.has(item.key)) {
      this.applied.set(item.key, item);
      this.logs.set(`${item.planId}|${item.occurrenceDate}|${item.occurrenceTime}`, {
        status: item.action,
        recordedAt: item.recordedAt,
      });
    }
    return { ok: true };
  };
}

function setup(overrides: Partial<ActionQueueDeps> = {}) {
  const storage = new MemoryStorage();
  const server = new FakeServer();
  let clock = Date.parse("2026-10-10T07:00:00Z");
  let online = true;
  let n = 0;
  const timers: { run: () => void; ms: number }[] = [];
  const settled: [string, string][] = [];
  const deps: ActionQueueDeps = {
    storage,
    send: server.send,
    newKey: () => `key-${++n}`,
    now: () => clock,
    isOnline: () => online,
    setTimer: (run, ms) => {
      const timer = { run, ms };
      timers.push(timer);
      return () => {
        timers.splice(timers.indexOf(timer), 1);
      };
    },
    onSettled: (item, result) => settled.push([item.key, result]),
    ...overrides,
  };
  return {
    storage,
    server,
    deps,
    timers,
    settled,
    queue: new ActionQueue(deps),
    tick: (ms: number) => (clock += ms),
    setOnline: (value: boolean) => (online = value),
  };
}

function action(overrides: Partial<NewQueuedAction> = {}): NewQueuedAction {
  return {
    petId: "pet-1",
    planId: "plan-1",
    occurrenceDate: "2026-10-10",
    occurrenceTime: "09:00",
    action: "completed",
    ...overrides,
  };
}

describe("ActionQueue", () => {
  it("saves a tap made offline and sends nothing until back online", async () => {
    const t = setup();
    await t.queue.setUser("user-a");
    t.setOnline(false);
    await t.queue.add(action());
    await t.queue.flush();

    assert.equal(t.server.received.length, 0);
    assert.equal(t.queue.getState().items.length, 1);
    const saved = JSON.parse(t.storage.data.get(userKey("user-a", "queue"))!);
    assert.equal(saved.length, 1);
    assert.equal(saved[0].recordedAt, "2026-10-10T07:00:00.000Z");
  });

  it("keeps the time of a snooze tapped earlier, on a reminder while the app was closed", async () => {
    const t = setup();
    await t.queue.setUser("user-a");
    t.setOnline(false);
    await t.queue.add(
      action({ action: "snoozed", snoozeMinutes: 15, recordedAt: "2026-10-10T06:58:00.000Z" }),
    );
    const [saved] = JSON.parse(t.storage.data.get(userKey("user-a", "queue"))!);
    assert.equal(saved.recordedAt, "2026-10-10T06:58:00.000Z");
    assert.equal(saved.snoozeMinutes, 15);
  });

  it("reloads the queue after a restart and sends it, keeping the time tapped", async () => {
    const first = setup();
    await first.queue.setUser("user-a");
    first.setOnline(false);
    await first.queue.add(action());
    await first.queue.add(action({ occurrenceTime: "18:00", action: "skipped" }));

    // The app is killed; a new one starts hours later, online.
    const second = setup({ storage: first.storage });
    second.tick(5 * 60 * 60 * 1000);
    await second.queue.setUser("user-a");
    assert.equal(second.queue.getState().items.length, 2);
    await second.queue.flush();

    assert.deepEqual(second.server.received, ["key-1", "key-2"]);
    assert.equal(
      second.server.logs.get("plan-1|2026-10-10|09:00")?.recordedAt,
      "2026-10-10T07:00:00.000Z",
    );
    assert.equal(second.queue.getState().items.length, 0);
    assert.equal(second.storage.data.has(userKey("user-a", "queue")), false);
  });

  it("sends in the order tapped", async () => {
    const t = setup();
    await t.queue.setUser("user-a");
    t.setOnline(false);
    await t.queue.add(action({ planId: "plan-1" }));
    await t.queue.add(action({ planId: "plan-2" }));
    await t.queue.add(action({ planId: "plan-3", action: "skipped" }));
    t.setOnline(true);
    await t.queue.flush();
    assert.deepEqual(
      [...t.server.applied.values()].map((i) => i.planId),
      ["plan-1", "plan-2", "plan-3"],
    );
  });

  it("collapses complete-then-skip made offline to one send of the skip", async () => {
    const t = setup();
    await t.queue.setUser("user-a");
    t.setOnline(false);
    await t.queue.add(action({ action: "completed" }));
    await t.queue.add(action({ action: "skipped" }));
    t.setOnline(true);
    await t.queue.flush();
    assert.equal(t.server.received.length, 1);
    assert.equal(t.server.logs.get("plan-1|2026-10-10|09:00")?.status, "skipped");
  });

  it("retries a network error with the same key after a wait, then sends once", async () => {
    const t = setup();
    await t.queue.setUser("user-a");
    t.server.answers.push({ ok: false });
    await t.queue.add(action());
    await t.queue.flush();

    assert.equal(t.queue.getState().items.length, 1);
    assert.equal(t.timers.length, 1);
    assert.equal(t.timers[0].ms, 2_000);

    t.tick(2_000);
    t.timers.shift()!.run();
    await t.queue.flush();

    assert.deepEqual(t.server.received, ["key-1", "key-1"]);
    assert.equal(t.server.applied.size, 1);
    assert.equal(t.server.logs.size, 1);
    assert.equal(t.queue.getState().items.length, 0);
  });

  it("retries 503 user_provisioning and keeps later items waiting behind it", async () => {
    const t = setup();
    await t.queue.setUser("user-a");
    t.setOnline(false);
    await t.queue.add(action({ planId: "plan-1" }));
    await t.queue.add(action({ planId: "plan-2" }));
    t.setOnline(true);
    t.server.answers.push({ ok: false, status: 503, code: "user_provisioning" });
    await t.queue.flush();
    assert.deepEqual(t.server.received, ["key-1"]);
    assert.equal(t.queue.getState().items[0].serverErrors, 1);

    await t.queue.retryNow();
    assert.deepEqual(t.server.received, ["key-1", "key-1", "key-2"]);
    assert.equal(t.queue.getState().items.length, 0);
  });

  it("drops an item the server refused with 404 or 409 and carries on", async () => {
    const t = setup();
    await t.queue.setUser("user-a");
    t.setOnline(false);
    await t.queue.add(action({ planId: "deleted-plan" }));
    await t.queue.add(action({ planId: "closed" }));
    await t.queue.add(action({ planId: "plan-3" }));
    t.setOnline(true);
    t.server.answers.push({ ok: false, status: 404 });
    t.server.answers.push({ ok: false, status: 409, code: "occurrence_closed" });
    await t.queue.flush();

    assert.deepEqual(t.settled, [
      ["key-1", "dropped"],
      ["key-2", "dropped"],
      ["key-3", "sent"],
    ]);
    assert.equal(t.queue.getState().items.length, 0);
  });

  it("gets a fresh token after a 401 and sends again straight away", async () => {
    const t = setup();
    const tokens: boolean[] = [];
    const send = t.server.send;
    t.deps.send = async (item, options) => {
      tokens.push(options.freshToken);
      return send(item);
    };
    await t.queue.setUser("user-a");
    t.server.answers.push({ ok: false, status: 401 });
    await t.queue.add(action());
    await t.queue.flush();
    assert.deepEqual(tokens, [false, true]);
    assert.equal(t.queue.getState().items.length, 0);
  });

  it("never sends the same key twice when flushes overlap", async () => {
    const t = setup();
    await t.queue.setUser("user-a");
    t.setOnline(false);
    await t.queue.add(action({ planId: "plan-1" }));
    await t.queue.add(action({ planId: "plan-2" }));
    t.setOnline(true);
    await Promise.all([t.queue.flush(), t.queue.flush(), t.queue.retryNow()]);
    assert.deepEqual(t.server.received, ["key-1", "key-2"]);
  });

  it("doesn't resend what was sent before a restart", async () => {
    const first = setup();
    await first.queue.setUser("user-a");
    await first.queue.add(action());
    await first.queue.flush();

    const second = setup({ storage: first.storage });
    await second.queue.setUser("user-a");
    await second.queue.flush();
    assert.equal(second.server.received.length, 0);
  });

  it("resends with the same key when the app died mid-send, and the server applies it once", async () => {
    const t = setup();
    await t.queue.setUser("user-a");
    // The request reaches the server, but the app dies before hearing back.
    let release!: () => void;
    t.deps.send = async (item) => {
      await t.server.send(item);
      await new Promise<void>((resolve) => (release = resolve));
      return { ok: true };
    };
    void t.queue.add(action());
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(t.server.received.length, 1);

    const restarted = setup({ storage: t.storage });
    restarted.deps.send = t.server.send;
    await restarted.queue.setUser("user-a");
    await restarted.queue.flush();
    release();

    assert.deepEqual(t.server.received, ["key-1", "key-1"]);
    assert.equal(t.server.applied.size, 1);
    assert.equal(t.server.logs.size, 1);
  });

  it("forgets the queue on sign-out and never sends it as another owner", async () => {
    const t = setup();
    await t.queue.setUser("user-a");
    t.setOnline(false);
    await t.queue.add(action());
    await t.queue.setUser(null);
    assert.equal(t.queue.getState().items.length, 0);

    await t.queue.setUser("user-b");
    t.setOnline(true);
    await t.queue.flush();
    assert.equal(t.server.received.length, 0);
    assert.equal(await t.queue.add(action()).then((i) => i?.key), "key-2");
  });
});
