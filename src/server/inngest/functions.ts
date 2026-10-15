import { eq, and, isNotNull, lt } from "drizzle-orm";
import { NonRetriableError } from "inngest";
import { inngest } from "./client";
import { db } from "../db";
import { users, pets, petAiJobs, idempotencyKeys } from "../db/schema";
import { cleanupPetDocuments } from "./health-functions";
import { parsePetDescription } from "../ai/parse-pet";
import { describePetPhoto, fetchPetPhoto } from "../ai/describe-pet-photo";
import { polishVoiceDescription } from "../ai/polish-voice";
import { DEFAULT_LANGUAGE, toLanguage } from "../language";
import {
  deleteFromImageKit,
  uploadToImageKit,
  getOptimizedUrl,
  isOwnImageKitUrl,
} from "../imagekit";

type ClerkEmailAddress = {
  id: string;
  email_address: string;
};

type ClerkUserPayload = {
  id: string;
  primary_email_address_id: string | null;
  email_addresses: ClerkEmailAddress[];
  first_name: string | null;
  last_name: string | null;
  image_url: string | null;
};

function getPrimaryEmail(data: ClerkUserPayload): string {
  if (data.primary_email_address_id) {
    const primary = data.email_addresses?.find(
      (e) => e.id === data.primary_email_address_id,
    );
    if (primary) return primary.email_address;
  }
  return data.email_addresses?.[0]?.email_address ?? "";
}

async function optimizeProfileImage(
  clerkId: string,
  clerkImageUrl: string | null,
): Promise<string | null> {
  if (!clerkImageUrl) return null;
  try {
    const result = await uploadToImageKit(
      clerkImageUrl,
      `profile-${clerkId}.jpg`,
      "/users",
    );
    return getOptimizedUrl(result.url.replace(process.env.IMAGEKIT_URL_ENDPOINT!, ""), {
      width: 200,
      height: 200,
      quality: 80,
    });
  } catch (err) {
    console.error(`[inngest] Failed to optimize profile image for ${clerkId}:`, err);
    return clerkImageUrl;
  }
}

export const syncUser = inngest.createFunction(
  { id: "sync-clerk-user", triggers: [{ event: "clerk/user.created" }] },
  async ({ event }) => {
    const data = event.data as ClerkUserPayload;
    const email = getPrimaryEmail(data);
    const optimizedImageUrl = await optimizeProfileImage(data.id, data.image_url);

    await db
      .insert(users)
      .values({
        clerkId: data.id,
        email,
        firstName: data.first_name,
        lastName: data.last_name,
        imageUrl: optimizedImageUrl,
      })
      .onConflictDoUpdate({
        target: users.clerkId,
        set: {
          email,
          firstName: data.first_name,
          lastName: data.last_name,
          imageUrl: optimizedImageUrl,
          updatedAt: new Date(),
        },
      });

    return { success: true, clerkId: data.id };
  },
);

export const updateUser = inngest.createFunction(
  { id: "update-clerk-user", triggers: [{ event: "clerk/user.updated" }] },
  async ({ event }) => {
    const data = event.data as ClerkUserPayload;
    const email = getPrimaryEmail(data);
    const optimizedImageUrl = await optimizeProfileImage(data.id, data.image_url);

    await db
      .insert(users)
      .values({
        clerkId: data.id,
        email,
        firstName: data.first_name,
        lastName: data.last_name,
        imageUrl: optimizedImageUrl,
      })
      .onConflictDoUpdate({
        target: users.clerkId,
        set: {
          email,
          firstName: data.first_name,
          lastName: data.last_name,
          imageUrl: optimizedImageUrl,
          updatedAt: new Date(),
        },
      });

    return { success: true, clerkId: data.id };
  },
);

