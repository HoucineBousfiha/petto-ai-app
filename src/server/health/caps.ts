// The document limits, enforced on the server before any file is kept or any
// model is called. How many come from the owner's plan (src/server/plan/limits.ts),
// which the app also shows before the owner hits them.

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "../db";
import { documentReadingUsage, petDocuments } from "../db/schema";
import { ApiError } from "../http";
import { ownerPlan, planLimitError } from "../plan/entitlement";
import type { Plan } from "../plan/limits";
import { todayIn } from "./dates";

/** Whether `wanted` more reads fit in today's allowance, `used` already taken. Pure, for tests. */
export function fitsDailyReads(used: number, wanted: number, limit: number): boolean {
  return wanted <= 0 || used + wanted <= limit;
}

/** Whether a pet holding `existing` documents can take `adding` more. Pure, for tests. */
export function fitsPetDocuments(existing: number, adding: number, limit: number): boolean {
  return existing + adding <= limit;
}

/**
 * Takes `count` document reads from the owner's allowance for today (their
 * plan's), in one statement so two submissions at once can't both take the
 * last ones. Throws a calm refusal when they don't fit: "plan_limit" on Free,
 * "daily_document_limit" on Plus.
 */
export async function takeDocumentReads(
  userId: string,
  timeZone: string,
  count: number,
): Promise<{ giveBack: () => Promise<void> }> {
  if (count <= 0) return { giveBack: async () => {} };
  const { plan, limits } = await ownerPlan(userId);
  const limit = limits.documentReadsPerDay;
  if (count > limit) throw dailyLimit(plan, limit);
  const day = todayIn(timeZone);
  const [row] = await db
    .insert(documentReadingUsage)
    .values({ userId, day, count })
    .onConflictDoUpdate({
      target: [documentReadingUsage.userId, documentReadingUsage.day],
      set: { count: sql`${documentReadingUsage.count} + ${count}` },
      setWhere: sql`${documentReadingUsage.count} + ${count} <= ${limit}`,
    })
    .returning({ count: documentReadingUsage.count });

  if (!row) throw dailyLimit(plan, limit);
  return {
    giveBack: async () => {
      await db
        .update(documentReadingUsage)
        .set({ count: sql`greatest(${documentReadingUsage.count} - ${count}, 0)` })
        .where(and(eq(documentReadingUsage.userId, userId), eq(documentReadingUsage.day, day)));
    },
  };
}

function dailyLimit(plan: Plan, limit: number): ApiError {
  return planLimitError(
    "documentReadsPerDay",
    plan,
    `The free plan reads ${limit} documents a day.`,
    new ApiError(
      422,
      "daily_document_limit",
      `PETTO reads up to ${limit} documents a day. Try again tomorrow, or continue without them.`,
    ),
  );
}

/** Refuses more documents than a pet can hold on the owner's plan. */
export async function requireDocumentRoom(userId: string, existing: number, adding: number): Promise<void> {
  const { plan, limits } = await ownerPlan(userId);
  const limit = limits.documentsPerPet;
  if (fitsPetDocuments(existing, adding, limit)) return;
  throw planLimitError(
    "documentsPerPet",
    plan,
    `The free plan keeps ${limit} documents per pet.`,
    new ApiError(422, "too_many", `A pet can have up to ${limit} documents.`),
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
