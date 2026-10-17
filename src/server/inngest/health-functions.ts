// The health record's background jobs: reading the owner's vet documents,
// building the Add a pet proposal, writing what they confirmed, and deleting
// documents. Every step writes to Neon and returns only ids, statuses and
// token counts: what a document says never goes into Inngest's step state or
// the logs.

import { and, eq, inArray, isNull, lt, notInArray, or } from "drizzle-orm";
import { NonRetriableError } from "inngest";
import { inngest } from "./client";
import { db } from "../db";
import { carePlans, healthReports, petDocuments, petHealthEntries, petIntakes, pets, users } from "../db/schema";
import { renderHealthReport } from "../health/report";
import manifest from "@/utils/app-images.json";
import { petAvatarFor } from "@/utils/pet-avatar";
import { createCarePlan } from "../care/create-plan";
import { getHealthRecord } from "../health/records";
import { entryReminders, sameReminder, stillAhead } from "../health/entry-reminders";
import { parsePetDescriptionWithUsage } from "../ai/parse-pet";
import { readDocument, UnreadableDocumentError } from "../ai/read-document";
import { deleteFromImageKit, findFilesByPath } from "../imagekit";
import { resolveTimeZone } from "../care/timezone";
import { DEFAULT_LANGUAGE, toLanguage, type Language } from "../language";
import { reportServerError } from "../report-error";
import { todayIn } from "../health/dates";
import { applyIntake } from "../health/intake";
import { mergeIntake } from "../health/merge";
import { proposeReminders, type ReminderTitles } from "../health/reminders";
import { isSettledReading, type HealthEntryInput, type IntakeProposal, type IntakeSource, type ModelCall, type ProfileValues } from "../health/types";
import { petProfileBase, withoutRecorded } from "../health/existing-pet";
import { summaryFactsOf, summaryNeedsRewrite, type SummaryBasis } from "../health/summary";
import { rewritePetSummary } from "../ai/rewrite-summary";
import { MESSAGES } from "@/i18n/messages";
import { describeAge, type AgeEstimate } from "@/utils/pet-age";

type ReadResult = { id: string; status: "read" | "unreadable" | "failed"; usage: ModelCall | null };

/** Reminder titles in the owner's language. */
function reminderTitles(language: Language): ReminderTitles {
  const copy = MESSAGES[language].healthRecords.serverCopy;
  return {
    vaccineDue: copy.vaccineDue,
    followUpVisit: copy.followUpVisit,
    medicine: (name) => name,
    instructionsLabel: copy.instructionsLabel,
    clinicLabel: copy.clinicLabel,
  };
}

async function ownerTimeZone(userId: string): Promise<string> {
  const [owner] = await db.select({ timezone: users.timezone }).from(users).where(eq(users.clerkId, userId));
  return resolveTimeZone(owner?.timezone);
}

/** Deletes a document's file, wherever the upload got to. Safe to repeat. */
async function deleteDocumentFile(doc: { fileId: string | null; filePath: string }) {
  if (doc.fileId) {
    await deleteFromImageKit(doc.fileId);
    return;
  }
  // The app never reported the upload: look for the file by the name it was given.
  for (const fileId of await findFilesByPath(doc.filePath)) await deleteFromImageKit(fileId);
}

// ─── Reading documents ──────────────────────────────────────────────────

/**
 * Reads each document with the AI, one step per document: one that fails
 * doesn't stop the others, and a retry doesn't read again what's been read.
 * Invoked by pet-intake; the event lets the same job read documents added to
 * an existing pet later.
 */
