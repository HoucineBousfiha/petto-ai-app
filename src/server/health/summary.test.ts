import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { changedSummaryFacts, summaryFactsOf, summaryNeedsRewrite, type SummaryBasis } from "./summary";

const SUMMARY = "Max is a playful 2-year-old Beagle who loves the beach.";

/** What the description said: a 2-year-old male Beagle, no birth date. */
const described: SummaryBasis = {
  summary: SUMMARY,
  facts: summaryFactsOf({
    name: "Max",
    species: "dog",
    breed: "Beagle",
    sex: "male",
    ageEstimate: { minMonths: 24, maxMonths: 35, asOf: "2026-10-10" },
    weightKg: "12",
  }),
};

/** The pet as created when the owner kept everything the description said. */
const asDescribed = {
  name: "Max",
  species: "Dog",
  breed: "Beagle ",
  sex: "Male",
  // An estimate's middle month sits in birthdate; it isn't a birth date.
  birthdate: "2024-04",
  ageEstimate: { minMonths: 24, maxMonths: 35, asOf: "2026-10-10" },
  weightKg: "12.0",
  aiSummary: SUMMARY,
};

describe("summaryNeedsRewrite", () => {
  it("keeps the summary when the confirmed profile is what the description said", () => {
    assert.equal(summaryNeedsRewrite(described, asDescribed), false);
  });

  it("rewrites it when a document's birth date replaced the description's age", () => {
    const pet = { ...asDescribed, birthdate: "2023-06-14", ageEstimate: null };
    assert.equal(summaryNeedsRewrite(described, pet), true);
    assert.deepEqual(changedSummaryFacts(described.facts, summaryFactsOf(pet)), ["birthdate", "ageEstimate"]);
  });

  it("rewrites it when a document corrected the sex or the breed", () => {
    assert.equal(summaryNeedsRewrite(described, { ...asDescribed, sex: "Female" }), true);
    assert.equal(summaryNeedsRewrite(described, { ...asDescribed, breed: "Beagle Harrier" }), true);
  });

  it("rewrites it when the weight really changed, not when it's only written differently", () => {
    assert.equal(summaryNeedsRewrite(described, { ...asDescribed, weightKg: "12.00" }), false);
    assert.equal(summaryNeedsRewrite(described, { ...asDescribed, weightKg: "14.5" }), true);
  });

  it("rewrites it when a fact the description gave was cleared", () => {
    assert.equal(summaryNeedsRewrite(described, { ...asDescribed, breed: null }), true);
  });

  it("ignores case, spacing and Unicode forms", () => {
    const basis: SummaryBasis = { summary: SUMMARY, facts: { ...described.facts, breed: "Bichon Frisé" } };
    assert.equal(summaryNeedsRewrite(basis, { ...asDescribed, breed: "bichon  frisé" }), false);
  });

  it("never rewrites a summary the owner wrote or changed", () => {
    assert.equal(
      summaryNeedsRewrite(described, { ...asDescribed, sex: "Female", aiSummary: "My good boy." }),
      false,
    );
  });

  it("does nothing without a summary (a form pet) or without what it was written from", () => {
    assert.equal(summaryNeedsRewrite(described, { ...asDescribed, sex: "Female", aiSummary: null }), false);
    assert.equal(summaryNeedsRewrite(null, { ...asDescribed, sex: "Female" }), false);
    assert.equal(summaryNeedsRewrite({ ...described, summary: " " }, { ...asDescribed, sex: "Female" }), false);
  });

  it("notices an estimate that changed", () => {
    const pet = { ...asDescribed, ageEstimate: { minMonths: 12, maxMonths: 48, asOf: "2026-10-10" } };
    assert.equal(summaryNeedsRewrite(described, pet), true);
  });

  it("compares a stated birth date as given", () => {
    const basis: SummaryBasis = { summary: SUMMARY, facts: { ...described.facts, birthdate: "2022-03", ageEstimate: null } };
    const pet = { ...asDescribed, birthdate: "2022-03", ageEstimate: null };
    assert.equal(summaryNeedsRewrite(basis, pet), false);
    // A document only adds the day: the age the summary gives still holds.
    assert.equal(summaryNeedsRewrite(basis, { ...pet, birthdate: "2022-03-14" }), false);
    // Another month is another age.
    assert.equal(summaryNeedsRewrite(basis, { ...pet, birthdate: "2021-03-14" }), true);
  });
});
