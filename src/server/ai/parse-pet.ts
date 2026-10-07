import { z } from "zod";
import { anthropic, MODEL_ID } from "./client";
import { DEFAULT_LANGUAGE, LANGUAGE_NAMES, type Language } from "../language";
import { ALL_PET_TYPES } from "@/utils/pet-details";

// The form's pet types, each with its own avatar in the app.
const PET_TYPES = ALL_PET_TYPES.map(({ value }) => `"${value.toLowerCase()}"`).join(", ");

export const parsedPetSchema = z.object({
  name: z.string().nullable().optional(),
  species: z.string().nullable().optional(),
  breed: z.string().nullable().optional(),
  birthdate: z.string().nullable().optional(),
  sex: z.string().nullable().optional(),
  weightKg: z.number().nullable().optional(),
  activityLevel: z.string().nullable().optional(),
  diet: z.string().nullable().optional(),
  allergies: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  summary: z.string().nullable().optional(),
});

export type ParsedPet = z.infer<typeof parsedPetSchema>;

const SYSTEM_PROMPT = `You are a friendly pet profile assistant for the PETTO app.
Your job is to extract pet information from a plain-language description written by the pet's owner.

Rules:
- Only extract information the description mentions. Never invent, assume, or guess details it doesn't give; an estimate it states ("looks about 2 years old") counts as mentioned.
- If the owner mentions an age like "3 years old", convert it to an approximate birthdate (year and month). For a range like "about 2 to 4 years old", use its middle (3 years).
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
  "birthdate": "string (YYYY-MM format) or null",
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
  const response = await anthropic.messages.create({
    model: MODEL_ID,
    max_tokens: 1024,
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
  // Profiles keep a birth month, not a day.
  if (parsed.birthdate) parsed.birthdate = parsed.birthdate.slice(0, 7);
  return parsed;
}
