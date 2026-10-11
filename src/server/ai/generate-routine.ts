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
    weekdays: z.array(z.number().int().min(0).max(6)).optional(),
    intervalDays: z.number().int().positive().max(365).optional(),
  }),
  /** Days from today to the first one; 0 or left out starts it today. */
  startInDays: z.number().int().min(0).max(90).optional(),
  /** Core daily care, set up by default where the owner picks; false for extras. */
  essential: z.boolean().optional(),
  extraDetails: z.record(z.string(), z.string()).optional(),
  reasoning: z.string().max(300),
});

const routineResponseSchema = z.object({
  plans: z.array(carePlanItemSchema).max(12),
});

export type GeneratedPlan = z.infer<typeof carePlanItemSchema>;

const SYSTEM_PROMPT = `You are PETTO's pet care planner, with the knowledge of an experienced vet nurse and keeper of every kind of pet PETTO supports.
Your job: write the starter care routine for a pet the owner just added, ready to use from today. The owner may have described the pet's routine in detail, or said nothing about it at all; either way they must get a complete, realistic routine for THIS pet that they can follow and adjust.

How to build it:
1. The owner's words come first. Every routine fact they gave (meal count and times, walks, foods, litter, cleaning days, a medicine) goes in exactly as they said it, and replaces the matching part of the guide's routine.
2. Fill in everything else from the PETTO care guide page you're given for this pet: its keeper's notes and baseline routine. Adapt it to this pet rather than copying it blindly:
   - breed: coat (long or double coats need brushing more often), size and energy (working, herding and sporting dogs need more exercise; brachycephalic breeds like pugs and bulldogs need shorter, cooler walks), breed-typical needs;
   - age and life stage: babies and juveniles eat more often and need training or socialising; seniors get gentler, shorter exercise;
   - weight, activity level, diet and allergies (never schedule a food the pet is allergic to), and health notes (e.g. arthritis: short gentle walks).
   Drop "[optional]" items that don't fit this pet; keep the ones that do.
3. Never invent medical care. Create a medication activity only if the owner mentioned a medicine, and leave dose and instructions empty unless they gave them. Never create vet visits, vaccines or deworming with dates the owner didn't give. Routine non-medical visits from the guide (e.g. the farrier) are fine.
4. Size: usually 5 to 9 activities; fewer for low-maintenance pets (a fish needs 3 or 4). Never pad the routine, never repeat the same task twice. One activity per task; a task done several times a day with the same name can be one activity with several times (e.g. a water check at 07:00 and 18:00), but meals with their own names (Breakfast, Dinner) are separate activities.
5. Times: realistic for the pet and an ordinary owner's day, in 24-hour HH:MM. Nocturnal and crepuscular pets (hamsters, hedgehogs, chinchillas, ferrets) get their feeding and play in the evening. Don't put more than two activities at the same minute.
6. Repeats: "daily"; "weekdays" with "weekdays" as numbers, 0 = Sunday … 6 = Saturday, for tasks on fixed days (weekly cleaning on Saturday, brushing on Sunday); "interval" with "intervalDays" for every N days (nail trims every 30 days, a snake fed every 14 days); "once" only for a dated one-off the owner mentioned. Give "interval" activities that come round every few weeks a "startInDays" so they don't all fall on the first day.
7. "essential": true for the core care the pet needs (feeding, water, the main exercise and cleaning), false for helpful extras.
8. "type" is one of: feeding, medication, exercise, grooming (includes cleaning the pet's home), appointment, custom (water, checks, coop doors, anything else).
9. "reasoning": one short sentence, e.g. "Owner said 'eats twice a day'" or "Care guide: guinea pigs need fresh vegetables daily for vitamin C".

You must respond ONLY with valid JSON matching this structure:
{
  "plans": [
    {
      "type": "feeding",
      "title": "Breakfast",
      "timesOfDay": ["07:30"],
      "repeatRule": { "type": "daily" },
      "essential": true,
      "reasoning": "Owner said 'eats twice a day'"
    },
    {
      "type": "grooming",
      "title": "Nail trim",
      "timesOfDay": ["10:00"],
      "repeatRule": { "type": "interval", "intervalDays": 30 },
      "startInDays": 7,
      "essential": false,
      "reasoning": "Care guide: trim nails about monthly"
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

function buildUserMessage(info: NormalizedPetInfo, description: string, careGuide: string): string {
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
What the owner told us:
"${description}"

${careGuide}

Write ${info.name}'s starter care routine.`;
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

/**
 * Drops an activity whose repeat can't come round (weekdays with no days, an
 * interval with no length), rather than failing the whole routine for it.
 */
function dropUnusableRepeats(plans: Record<string, unknown>[]): Record<string, unknown>[] {
  return plans.filter((p) => {
    const rule = p.repeatRule as { type?: string; weekdays?: unknown; intervalDays?: unknown } | undefined;
    if (rule?.type === "weekdays") return Array.isArray(rule.weekdays) && rule.weekdays.length > 0;
    if (rule?.type === "interval") return typeof rule.intervalDays === "number" && rule.intervalDays > 0;
    return true;
  });
}

/**
 * The pet's starter routine. `careGuide` is its page from PETTO's care guide
 * (careGuideFor in src/server/care/species-care.ts), which the routine is
 * built from wherever the owner said nothing.
 */
export async function generateRoutine(
  info: NormalizedPetInfo,
  description: string,
  careGuide: string,
  language: Language = DEFAULT_LANGUAGE,
): Promise<GeneratedPlan[]> {
  const userMessage = buildUserMessage(info, description, careGuide);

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
    parsed.plans = dropUnusableRepeats(normalizeTimesOfDay(parsed.plans));
  }

  const validated = routineResponseSchema.parse(parsed);
  return validated.plans;
}