export const readPetDocuments = inngest.createFunction(
  {
    id: "read-pet-documents",
    name: "Read pet documents",
    triggers: [{ event: "pet/documents.uploaded" }],
    retries: 2,
    // Two documents of one owner at a time, so a burst stays within rate limits.
    concurrency: { key: "event.data.userId", limit: 2 },
  },
  async ({ event, step }) => {
    const { userId, documentIds } = event.data as { userId: string; documentIds: string[] };
    const results: ReadResult[] = [];

    for (const id of documentIds) {
      try {
        const result = await step.run(`read-document-${id}`, async (): Promise<ReadResult> => {
          const [doc] = await db
            .select()
            .from(petDocuments)
            .where(and(eq(petDocuments.id, id), eq(petDocuments.userId, userId)));
          if (!doc) return { id, status: "failed", usage: null };
          // Already read, by an earlier run or an earlier Continue.
          if (isSettledReading(doc.status, doc.errorCode)) {
            return { id, status: doc.status as "read" | "unreadable", usage: null };
          }
          if (!doc.fileId) return { id, status: "failed", usage: null };

          await db
            .update(petDocuments)
            .set({ status: "reading", updatedAt: new Date() })
            .where(eq(petDocuments.id, id));

          try {
            const { reading, usage } = await readDocument({
              filePath: doc.filePath,
              kind: doc.kind as "image" | "pdf",
            });
            const status = reading.readable === "no" ? "unreadable" : "read";
            await db
              .update(petDocuments)
              .set({
                status,
                extraction: status === "read" ? reading : null,
                errorCode: status === "read" ? null : "nothing_readable",
                readAt: new Date(),
                updatedAt: new Date(),
              })
              .where(eq(petDocuments.id, id));
            return { id, status, usage: { ...usage, purpose: "read_document", documentId: id } };
          } catch (err) {
            if (!(err instanceof UnreadableDocumentError)) throw err;
            await db
              .update(petDocuments)
              .set({ status: "unreadable", errorCode: err.code, readAt: new Date(), updatedAt: new Date() })
              .where(eq(petDocuments.id, id));
            return {
              id,
              status: "unreadable",
              usage: err.usage ? { ...err.usage, purpose: "read_document", documentId: id } : null,
            };
          }
        });
        results.push(result);
      } catch (err) {
        // Every retry failed (the API or ImageKit kept erroring): this one is
        // marked failed, and the others carry on.
        await step.run(`mark-failed-${id}`, async () => {
          await db
            .update(petDocuments)
            .set({ status: "failed", errorCode: "read_failed", updatedAt: new Date() })
            .where(and(eq(petDocuments.id, id), eq(petDocuments.userId, userId)));
          await reportServerError("read-pet-documents", err, { documentId: id });
        });
        results.push({ id, status: "failed", usage: null });
      }
    }

    return { results };
  },
);

// ─── Reminder proposals ─────────────────────────────────────────────────

/**
 * Proposes care reminders from the dates in an intake's health items (a
 * vaccine's next dose, a follow-up, a course of medicine) and adds them to its
 * proposal. Proposals only: nothing reaches care plans until the owner ticks it.
 */
export const proposeDocumentReminders = inngest.createFunction(
  {
    id: "propose-document-reminders",
    name: "Propose reminders from documents",
    triggers: [{ event: "pet/reminders.propose" }],
    retries: 2,
  },
  async ({ event, step }) => {
    const { intakeId } = event.data as { intakeId: string };
    return step.run("propose-reminders", async () => {
      const [intake] = await db.select().from(petIntakes).where(eq(petIntakes.id, intakeId));
      if (!intake?.proposal) throw new NonRetriableError("Intake has no proposal");
      const language = toLanguage(intake.language) ?? DEFAULT_LANGUAGE;
      const today = todayIn(await ownerTimeZone(intake.userId));
      const reminders = proposeReminders({
        health: intake.proposal.health,
        schedules: intake.proposal.medicationSchedules ?? [],
        today,
        titles: reminderTitles(language),
      });
      await db
        .update(petIntakes)
        .set({ proposal: { ...intake.proposal, reminders }, updatedAt: new Date() })
        .where(eq(petIntakes.id, intakeId));
      return { intakeId, reminders: reminders.length };
    });
  },
);

// ─── The intake ─────────────────────────────────────────────────────────

/** An intake's columns once it's ready for review, with what its model calls cost. */
function readyColumns(intakeId: string, calls: ModelCall[]) {
  const totalCostUsd = Math.round(calls.reduce((sum, c) => sum + c.costUsd, 0) * 1_000_000) / 1_000_000;
  console.log(`[inngest:pet-intake] ${intakeId} ready: ${calls.length} model calls, $${totalCostUsd.toFixed(4)}`);
  return { status: "ready" as const, usage: { calls, totalCostUsd } };
}

/**
 * One shared job for both Add a pet tabs: reads the documents, reads the
 * description (Describe) or takes the typed answers (Form), merges them under
 * the conflict rules, proposes reminders, and saves the proposal for the
 * review screen, which polls GET /api/pets/intake/:id.
 */
