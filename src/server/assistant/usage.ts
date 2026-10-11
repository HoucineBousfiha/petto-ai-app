import { and, eq, sql } from "drizzle-orm";
import { db } from "../db";
import { assistantUsage } from "../db/schema";
import { utcToZonedParts } from "../care/timezone";
import { ownerPlan } from "../plan/entitlement";
import type { Plan } from "../plan/limits";
import type { AssistantUsage } from "./types";

/** The owner's date today, "YYYY-MM-DD": the allowance restarts at their midnight. */
function today(timeZone: string): string {
  return utcToZonedParts(new Date(), timeZone).date;
}

function usageOf(used: number, limit: number, plan: Plan): AssistantUsage {
  return { used, limit, remaining: Math.max(0, limit - used), plan };
}

/** How much of today's allowance the owner has used, against their plan's. */
export async function getAssistantUsage(userId: string, timeZone: string): Promise<AssistantUsage> {
  const [{ plan, limits }, [row]] = await Promise.all([
    ownerPlan(userId),
    db
      .select({ count: assistantUsage.count })
      .from(assistantUsage)
      .where(and(eq(assistantUsage.userId, userId), eq(assistantUsage.day, today(timeZone)))),
  ]);
  return usageOf(row?.count ?? 0, limits.assistantMessagesPerDay, plan);
}

/**
 * Counts one message against today's allowance (the owner's plan's), in one
 * statement so two sends at once can't both take the last one. `taken` is
 * null when it's all used.
 */
export async function takeAssistantMessage(
  userId: string,
  timeZone: string,
): Promise<{ plan: Plan; limit: number; taken: { usage: AssistantUsage; giveBack: () => Promise<void> } | null }> {
  const { plan, limits } = await ownerPlan(userId);
  const limit = limits.assistantMessagesPerDay;
  const day = today(timeZone);
  const [row] = await db
    .insert(assistantUsage)
    .values({ userId, day, count: 1 })
    .onConflictDoUpdate({
      target: [assistantUsage.userId, assistantUsage.day],
      set: { count: sql`${assistantUsage.count} + 1` },
      setWhere: sql`${assistantUsage.count} < ${limit}`,
    })
    .returning({ count: assistantUsage.count });
  if (!row) return { plan, limit, taken: null };

  return {
    plan,
    limit,
    taken: {
      usage: usageOf(row.count, limit, plan),
      // For a message that couldn't be saved after all.
      giveBack: async () => {
        await db
          .update(assistantUsage)
          .set({ count: sql`greatest(${assistantUsage.count} - 1, 0)` })
          .where(and(eq(assistantUsage.userId, userId), eq(assistantUsage.day, day)));
      },
    },
  };
}
