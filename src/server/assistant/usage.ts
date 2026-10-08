import { and, eq, sql } from "drizzle-orm";
import { db } from "../db";
import { assistantUsage } from "../db/schema";
import { utcToZonedParts } from "../care/timezone";
import { DAILY_ASSISTANT_MESSAGES } from "@/utils/assistant-limit";
import type { AssistantUsage } from "./types";

/** The owner's date today, "YYYY-MM-DD": the allowance restarts at their midnight. */
function today(timeZone: string): string {
  return utcToZonedParts(new Date(), timeZone).date;
}

function usageOf(used: number): AssistantUsage {
  return {
    used,
    limit: DAILY_ASSISTANT_MESSAGES,
    remaining: Math.max(0, DAILY_ASSISTANT_MESSAGES - used),
  };
}

/** How much of today's allowance the owner has used. */
export async function getAssistantUsage(userId: string, timeZone: string): Promise<AssistantUsage> {
  const [row] = await db
    .select({ count: assistantUsage.count })
    .from(assistantUsage)
    .where(and(eq(assistantUsage.userId, userId), eq(assistantUsage.day, today(timeZone))));
  return usageOf(row?.count ?? 0);
}

/**
 * Counts one message against today's allowance, in one statement so two
 * sends at once can't both take the last one. Null when it's all used.
 */
export async function takeAssistantMessage(
  userId: string,
  timeZone: string,
): Promise<{ usage: AssistantUsage; giveBack: () => Promise<void> } | null> {
  const day = today(timeZone);
  const [row] = await db
    .insert(assistantUsage)
    .values({ userId, day, count: 1 })
    .onConflictDoUpdate({
      target: [assistantUsage.userId, assistantUsage.day],
      set: { count: sql`${assistantUsage.count} + 1` },
      setWhere: sql`${assistantUsage.count} < ${DAILY_ASSISTANT_MESSAGES}`,
    })
    .returning({ count: assistantUsage.count });
  if (!row) return null;

  return {
    usage: usageOf(row.count),
    // For a message that couldn't be saved after all.
    giveBack: async () => {
      await db
        .update(assistantUsage)
        .set({ count: sql`greatest(${assistantUsage.count} - 1, 0)` })
        .where(and(eq(assistantUsage.userId, userId), eq(assistantUsage.day, day)));
    },
  };
}
