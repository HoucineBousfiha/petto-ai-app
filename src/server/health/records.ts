// A pet's health record as the Health Records screen reads and edits it.
// Manual entries need no AI; reminders go through care_suggestions and the
// existing accept endpoint, like every other proposal.

import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { db } from "../db";
import { carePlans, careSuggestions, petDocuments, petHealthEntries } from "../db/schema";
import { ApiError } from "../http";
import { inngest } from "../inngest/client";
import type { Language } from "../language";
import { MESSAGES } from "@/i18n/messages";
import { todayIn } from "./dates";
import { documentView } from "./documents";
import type { HealthEntryInput } from "./types";
import { entryReminders } from "./entry-reminders";
export { entryReminders, type EntryReminder } from "./entry-reminders";

/** The kinds that have dates to remind of. */
const REMINDED_KINDS: HealthEntryInput["kind"][] = ["vaccination", "vet_visit", "spay_neuter", "medication"];

export type HealthEntryRow = typeof petHealthEntries.$inferSelect;

/** The day an entry can be reminded of: a vaccine's next dose, a follow-up visit. */
export function reminderDate(entry: Pick<HealthEntryInput, "kind" | "data">): string | null {
  if (entry.kind === "vaccination") return (entry.data as { nextDue?: string | null }).nextDue ?? null;
  if (entry.kind === "vet_visit") return (entry.data as { followUpDate?: string | null }).followUpDate ?? null;
  return null;
}

export async function getHealthRecord(petId: string, userId: string) {
  const [entries, documents] = await Promise.all([
    db
      .select()
      .from(petHealthEntries)
      .where(and(eq(petHealthEntries.petId, petId), eq(petHealthEntries.userId, userId)))
      .orderBy(desc(petHealthEntries.createdAt)),
    db
      .select()
      .from(petDocuments)
      .where(and(eq(petDocuments.petId, petId), eq(petDocuments.userId, userId), ne(petDocuments.status, "removing")))
      .orderBy(desc(petDocuments.createdAt)),
  ]);

  // Which entries' reminders are still on.
  const planIds = entries.map((e) => e.carePlanId).filter((id): id is string => !!id);
  const activePlans = planIds.length
    ? await db
        .select({ id: carePlans.id, startDate: carePlans.startDate })
        .from(carePlans)
        .where(and(inArray(carePlans.id, planIds), eq(carePlans.isActive, true)))
    : [];

  return {
    entries: entries.map((e) => {
      const plan = activePlans.find((p) => p.id === e.carePlanId);
      return {
        id: e.id,
        kind: e.kind,
        data: e.data,
        origin: e.origin as "document" | "owner",
        sourceDocumentId: e.sourceDocumentId,
        confidence: e.confidence,
        location: e.location,
        reminder: plan ? { planId: plan.id, date: plan.startDate } : null,
        createdAt: e.createdAt,
        updatedAt: e.updatedAt,
      };
    }),
    documents: documents.map(documentView),
  };
}

/**
 * An entry that comes with its reminder already set (a health care activity
 * the owner added from the assistant): both are linked, so the reminder job
 * sees it's reminded of, and deleting the entry offers to remove it.
 */
export async function addHealthEntryForPlan(petId: string, userId: string, entry: HealthEntryInput, planId: string) {
  const [row] = await db
    .insert(petHealthEntries)
    .values({ petId, userId, kind: entry.kind, data: entry.data, origin: "owner", confirmedAt: new Date(), carePlanId: planId })
    .returning();
  await db.update(carePlans).set({ healthEntryId: row.id }).where(eq(carePlans.id, planId));
  return row;
}

export async function addHealthEntry(petId: string, userId: string, entry: HealthEntryInput) {
  const [row] = await db
    .insert(petHealthEntries)
    .values({
      petId,
      userId,
      kind: entry.kind,
      data: entry.data,
      origin: "owner",
      confirmedAt: new Date(),
    })
    .returning();
  return row;
}

/**
 * Saves the owner's edit. Its reminders follow the new dates by themselves
 * (queueEntryReminder), so no reminder is left for the owner to move.
 */