/**
 * A new pet's intake is ready for review: its starter routine is written now
 * (draft-intake-routine), while the owner reviews, rather than after Create.
 * Sent from inside the step that marks it ready, saving a round trip; a
 * repeat of that step sends it again, which the job's idempotency ignores.
 * A failed send only means the routine is written after Create, as before.
 */
async function startRoutineDraft(intakeId: string, source: IntakeSource) {
  if (source === "documents") return;
  try {
    await inngest.send({ name: "pet/intake.ready", data: { intakeId } });
  } catch (err) {
    console.error(`[inngest:pet-intake] Couldn't start the routine draft for ${intakeId}:`, err);
  }
}

export const petIntake = inngest.createFunction(
  {
    id: "pet-intake",
    name: "Build pet intake proposal",
    triggers: [{ event: "pet/intake.submitted" }],
    retries: 2,
    idempotency: "event.data.intakeId",
    onFailure: async ({ event }) => {
      const { intakeId } = event.data.event.data as { intakeId: string };
      await db
        .update(petIntakes)
        .set({ status: "failed", errorCode: "intake_failed", updatedAt: new Date() })
        .where(and(eq(petIntakes.id, intakeId), inArray(petIntakes.status, ["pending", "reading"])));
      // Sentry hears of it from report-failed-jobs.
    },
  },
  async ({ event, step }) => {
    const { intakeId } = event.data as { intakeId: string };

    const intake = await step.run("start", async () => {
      const [row] = await db.select().from(petIntakes).where(eq(petIntakes.id, intakeId));
      if (!row) throw new NonRetriableError("Intake not found");
      if (row.status === "pending") {
        await db
          .update(petIntakes)
          .set({ status: "reading", updatedAt: new Date() })
          .where(eq(petIntakes.id, intakeId));
      }
      return {
        userId: row.userId,
        source: row.source as IntakeSource,
        petId: row.petId,
        status: row.status,
        language: toLanguage(row.language) ?? DEFAULT_LANGUAGE,
        documentIds: row.input.documentIds,
        hasDescription: !!row.input.description?.trim(),
      };
    });
    if (intake.status !== "pending" && intake.status !== "reading") {
      return { intakeId, skipped: intake.status };
    }

    const calls: ModelCall[] = [];

    // 1. The documents, each in its own step of read-pet-documents.
    if (intake.documentIds.length) {
      try {
        const read = await step.invoke("read-documents", {
          function: readPetDocuments,
          data: { userId: intake.userId, documentIds: intake.documentIds },
          timeout: "15m",
        });
        for (const r of read.results) if (r.usage) calls.push(r.usage);
      } catch (err) {
        // The reading job itself gave up: any document still mid-read is failed,
        // and the intake carries on with what it has.
        await step.run("documents-gave-up", async () => {
          await db
            .update(petDocuments)
            .set({ status: "failed", errorCode: "read_failed", updatedAt: new Date() })
            .where(
              and(
                inArray(petDocuments.id, intake.documentIds),
                inArray(petDocuments.status, ["uploaded", "reading"]),
              ),
            );
          await reportServerError("pet-intake", err, { intakeId, stage: "read-documents" });
        });
      }
    }

    // 2. The description, read as today by the description parser (MODEL_ID).
    let described: { fields: Partial<ProfileValues>; summary: string | null; ageEstimate: AgeEstimate | null } | null =
      null;
    if (intake.source === "describe" && intake.hasDescription) {
      try {
        described = await step.run("read-description", async () => {
          const [row] = await db.select({ input: petIntakes.input }).from(petIntakes).where(eq(petIntakes.id, intakeId));
          const { parsed, age, usage } = await parsePetDescriptionWithUsage(row.input.description ?? "", intake.language);
          const text = (v: unknown) => (v == null ? "" : String(v));
          return {
            fields: {
              name: text(parsed.name),
              species: text(parsed.species),
              breed: text(parsed.breed),
              // Only a date the owner stated; an age stays an estimate.
              birthdate: text(age.stated),
              sex: text(parsed.sex),
              weightKg: text(parsed.weightKg),
              activityLevel: text(parsed.activityLevel),
              diet: text(parsed.diet),
              allergies: text(parsed.allergies),
              notes: text(parsed.notes),
            },
            summary: parsed.summary ?? null,
            ageEstimate: age.estimate,
            usage: { ...usage, purpose: "parse_description" as const },
          };
        }).then((r) => {
          calls.push(r.usage);
          return { fields: r.fields, summary: r.summary, ageEstimate: r.ageEstimate };
        });
      } catch (err) {
        await step.run("description-failed", () => reportServerError("pet-intake", err, { intakeId, stage: "read-description" }));
      }
    }

    // 3. Merge under the conflict rules, and save the proposal (without reminders yet).
    const merged = await step.run("merge", async () => {
      const [row] = await db.select().from(petIntakes).where(eq(petIntakes.id, intakeId));
      const docs = intake.documentIds.length
        ? await db.select().from(petDocuments).where(inArray(petDocuments.id, intake.documentIds))
        : [];
      const readDocs = intake.documentIds
        .map((id) => docs.find((d) => d.id === id))
        .filter((d): d is (typeof docs)[number] => !!d && d.status === "read" && !!d.extraction)
        .map((d) => ({ id: d.id, reading: d.extraction! }));

      const descriptionFailed = intake.source === "describe" && intake.hasDescription && !described;
      if (descriptionFailed && readDocs.length === 0) {
        // Nothing to show: the review falls back as it did before documents.
        await db
          .update(petIntakes)
          .set({ status: "failed", errorCode: "description_unreadable", updatedAt: new Date() })
          .where(eq(petIntakes.id, intakeId));
        return { failed: true as const };
      }

      // Documents for a pet that already exists: its saved profile is the owner's, as typed.
      const [pet] =
        intake.source === "documents" && intake.petId
          ? await db.select().from(pets).where(and(eq(pets.id, intake.petId), eq(pets.userId, intake.userId)))
          : [];
      if (intake.source === "documents" && !pet) throw new NonRetriableError("Pet not found");
      const existing = pet ? petProfileBase(pet) : null;

      const base = existing?.base ?? (intake.source === "form" ? (row.input.fields ?? {}) : (described?.fields ?? {}));
      const result = mergeIntake({
        source: intake.source === "describe" ? "describe" : "form",
        base,
        baseAgeEstimate: existing?.ageEstimate ?? described?.ageEstimate ?? null,
        documents: readDocs,
      });
      // Nothing the pet's record already holds is proposed again.
      const recorded = pet
        ? await db
            .select({ kind: petHealthEntries.kind, data: petHealthEntries.data })
            .from(petHealthEntries)
            .where(eq(petHealthEntries.petId, pet.id))
        : [];
      const health = pet ? withoutRecorded(result.health, recorded as HealthEntryInput[]) : result.health;

      // What the summary was written from, to write it again if the confirmed profile differs.
      const summaryBasis: SummaryBasis | null = pet
        ? pet.aiSummary
          ? { summary: pet.aiSummary, facts: summaryFactsOf(pet) }
          : null
        : described?.summary
          ? { summary: described.summary, facts: summaryFactsOf({ ...described.fields, ageEstimate: described.ageEstimate }) }
          : null;

      const proposal: IntakeProposal = {
        profile: result.profile,
        summary: pet ? null : (described?.summary ?? null),
        summaryBasis,
        health,
        reminders: [],
        medicationSchedules: result.schedules,
        documents: intake.documentIds
          .map((id) => docs.find((d) => d.id === id))
          .filter((d): d is (typeof docs)[number] => !!d)
          .map((d) => ({
            id: d.id,
            displayName: d.displayName,
            kind: d.kind as "image" | "pdf",
            status: d.status as "read" | "unreadable" | "failed",
            errorCode: d.errorCode,
          })),
        descriptionFailed,
      };
      // With no dates to propose reminders from (most Describe intakes), it's
      // ready now: a separate "ready" step would cost one more round trip.
      const ready = health.length === 0 ? readyColumns(intakeId, calls) : null;
      await db
        .update(petIntakes)
        .set({ proposal, ...ready, updatedAt: new Date() })
        .where(eq(petIntakes.id, intakeId));
      if (ready) await startRoutineDraft(intakeId, intake.source);
      return { failed: false as const, health: health.length, costUsd: ready?.usage.totalCostUsd ?? null };
    });
    if (merged.failed) return { intakeId, status: "failed" };
    if (merged.costUsd !== null) {
      return { intakeId, status: "ready", modelCalls: calls.length, costUsd: merged.costUsd };
    }

    // 4. Reminders from the documents' dates.
    if (merged.health > 0) {
      await step.invoke("propose-reminders", {
        function: proposeDocumentReminders,
        data: { intakeId },
        timeout: "5m",
      });
    }

    // 5. Ready for review, with what it cost.
    const cost = await step.run("ready", async () => {
      const ready = readyColumns(intakeId, calls);
      await db.update(petIntakes).set({ ...ready, updatedAt: new Date() }).where(eq(petIntakes.id, intakeId));
      await startRoutineDraft(intakeId, intake.source);
      return ready.usage.totalCostUsd;
    });

    return { intakeId, status: "ready", modelCalls: calls.length, costUsd: cost };
  },
);

