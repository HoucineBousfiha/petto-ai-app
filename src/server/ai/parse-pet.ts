import { z } from "zod";
import { anthropic, costOf, MODEL_ID } from "./client";
import { DEFAULT_LANGUAGE, LANGUAGE_NAMES, type Language } from "../language";
import { ALL_PET_TYPES } from "@/utils/pet-details";
import { estimateMidpoint, parseBirth, type AgeEstimate } from "@/utils/pet-age";

// The form's pet types, each with its own avatar in the app.
const PET_TYPES = ALL_PET_TYPES.map(({ value }) => `"${value.toLowerCase()}"`).join(", ");

export const parsedPetSchema = z.object({
  name: z.string().nullable().optional(),
  species: z.string().nullable().optional(),
  breed: z.string().nullable().optional(),
  birthdate: z.string().nullable().optional(),
  // An age the owner gave or estimated, in months; the server keeps it as an
  // estimate rather than turning it into a birth date.
  ageMinMonths: z.number().nullable().optional().catch(null),
  ageMaxMonths: z.number().nullable().optional().catch(null),
  sex: z.string().nullable().optional(),
  weightKg: z.number().nullable().optional(),
  activityLevel: z.string().nullable().optional(),
  diet: z.string().nullable().optional(),
  allergies: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  summary: z.string().nullable().optional(),
});

export type ParsedPet = z.infer<typeof parsedPetSchema>;

/** A birth date the owner stated, or else an age they gave or estimated; never both. */
export type ParsedAge = { stated: string | null; estimate: AgeEstimate | null };

/** Checks the model's age fields: a real stated date, or a sane range in months. */
export function settleAge(
  parsed: Pick<ParsedPet, "birthdate" | "ageMinMonths" | "ageMaxMonths">,
  today: string,
): ParsedAge {
  const stated = parsed.birthdate && parseBirth(parsed.birthdate.trim()) ? parsed.birthdate.trim() : null;
  if (stated && stated.slice(0, 10) <= today) return { stated, estimate: null };
  const lo = parsed.ageMinMonths;
  const hi = parsed.ageMaxMonths ?? lo;
  const min = lo ?? hi;
  if (min == null || hi == null || !Number.isFinite(min) || !Number.isFinite(hi)) return { stated: null, estimate: null };
  const a = Math.max(0, Math.round(Math.min(min, hi)));
  const b = Math.round(Math.max(min, hi));
  // Beyond 120 years it isn't an age.
  if (b > 1440) return { stated: null, estimate: null };
  return { stated: null, estimate: { minMonths: a, maxMonths: b, asOf: today } };
}

const SYSTEM_PROMPT = `You are a friendly pet profile assistant for the PETTO app.
Your job is to extract pet information from a plain-language description written by the pet's owner.

Rules:
- Only extract information the description mentions. Never invent, assume, or guess details it doesn't give; an estimate it states ("looks about 2 years old") counts as mentioned.
- Birth date and age: never do date arithmetic yourself.
  - "birthdate": only a birth date the owner actually gives, at the precision they give it: "YYYY-MM-DD" ("born on 3 March 2020"), "YYYY-MM" ("born in March 2020") or "YYYY" ("born in 2020"). Never derive it from an age.
  - "ageMinMonths" and "ageMaxMonths": the age the owner gives or estimates, in months, when there's no birth date. "3 years old" is 36 to 47; "about 3 years" is 30 to 42; "around 1 to 4 years old" is 12 to 48; "6 months old" is 6 and 6; "10 weeks" is 2 and 3; "a few months" is 2 to 6. Words with no number ("a puppy", "old", "young") give null.
- For species, use one of the app's pet types: ${PET_TYPES}. A parrot or macaw is "parrot"; any other bird is "bird". For an animal not on that list, use its common English name in lowercase.
- For sex, normalize to: "male", "female", or null if not mentioned. A hedged mention still counts ("probably a female", "might be a male" → "female", "male"): the description may come from a photo, and the owner checks it before saving.
- For activity level, normalize to: "low", "moderate", "high", or null if not mentioned.
- Write a short, warm summary (1-2 sentences) about the pet based only on what was described.
- The summary should feel personal and affectionate, like you know the pet.

You must respond with a JSON object matching this exact structure:
{
  "name": "string (required - the pet's name)",
  "species": "string or null",
  "breed": "string or null",
  "birthdate": "string (YYYY-MM-DD, YYYY-MM or YYYY, as given) or null",
  "ageMinMonths": "number or null",
  "ageMaxMonths": "number or null",
  "sex": "string or null",
  "weightKg": "number or null",
  "activityLevel": "string or null",
  "diet": "string or null",
  "allergies": "string or null",
  "notes": "string or null",
  "summary": "string (required - a short, warm summary)"
}

Respond ONLY with valid JSON. No other text.`;

/** The owner reads the summary and details in the app, so they're written in its language. */
function languageRules(language: Language): string {
  return `

Language:
- Write "summary" in ${LANGUAGE_NAMES[language]}, whatever language the description is in.
- Write "breed", "diet", "allergies" and "notes" in ${LANGUAGE_NAMES[language]} too, keeping proper names (a breed, a food brand, a medicine) as the owner wrote them.
- Keep "species", "sex" and "activityLevel" as the English values listed above, and keep the JSON keys in English.`;
}

export async function parsePetDescription(
  description: string,
  language: Language = DEFAULT_LANGUAGE,
): Promise<ParsedPet> {
  return (await parsePetDescriptionWithUsage(description, language)).parsed;
}

/** The same, with what the call cost (for the Add a pet intake's records). */
export async function parsePetDescriptionWithUsage(
  description: string,
  language: Language = DEFAULT_LANGUAGE,
): Promise<{ parsed: ParsedPet; age: ParsedAge; usage: ReturnType<typeof costOf> }> {
  const response = await anthropic.beta.messages.create({
    model: MODEL_ID,
    // Room for its thinking; low effort keeps it quick for a structured read.
    max_tokens: 8000,
    output_config: { effort: "low" },
    // If a request is ever declined, the API retries it on another model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM_PROMPT + languageRules(language),
    messages: [
      {
        role: "user",
        // Ages become birthdates, so it needs to know when "now" is.
        content: `Today is ${new Date().toISOString().slice(0, 10)}.\n\nHere is the pet description from the owner:\n\n"${description}"`,
      },
    ],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("No text response from AI");
  }

  const text = textBlock.text;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error(`AI response contained no JSON object: ${text.slice(0, 200)}`);
  }

  const parsed = parsedPetSchema.parse(JSON.parse(text.slice(start, end + 1)));
  const age = settleAge(parsed, new Date().toISOString().slice(0, 10));
  // Callers that read only "birthdate" (the Add a pet sheet) get a birth month:
  // the one stated, or the middle of the estimate, worked out here, not by the model.
  parsed.birthdate = age.stated ? age.stated.slice(0, 7) : age.estimate ? estimateMidpoint(age.estimate) : null;
  return { parsed, age, usage: costOf(MODEL_ID, response.usage) };
}
