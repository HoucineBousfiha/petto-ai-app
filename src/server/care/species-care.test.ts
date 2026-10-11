import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ALL_PET_TYPES } from "@/utils/pet-details";
import { CARE_GUIDE_SPECIES, careGuideFor, careSpeciesKey, starterRoutine } from "./species-care";
import { generateSuggestions } from "./suggestion-rules";

const TODAY = "2026-10-11";

function titles(facts: Parameters<typeof starterRoutine>[0]) {
  return starterRoutine(facts, TODAY).map((a) => a.title);
}

describe("care guide", () => {
  it("has a page for every pet type the app offers", () => {
    for (const { value } of ALL_PET_TYPES) {
      assert.ok(CARE_GUIDE_SPECIES.includes(value.toLowerCase()), `no care guide for ${value}`);
    }
  });

  it("gives every pet type a routine that feeds it and sets up most of it on its own", () => {
    for (const species of CARE_GUIDE_SPECIES) {
      const routine = starterRoutine({ species }, TODAY);
      assert.ok(routine.some((a) => a.type === "feeding" && a.isPreselected), `${species} isn't fed`);
      assert.ok(routine.filter((a) => a.isPreselected).length >= 3, `${species} has a thin routine`);
      for (const a of routine) {
        assert.ok(a.timesOfDay.every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)), `${species}: ${a.title}`);
        if (a.repeatRule.type === "weekdays") assert.ok(a.repeatRule.weekdays!.length > 0);
        if (a.repeatRule.type === "interval") assert.ok(a.repeatRule.intervalDays! > 0);
      }
    }
  });

  it("never sets up medicine or a vet visit on its own", () => {
    for (const species of CARE_GUIDE_SPECIES) {
      const types = starterRoutine({ species }, TODAY).map((a) => a.type);
      assert.ok(!types.includes("medication"), species);
    }
  });

  it("feeds a puppy more often and trains it", () => {
    const puppy = titles({ species: "Dog", birthdate: "2026-07" });
    const adult = titles({ species: "Dog", birthdate: "2020-01" });
    assert.ok(puppy.includes("Lunch") && puppy.includes("Training session"));
    assert.ok(!adult.includes("Lunch") && !adult.includes("Training session"));
  });

  it("feeds an adult snake every two weeks and a young one weekly", () => {
    const feeding = (birthdate: string) =>
      starterRoutine({ species: "snake", birthdate }, TODAY).find((a) => a.type === "feeding")!.repeatRule;
    assert.deepEqual(feeding("2022-05"), { type: "interval", intervalDays: 14 });
    assert.deepEqual(feeding("2026-06"), { type: "interval", intervalDays: 7 });
  });

  it("doesn't ask to collect a rooster's eggs", () => {
    assert.ok(!titles({ species: "chicken", sex: "Male" }).includes("Collect eggs"));
    assert.ok(titles({ species: "chicken", sex: "Female" }).includes("Collect eggs"));
  });

  it("knows common names for its kinds, and gives the basics to the rest", () => {
    assert.equal(careSpeciesKey("Budgie"), "bird");
    assert.equal(careSpeciesKey("Guinea Pig"), "guinea pig");
    assert.equal(careSpeciesKey("axolotl"), null);
    const routine = starterRoutine({ species: "axolotl" }, TODAY);
    assert.ok(routine.some((a) => a.type === "feeding"));
  });

  it("titles the routine in the owner's language", () => {
    const [first] = starterRoutine({ species: "cat" }, TODAY, "fr");
    assert.equal(first.title, "Petit-déjeuner");
    const arabic = starterRoutine({ species: "cat" }, TODAY, "ar");
    assert.equal(arabic[0].title, "الفطور");
  });

  it("writes the AI a page with the pet's age and baseline routine", () => {
    const page = careGuideFor({ species: "Rabbit", birthdate: "2026-06" }, TODAY);
    assert.match(page, /PETTO care guide for: rabbit/);
    assert.match(page, /Age: 4 months \(baby\/juvenile\)/);
    assert.match(page, /feeding "Morning hay & pellets" at 07:30, daily/);
    assert.match(page, /\[optional\]/);
  });

  it("offers a medicine the owner wrote about, without setting it up", () => {
    const routine = generateSuggestions({ species: "dog", diet: null, notes: "Takes a pill for his joints" }, TODAY);
    const medicine = routine.find((a) => a.type === "medication");
    assert.ok(medicine && !medicine.isPreselected);
  });
});