/** Writes a confirmed intake: sent by pet-created once the owner has created the pet. */
export const applyPetIntake = inngest.createFunction(
  {
    id: "apply-pet-intake",
    name: "Apply confirmed pet intake",
    triggers: [{ event: "pet/intake.confirmed" }],
    retries: 3,
    idempotency: "event.data.intakeId",
  },
  async ({ event, step }) => {
    const { intakeId, userId } = event.data as { intakeId: string; userId: string };
    const applied = await step.run("apply", async () => applyIntake(intakeId, await ownerTimeZone(userId)));
    // After the pet holds its confirmed profile; a failure here never undoes the pet.
    const summary = applied.applied ? await step.run("refresh-summary", () => refreshPetSummary(intakeId)) : null;
    return { ...applied, summary };
  },
);

/**
 * Writes the pet's summary again when the confirmed profile no longer matches
 * what it was written from (a document's birth date replaced the description's
 * "2-year-old"). The age comes from code, never the model. If it fails, the old
 * summary stays. Returns only statuses: the summary's text stays in Neon.
 */
async function refreshPetSummary(intakeId: string): Promise<{ rewritten: boolean; reason?: string }> {
  const [intake] = await db.select().from(petIntakes).where(eq(petIntakes.id, intakeId));
  if (!intake?.petId || !intake.proposal) return { rewritten: false, reason: "no_intake" };
  const [pet] = await db.select().from(pets).where(and(eq(pets.id, intake.petId), eq(pets.userId, intake.userId)));
  if (!pet) return { rewritten: false, reason: "no_pet" };
  const basis = intake.proposal.summaryBasis;
  if (!summaryNeedsRewrite(basis, pet)) return { rewritten: false, reason: "unchanged" };
  if (intake.usage?.calls.some((c) => c.purpose === "rewrite_summary")) return { rewritten: false, reason: "already_done" };

  const language = toLanguage(intake.language) ?? DEFAULT_LANGUAGE;
  const today = todayIn(await ownerTimeZone(intake.userId));
  const age = describeAge(pet, MESSAGES[language], { today });
  try {
    const { summary, usage } = await rewritePetSummary({
      facts: summaryFactsOf(pet),
      ageText: age ? [age.estimated ? MESSAGES[language].petFacts.estimated(age.age) : age.age, age.stage].filter(Boolean).join(" · ") : null,
      previous: pet.aiSummary ?? "",
      language,
    });
    // Only over the summary it was asked to replace: an edit the owner made meanwhile wins.
    if (summary) {
      await db
        .update(pets)
        .set({ aiSummary: summary, updatedAt: new Date() })
        .where(and(eq(pets.id, pet.id), eq(pets.aiSummary, pet.aiSummary!)));
    }
    const calls = [...(intake.usage?.calls ?? []), { ...usage, purpose: "rewrite_summary" as const }];
    const totalCostUsd = Math.round(calls.reduce((sum, c) => sum + c.costUsd, 0) * 1_000_000) / 1_000_000;
    await db.update(petIntakes).set({ usage: { calls, totalCostUsd }, updatedAt: new Date() }).where(eq(petIntakes.id, intakeId));
    return summary ? { rewritten: true } : { rewritten: false, reason: "unusable" };
  } catch (err) {
    await reportServerError("apply-pet-intake", err, { intakeId, stage: "rewrite-summary" });
    return { rewritten: false, reason: "failed" };
  }
}

