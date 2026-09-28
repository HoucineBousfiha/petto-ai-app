import { eq } from "drizzle-orm";
import { inngest } from "./client";
import { db } from "../db";
import { users } from "../db/schema";

type ClerkUserPayload = {
  id: string;
  email_addresses: { email_address: string }[];
  first_name: string | null;
  last_name: string | null;
  image_url: string | null;
};

export const syncUser = inngest.createFunction(
  { id: "sync-clerk-user", triggers: [{ event: "clerk/user.created" }] },
  async ({ event }) => {
    const { id, email_addresses, first_name, last_name, image_url } =
      event.data as ClerkUserPayload;

    const primaryEmail = email_addresses?.[0]?.email_address;

    await db.insert(users).values({
      clerkId: id,
      email: primaryEmail,
      firstName: first_name,
      lastName: last_name,
      imageUrl: image_url,
    });

    return { success: true, clerkId: id };
  },
);

export const updateUser = inngest.createFunction(
  { id: "update-clerk-user", triggers: [{ event: "clerk/user.updated" }] },
  async ({ event }) => {
    const { id, email_addresses, first_name, last_name, image_url } =
      event.data as ClerkUserPayload;

    const primaryEmail = email_addresses?.[0]?.email_address;

    await db
      .update(users)
      .set({
        email: primaryEmail,
        firstName: first_name,
        lastName: last_name,
        imageUrl: image_url,
        updatedAt: new Date(),
      })
      .where(eq(users.clerkId, id));

    return { success: true, clerkId: id };
  },
);

export const deleteUser = inngest.createFunction(
  { id: "delete-clerk-user", triggers: [{ event: "clerk/user.deleted" }] },
  async ({ event }) => {
    const { id } = event.data as { id: string };

    await db.delete(users).where(eq(users.clerkId, id));

    return { success: true, clerkId: id };
  },
);
