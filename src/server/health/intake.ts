// The Add a pet intake: one per tap on Continue, for both the Describe and the
// Form tab. The app submits what the owner gave; the pet-intake job reads it
// all into one proposal; the owner reviews it; creating the pet confirms it;
// apply-pet-intake writes what they kept. Nothing is live before they confirm.

import { and, eq, inArray, isNull, like, or } from "drizzle-orm";
import { db } from "../db";
import { careSuggestions, petDocuments, petHealthEntries, petIntakes, pets } from "../db/schema";
import { createCarePlan } from "../care/create-plan";
import type { CareType, RepeatRule } from "../care/types";
import { ApiError } from "../http";
import type { Language } from "../language";
import { countPetDocuments, fitsPetDocuments, takeDocumentReads } from "./caps";
import { checkProfileChoices, petProfileBase } from "./existing-pet";
import { birthColumns } from "../pet-birth";
import { todayIn } from "./dates";
import { isSettledReading } from "./types";
import type {
  IntakeConfirmation,
  IntakeDocumentStatus,
  IntakeInput,
  IntakeProposal,
  IntakeSource,
  ProfileField,
} from "./types";
import { MAX_DOCUMENTS_PER_PET } from "@/utils/document-limits";

export type IntakeRow = typeof petIntakes.$inferSelect;

/** Statuses of a document that can go into an intake. */
const READY_STATUSES = ["uploaded", "read", "unreadable", "failed"];

export async function submitIntake({
  userId,
  source,
  input,
  language,
  timeZone,
  petId = null,
}: {
  userId: string;
  source: IntakeSource;
  input: IntakeInput;
  language: Language;
  timeZone: string;
  /** For documents added to a pet that already exists (checked as the owner's by the route). */
  petId?: string | null;
}): Promise<IntakeRow> {
  const ids = [...new Set(input.documentIds)];
  const held = petId ? await countPetDocuments(petId) : 0;
  if (!fitsPetDocuments(held, ids.length)) {
    throw new ApiError(422, "too_many", `A pet can have up to ${MAX_DOCUMENTS_PER_PET} documents.`);
  }

  const docs = ids.length
    ? await db
        .select()
        .from(petDocuments)
        .where(and(eq(petDocuments.userId, userId), inArray(petDocuments.id, ids), isNull(petDocuments.petId)))
    : [];
  const usable = docs.filter((d) => READY_STATUSES.includes(d.status));
  if (usable.length !== ids.length) {
    throw new ApiError(409, "documents_not_ready", "Some documents aren't uploaded yet.");
  }

  // Going back and pressing Continue again doesn't read a document twice: a
  // document already read keeps its reading. Only new ones count today.
  const toRead = usable.filter((d) => !isSettledReading(d.status, d.errorCode)).length;
  const reads = await takeDocumentReads(userId, timeZone, toRead);

  try {
    const [intake] = await db
      .insert(petIntakes)
      .values({ userId, petId, source, input: { ...input, documentIds: ids }, language, status: "pending" })
      .returning();
    if (ids.length) {
      await db
        .update(petDocuments)
        .set({ intakeId: intake.id, updatedAt: new Date() })
        .where(and(eq(petDocuments.userId, userId), inArray(petDocuments.id, ids)));
    }
    return intake;
  } catch (err) {
    await reads.giveBack();
    throw err;
  }
}

/** What the app polls: the intake's status, each document's, and the proposal once ready. */
export async function intakeView(intake: IntakeRow) {
  const ids = intake.input.documentIds;
  const docs = ids.length
    ? await db
        .select({
          id: petDocuments.id,
          displayName: petDocuments.displayName,
          kind: petDocuments.kind,
          status: petDocuments.status,
          errorCode: petDocuments.errorCode,
        })
        .from(petDocuments)
        .where(and(eq(petDocuments.userId, intake.userId), inArray(petDocuments.id, ids)))
    : [];
  const documents: IntakeDocumentStatus[] = ids
    .map((id) => docs.find((d) => d.id === id))
    .filter((d): d is (typeof docs)[number] => !!d)
    .map((d) => ({
      id: d.id,
      displayName: d.displayName,
      kind: d.kind as "image" | "pdf",
      status: d.status as IntakeDocumentStatus["status"],
      errorCode: d.errorCode,
    }));

  return {
    id: intake.id,
    status: intake.status,
    source: intake.source,
    errorCode: intake.errorCode,
    documents,
    proposal: intake.status === "ready" ? intake.proposal : null,
  };
}