export async function updateHealthEntry(existing: HealthEntryRow, entry: HealthEntryInput) {
  if (entry.kind !== existing.kind) {
    throw new ApiError(400, "validation_error", "An entry's kind can't change.");
  }
  const [row] = await db
    .update(petHealthEntries)
    .set({ data: entry.data, needsReview: false, updatedAt: new Date() })
    .where(eq(petHealthEntries.id, existing.id))
    .returning();
  return { entry: row, staleReminderPlanId: null };
}

/**
 * Deletes the entry, and reports its reminders still ahead, which the app
 * offers to remove too. Taken before the delete unlinks them.
 */
export async function deleteHealthEntry(existing: HealthEntryRow, today: string) {
  const linked = await db
    .select({ id: carePlans.id, startDate: carePlans.startDate })
    .from(carePlans)
    .where(and(eq(carePlans.healthEntryId, existing.id), eq(carePlans.isActive, true)));
  const ahead = new Set(linked.filter((p) => p.startDate >= today).map((p) => p.id));
  if (existing.carePlanId) ahead.add(existing.carePlanId);
  await db.delete(petHealthEntries).where(eq(petHealthEntries.id, existing.id));
  const reminderPlanIds = [...ahead];
  return { reminderPlanId: reminderPlanIds[0] ?? null, reminderPlanIds };
}

/**
 * A pending care suggestion for an entry's date (made once per date), for the
 * app to accept through POST /api/care/suggestions.
 */
export async function suggestReminderFor(existing: HealthEntryRow, timeZone: string, language: Language) {
  const entry = { kind: existing.kind, data: existing.data } as HealthEntryInput;
  // The entry's main reminder, as the automatic ones are made.
  const reminder = entryReminders(entry, todayIn(timeZone), language).find((r) => r.primary);
  if (!reminder) throw new ApiError(422, "no_date", "This entry has no date ahead to be reminded of.");
  const copy = MESSAGES[language].healthRecords.serverCopy;
  const date = reminder.date;
  const sourceKey = `entry:${existing.id}:${date}`;

  await db
    .insert(careSuggestions)
    .values({
      petId: existing.petId,
      userId: existing.userId,
      type: reminder.type,
      title: reminder.title,
      suggestedTime: reminder.time,
      timesOfDay: [reminder.time],
      repeatRule: reminder.repeat,
      startDate: date,
      extraDetails: reminder.clinic ? { [copy.clinicLabel]: reminder.clinic } : null,
      isPreselected: true,
      source: "document",
      status: "pending",
      sourceKey,
      healthEntryId: existing.id,
    })
    .onConflictDoNothing();

  const [suggestion] = await db
    .select({ id: careSuggestions.id, status: careSuggestions.status })
    .from(careSuggestions)
    .where(eq(careSuggestions.sourceKey, sourceKey))
    .limit(1);
  if (!suggestion) throw new ApiError(500, "suggestion_failed", "The reminder couldn't be prepared.");
  if (suggestion.status !== "pending") {
    // Offered before, and since accepted or dismissed: the owner asks again.
    await db.update(careSuggestions).set({ status: "pending" }).where(eq(careSuggestions.id, suggestion.id));
  }
  return { suggestionId: suggestion.id, date };
}

/**
 * Asks Inngest to bring the entry's reminders in line with its dates (see
 * entryReminders): every health record entry with a date ahead is reminded of
 * without the owner asking, and an edited date moves its reminder. Never
 * throws: the entry is saved either way, and "Remind me" stays as a fallback.
 */
export async function queueEntryReminder(entry: HealthEntryRow, timeZone: string, language: Language) {
  // Only these have dates to remind of; the job sorts out which, and drops moved ones.
  if (!REMINDED_KINDS.includes(entry.kind as HealthEntryInput["kind"])) return;
  try {
    await inngest.send({
      name: "health/entry.saved",
      data: { entryId: entry.id, userId: entry.userId, timeZone, language },
    });
  } catch (err) {
    console.error(`[health] Couldn't queue the reminder for entry ${entry.id}:`, err);
  }
}

/** Marks a document as going, so it disappears at once; remove-pet-document deletes it. */
export async function markDocumentRemoving(documentId: string) {
  await db
    .update(petDocuments)
    .set({ status: "removing", updatedAt: new Date() })
    .where(eq(petDocuments.id, documentId));
}
