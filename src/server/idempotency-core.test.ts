import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isValidIdempotencyKey,
  runIdempotent,
  type IdempotencyStore,
  type StoredResponse,
} from "./idempotency-core";

const ENDPOINT = "POST /api/care/occurrences/action";

/** The idempotency_keys table: one row per key (primary key). */
function memoryStore(): IdempotencyStore & { rows: Map<string, StoredResponse> } {
  const rows = new Map<string, StoredResponse>();
  return {
    rows,
    async find(key) {
      return rows.get(key) ?? null;
    },
    async save(row) {
      if (!rows.has(row.key)) rows.set(row.key, row);
    },
  };
}

/** The completion as the route runs it: one care_logs row per occurrence, upserted. */
function completionRoute() {
  const careLogs = new Map<string, { status: string; recordedAt: string; id: number }>();
  let runs = 0;
  let nextId = 1;
  const complete = async () => {
    runs++;
    const slot = "plan-1|2026-10-10|09:00";
    const existing = careLogs.get(slot);
    const row = { status: "completed", recordedAt: "2026-10-10T07:05:00.000Z", id: existing?.id ?? nextId++ };
    careLogs.set(slot, row);
    // A new id each run would show up in the response if the work ran twice.
    return Response.json({ override: { status: "completed" }, run: runs }, { status: 200 });
  };
  return { careLogs, complete, runs: () => runs };
}

describe("runIdempotent", () => {
  it("runs a completion once for a key sent twice and answers the same both times", async () => {
    const store = memoryStore();
    const route = completionRoute();

    const first = await runIdempotent(store, "key-aaaaaaaa", "user_a", ENDPOINT, route.complete);
    const second = await runIdempotent(store, "key-aaaaaaaa", "user_a", ENDPOINT, route.complete);

    assert.equal(route.runs(), 1);
    assert.equal(route.careLogs.size, 1);
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.deepEqual(await second.json(), await first.json());
  });

  it("refuses another user's key with 409 and changes nothing", async () => {
    const store = memoryStore();
    const route = completionRoute();
    await runIdempotent(store, "key-aaaaaaaa", "user_a", ENDPOINT, route.complete);

    const other = await runIdempotent(store, "key-aaaaaaaa", "user_b", ENDPOINT, route.complete);
    assert.equal(other.status, 409);
    assert.equal((await other.json()).code, "idempotency_conflict");
    assert.equal(route.runs(), 1);
  });

  it("refuses a key reused on another endpoint with 409", async () => {
    const store = memoryStore();
    const route = completionRoute();
    await runIdempotent(store, "key-aaaaaaaa", "user_a", ENDPOINT, route.complete);
    const other = await runIdempotent(store, "key-aaaaaaaa", "user_a", "POST /api/pets", route.complete);
    assert.equal(other.status, 409);
  });

  it("replays a refusal (404) the same way, so the app drops it", async () => {
    const store = memoryStore();
    let runs = 0;
    const gone = async () => {
      runs++;
      return Response.json({ error: "Care plan not found" }, { status: 404 });
    };
    await runIdempotent(store, "key-bbbbbbbb", "user_a", ENDPOINT, gone);
    const again = await runIdempotent(store, "key-bbbbbbbb", "user_a", ENDPOINT, gone);
    assert.equal(again.status, 404);
    assert.equal(runs, 1);
  });

  it("doesn't store a server error, so a retry runs it again", async () => {
    const store = memoryStore();
    const route = completionRoute();
    let failOnce = true;
    const flaky = async () => {
      if (failOnce) {
        failOnce = false;
        return Response.json({ error: "Internal server error" }, { status: 500 });
      }
      return route.complete();
    };
    const first = await runIdempotent(store, "key-cccccccc", "user_a", ENDPOINT, flaky);
    const retry = await runIdempotent(store, "key-cccccccc", "user_a", ENDPOINT, flaky);
    assert.equal(first.status, 500);
    assert.equal(retry.status, 200);
    assert.equal(route.careLogs.size, 1);
  });
});

describe("isValidIdempotencyKey", () => {
  it("takes a device UUID and refuses anything odd", () => {
    assert.equal(isValidIdempotencyKey("3b241101-e2bb-4255-8caf-4136c566a962"), true);
    assert.equal(isValidIdempotencyKey("short"), false);
    assert.equal(isValidIdempotencyKey("has spaces in it"), false);
    assert.equal(isValidIdempotencyKey("x".repeat(256)), false);
  });
});