/**
 * Checks what the owner confirmed against the proposal: only items it holds,
 * reminders on days from today on. Returns the confirmation to keep.
 */
export function checkConfirmation(
  proposal: IntakeProposal,
  confirmation: IntakeConfirmation,
  today: string,
): IntakeConfirmation {
  const healthKeys = new Set(proposal.health.map((h) => h.key));
  const reminderKeys = new Set(proposal.reminders.map((r) => r.key));

  for (const item of confirmation.healthItems) {
    if (!healthKeys.has(item.key)) throw new ApiError(400, "validation_error", "Unknown health item.");
  }
  for (const reminder of confirmation.reminders) {
    if (!reminderKeys.has(reminder.key)) throw new ApiError(400, "validation_error", "Unknown reminder.");
    if (reminder.date < today) {
      throw new ApiError(422, "reminder_in_past", "A reminder can't start in the past.");
    }
  }
  return confirmation;
}

/** The intake as it stands, if this owner's and ready to confirm; else a clear refusal. */
export async function requireConfirmableIntake(userId: string, intakeId: string): Promise<IntakeRow> {
  const [intake] = await db
    .select()
    .from(petIntakes)
    .where(and(eq(petIntakes.id, intakeId), eq(petIntakes.userId, userId)))
    .limit(1);
  if (!intake) throw new ApiError(404, "not_found", "Intake not found");
  if (intake.status !== "ready" || !intake.proposal) {
    throw new ApiError(409, "intake_not_ready", "This pet's details aren't ready yet.");
  }
  return intake;
}

/** Marks the intake confirmed for the new pet, once: a replay finds it already taken. */
export async function confirmIntake(
  intake: IntakeRow,
  petId: string,
  confirmation: IntakeConfirmation,
): Promise<boolean> {
  const claimed = await db
    .update(petIntakes)
    .set({ status: "confirmed", petId, confirmation, updatedAt: new Date() })
    .where(and(eq(petIntakes.id, intake.id), eq(petIntakes.status, "ready")))
    .returning({ id: petIntakes.id });
  return claimed.length > 0;
}

/**
 * Confirms the review of documents added to an existing pet: the profile
 * fields the owner chose from a document are saved, then the intake is
 * confirmed, and apply-pet-intake writes the health entries and reminders
 * they ticked. Nothing reaches the pet before this. Returns whether this call
 * confirmed it (false when a double tap already had).
 */
export async function confirmDocumentsIntake({
  intake,
  confirmation,
  profile,
  today,
}: {
  intake: IntakeRow;
  confirmation: IntakeConfirmation;
  profile: Partial<Record<ProfileField, string>>;
  today: string;
}): Promise<{ confirmed: boolean; profileChanged: string[] }> {
  if (intake.source !== "documents" || !intake.petId) {
    throw new ApiError(409, "not_documents_intake", "This review isn't for a pet's documents.");
  }
  if (intake.status === "confirmed" || intake.status === "applied") return { confirmed: false, profileChanged: [] };
  if (intake.status !== "ready" || !intake.proposal) {
    throw new ApiError(409, "intake_not_ready", "These documents aren't read yet.");
  }
  const [pet] = await db
    .select()
    .from(pets)
    .where(and(eq(pets.id, intake.petId), eq(pets.userId, intake.userId), isNull(pets.archivedAt)))
    .limit(1);
  if (!pet) throw new ApiError(404, "not_found", "Pet not found");

  const kept = checkConfirmation(intake.proposal, confirmation, today);
  const changes = checkProfileChoices(intake.proposal.profile, petProfileBase(pet).base, profile);
  if (!changes) throw new ApiError(400, "validation_error", "Unknown profile choice.");

  const values: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(changes) as [ProfileField, string][]) {
    if (field === "birthdate") Object.assign(values, birthColumns({ birthdate: value || null }, changes.species ?? pet.species, today));
    else if (field === "weightKg") values.weightKg = value ? String(Number(value)) : null;
    else values[field] = value || null;
  }
  if (Object.keys(values).length) {
    await db
      .update(pets)
      .set({ ...values, updatedAt: new Date() })
      .where(and(eq(pets.id, pet.id), eq(pets.userId, intake.userId)));
  }
  return { confirmed: await confirmIntake(intake, pet.id, kept), profileChanged: Object.keys(changes) };
}

/**
 * Writes a confirmed intake: links its documents to the pet, saves the health
 * entries the owner kept, and turns the reminders they ticked into care
 * activities linked to those entries. Every write is keyed to the intake, so
 * running it twice writes once.
 */