// ─── Deleting documents ─────────────────────────────────────────────────

/** One document the owner removed: its file, then its row. */
export const removePetDocument = inngest.createFunction(
  {
    id: "remove-pet-document",
    name: "Remove pet document",
    triggers: [{ event: "pet/document.removed" }],
    retries: 4,
    idempotency: "event.data.documentId",
  },
  async ({ event, step }) => {
    const { documentId, userId } = event.data as { documentId: string; userId: string };
    const doc = await step.run("find", async () => {
      const [row] = await db
        .select({ fileId: petDocuments.fileId, filePath: petDocuments.filePath })
        .from(petDocuments)
        .where(and(eq(petDocuments.id, documentId), eq(petDocuments.userId, userId)));
      return row ?? null;
    });
    if (!doc) return { documentId, deleted: false };

    await step.run("delete-file", () => deleteDocumentFile(doc));
    await step.run("delete-row", async () => {
      await db.delete(petDocuments).where(eq(petDocuments.id, documentId));
    });
    return { documentId, deleted: true };
  },
);

/**
 * Deletes every document of a pet (or several, or an owner's account): each
 * file in its own step, then the rows. Invoked by pet-deleted,
 * pets-bulk-deleted and delete-clerk-user before they delete the rows the
 * documents hang on, so no file is left behind in ImageKit.
 */