export const deleteUser = inngest.createFunction(
  { id: "delete-clerk-user", triggers: [{ event: "clerk/user.deleted" }] },
  async ({ event, step }) => {
    const { id } = event.data as { id: string };

    // The owner's document files first: the rows that point at them go with the user.
    await step.invoke("delete-documents", {
      function: cleanupPetDocuments,
      data: { userId: id },
      timeout: "30m",
    });

    // Stored answers to replayed requests (queued Done/Skip taps, a new pet's profile): the only
    // rows of the owner's that aren't tied to the user row, so they don't go with it by themselves.
    await step.run("delete-idempotency-keys", () =>
      db.delete(idempotencyKeys).where(eq(idempotencyKeys.userId, id)),
    );

    const deleted = await step.run("delete-user", () =>
      db.delete(users).where(eq(users.clerkId, id)).returning({ clerkId: users.clerkId }),
    );

    return { success: true, clerkId: id, deletedCount: deleted.length };
  },
);

/**
 * How long a stored answer to an idempotent request is kept. Replays come from
 * the device's queue, which sends as soon as it's back online; a tap more than a
 * week old is already recorded at the server's time. Should a key come back after
 * this, the action is applied again and lands on the same single care_logs row.
 */
export const IDEMPOTENCY_KEEP_DAYS = 30;

/** Deletes stored idempotency answers past IDEMPOTENCY_KEEP_DAYS (one row per queued tap). Daily. */
export const purgeIdempotencyKeys = inngest.createFunction(
  { id: "purge-idempotency-keys", name: "Purge old idempotency keys", triggers: [{ cron: "0 4 * * *" }] },
  async ({ step }) =>
    step.run("purge", async () => {
      const cutoff = new Date(Date.now() - IDEMPOTENCY_KEEP_DAYS * 24 * 60 * 60 * 1000);
      const deleted = await db
        .delete(idempotencyKeys)
        .where(lt(idempotencyKeys.createdAt, cutoff))
        .returning({ key: idempotencyKeys.key });
      return { deleted: deleted.length };
    }),
);

export const onPetCreated = inngest.createFunction(
  { id: "pet-created", triggers: [{ event: "pet/created" }] },
  async ({ event, step }) => {
    const { petId, userId, name, creationSource, description, routinePreferences, language, intakeId, routineQueued } =
      event.data as {
        petId: string;
        userId: string;
        name: string;
        creationSource?: "ai" | "form";
        description?: string;
        routinePreferences?: Record<string, unknown>;
        language?: string;
        /** The Add a pet intake the owner confirmed: its health record and documents. */
        intakeId?: string;
        /** POST /api/pets already sent care/routine.generate (events from before it did, don't say so). */
        routineQueued?: boolean;
      };

    const pet = await step.run("verify-pet", async () => {
      const [found] = await db
        .select({ id: pets.id, name: pets.name })
        .from(pets)
        .where(eq(pets.id, petId));
      return found ?? null;
    });

    if (!pet) return { petId, userId, name, verified: false };

    if (creationSource && !routineQueued) {
      const source = creationSource === "ai" ? "description" : "form";
      await step.sendEvent("trigger-routine-generation", {
        name: "care/routine.generate",
        data: {
          petId,
          userId,
          source,
          description: description ?? undefined,
          routinePreferences: routinePreferences ?? undefined,
          language,
        },
      });
    }

    if (intakeId) {
      // The documents, health entries and reminder proposals the owner kept.
      await step.sendEvent("apply-intake", {
        name: "pet/intake.confirmed",
        data: { intakeId, userId, petId },
      });
    }

    return { petId, userId, name, verified: true, creationSource, intakeId };
  },
);

export const onPetUpdated = inngest.createFunction(
  { id: "pet-updated", triggers: [{ event: "pet/updated" }] },
  async ({ event }) => {
    const { petId, userId, updatedFields } = event.data as {
      petId: string;
      userId: string;
      updatedFields: string[];
    };

    const [pet] = await db
      .select({ id: pets.id, name: pets.name, updatedAt: pets.updatedAt })
      .from(pets)
      .where(eq(pets.id, petId));

    return { petId, userId, updatedFields, verified: !!pet, updatedAt: pet?.updatedAt };
  },
);

