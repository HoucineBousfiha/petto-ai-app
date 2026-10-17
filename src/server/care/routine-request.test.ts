import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GeneratedPlan } from "../ai/generate-routine";
import { draftPlansFor, petFromProposal, routinePrompt, type RoutinePet } from "./routine-request";

const TODAY = "2026-10-17";
const PLAN: GeneratedPlan = {
  type: "feeding",
  title: "Breakfast",
  timesOfDay: ["07:30"],
  repeatRule: { type: "daily" },
  reasoning: "Owner said 'eats twice a day'",
};

/** What the review shows, from the intake's proposal: every value a string. */
const PROPOSED = {
  name: "Vila",
  species: "Dog",
  breed: "Golden Retriever",
  birthdate: "",
  sex: "female",
  weightKg: "28",
  activityLevel: "high",
  diet: "Kibble twice a day",
  allergies: "",
  notes: "",
};

/** The same pet as POST /api/pets stores it (numeric weight comes back as text). */
const CREATED: RoutinePet = {
  name: "Vila",
  species: "Dog",
  breed: "Golden Retriever",
  birthdate: null,
  sex: "female",
  weightKg: "28",
  activityLevel: "high",
  diet: "Kibble twice a day",
  allergies: null,
  notes: null,
};

const DESCRIPTION = "Vila is a 4 year old golden retriever, eats kibble twice a day and loves long walks.";

describe("a routine drafted during the review", () => {
  it("fits the pet created exactly as proposed", () => {
    const drafted = routinePrompt(petFromProposal(PROPOSED), DESCRIPTION, undefined, TODAY);
    const created = routinePrompt(CREATED, DESCRIPTION, undefined, TODAY);
    assert.equal(drafted, created);
    assert.deepEqual(draftPlansFor({ prompt: drafted, language: "en", plans: [PLAN] }, created, "en"), [PLAN]);
  });

  it("fits from routine answers too, whatever order they come in", () => {
    const answers = { mealsPerDay: 2, firstMealTime: "07:00", exercisePerDay: 2 };
    const reordered = { exercisePerDay: 2, firstMealTime: "07:00", mealsPerDay: 2 };
    assert.equal(
      routinePrompt(petFromProposal(PROPOSED), undefined, answers, TODAY),
      routinePrompt(CREATED, undefined, reordered, TODAY),
    );
  });

  it("is dropped when the owner changed what the routine depends on", () => {
    const drafted = routinePrompt(petFromProposal(PROPOSED), DESCRIPTION, undefined, TODAY);
    const changed = routinePrompt({ ...CREATED, allergies: "chicken" }, DESCRIPTION, undefined, TODAY);
    assert.equal(draftPlansFor({ prompt: drafted, language: "en", plans: [PLAN] }, changed, "en"), null);
  });

  it("is dropped in another language, or when it has no activities", () => {
    const prompt = routinePrompt(CREATED, DESCRIPTION, undefined, TODAY);
    assert.equal(draftPlansFor({ prompt, language: "en", plans: [PLAN] }, prompt, "fr"), null);
    assert.equal(draftPlansFor({ prompt, language: "en", plans: [] }, prompt, "en"), null);
    assert.equal(draftPlansFor(null, prompt, "en"), null);
  });

  it("reads a decimal weight the way the pets table stores it", () => {
    assert.equal(petFromProposal({ ...PROPOSED, weightKg: "4.50" }).weightKg, "4.5");
    assert.equal(petFromProposal({ ...PROPOSED, weightKg: "" }).weightKg, null);
  });
});
