import { z } from "zod";
import { anthropic, MODEL_ID } from "./client";
import type { NormalizedPetInfo } from "../care/normalize";
import { DEFAULT_LANGUAGE, LANGUAGE_NAMES, type Language } from "../language";

const carePlanItemSchema = z.object({
  type: z.enum(["feeding", "medication", "exercise", "grooming", "appointment", "custom"]),
  title: z.string().min(1).max(100),
  timesOfDay: z.array(z.string().regex(/^\d{2}:\d{2}$/)).min(1).max(5),
  repeatRule: z.object({
    type: z.enum(["once", "daily", "weekdays", "interval"]),
    weekdays: z.array(z.number().min(0).max(6)).optional(),
    intervalDays: z.number().positive().optional(),
  }),
  extraDetails: z.record(z.string(), z.string()).optional(),
  reasoning: z.string().max(200),
});

const routineResponseSchema = z.object({
  plans: z.array(carePlanItemSchema).max(10),
});

export type GeneratedPlan = z.infer<typeof carePlanItemSchema>;

const SYSTEM_PROMPT = `You are a pet care routine assistant for the PETTO app.
Your job is to generate a daily care routine based on what the pet owner told us about their pet.

Rules:
- ONLY create care plans that the owner's description supports. If they said "eats twice a day", create two feeding plans. If they mention walks, create walk plans.
- NEVER invent medical details. Only create medication plans if the owner explicitly mentioned medication, and leave dose/instructions empty unless they provided them.
- If the description mentions nothing routine-related, create ONLY a minimal default: one feeding plan. Mark your reasoning as "suggested default".
- Each plan must have a clear, short title (e.g., "Breakfast", "Evening walk", "Heartworm pill").
- Use 24-hour time format (HH:MM). Choose sensible default times if the owner didn't specify exact times.
- For "type", use one of: feeding, medication, exercise, grooming, appointment, custom.
- For "repeatRule.type", use: daily, weekdays, interval, or once.
- Keep it practical — most pets need 2-4 routine items, not 10.
- Provide a brief "reasoning" for each plan explaining which part of the description led to it.

You must respond ONLY with valid JSON matching this structure:
{
  "plans": [
    {
      "type": "feeding",
      "title": "Breakfast",
      "timesOfDay": ["08:00"],
      "repeatRule": { "type": "daily" },
      "extraDetails": { "portion": "1 cup dry food" },
      "reasoning": "Owner said 'eats twice a day'"
    }
  ]
}`;

/** The owner reads the titles in the app, so they're written in the app's language. */
function languageRules(language: Language): string {
  return `

Language:
- Write every "title" and every value in "extraDetails" in ${LANGUAGE_NAMES[language]}, whatever language the owner's description is in. Keep titles as short and natural as the examples above would be in that language.
- Keep the JSON keys, the "type" values and the "repeatRule" values exactly as specified, in English.`;
}

function buildUserMessage(info: NormalizedPetInfo, description: string): string {
  const detailLines: string[] = [];
  if (info.breed) detailLines.push(`- breed: ${info.breed}`);
  if (info.age) detailLines.push(`- age: ${info.age}`);
  if (info.weightKg) detailLines.push(`- weight: ${info.weightKg} kg`);
  if (info.activityLevel) detailLines.push(`- activityLevel: ${info.activityLevel}`);
  if (info.diet) detailLines.push(`- diet: ${info.diet}`);
  if (info.allergies) detailLines.push(`- allergies: ${info.allergies}`);
  if (info.medicalNotes) detailLines.push(`- notes: ${info.medicalNotes}`);

  return `Pet name: ${info.name}
Species: ${info.species || "unknown"}
${detailLines.length > 0 ? `Known details:\n${detailLines.join("\n")}\n` : ""}
Original description from the owner:
"${description}"

Generate a care routine based on this information.`;
}

function normalizeTimesOfDay(plans: Record<string, unknown>[]): Record<string, unknown>[] {
  for (const plan of plans) {
    if (Array.isArray(plan.timesOfDay)) {
      plan.timesOfDay = (plan.timesOfDay as unknown[])
        .map((t: unknown) => {
          if (typeof t !== "string") return null;
          const clean = t.replace(/\s*(AM|PM|am|pm)\s*$/i, "").trim();
          const match = clean.match(/^(\d{1,2}):(\d{2})$/);
          if (!match) return null;
          const h = match[1].padStart(2, "0");
          const wasPm = /pm/i.test(t) && parseInt(match[1], 10) < 12;
          const wasAm = /am/i.test(t) && parseInt(match[1], 10) === 12;
          let hour = parseInt(h, 10);
          if (wasPm) hour += 12;
          if (wasAm) hour = 0;
          return `${String(hour).padStart(2, "0")}:${match[2]}`;
        })
        .filter(Boolean);
    }
  }
  return plans.filter(
    (p) => Array.isArray(p.timesOfDay) && (p.timesOfDay as unknown[]).length > 0,
  );
}

export async function generateRoutineFromDescription(
  petName: string,
  species: string | null,
  description: string,
  petDetails: Record<string, string | null>,
  language: Language = DEFAULT_LANGUAGE,
): Promise<GeneratedPlan[]> {
  const info: NormalizedPetInfo = {
    name: petName,
    species,
    breed: petDetails.breed ?? null,
    age: null,
    weightKg: null,
    activityLevel: petDetails.activityLevel ?? null,
    mealsPerDay: null,
    diet: petDetails.diet ?? null,
    allergies: petDetails.allergies ?? null,
    medicalNotes: petDetails.notes ?? null,
    originalDescription: description,
    routinePreferences: null,
  };
  return generateRoutine(info, description, language);
}

export async function generateRoutine(
  info: NormalizedPetInfo,
  description: string,
  language: Language = DEFAULT_LANGUAGE,
): Promise<GeneratedPlan[]> {
  const userMessage = buildUserMessage(info, description);

  const response = await anthropic.beta.messages.create({
    model: MODEL_ID,
    // Room for its thinking; medium effort, since it sets feeding and medicine times.
    max_tokens: 16000,
    output_config: { effort: "medium" },
    // If a request is ever declined, the API retries it on another model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM_PROMPT + languageRules(language),
    messages: [{ role: "user", content: userMessage }],
  });

  const textBlock = response.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("No text response from AI");
  }

  const text = textBlock.text;
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("AI response contained no JSON object");
  }

  const parsed = JSON.parse(text.slice(start, end + 1));

  if (Array.isArray(parsed.plans)) {
    parsed.plans = normalizeTimesOfDay(parsed.plans);
  }

  const validated = routineResponseSchema.parse(parsed);
  return validated.plans;
}