export const onPetDeleted = inngest.createFunction(
  { id: "pet-deleted", triggers: [{ event: "pet/deleted" }] },
  async ({ event, step }) => {
    const { petId, userId, petName } = event.data as {
      petId: string;
      userId: string;
      petName: string;
    };

    // Its document files first; the rows go with the pet.
    await step.invoke("delete-documents", {
      function: cleanupPetDocuments,
      data: { userId, petIds: [petId] },
      timeout: "30m",
    });

    const deleted = await step.run("delete-pet", () =>
      db.delete(pets).where(eq(pets.id, petId)).returning({ id: pets.id }),
    );

    return { petId, userId, petName, deleted: deleted.length > 0 };
  },
);

export const onPetsBulkDeleted = inngest.createFunction(
  { id: "pets-bulk-deleted", triggers: [{ event: "pet/bulk-deleted" }] },
  async ({ event, step }) => {
    const { userId, count } = event.data as {
      userId: string;
      count: number;
    };

    const archived = await step.run("find-pets", async () =>
      (
        await db
          .select({ id: pets.id })
          .from(pets)
          .where(and(eq(pets.userId, userId), isNotNull(pets.archivedAt)))
      ).map((p) => p.id),
    );

    // Their document files first; the rows go with the pets.
    await step.invoke("delete-documents", {
      function: cleanupPetDocuments,
      data: { userId, petIds: archived },
      timeout: "30m",
    });

    const deleted = await step.run("delete-pets", () =>
      db
        .delete(pets)
        .where(and(eq(pets.userId, userId), isNotNull(pets.archivedAt)))
        .returning({ id: pets.id }),
    );

    return { userId, requestedCount: count, deletedCount: deleted.length };
  },
);

export const processImageUpload = inngest.createFunction(
  { id: "process-image-upload", triggers: [{ event: "pet/image.uploaded" }] },
  async ({ event }) => {
    const { petId, userId, fileId, url, previousFileId } = event.data as {
      petId: string;
      userId: string;
      fileId: string;
      url: string;
      previousFileId: string | null;
    };

    await db
      .update(pets)
      .set({
        photoFileId: fileId,
        photoUrl: url,
        updatedAt: new Date(),
      })
      .where(and(eq(pets.id, petId), eq(pets.userId, userId)));

    if (previousFileId) {
      try {
        await deleteFromImageKit(previousFileId);
      } catch (err) {
        console.error(`[inngest:image] Failed to delete old image ${previousFileId}:`, err);
      }
    }

    return { success: true, petId, fileId };
  },
);

export const processImageDelete = inngest.createFunction(
  { id: "process-image-delete", triggers: [{ event: "pet/image.deleted" }] },
  async ({ event }) => {
    const { petId, userId, fileId } = event.data as {
      petId: string;
      userId: string;
      fileId: string;
    };

    await db
      .update(pets)
      .set({
        photoFileId: null,
        photoUrl: null,
        updatedAt: new Date(),
      })
      .where(and(eq(pets.id, petId), eq(pets.userId, userId)));

    try {
      await deleteFromImageKit(fileId);
    } catch (err) {
      console.error(`[inngest:image] Failed to delete image ${fileId}:`, err);
    }

    return { success: true, petId };
  },
);

export const parsePetDescriptionJob = inngest.createFunction(
  {
    id: "parse-pet-description",
    triggers: [{ event: "pet/description.submitted" }],
    retries: 3,
  },
  async ({ event }) => {
    const { jobId, description } = event.data as {
      jobId: string;
      description: string;
      language?: string;
    };
    const language = toLanguage(event.data.language) ?? DEFAULT_LANGUAGE;

    console.log(
      `[inngest:parse-pet] Starting job ${jobId}, description: "${description.slice(0, 80)}"`,
    );

    try {
      const result = await parsePetDescription(description, language);
      console.log(`[inngest:parse-pet] Job ${jobId} AI result:`, JSON.stringify(result));

      await db
        .update(petAiJobs)
        .set({
          status: "completed",
          result,
          updatedAt: new Date(),
        })
        .where(eq(petAiJobs.id, jobId));

      console.log(`[inngest:parse-pet] Job ${jobId} marked completed`);
      return { success: true, jobId };
    } catch (err) {
      let message = "Failed to parse description";
      if (err instanceof Error) {
        const isZod = "issues" in err && Array.isArray((err as Record<string, unknown>).issues);
        message = isZod
          ? "We couldn't extract enough details from your description. Please try again with more information."
          : err.message;
      }
      console.error(`[inngest:parse-pet] Job ${jobId} failed:`, err);

      await db
        .update(petAiJobs)
        .set({
          status: "failed",
          errorMessage: message,
          updatedAt: new Date(),
        })
        .where(eq(petAiJobs.id, jobId));

      throw err;
    }
  },
);

