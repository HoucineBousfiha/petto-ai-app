import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isVerbatim,
  mergeIntake,
  normalizeSex,
  normalizeSpayNeuter,
  normalizeSpecies,
  toKilograms,
} from "./merge";
import { date, reading, value } from "./test-fixtures";

const NOW = new Date("2026-10-08T12:00:00Z");

describe("profile conflict rules", () => {
  it("never invents a value: empty in, nothing from documents → empty out", () => {
    const { profile } = mergeIntake({ source: "describe", base: {}, documents: [], now: NOW });
    for (const field of Object.values(profile)) {
      assert.equal(field.value, "");
      assert.equal(field.origin, null);
    }
  });

  it("fills an empty field from a document, citing it", () => {
    const { profile } = mergeIntake({
      source: "form",
      base: { name: "Max" },
      documents: [{ id: "doc1", reading: reading({ pet: { breed: value("Beagle") } }) }],
      now: NOW,
    });
    assert.equal(profile.breed.value, "Beagle");
    assert.equal(profile.breed.origin, "document");
    assert.equal(profile.breed.source?.documentId, "doc1");
  });

  it("lets a document beat a guess from the description, and says what it replaced", () => {
    const { profile } = mergeIntake({
      source: "describe",
      base: { breed: "Labrador", birthdate: "2024-01" },
      documents: [
        {
          id: "doc1",
          reading: reading({
            dateOrder: "DMY",
            pet: {
              breed: value("Golden Retriever"),
              birthDate: { raw: "12/06/2022", iso: "2022-06-12", confidence: "high", location: "top" },
            },
          }),
        },
      ],
      now: NOW,
    });
    assert.equal(profile.breed.value, "Golden Retriever");
    assert.equal(profile.breed.changedFrom, "Labrador");
    // The document's full day is kept.
    assert.equal(profile.birthdate.value, "2022-06-12");
    assert.equal(profile.birthdate.changedFrom, "2024-01");
  });

  it("never overwrites what the owner typed: shows both", () => {
    const { profile } = mergeIntake({
      source: "form",
      base: { breed: "Labrador", sex: "Male" },
      documents: [{ id: "doc1", reading: reading({ pet: { breed: value("Golden Retriever"), sex: value("F") } }) }],
      now: NOW,
    });
    assert.equal(profile.breed.value, "Labrador");
    assert.equal(profile.breed.origin, "typed");
    assert.deepEqual(profile.breed.conflict, {
      typed: "Labrador",
      document: "Golden Retriever",
      source: { documentId: "doc1", confidence: "high", location: "header" },
    });
    assert.equal(profile.sex.value, "Male");
    assert.equal(profile.sex.conflict?.document, "Female");
    assert.ok(profile.breed.needsReview);
  });

  it("agrees quietly when a document confirms the typed value", () => {
    const { profile } = mergeIntake({
      source: "form",
      base: { species: "Dog" },
      documents: [{ id: "doc1", reading: reading({ pet: { species: value("Canine") } }) }],
      now: NOW,
    });
    assert.equal(profile.species.value, "Dog");
    assert.equal(profile.species.origin, "typed");
    assert.equal(profile.species.conflict, undefined);
    assert.equal(profile.species.needsReview, undefined);
  });

  it("keeps a described value when the document is only faintly read, offering both", () => {
    const { profile } = mergeIntake({
      source: "describe",
      base: { breed: "Labrador" },
      documents: [{ id: "doc1", reading: reading({ pet: { breed: value("Golden", "low") } }) }],
      now: NOW,
    });
    assert.equal(profile.breed.value, "Labrador");
    assert.equal(profile.breed.conflict?.document, "Golden");
    assert.ok(profile.breed.reviewReasons?.includes("low_confidence"));
  });

  it("flags documents that disagree with each other", () => {
    const { profile } = mergeIntake({
      source: "describe",
      base: {},
      documents: [
        { id: "a", reading: reading({ pet: { name: value("Max", "medium") } }) },
        { id: "b", reading: reading({ pet: { name: value("Mac", "high") } }) },
      ],
      now: NOW,
    });
    assert.equal(profile.name.value, "Mac");
    assert.deepEqual(profile.name.options, ["Max", "Mac"]);
    assert.ok(profile.name.reviewReasons?.includes("documents_disagree"));
  });

  it("offers both months for an ambiguous birth date instead of choosing", () => {
    const { profile } = mergeIntake({
      source: "describe",
      base: {},
      documents: [
        {
          id: "a",
          reading: reading({
            pet: { birthDate: { raw: "04/05/2022", iso: "2022-04-05", confidence: "high", location: null } },
          }),
        },
      ],
      now: NOW,
    });
    assert.equal(profile.birthdate.value, "");
    assert.deepEqual(profile.birthdate.options, ["2022-04", "2022-05"]);
    assert.ok(profile.birthdate.reviewReasons?.includes("ambiguous_date"));
  });

  it("converts a weight in pounds to kilograms", () => {
    const { profile } = mergeIntake({
      source: "describe",
      base: {},
      documents: [{ id: "a", reading: reading({ pet: { weight: { value: 22, unit: "lb", confidence: "high", location: null } } }) }],
      now: NOW,
    });
    assert.equal(profile.weightKg.value, "10");
  });
});

