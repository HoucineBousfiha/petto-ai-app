// The document limits, enforced on the server before any file is kept or any
// model is called. The numbers are shared with the app (document-limits.ts),
// which explains them before the owner hits them.

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "../db";
import { documentReadingUsage, petDocuments } from "../db/schema";
import { ApiError } from "../http";
import { todayIn } from "./dates";
import { DAILY_DOCUMENT_READS, MAX_DOCUMENTS_PER_PET } from "@/utils/document-limits";

/** Whether `wanted` more reads fit in today's allowance, `used` already taken. Pure, for tests. */
export function fitsDailyReads(used: number, wanted: number, limit = DAILY_DOCUMENT_READS): boolean {
  return wanted <= 0 || used + wanted <= limit;
}

/** Whether a pet holding `existing` documents can take `adding` more. Pure, for tests. */
export function fitsPetDocuments(existing: number, adding: number, limit = MAX_DOCUMENTS_PER_PET): boolean {
  return existing + adding <= limit;
}

/**
 * Takes `count` document reads from the owner's allowance for today, in one
 * statement so two submissions at once can't both take the last ones. Throws
 * a calm "daily_document_limit" refusal when they don't fit.
 */
export async function takeDocumentReads(
  userId: string,
  timeZone: string,
  count: number,
): Promise<{ giveBack: () => Promise<void> }> {
  if (count <= 0) return { giveBack: async () => {} };
  if (count > DAILY_DOCUMENT_READS) throw dailyLimit();
  const day = todayIn(timeZone);
  const [row] = await db
    .insert(documentReadingUsage)
    .values({ userId, day, count })
    .onConflictDoUpdate({
      target: [documentReadingUsage.userId, documentReadingUsage.day],
      set: { count: sql`${documentReadingUsage.count} + ${count}` },
      setWhere: sql`${documentReadingUsage.count} + ${count} <= ${DAILY_DOCUMENT_READS}`,
    })
    .returning({ count: documentReadingUsage.count });

  if (!row) throw dailyLimit();
  return {
    giveBack: async () => {
      await db
        .update(documentReadingUsage)
        .set({ count: sql`greatest(${documentReadingUsage.count} - ${count}, 0)` })
        .where(and(eq(documentReadingUsage.userId, userId), eq(documentReadingUsage.day, day)));
    },
  };
}

function dailyLimit(): ApiError {
  return new ApiError(
    422,
    "daily_document_limit",
    `PETTO reads up to ${DAILY_DOCUMENT_READS} documents a day. Try again tomorrow, or continue without them.`,
  );
}

/** Documents a pet holds now (not ones being removed). */
export async function countPetDocuments(petId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(petDocuments)
    .where(and(eq(petDocuments.petId, petId), inArray(petDocuments.status, ["uploaded", "reading", "read", "unreadable", "failed"])));
  return row?.n ?? 0;
}

/** Documents the owner has uploaded that no pet holds yet (an Add a pet flow in progress). */
export async function countLooseDocuments(userId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(petDocuments)
    .where(
      and(
        eq(petDocuments.userId, userId),
        isNull(petDocuments.petId),
        inArray(petDocuments.status, ["uploading", "uploaded", "reading", "read", "unreadable"]),
      ),
    );
  return row?.n ?? 0;
}
