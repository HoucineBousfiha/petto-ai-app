import { z } from "zod";
import { anthropic, MODEL_ID } from "./client";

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

export async function generateRoutineFromDescription(
  petName: string,
  species: string | null,
  description: string,
  petDetails: Record<string, string | null>,
): Promise<GeneratedPlan[]> {
  const detailLines = Object.entries(petDetails)
    .filter(([, v]) => v)
    .map(([k, v]) => `- ${k}: ${v}`)
    .join("\n");

  const userMessage = `Pet name: ${petName}
Species: ${species || "unknown"}
${detailLines ? `Known details:\n${detailLines}\n` : ""}
Original description from the owner:
"${description}"

Generate a care routine based on this information.`;

  const response = await anthropic.messages.create({
    model: MODEL_ID,
    max_tokens: 2048,
    system: SYSTEM_PROMPT,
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
    for (const plan of parsed.plans) {
      if (Array.isArray(plan.timesOfDay)) {
        plan.timesOfDay = plan.timesOfDay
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
    parsed.plans = parsed.plans.filter(
      (p: Record<string, unknown>) =>
        Array.isArray(p.timesOfDay) && p.timesOfDay.length > 0,
    );
  }

  const validated = routineResponseSchema.parse(parsed);

  return validated.plans;
}