/**
 * The Describe tab's photo: the AI looks at it and writes the start of the
 * pet's description (or says it isn't a pet). The app polls the job for the
 * answer; a failed job tells it to let the owner describe the pet themselves.
 */
export const describePetPhotoJob = inngest.createFunction(
  {
    id: "describe-pet-photo",
    name: "Describe pet photo",
    triggers: [{ event: "pet/photo.submitted" }],
    retries: 2,
    // Only once every retry has failed, so the app stops waiting.
    onFailure: async ({ event, error }) => {
      const { jobId } = event.data.event.data as { jobId: string };
      console.error(`[inngest:describe-photo] Job ${jobId} failed:`, error.message);
      await db
        .update(petAiJobs)
        .set({ status: "failed", errorMessage: error.message, updatedAt: new Date() })
        .where(eq(petAiJobs.id, jobId));
    },
  },
  async ({ event, step }) => {
    const { jobId, photoUrl, description } = event.data as {
      jobId: string;
      photoUrl: string;
      description: string;
      language?: string;
    };
    const language = toLanguage(event.data.language) ?? DEFAULT_LANGUAGE;

    // One step: the photo itself is too big to keep as a step's output.
    const result = await step.run("read-photo", async () => {
      if (!isOwnImageKitUrl(photoUrl)) {
        throw new NonRetriableError("Photo isn't one of ours");
      }
      const photo = await fetchPetPhoto(photoUrl);
      return describePetPhoto(photo, description, language);
    });

    await step.run("save-description", async () => {
      await db
        .update(petAiJobs)
        .set({ status: "completed", result, updatedAt: new Date() })
        .where(eq(petAiJobs.id, jobId));
    });

    console.log(`[inngest:describe-photo] Job ${jobId}: ${result.verdict}`);
    return { jobId, verdict: result.verdict };
  },
);

/**
 * The Describe tab's voice input: the phone turned speech into text, and the
 * AI tidies that transcript into the description the owner would have typed,
 * in the language they spoke. The app polls the job for it.
 */
export const polishVoiceDescriptionJob = inngest.createFunction(
  {
    id: "polish-voice-description",
    name: "Polish voice description",
    triggers: [{ event: "pet/voice.submitted" }],
    retries: 2,
    // Only once every retry has failed, so the app stops waiting.
    onFailure: async ({ event, error }) => {
      const { jobId } = event.data.event.data as { jobId: string };
      console.error(`[inngest:polish-voice] Job ${jobId} failed:`, error.message);
      await db
        .update(petAiJobs)
        .set({ status: "failed", errorMessage: error.message, updatedAt: new Date() })
        .where(eq(petAiJobs.id, jobId));
    },
  },
  async ({ event, step }) => {
    const { jobId, transcript, description } = event.data as {
      jobId: string;
      transcript: string;
      description: string;
      spokenLanguage?: string;
    };
    const spoken = toLanguage(event.data.spokenLanguage) ?? DEFAULT_LANGUAGE;

    const result = await step.run("polish-transcript", () =>
      polishVoiceDescription(transcript, spoken, description),
    );

    await step.run("save-description", async () => {
      await db
        .update(petAiJobs)
        .set({ status: "completed", result, updatedAt: new Date() })
        .where(eq(petAiJobs.id, jobId));
    });

    console.log(`[inngest:polish-voice] Job ${jobId}: usable=${result.usable}`);
    return { jobId, usable: result.usable };
  },
);