export async function applyIntake(intakeId: string, timeZone: string) {
  const [intake] = await db.select().from(petIntakes).where(eq(petIntakes.id, intakeId)).limit(1);
  if (!intake || !intake.petId || !intake.proposal || !intake.confirmation) {
    return { applied: false as const, reason: "not_confirmed" };
  }
  if (intake.status !== "confirmed" && intake.status !== "applied") {
    return { applied: false as const, reason: intake.status };
  }
  const { petId, userId, proposal, confirmation } = intake;

  // Documents: the pet holds them now, whether or not they could be read.
  const ids = intake.input.documentIds;
  if (ids.length) {
    await db
      .update(petDocuments)
      .set({ petId, updatedAt: new Date() })
      .where(
        and(
          eq(petDocuments.userId, userId),
          inArray(petDocuments.id, ids),
          or(isNull(petDocuments.petId), eq(petDocuments.petId, petId)),
        ),
      );
  }

  // Health entries, as the owner left them.
  const now = new Date();
  const entryRows = confirmation.healthItems.map((item) => {
    const proposed = proposal.health.find((h) => h.key === item.key);
    return {
      petId,
      userId,
      kind: item.entry.kind,
      data: item.entry.data,
      origin: proposed?.source ? "document" : "owner",
      sourceDocumentId: proposed?.source?.documentId ?? null,
      confidence: proposed?.source?.confidence ?? null,
      location: proposed?.source?.location ?? null,
      needsReview: false,
      confirmedAt: now,
      intakeId,
      itemKey: item.key,
    };
  });
  if (entryRows.length) {
    await db.insert(petHealthEntries).values(entryRows).onConflictDoNothing();
  }
  const entries = await db
    .select({ id: petHealthEntries.id, itemKey: petHealthEntries.itemKey })
    .from(petHealthEntries)
    .where(eq(petHealthEntries.intakeId, intakeId));

  // Reminders the owner ticked, recorded as suggestions (keyed to the intake).
  const today = todayIn(timeZone);
  const suggestionRows = confirmation.reminders
    .map((chosen) => {
      const proposed = proposal.reminders.find((r) => r.key === chosen.key);
      if (!proposed || chosen.date < today) return null;
      const times = [...new Set(chosen.times)].sort();
      return {
        petId,
        userId,
        type: proposed.type,
        title: chosen.title,
        suggestedTime: times[0],
        timesOfDay: times,
        repeatRule: proposed.repeat,
        startDate: chosen.date,
        extraDetails: Object.keys(proposed.details).length ? proposed.details : null,
        isPreselected: true,
        source: "document",
        status: "pending",
        sourceKey: `${intakeId}:${chosen.key}`,
        healthEntryId: entries.find((e) => e.itemKey === proposed.healthItemKey)?.id ?? null,
      };
    })
    .filter((row): row is NonNullable<typeof row> => !!row);
  if (suggestionRows.length) {
    await db.insert(careSuggestions).values(suggestionRows).onConflictDoNothing();
  }

  // The owner ticked them, so they become reminders now, here: claimed first
  // (pending → accepted), so a second run makes none twice.
  const ticked = await db
    .update(careSuggestions)
    .set({ status: "accepted" })
    .where(
      and(
        eq(careSuggestions.petId, petId),
        eq(careSuggestions.status, "pending"),
        like(careSuggestions.sourceKey, `${intakeId}:%`),
      ),
    )
    .returning();
  for (const s of ticked) {
    const plan = await createCarePlan(userId, {
      petId,
      type: s.type as CareType,
      title: s.title,
      timesOfDay: s.timesOfDay ?? [s.suggestedTime],
      timezone: timeZone,
      repeatRule: s.repeatRule as RepeatRule,
      startDate: s.startDate ?? today,
      extraDetails: (s.extraDetails ?? null) as Record<string, string> | null,
      source: "suggestion",
      healthEntryId: s.healthEntryId,
    });
    // The entry shows it as its reminder, unless it already has one.
    if (s.healthEntryId) {
      await db
        .update(petHealthEntries)
        .set({ carePlanId: plan.id, updatedAt: new Date() })
        .where(and(eq(petHealthEntries.id, s.healthEntryId), isNull(petHealthEntries.carePlanId)));
    }
  }

  await db
    .update(petIntakes)
    .set({ status: "applied", updatedAt: new Date() })
    .where(eq(petIntakes.id, intakeId));

  return {
    applied: true as const,
    petId,
    healthEntries: entries.length,
    reminders: ticked.length,
  };
}
