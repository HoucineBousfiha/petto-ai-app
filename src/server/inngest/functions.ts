import { eq, and, isNull } from "drizzle-orm";
import { inngest } from "./client";
import { db } from "../db";
import { users, pets, petAiJobs } from "../db/schema";
import { parsePetDescription } from "../ai/parse-pet";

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

export const syncUser = inngest.createFunction(
  { id: "sync-clerk-user", triggers: [{ event: "clerk/user.created" }] },
  async ({ event }) => {
    const data = event.data as ClerkUserPayload;
    const email = getPrimaryEmail(data);

    await db
      .insert(users)
      .values({
        clerkId: data.id,
        email,
        firstName: data.first_name,
        lastName: data.last_name,
        imageUrl: data.image_url,
      })
      .onConflictDoUpdate({
        target: users.clerkId,
        set: {
          email,
          firstName: data.first_name,
          lastName: data.last_name,
          imageUrl: data.image_url,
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

    await db
      .insert(users)
      .values({
        clerkId: data.id,
        email,
        firstName: data.first_name,
        lastName: data.last_name,
        imageUrl: data.image_url,
      })
      .onConflictDoUpdate({
        target: users.clerkId,
        set: {
          email,
          firstName: data.first_name,
          lastName: data.last_name,
          imageUrl: data.image_url,
          updatedAt: new Date(),
        },
      });

    return { success: true, clerkId: data.id };
  },
);

export const deleteUser = inngest.createFunction(
  { id: "delete-clerk-user", triggers: [{ event: "clerk/user.deleted" }] },
  async ({ event }) => {
    const { id } = event.data as { id: string };

    const deleted = await db
      .delete(users)
      .where(eq(users.clerkId, id))
      .returning({ clerkId: users.clerkId });

    return { success: true, clerkId: id, deletedCount: deleted.length };
  },
);

export const onPetCreated = inngest.createFunction(
  { id: "pet-created", triggers: [{ event: "pet/created" }] },
  async ({ event }) => {
    const { petId, userId, name } = event.data as {
      petId: string;
      userId: string;
      name: string;
    };

    const [pet] = await db
      .select({ id: pets.id, name: pets.name })
      .from(pets)
      .where(eq(pets.id, petId));

    return { petId, userId, name, verified: !!pet };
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
  async ({ event }) => {
    const { petId, userId, petName } = event.data as {
      petId: string;
      userId: string;
      petName: string;
    };

    const [pet] = await db
      .select({ id: pets.id, archivedAt: pets.archivedAt })
      .from(pets)
      .where(eq(pets.id, petId));

    return { petId, userId, petName, archived: !!pet?.archivedAt };
  },
);

export const onPetsBulkDeleted = inngest.createFunction(
  { id: "pets-bulk-deleted", triggers: [{ event: "pet/bulk-deleted" }] },
  async ({ event }) => {
    const { userId, count } = event.data as {
      userId: string;
      count: number;
    };

    const remaining = await db
      .select({ id: pets.id })
      .from(pets)
      .where(and(eq(pets.userId, userId), isNull(pets.archivedAt)));

    return { userId, deletedCount: count, remainingCount: remaining.length };
  },
);

export const parsePetDescriptionJob = inngest.createFunction(
  {
    id: "parse-pet-description",
    triggers: [{ event: "pet/description.submitted" }],
    retries: 1,
  },
  async ({ event }) => {
    const { jobId, description } = event.data as {
      jobId: string;
      description: string;
    };

    console.log(
      `[inngest:parse-pet] Starting job ${jobId}, description: "${description.slice(0, 80)}"`,
    );

    try {
      const result = await parsePetDescription(description);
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
