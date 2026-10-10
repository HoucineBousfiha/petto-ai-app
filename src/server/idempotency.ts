import { eq } from "drizzle-orm";
import { db } from "./db";
import { idempotencyKeys } from "./db/schema";
import { replayStored, type IdempotencyStore } from "./idempotency-core";

/** Stored responses in Neon's `idempotency_keys`. */
export const idempotencyStore: IdempotencyStore = {
  async find(key) {
    const [existing] = await db
      .select()
      .from(idempotencyKeys)
      .where(eq(idempotencyKeys.key, key))
      .limit(1);
    return existing ?? null;
  },
  async save(row) {
    await db.insert(idempotencyKeys).values(row).onConflictDoNothing();
  },
};

export async function checkIdempotencyKey(
  key: string,
  userId: string,
  endpoint: string,
): Promise<Response | null> {
  const existing = await idempotencyStore.find(key);
  return existing ? replayStored(existing, userId, endpoint) : null;
}

export async function storeIdempotencyKey(
  key: string,
  userId: string,
  endpoint: string,
  responseStatus: number,
  responseBody: unknown,
): Promise<void> {
  await idempotencyStore.save({
    key,
    userId,
    endpoint,
    responseStatus: String(responseStatus),
    responseBody,
  });
}
