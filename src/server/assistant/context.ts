import { and, between, desc, eq, gte, lt, or } from "drizzle-orm";
import { db } from "../db";
import { careLogs, careOccurrenceOverrides, carePlans, pets } from "../db/schema";
import { computeOccurrencesDueIn } from "../care/occurrences";
import { addDaysToDate, utcToZonedParts } from "../care/timezone";
import type { CarePlan, ComputedOccurrence, RepeatRule } from "../care/types";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// The schedule the assistant sees, either side of today.
const PAST_DAYS = 7;
const NEXT_DAYS = 7;
// Older history, from the History tab's log.
const LOG_DAYS = 60;
const MAX_LOGS = 40;

type Pet = typeof pets.$inferSelect;

function describeRepeat(rule: RepeatRule): string {
  switch (rule.type) {
    case "once":
      return "once";
    case "weekdays":
      return `every ${(rule.weekdays ?? []).map((d) => WEEKDAYS[d]).join(", ")}`;
    case "interval":
      return `every ${rule.intervalDays ?? 1} days`;
    default:
      return "every day";
  }
}

function describePet(pet: Pet): string {
  const lines = [`Name: ${pet.name}`];
  const add = (label: string, value: string | null | undefined) => {
    if (value?.trim()) lines.push(`${label}: ${value.trim()}`);
  };
  add("Species", pet.species);
  add("Breed", pet.breed);
  add("Born", pet.birthdate);
  add("Sex", pet.sex);
  add("Weight", pet.weightKg ? `${pet.weightKg} kg` : null);
  add("Activity level", pet.activityLevel);
  add("Diet", pet.diet);
  add("Allergies", pet.allergies);
  add("Notes", pet.notes);
  add("Summary", pet.aiSummary);
  return lines.join("\n");
}

function describePlan(plan: CarePlan): string {
  const until = plan.repeatRule.endDate ? ` until ${plan.repeatRule.endDate}` : "";
  const from = plan.repeatRule.type === "once" ? ` on ${plan.startDate}` : ` from ${plan.startDate}${until}`;
  const details = plan.extraDetails
    ? Object.entries(plan.extraDetails)
        .map(([k, v]) => `${k}: ${v}`)
        .join("; ")
    : "";
  const reminders = plan.remindersEnabled ? "" : " (reminders off)";
  return `- ${plan.title} [${plan.type}], ${describeRepeat(plan.repeatRule)} at ${plan.timesOfDay.join(", ")}${from}${reminders}${plan.description ? `. ${plan.description}` : ""}${details ? `. ${details}` : ""}`;
}

function describeOccurrence(occ: ComputedOccurrence, today: string, now: string): string {
  let status: string = occ.status;
  if (status === "pending" || status === "rescheduled") {
    const isPast = occ.dueDate < today || (occ.dueDate === today && occ.dueTime <= now);
    status = isPast ? "not done (overdue)" : "to do";
  }
  if (occ.status === "rescheduled") status += `, moved from ${occ.date} ${occ.time}`;
  const notes = occ.notes ? ` Note: ${occ.notes}` : "";
  return `- ${occ.dueDate} ${occ.dueTime} ${occ.title} [${occ.type}]: ${status}${notes}`;
}

/**
 * What the assistant knows when it answers: the owner's clock, the pet's
 * profile, its care schedule and what was done lately. Null if the pet isn't
 * the owner's.
 */
export async function buildAssistantContext(
  userId: string,
  petId: string,
  timeZone: string,
): Promise<{ text: string; petName: string; today: string } | null> {
  const [pet] = await db
    .select()
    .from(pets)
    .where(and(eq(pets.id, petId), eq(pets.userId, userId)))
    .limit(1);
  if (!pet) return null;

  const { date: today, time: now } = utcToZonedParts(new Date(), timeZone);
  const start = addDaysToDate(today, -PAST_DAYS);
  const end = addDaysToDate(today, NEXT_DAYS);
  // A log's scheduledAt holds the occurrence's wall-clock time as if it were UTC.
  const logsFrom = new Date(`${addDaysToDate(today, -LOG_DAYS)}T00:00:00Z`);
  const logsUntil = new Date(`${start}T00:00:00Z`);

  const [plans, overrides, logs] = await Promise.all([
    db
      .select()
      .from(carePlans)
      .where(and(eq(carePlans.petId, petId), eq(carePlans.userId, userId), eq(carePlans.isActive, true))),
    db
      .select()
      .from(careOccurrenceOverrides)
      .where(
        and(
          eq(careOccurrenceOverrides.petId, petId),
          eq(careOccurrenceOverrides.userId, userId),
          or(
            between(careOccurrenceOverrides.occurrenceDate, start, end),
            between(careOccurrenceOverrides.rescheduledDate, start, end),
          ),
        ),
      ),
    db
      .select()
      .from(careLogs)
      .where(
        and(
          eq(careLogs.petId, petId),
          eq(careLogs.userId, userId),
          gte(careLogs.scheduledAt, logsFrom),
          lt(careLogs.scheduledAt, logsUntil),
        ),
      )
      .orderBy(desc(careLogs.scheduledAt))
      .limit(MAX_LOGS),
  ]);

  const typedPlans = plans as unknown as CarePlan[];
  const occurrences = computeOccurrencesDueIn(typedPlans, start, end, overrides);

  const weekday = WEEKDAYS[new Date(`${today}T12:00:00Z`).getUTCDay()];
  const sections = [
    `Now, for the owner: ${weekday} ${today}, ${now} (time zone ${timeZone}).`,
    `The pet:\n${describePet(pet)}`,
    plans.length
      ? `Care schedule (active activities):\n${typedPlans.map(describePlan).join("\n")}`
      : "Care schedule: nothing scheduled yet.",
    occurrences.length
      ? `Care from ${start} to ${end}:\n${occurrences.map((o) => describeOccurrence(o, today, now)).join("\n")}`
      : "",
    logs.length
      ? `Earlier history (most recent first):\n${logs
          .map((log) => {
            const when = utcToZonedParts(log.scheduledAt, "UTC");
            return `- ${when.date} ${when.time} ${log.title} [${log.type}]: ${log.status}${log.notes ? `. Note: ${log.notes}` : ""}`;
          })
          .join("\n")}`
      : "",
  ];

  return { text: sections.filter(Boolean).join("\n\n"), petName: pet.name, today };
}
