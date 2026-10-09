import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MESSAGES } from "@/i18n/messages";
import {
  ageOn,
  checkBirth,
  describeAge,
  dogSize,
  estimateMidpoint,
  estimateToday,
  fitsEstimate,
  lifeStage,
  parseBirth,
} from "./pet-age";

const en = MESSAGES.en;
const fr = MESSAGES.fr;
const ar = MESSAGES.ar;
const TODAY = "2026-10-09";

describe("parseBirth", () => {
  it("keeps the precision it was given", () => {
    assert.deepEqual(parseBirth("2014-02-25"), { year: 2014, month: 2, day: 25, precision: "day" });
    assert.deepEqual(parseBirth("2014-02"), { year: 2014, month: 2, day: null, precision: "month" });
    assert.deepEqual(parseBirth("2014"), { year: 2014, month: null, day: null, precision: "year" });
  });
  it("refuses what isn't a real date", () => {
    assert.equal(parseBirth("2014-02-30"), null);
    assert.equal(parseBirth("2014-13"), null);
    assert.equal(parseBirth("25/02/2014"), null);
    assert.equal(parseBirth(""), null);
  });
});

describe("ageOn", () => {
  it("counts whole months and the days past them", () => {
    assert.deepEqual(ageOn(parseBirth("2014-02-25")!, TODAY), { months: 151, days: 14 });
    // The day before the birthday is still the younger age.
    assert.deepEqual(ageOn(parseBirth("2025-10-10")!, TODAY), { months: 11, days: 29 });
    assert.deepEqual(ageOn(parseBirth("2025-10-09")!, TODAY), { months: 12, days: 0 });
  });
  it("handles a leap-day birthday", () => {
    assert.equal(ageOn(parseBirth("2024-02-29")!, "2025-02-28")!.months, 11);
    assert.equal(ageOn(parseBirth("2024-02-29")!, "2025-03-01")!.months, 12);
  });
  it("is null for a birth in the future", () => {
    assert.equal(ageOn(parseBirth("2027-01-01")!, TODAY), null);
  });
});

describe("describeAge", () => {
  it("tells the age a document gave, to the day, with its life stage", () => {
    const d = describeAge({ birthdate: "2014-02-25", species: "Dog", breed: "Shih Tzu" }, en, { today: TODAY })!;
    assert.equal(d.born, "Feb 25, 2014");
    assert.equal(d.age, "12 years, 7 months");
    assert.equal(d.stage, "Senior");
    assert.equal(d.estimated, false);
  });
  it("never shows a date for an estimate, and ages it with time", () => {
    const estimate = { minMonths: 12, maxMonths: 48, asOf: "2026-10-09" };
    const now = describeAge({ ageEstimate: estimate, species: "Dog" }, en, { today: TODAY })!;
    assert.equal(now.born, null);
    assert.equal(now.age, "About 1–4 years");
    assert.equal(now.summary, "About 1–4 years (estimated) · Young adult");
    const later = describeAge({ ageEstimate: estimate, species: "Dog" }, en, { today: "2027-10-09" })!;
    assert.equal(later.age, "About 2–5 years");
  });
  it("words young pets in weeks and months", () => {
    assert.equal(describeAge({ birthdate: "2026-09-01", species: "Cat" }, en, { today: TODAY })!.age, "5 weeks");
    assert.equal(describeAge({ birthdate: "2026-04-01", species: "Cat" }, en, { today: TODAY })!.age, "6 months");
    assert.equal(describeAge({ birthdate: "2026-04-01", species: "Cat" }, en, { today: TODAY })!.stage, "Kitten");
  });
  it("gives a bare year whole years only", () => {
    assert.equal(describeAge({ birthdate: "2014" }, en, { today: TODAY })!.age, "12 years");
  });
  it("reads in French and Arabic", () => {
    assert.equal(describeAge({ birthdate: "2014-02-25" }, fr, { today: TODAY })!.age, "12 ans et 7 mois");
    assert.equal(describeAge({ birthdate: "2014-02-25" }, ar, { today: TODAY })!.age, "12 سنة و7 أشهر");
    const est = { minMonths: 12, maxMonths: 24, asOf: TODAY };
    assert.equal(describeAge({ ageEstimate: est }, ar, { today: TODAY })!.age, "من سنة إلى سنتين تقريبًا");
    assert.equal(describeAge({ ageEstimate: { ...est, maxMonths: 48 } }, ar, { today: TODAY })!.age, "من 1 إلى 4 سنوات تقريبًا");
    assert.equal(describeAge({ ageEstimate: { minMonths: 6, maxMonths: 10, asOf: TODAY } }, fr, { today: TODAY })!.age, "Environ 6 à 10 mois");
  });
});

describe("estimates", () => {
  it("points at the middle of the range for the rest of the app", () => {
    // 1–4 years: its middle is 2½ years.
    assert.equal(estimateMidpoint({ minMonths: 12, maxMonths: 48, asOf: "2026-10-09" }), "2024-04");
    assert.equal(estimateMidpoint({ minMonths: 0, maxMonths: 2, asOf: "2026-01-15" }), "2025-12");
  });
  it("grows with time", () => {
    assert.deepEqual(estimateToday({ minMonths: 12, maxMonths: 48, asOf: "2026-01-09" }, TODAY), { minMonths: 21, maxMonths: 57 });
  });
  it("says whether a date fits it, with a fair margin", () => {
    const photo = { minMonths: 12, maxMonths: 48, asOf: TODAY };
    assert.ok(fitsEstimate("2023-05", photo, TODAY));
    assert.ok(fitsEstimate("2021-06", photo, TODAY)); // 5 years: near the top of the range
    assert.ok(!fitsEstimate("2014-02-25", photo, TODAY)); // 12 years against 1–4
    assert.ok(!fitsEstimate("2026-09", photo, TODAY)); // a newborn against 1–4 years
  });
});

describe("plausibility", () => {
  it("refuses a birth in the future or beyond the species' lifespan", () => {
    assert.equal(checkBirth("2027-01", "Dog", TODAY), "future");
    assert.equal(checkBirth("1990-01", "Dog", TODAY), "too_old");
    assert.equal(checkBirth("1990-01", "Turtle", TODAY), null);
    assert.equal(checkBirth("2014-02-25", "Dog", TODAY), null);
    assert.equal(checkBirth("2018", "Hamster", TODAY), "too_old");
  });
});

describe("life stages", () => {
  it("depends on the dog's size", () => {
    assert.equal(dogSize("Shih Tzu", null), "small");
    assert.equal(dogSize("Golden Retriever", null), "large");
    assert.equal(dogSize("Great Dane", null), "giant");
    assert.equal(dogSize("Mixed", 30), "large");
    assert.equal(lifeStage("Dog", 100, { breed: "Shih Tzu" }), "adult");
    assert.equal(lifeStage("Dog", 100, { breed: "Great Dane" }), "senior");
  });
  it("has none for kinds without a guide", () => {
    assert.equal(lifeStage("Parrot", 100), null);
    assert.equal(lifeStage(null, 100), null);
  });
});
