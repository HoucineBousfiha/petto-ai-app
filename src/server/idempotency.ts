import { eq } from "drizzle-orm";
import { db } from "./db";
import { idempotencyKeys } from "./db/schema";

export async function checkIdempotencyKey(
  key: string,
  userId: string,
  endpoint: string,
): Promise<Response | null> {
  const [existing] = await db
    .select()
    .from(idempotencyKeys)
    .where(eq(idempotencyKeys.key, key))
    .limit(1);

  if (!existing) return null;

  if (existing.userId !== userId || existing.endpoint !== endpoint) {
    return Response.json(
      { error: "Idempotency key conflict" },
      { status: 409 },
    );
  }

  return Response.json(existing.responseBody, {
    status: parseInt(existing.responseStatus, 10),
  });
}

export async function storeIdempotencyKey(
  key: string,
  userId: string,
  endpoint: string,
  responseStatus: number,
  responseBody: unknown,
): Promise<void> {
  await db
    .insert(idempotencyKeys)
    .values({
      key,
      userId,
      endpoint,
      responseStatus: String(responseStatus),
      responseBody,
    })
    .onConflictDoNothing();
}
