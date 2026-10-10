import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveRecordedAt } from "./recorded-at";

const NOW = new Date("2026-10-10T15:00:00.000Z");

describe("resolveRecordedAt", () => {
  it("keeps the time the owner tapped, hours before it synced", () => {
    const tapped = "2026-10-10T07:05:00.000Z";
    assert.equal(resolveRecordedAt(tapped, "2026-10-10", NOW).toISOString(), tapped);
  });

  it("uses the server's time when the app didn't send one", () => {
    assert.equal(resolveRecordedAt(undefined, "2026-10-10", NOW), NOW);
  });

  it("won't record a time in the future", () => {
    assert.equal(resolveRecordedAt("2026-10-11T09:00:00.000Z", "2026-10-10", NOW), NOW);
  });

  it("allows a device clock a minute ahead, as now", () => {
    assert.equal(resolveRecordedAt("2026-10-10T15:01:00.000Z", "2026-10-10", NOW), NOW);
  });

  it("won't record a time long before the occurrence's day", () => {
    assert.equal(resolveRecordedAt("2026-09-01T09:00:00.000Z", "2026-10-10", NOW), NOW);
  });

  it("accepts an upcoming one ticked a few days early", () => {
    const tapped = "2026-10-10T08:00:00.000Z";
    assert.equal(resolveRecordedAt(tapped, "2026-10-14", NOW).toISOString(), tapped);
  });

  it("ignores something that isn't a time", () => {
    assert.equal(resolveRecordedAt("yesterday", "2026-10-10", NOW), NOW);
  });
});
