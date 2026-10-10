import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mergeIntake } from "./merge";
import { checkProfileChoices, petProfileBase, profileChanges, withoutRecorded } from "./existing-pet";
import type { DocumentReading, HealthEntryInput, ProposedHealthItem } from "./types";

const NOW = new Date("2026-10-10T10:00:00Z");

/** A clear vaccine card for Max: female (the profile says male), born 2023-06-14, 13 kg. */
function card(overrides: Partial<DocumentReading["pet"]> = {}): DocumentReading {
  const field = (value: string | null) => ({ value, confidence: "high" as const, location: null });
  return {
    readable: "yes",
    documentType: "vaccine_card",
    dateOrder: "YMD",
    pet: {
      name: field("Max"),
      species: field("Dog"),
      breed: field("Beagle"),
      birthDate: { raw: "2023-06-14", iso: "2023-06-14", confidence: "high", location: null },
      sex: field("F"),
      weight: { value: 13, unit: "kg", confidence: "high", location: null },
      microchip: field(null),
      spayNeuter: field(null),
      ...overrides,
    },
    vaccinations: [
      {
        name: "Rabies",
        dateGiven: { raw: "2026-03-01", iso: "2026-03-01" },
        nextDue: { raw: "2027-03-01", iso: "2027-03-01" },
        clinic: null,
        confidence: "high",
        location: null,
      },
    ],
    medications: [],
    allergies: [],
    conditions: [],
    visits: [],
    vetContact: null,
    verbatimLines: [],
    unreadableParts: [],
  };
}

const pet = {
  name: "Max",
  species: "Dog",
  breed: null,
  // An estimate: its middle month sits in birthdate.
  birthdate: "2024-04",
  ageEstimate: { minMonths: 24, maxMonths: 35, asOf: "2026-10-10" },
  sex: "Male",
  weightKg: "13.0",
  activityLevel: "high",
  diet: null,
  allergies: null,
  notes: null,
};

describe("documents added to an existing pet", () => {
  it("takes the pet's saved profile as the owner's, never an estimate's month as a birth date", () => {
    const { base, ageEstimate } = petProfileBase(pet);
    assert.equal(base.birthdate, "");
    assert.equal(base.weightKg, "13");
    assert.equal(base.breed, "");
    assert.deepEqual(ageEstimate, pet.ageEstimate);
  });

  it("never overwrites what the pet has: a contradiction offers both", () => {
    const { base, ageEstimate } = petProfileBase(pet);
    const { profile } = mergeIntake({ source: "form", base, baseAgeEstimate: ageEstimate, documents: [{ id: "d1", reading: card() }], now: NOW });
    assert.equal(profile.sex.value, "Male");
    assert.deepEqual(profile.sex.conflict && [profile.sex.conflict.typed, profile.sex.conflict.document], ["Male", "Female"]);
    const changes = profileChanges(profile, base);
    // Sex contradicted; breed and birth date filled; name, species and weight only confirmed.
    assert.deepEqual(changes, ["breed", "birthdate", "sex"]);
  });

  it("proposes nothing for the profile when the document agrees", () => {
    const { base, ageEstimate } = petProfileBase({ ...pet, breed: "Beagle", sex: "Female", ageEstimate: null, birthdate: "2023-06-14" });
    const { profile } = mergeIntake({ source: "form", base, baseAgeEstimate: ageEstimate, documents: [{ id: "d1", reading: card() }], now: NOW });
    assert.deepEqual(profileChanges(profile, base), []);
  });
});

describe("withoutRecorded", () => {
  const item = (entry: HealthEntryInput): ProposedHealthItem => ({ key: entry.kind, entry, source: null, needsReview: false, reviewReasons: [] });

  it("drops a dose the record already has, keeps a new one", () => {
    const recorded: HealthEntryInput[] = [
      { kind: "vaccination", data: { name: "rabies ", dateGiven: "2026-03-01", nextDue: "2027-03-01", clinic: null } },
    ];
    const items = [
      item({ kind: "vaccination", data: { name: "Rabies", dateGiven: "2026-03-01", nextDue: "2027-03-01", clinic: "Vet" } }),
      item({ kind: "vaccination", data: { name: "Rabies", dateGiven: "2027-03-02", nextDue: null, clinic: null } }),
    ];
    const kept = withoutRecorded(items, recorded);
    assert.equal(kept.length, 1);
    assert.equal((kept[0].entry.data as { dateGiven: string }).dateGiven, "2027-03-02");
  });

  it("matches a microchip however it's spaced", () => {
    const recorded: HealthEntryInput[] = [{ kind: "microchip", data: { number: "250 2690 0012 3456" } }];
    assert.equal(withoutRecorded([item({ kind: "microchip", data: { number: "250269000123456" } })], recorded).length, 0);
  });

  it("keeps everything when the record is empty", () => {
    const items = [item({ kind: "allergy", data: { name: "Chicken", notes: null } })];
    assert.equal(withoutRecorded(items, []).length, 1);
  });
});

describe("checkProfileChoices", () => {
  const { base, ageEstimate } = petProfileBase(pet);
  const { profile } = mergeIntake({ source: "form", base, baseAgeEstimate: ageEstimate, documents: [{ id: "d1", reading: card() }], now: NOW });

  it("takes the document's value when the owner picks it", () => {
    assert.deepEqual(checkProfileChoices(profile, base, { sex: "Female", breed: "Beagle" }), { sex: "Female", breed: "Beagle" });
  });

  it("writes nothing for a field the owner kept", () => {
    assert.deepEqual(checkProfileChoices(profile, base, { sex: "Male", birthdate: "" }), {});
  });

  it("refuses a value the review never offered, or a field it didn't ask about", () => {
    assert.equal(checkProfileChoices(profile, base, { sex: "Unknown" }), null);
    assert.equal(checkProfileChoices(profile, base, { name: "Rex" }), null);
    // Clearing what the pet has was never offered.
    assert.equal(checkProfileChoices(profile, base, { sex: "" }), null);
  });
});