describe("health items", () => {
  it("lists each vaccine with its dates, and the same vaccine on two documents once", () => {
    const vaccine = {
      name: "Rabies",
      dateGiven: date("2025-03-12"),
      nextDue: date("2026-03-12"),
      clinic: "Clinique du Parc",
      confidence: "high" as const,
      location: "row 1",
    };
    const { health } = mergeIntake({
      source: "describe",
      base: {},
      documents: [
        { id: "a", reading: reading({ vaccinations: [vaccine] }) },
        { id: "b", reading: reading({ vaccinations: [{ ...vaccine, confidence: "medium" }] }) },
      ],
      now: NOW,
    });
    assert.equal(health.length, 1);
    assert.deepEqual(health[0].entry, {
      kind: "vaccination",
      data: { name: "Rabies", dateGiven: "2025-03-12", nextDue: "2026-03-12", clinic: "Clinique du Parc" },
    });
    assert.equal(health[0].source?.documentId, "a");
    assert.equal(health[0].needsReview, false);
  });

  it("keeps an ambiguous due date unsettled, with what was written and the options", () => {
    const { health } = mergeIntake({
      source: "describe",
      base: {},
      documents: [
        {
          id: "a",
          reading: reading({
            vaccinations: [
              { name: "DHPP", dateGiven: date(null), nextDue: date("04/05/2027"), clinic: null, confidence: "high", location: null },
            ],
          }),
        },
      ],
      now: NOW,
    });
    const [item] = health;
    assert.equal(item.entry.kind === "vaccination" && item.entry.data.nextDue, null);
    assert.deepEqual(item.unsettledDates?.nextDue, { raw: "04/05/2027", options: ["2027-04-05", "2027-05-04"] });
    assert.ok(item.needsReview);
  });

  it("keeps medicine instructions word for word, and flags ones not found on the page", () => {
    const verbatimLines = ["Amoxicilline 250 mg", "1 comprimé matin et soir pendant 7 jours"];
    const { health } = mergeIntake({
      source: "describe",
      base: {},
      documents: [
        {
          id: "a",
          reading: reading({
            verbatimLines,
            medications: [
              {
                name: "Amoxicilline 250 mg",
                instructionsAsWritten: "1 comprimé matin et soir pendant 7 jours",
                startDate: date(null),
                timesPerDay: 2,
                everyNDays: null,
                durationDays: 7,
                confidence: "high",
                location: null,
              },
              {
                name: "Meloxicam",
                instructionsAsWritten: "Give 0.5 ml once daily with food",
                startDate: date(null),
                timesPerDay: 1,
                everyNDays: null,
                durationDays: null,
                confidence: "high",
                location: null,
              },
            ],
          }),
        },
      ],
      now: NOW,
    });
    const [amox, melox] = health;
    assert.equal(amox.entry.kind === "medication" && amox.entry.data.instructions, "1 comprimé matin et soir pendant 7 jours");
    assert.equal(amox.needsReview, false);
    assert.ok(melox.reviewReasons.includes("not_verbatim"));
  });

  it("flags low-confidence items for checking", () => {
    const { health } = mergeIntake({
      source: "describe",
      base: {},
      documents: [{ id: "a", reading: reading({ allergies: [{ name: "Chicken", confidence: "low", location: null }] }) }],
      now: NOW,
    });
    assert.ok(health[0].reviewReasons.includes("low_confidence"));
  });

  it("flags a microchip number two documents disagree on", () => {
    const { health } = mergeIntake({
      source: "describe",
      base: {},
      documents: [
        { id: "a", reading: reading({ pet: { microchip: value("250 26 9604 123456") } }) },
        { id: "b", reading: reading({ pet: { microchip: value("250269604123457") } }) },
      ],
      now: NOW,
    });
    const chip = health.filter((h) => h.entry.kind === "microchip");
    assert.equal(chip.length, 1);
    assert.ok(chip[0].reviewReasons.includes("documents_disagree"));
  });
});

describe("normalizers", () => {
  it("maps species words to the app's types", () => {
    assert.equal(normalizeSpecies("Canine"), "Dog");
    assert.equal(normalizeSpecies("chatte"), "Cat");
    assert.equal(normalizeSpecies("قطة"), "Cat");
    assert.equal(normalizeSpecies("Axolotl"), "Axolotl");
    assert.equal(normalizeSpecies("  "), null);
  });

  it("maps sex abbreviations", () => {
    assert.equal(normalizeSex("M"), "Male");
    assert.equal(normalizeSex("MN"), "Male");
    assert.equal(normalizeSex("FS"), "Female");
    assert.equal(normalizeSex("Mâle"), "Male");
    assert.equal(normalizeSex("Femelle"), "Female");
    assert.equal(normalizeSex("أنثى"), "Female");
    assert.equal(normalizeSex("ذكر"), "Male");
    assert.equal(normalizeSex("unknown"), null);
  });

  it("maps spay/neuter wording", () => {
    assert.equal(normalizeSpayNeuter("Neutered"), "yes");
    assert.equal(normalizeSpayNeuter("stérilisée"), "yes");
    assert.equal(normalizeSpayNeuter("Intact"), "no");
    assert.equal(normalizeSpayNeuter("entier"), "no");
    assert.equal(normalizeSpayNeuter("?"), null);
  });

  it("converts weights", () => {
    assert.equal(toKilograms(12.5, "kg"), "12.5");
    assert.equal(toKilograms(4500, "g"), "4.5");
    assert.equal(toKilograms(-3, "kg"), null);
    assert.equal(toKilograms(12, null), null);
  });

  it("checks instructions against copied lines, ignoring case and punctuation", () => {
    assert.ok(isVerbatim("1 tablet, twice daily", ["Rimadyl 50mg — 1 TABLET TWICE DAILY x 5 days"]));
    assert.ok(!isVerbatim("give 2 tablets", ["1 tablet twice daily"]));
  });
});