export const cleanupPetDocuments = inngest.createFunction(
  {
    id: "cleanup-pet-documents",
    name: "Delete pet documents",
    triggers: [{ event: "pet/documents.cleanup" }],
    retries: 4,
  },
  async ({ event, step }) => {
    const { userId, petIds } = event.data as { userId: string; petIds?: string[] };
    if (petIds && petIds.length === 0) return { userId, deleted: 0 };

    const docs = await step.run("list", async () =>
      db
        .select({ id: petDocuments.id, fileId: petDocuments.fileId, filePath: petDocuments.filePath })
        .from(petDocuments)
        .where(
          and(
            eq(petDocuments.userId, userId),
            // A pet's documents; the whole account's when no pet is named.
            petIds ? inArray(petDocuments.petId, petIds) : undefined,
          ),
        ),
    );

    for (const doc of docs) {
      await step.run(`delete-file-${doc.id}`, () => deleteDocumentFile(doc));
    }
    await step.run("delete-rows", async () => {
      if (docs.length) await db.delete(petDocuments).where(inArray(petDocuments.id, docs.map((d) => d.id)));
    });
    return { userId, deleted: docs.length };
  },
);

/** Uploads no pet ever took: after a day, an abandoned Add a pet flow's files go. */
const ORPHAN_AFTER_MS = 24 * 60 * 60 * 1000;
/** Intakes never confirmed are kept a week (their proposal), then deleted. */
const STALE_INTAKE_MS = 7 * 24 * 60 * 60 * 1000;
const CLEANUP_BATCH = 100;

export const cleanupOrphanDocuments = inngest.createFunction(
  {
    id: "cleanup-orphan-documents",
    name: "Clean up orphan documents",
    triggers: [{ cron: "0 3 * * *" }],
    retries: 2,
  },
  async ({ step }) => {
    const orphans = await step.run("find-orphans", async () => {
      const cutoff = new Date(Date.now() - ORPHAN_AFTER_MS);
      // Not ones whose intake was just confirmed: apply-pet-intake is giving them a pet.
      const confirming = db
        .select({ id: petIntakes.id })
        .from(petIntakes)
        .where(inArray(petIntakes.status, ["confirmed", "applied"]));
      return db
        .select({ id: petDocuments.id, fileId: petDocuments.fileId, filePath: petDocuments.filePath })
        .from(petDocuments)
        .where(
          and(
            isNull(petDocuments.petId),
            lt(petDocuments.createdAt, cutoff),
            or(isNull(petDocuments.intakeId), notInArray(petDocuments.intakeId, confirming)),
          ),
        )
        .limit(CLEANUP_BATCH);
    });

    for (const doc of orphans) {
      await step.run(`delete-orphan-${doc.id}`, async () => {
        await deleteDocumentFile(doc);
        await db.delete(petDocuments).where(eq(petDocuments.id, doc.id));
      });
    }

    const staleIntakes = await step.run("delete-stale-intakes", async () => {
      const cutoff = new Date(Date.now() - STALE_INTAKE_MS);
      const deleted = await db
        .delete(petIntakes)
        .where(
          and(
            lt(petIntakes.createdAt, cutoff),
            // Never confirmed, or its pet is gone (deleting a pet deletes its intake; this catches any left).
            or(notInArray(petIntakes.status, ["confirmed", "applied"]), isNull(petIntakes.petId)),
          ),
        )
        .returning({ id: petIntakes.id });
      return deleted.length;
    });

    return { orphanDocuments: orphans.length, staleIntakes };
  },
);

