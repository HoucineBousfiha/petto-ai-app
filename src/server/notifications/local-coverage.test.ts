import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { coveredLocally, type LocalCoverage } from "./local-coverage";

const device: LocalCoverage = {
  from: new Date("2026-10-10T06:00:00Z"),
  until: new Date("2026-10-12T06:00:00Z"),
  asOf: new Date("2026-10-10T05:59:00Z"),
};
const unchanged = { planUpdatedAt: new Date("2026-10-01T00:00:00Z") };

describe("coveredLocally", () => {
  it("leaves a reminder the phone scheduled to the phone", () => {
    assert.equal(coveredLocally(device, { remindAt: "2026-10-10T08:00:00Z" }, unchanged), true);
  });

  it("pushes to a phone that never said what it scheduled", () => {
    const none = { from: null, until: null, asOf: null };
    assert.equal(coveredLocally(none, { remindAt: "2026-10-10T08:00:00Z" }, unchanged), false);
  });

  it("pushes a reminder past what the phone scheduled (its limit or its 48 hours)", () => {
    assert.equal(coveredLocally(device, { remindAt: "2026-10-12T06:00:01Z" }, unchanged), false);
  });

  it("pushes one due before the phone scheduled (it couldn't schedule the past)", () => {
    assert.equal(coveredLocally(device, { remindAt: "2026-10-10T06:00:00Z" }, unchanged), false);
  });

  it("pushes when the plan changed after the phone's data", () => {
    const edited = { planUpdatedAt: new Date("2026-10-10T07:00:00Z") };
    assert.equal(coveredLocally(device, { remindAt: "2026-10-10T08:00:00Z" }, edited), false);
  });

  it("pushes when this occurrence was moved or edited after the phone's data", () => {
    const moved = { ...unchanged, overrideUpdatedAt: new Date("2026-10-10T07:00:00Z") };
    assert.equal(coveredLocally(device, { remindAt: "2026-10-10T08:00:00Z" }, moved), false);
  });

  it("still leaves it to the phone when the edit came before its data", () => {
    const earlier = { ...unchanged, overrideUpdatedAt: new Date("2026-10-10T05:00:00Z") };
    assert.equal(coveredLocally(device, { remindAt: "2026-10-10T08:00:00Z" }, earlier), true);
  });
});
