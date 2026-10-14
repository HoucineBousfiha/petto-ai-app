import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { NewQueuedAction } from "@/offline/action-queue";
import { parseWidgetLink } from "./links";
import { parseWidgetTap, takeInWidgetTaps, type StoredTap, type TakeInDeps } from "./taps";

const TAP = {
  id: "tap-1",
  userId: "user-1",
  petId: "pet-1",
  planId: "plan-1",
  date: "2026-10-14",
  time: "08:00",
  action: "completed",
  recordedAt: "2026-10-14T08:05:00Z",
};

const stored = (name: string, tap: object): StoredTap => ({ name, json: JSON.stringify(tap) });

function deps(taps: StoredTap[], owner: string | null = "user-1", accept = true) {
  const added: NewQueuedAction[] = [];
  const removed: string[] = [];
  const order: string[] = [];
  const d: TakeInDeps = {
    readTaps: () => taps,
    removeTaps: (names) => {
      order.push("remove");
      removed.push(...names);
    },
    owner: () => owner,
    add: async (a) => {
      added.push(a);
      return accept ? a : null;
    },
    refreshWidgets: async () => {
      order.push("refresh");
    },
  };
  return { d, added, removed, order };
}

describe("parseWidgetTap", () => {
  it("reads a tick as the widget saves it", () => {
    assert.deepEqual(parseWidgetTap(JSON.stringify(TAP)), TAP);
  });

  it("refuses one that's unreadable, incomplete or not a Done", () => {
    assert.equal(parseWidgetTap("{"), null);
    assert.equal(parseWidgetTap(JSON.stringify({ ...TAP, planId: "" })), null);
    assert.equal(parseWidgetTap(JSON.stringify({ ...TAP, date: "14/10/2026" })), null);
    assert.equal(parseWidgetTap(JSON.stringify({ ...TAP, action: "deleted" })), null);
    assert.equal(parseWidgetTap(JSON.stringify({ ...TAP, recordedAt: "soon" })), null);
  });
});

describe("takeInWidgetTaps", () => {
  it("queues each tick with the time it was made, then removes its file", async () => {
    const { d, added, removed, order } = deps([stored("a.json", TAP)]);
    assert.equal(await takeInWidgetTaps(d), 1);
    assert.deepEqual(added, [
      {
        petId: "pet-1",
        planId: "plan-1",
        occurrenceDate: "2026-10-14",
        occurrenceTime: "08:00",
        action: "completed",
        recordedAt: "2026-10-14T08:05:00Z",
      },
    ]);
    assert.deepEqual(removed, ["a.json"]);
    // The widgets show it from the queue before its file goes, so it never flickers.
    assert.deepEqual(order, ["refresh", "remove"]);
  });

  it("drops ticks made for another account, without sending them", async () => {
    const { d, added, removed } = deps([stored("a.json", { ...TAP, userId: "someone-else" })]);
    assert.equal(await takeInWidgetTaps(d), 0);
    assert.deepEqual(added, []);
    assert.deepEqual(removed, ["a.json"]);
  });

  it("drops unreadable files", async () => {
    const { d, removed } = deps([{ name: "bad.json", json: "{" }]);
    await takeInWidgetTaps(d);
    assert.deepEqual(removed, ["bad.json"]);
  });

  it("leaves them waiting while nobody is signed in to the queue", async () => {
    const { d, added, removed } = deps([stored("a.json", TAP)], null);
    assert.equal(await takeInWidgetTaps(d), 0);
    assert.deepEqual(added, []);
    assert.deepEqual(removed, []);
  });

  it("keeps a tick the queue didn't take (signed out meanwhile)", async () => {
    const { d, removed } = deps([stored("a.json", TAP)], "user-1", false);
    assert.equal(await takeInWidgetTaps(d), 0);
    assert.deepEqual(removed, []);
  });
});

describe("parseWidgetLink", () => {
  const PET = "11111111-1111-4111-8111-111111111111";
  const PLAN = "22222222-2222-4222-8222-222222222222";

  it("reads every widget link, however the system hands it over", () => {
    assert.deepEqual(parseWidgetLink("petto://widget/home"), { kind: "home" });
    assert.deepEqual(parseWidgetLink("/widget/pets"), { kind: "pets" });
    assert.deepEqual(parseWidgetLink("widget/assistant"), { kind: "assistant" });
    assert.deepEqual(parseWidgetLink(`petto://widget/task?petId=${PET}&planId=${PLAN}&date=2026-10-14&time=08%3A00`), {
      kind: "task",
      petId: PET,
      planId: PLAN,
      date: "2026-10-14",
      time: "08:00",
    });
  });

  it("opens Home for a task link it can't read", () => {
    assert.deepEqual(parseWidgetLink("petto://widget/task?planId=nope"), { kind: "home" });
  });

  it("leaves every other link alone", () => {
    assert.equal(parseWidgetLink("petto://sso-callback?code=1"), null);
    assert.equal(parseWidgetLink("/assistant"), null);
    assert.equal(parseWidgetLink("petto://widget/unknown"), null);
  });
});