// ─── Reminders for new entries ──────────────────────────────────────────

/**
 * Keeps a health record entry's reminders in line with its dates (see
 * entryReminders): an upcoming vaccination, vet visit or spay/neuter surgery,
 * a vaccine's next dose, a visit's follow-up, a course of medicine. Missing
 * ones are added; ones ahead whose date the owner changed or cleared are
 * removed. Past reminders stay, as history. Safe to run again: each date gets
 * one reminder.
 */
export const remindHealthEntry = inngest.createFunction(
  {
    id: "remind-health-entry",
    name: "Remind of a health record entry",
    triggers: [{ event: "health/entry.saved" }],
    retries: 3,
    // One at a time per entry, so a double save can't make two reminders.
    concurrency: { key: "event.data.entryId", limit: 1 },
  },
  async ({ event, step }) => {
    const { entryId, userId } = event.data as { entryId: string; userId: string };
    const timeZone = resolveTimeZone(event.data.timeZone as string | undefined);
    const language = toLanguage(event.data.language) ?? DEFAULT_LANGUAGE;

    return step.run("reconcile-reminders", async () => {
      const [entry] = await db
        .select()
        .from(petHealthEntries)
        .where(and(eq(petHealthEntries.id, entryId), eq(petHealthEntries.userId, userId)));
      if (!entry) return { entryId, skipped: "entry gone" };

      const today = todayIn(timeZone);
      const wanted = entryReminders({ kind: entry.kind, data: entry.data } as HealthEntryInput, today, language);
      const linked = await db
        .select({
          id: carePlans.id,
          startDate: carePlans.startDate,
          repeatRule: carePlans.repeatRule,
          title: carePlans.title,
          source: carePlans.source,
        })
        .from(carePlans)
        .where(
          and(
            eq(carePlans.isActive, true),
            entry.carePlanId
              ? or(eq(carePlans.healthEntryId, entry.id), eq(carePlans.id, entry.carePlanId))
              : eq(carePlans.healthEntryId, entry.id),
          ),
        );

      // Reminders ahead for a date the entry no longer has: the owner moved or cleared it.
      // Only PETTO's own ("suggestion"); one the owner set up themselves stays theirs.
      const stale = linked.filter(
        (p) => p.source === "suggestion" && stillAhead(p, today) && !wanted.some((w) => sameReminder(p, w)),
      );
      for (const plan of stale) {
        await db.delete(carePlans).where(eq(carePlans.id, plan.id));
        await inngest.send({ name: "care/plan.deleted", data: { planId: plan.id, petId: entry.petId, userId, title: plan.title } });
      }

      const copy = MESSAGES[language].healthRecords.serverCopy;
      const kept = linked.filter((p) => !stale.includes(p));
      let primaryPlanId: string | null = null;
      let created = 0;
      for (const reminder of wanted) {
        let planId = kept.find((p) => sameReminder(p, reminder))?.id ?? null;
        if (!planId) {
          const plan = await createCarePlan(userId, {
            petId: entry.petId,
            type: reminder.type,
            title: reminder.title,
            timesOfDay: [reminder.time],
            timezone: timeZone,
            repeatRule: reminder.repeat,
            startDate: reminder.date,
            extraDetails: reminder.clinic ? { [copy.clinicLabel]: reminder.clinic } : null,
            source: "suggestion",
            healthEntryId: entry.id,
          });
          planId = plan.id;
          created++;
        }
        if (reminder.primary) primaryPlanId = planId;
      }

      // The screen's "Reminder on …" follows the main reminder; with none ahead it keeps the last one.
      const carePlanStale = !!entry.carePlanId && stale.some((p) => p.id === entry.carePlanId);
      if (primaryPlanId ? primaryPlanId !== entry.carePlanId : carePlanStale) {
        await db
          .update(petHealthEntries)
          .set({ carePlanId: primaryPlanId, updatedAt: new Date() })
          .where(eq(petHealthEntries.id, entry.id));
      }
      return { entryId, created, removed: stale.length };
    });
  },
);

// ─── The health record as a PDF ─────────────────────────────────────────

