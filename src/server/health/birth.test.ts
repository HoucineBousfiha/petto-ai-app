import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { settleAge } from "../ai/parse-pet";
import { settleBirthDate } from "./dates";
import { mergeIntake } from "./merge";
import { reading } from "./test-fixtures";

const NOW = new Date("2026-10-09T12:00:00Z");
const TODAY = "2026-10-09";
const photoEstimate = { minMonths: 12, maxMonths: 48, asOf: TODAY };
const docBorn = (raw: string, iso: string | null = null) =>
  reading({ dateOrder: "DMY", pet: { birthDate: { raw, iso, confidence: "high", location: "top" }, species: { value: "Chien", confidence: "high", location: null } } });

describe("the description's age", () => {
  it("keeps an age as an estimate, never a date", () => {
    assert.deepEqual(settleAge({ birthdate: null, ageMinMonths: 12, ageMaxMonths: 48 }, TODAY), {
      stated: null,
      estimate: { minMonths: 12, maxMonths: 48, asOf: TODAY },
    });
  });
  it("keeps a stated birth date at its own precision", () => {
    assert.deepEqual(settleAge({ birthdate: "2020-03", ageMinMonths: null, ageMaxMonths: null }, TODAY), {
      stated: "2020-03",
      estimate: null,
    });
  });
  it("drops what can't be an age or a date", () => {
    assert.deepEqual(settleAge({ birthdate: "2030-01", ageMinMonths: null, ageMaxMonths: null }, TODAY), { stated: null, estimate: null });
    assert.deepEqual(settleAge({ birthdate: "soon", ageMinMonths: 5000, ageMaxMonths: 6000 }, TODAY), { stated: null, estimate: null });
    assert.deepEqual(settleAge({ birthdate: null, ageMinMonths: 48, ageMaxMonths: 12 }, TODAY).estimate, { minMonths: 12, maxMonths: 48, asOf: TODAY });
  });
});

describe("a document's birth date", () => {
  it("keeps the day, or the month or year when that's all it gives", () => {
    assert.equal(settleBirthDate({ raw: "February 25, 2014", iso: "2014-02-25" }, "unknown", NOW).value, "2014-02-25");
    assert.equal(settleBirthDate({ raw: "March 2014", iso: null }, "unknown", NOW).value, "2014-03");
    assert.equal(settleBirthDate({ raw: "03/2014", iso: null }, "unknown", NOW).value, "2014-03");
    assert.equal(settleBirthDate({ raw: "2014", iso: null }, "unknown", NOW).value, "2014");
    assert.deepEqual(settleBirthDate({ raw: "04/05/2014", iso: null }, "unknown", NOW).options, ["2014-04", "2014-05"]);
  });
});

describe("birth date merge", () => {
  it("uses a document date that fits the estimate, keeping the estimate to undo to", () => {
    const { profile } = mergeIntake({ source: "describe", base: {}, baseAgeEstimate: photoEstimate, documents: [{ id: "d", reading: docBorn("12/06/2023") }], now: NOW });
    assert.equal(profile.birthdate.value, "2023-06-12");
    assert.equal(profile.birthdate.origin, "document");
    assert.deepEqual(profile.birthdate.estimate, photoEstimate);
    assert.equal(profile.birthdate.needsReview, undefined);
  });
  it("asks when the document's age is far from the estimate (another pet's paper?)", () => {
    const { profile } = mergeIntake({ source: "describe", base: {}, baseAgeEstimate: photoEstimate, documents: [{ id: "d", reading: docBorn("February 25, 2014", "2014-02-25") }], now: NOW });
    assert.equal(profile.birthdate.value, "2014-02-25");
    assert.ok(profile.birthdate.reviewReasons?.includes("age_mismatch"));
    assert.deepEqual(profile.birthdate.estimate, photoEstimate);
  });
  it("never uses a date that can't be this pet's", () => {
    const future = mergeIntake({ source: "describe", base: {}, baseAgeEstimate: photoEstimate, documents: [{ id: "d", reading: docBorn("01/01/2030") }], now: NOW });
    assert.equal(future.profile.birthdate.value, "");
    assert.ok(future.profile.birthdate.reviewReasons?.includes("implausible_date"));
    assert.deepEqual(future.profile.birthdate.estimate, photoEstimate);
    const ancient = mergeIntake({ source: "describe", base: {}, documents: [{ id: "d", reading: docBorn("01/01/1970") }], now: NOW });
    assert.equal(ancient.profile.birthdate.value, "");
  });
  it("lets a document add precision to a typed month without calling it a conflict", () => {
    const { profile } = mergeIntake({ source: "form", base: { birthdate: "2014-02", species: "Dog" }, documents: [{ id: "d", reading: docBorn("25/02/2014") }], now: NOW });
    assert.equal(profile.birthdate.value, "2014-02-25");
    assert.equal(profile.birthdate.conflict, undefined);
  });
  it("still never overwrites a typed date that disagrees", () => {
    const { profile } = mergeIntake({ source: "form", base: { birthdate: "2020-05", species: "Dog" }, documents: [{ id: "d", reading: docBorn("25/02/2014") }], now: NOW });
    assert.equal(profile.birthdate.value, "2020-05");
    assert.equal(profile.birthdate.conflict?.document, "2014-02-25");
  });
  it("keeps just the estimate when there's no document date", () => {
    const { profile } = mergeIntake({ source: "describe", base: {}, baseAgeEstimate: photoEstimate, documents: [], now: NOW });
    assert.equal(profile.birthdate.value, "");
    assert.deepEqual(profile.birthdate.estimate, photoEstimate);
  });
});