/** A picture as a data URI, so the document never waits on the network; null if it can't be had. */
async function imageData(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "image/png";
    const bytes = Buffer.from(await res.arrayBuffer());
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

/** An ImageKit address with a transform in front of the file's path. */
function withTransform(url: string, transform: string): string {
  try {
    const u = new URL(url);
    const segments = u.pathname.split("/").filter(Boolean).filter((s) => !s.startsWith("tr:"));
    segments.splice(1, 0, transform);
    u.pathname = `/${segments.join("/")}`;
    u.search = "";
    return u.toString();
  } catch {
    return url;
  }
}

/**
 * Writes a pet's health record as a printable document in the owner's
 * language. The app polls the report, turns it into a PDF on the device and
 * shares it. The step returns only the id: what the record says stays in Neon.
 */
export const buildHealthReport = inngest.createFunction(
  {
    id: "build-health-report",
    name: "Build health record PDF",
    triggers: [{ event: "health/report.requested" }],
    retries: 2,
    onFailure: async ({ event }) => {
      const { reportId } = event.data.event.data as { reportId: string };
      await db.update(healthReports).set({ status: "failed" }).where(eq(healthReports.id, reportId));
    },
  },
  async ({ event, step }) => {
    const { reportId } = event.data as { reportId: string };
    const timeZone = resolveTimeZone(event.data.timeZone as string | undefined);

    await step.run("write-report", async () => {
      const [report] = await db.select().from(healthReports).where(eq(healthReports.id, reportId));
      if (!report) throw new NonRetriableError("Report no longer exists");
      const [pet] = await db
        .select()
        .from(pets)
        .where(and(eq(pets.id, report.petId), eq(pets.userId, report.userId)));
      if (!pet) throw new NonRetriableError("Pet not found");
      const [owner] = await db
        .select({ firstName: users.firstName, lastName: users.lastName })
        .from(users)
        .where(eq(users.clerkId, report.userId));

      const language = toLanguage(report.language) ?? DEFAULT_LANGUAGE;
      const record = await getHealthRecord(pet.id, report.userId);
      const avatar = manifest.petAvatars[petAvatarFor(pet.species)];
      const [logo, photo] = await Promise.all([
        imageData(`${manifest.endpoint}/tr:w-120,f-png${manifest.images["app-logo"].path}`),
        imageData(
          pet.photoUrl
            ? withTransform(pet.photoUrl, "tr:w-240,h-240,fo-auto,f-jpg")
            : `${manifest.endpoint}/tr:t-90:w-240,f-png${avatar.path}`,
        ),
      ]);

      const html = renderHealthReport({
        t: MESSAGES[language],
        language,
        today: todayIn(timeZone),
        // Short enough to read out, unique enough to find again.
        reference: `PET-${report.id.slice(0, 8).toUpperCase()}`,
        pet: {
          name: pet.name,
          species: pet.species,
          breed: pet.breed,
          sex: pet.sex,
          birthdate: pet.birthdate,
          ageEstimate: pet.ageEstimate,
          weightKg: pet.weightKg,
        },
        ownerName: [owner?.firstName, owner?.lastName].filter(Boolean).join(" ") || null,
        entries: record.entries.map((e) => ({
          id: e.id,
          kind: e.kind as HealthEntryInput["kind"],
          data: e.data,
          fromDocument: e.origin === "document",
        })),
        documents: record.documents.map((d) => d.displayName),
        images: { logo, pet: photo },
      });

      await db.update(healthReports).set({ status: "ready", html }).where(eq(healthReports.id, reportId));
    });
    return { reportId };
  },
);

/** A health record PDF is only needed while the app prints it. */
const REPORT_KEEP_MS = 24 * 60 * 60 * 1000;

/**
 * Deletes health record PDFs older than a day, each a copy of a pet's record,
 * whether or not the owner exports again. Hourly, so none stays much past a day.
 */
export const purgeHealthReports = inngest.createFunction(
  { id: "purge-health-reports", name: "Purge old health record PDFs", triggers: [{ cron: "0 * * * *" }] },
  async ({ step }) =>
    step.run("purge", async () => {
      const deleted = await db
        .delete(healthReports)
        .where(lt(healthReports.createdAt, new Date(Date.now() - REPORT_KEEP_MS)))
        .returning({ id: healthReports.id });
      return { deleted: deleted.length };
    }),
);
