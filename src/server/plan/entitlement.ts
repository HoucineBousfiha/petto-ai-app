// Reading an owner's plan on the server: what the gated routes check and what
// GET /api/billing/entitlement returns. Read only; the apply-billing-event job
// is the only writer. Any failure to read falls to Free: gated features are
// refused rather than given away, and nothing on the reminder path asks.

import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "../db";
import { assistantUsage, billingEvents, documentReadingUsage, ownerEntitlements, pets } from "../db/schema";
import { ApiError } from "../http";
import { utcToZonedParts } from "../care/timezone";
import { billingConfig } from "../billing/config";
import { accessEndsAt, effectivePlan, limitsFor, trialAvailable, type LimitName, type Plan, type PlanLimits } from "./limits";
import type { EntitlementView } from "./types";

export type EntitlementRow = typeof ownerEntitlements.$inferSelect;

/** A submitted change older than this is no longer waited for (its job failed, or was lost). */
const PENDING_WINDOW_MS = 2 * 60 * 1000;

/** Whether the mock purchase endpoints are on: development only, never in production (billing/config.ts). */
export function mockPurchasesEnabled(): boolean {
  return billingConfig().provider === "mock";
}

export async function loadEntitlement(userId: string): Promise<EntitlementRow | null> {
  const [row] = await db
    .select()
    .from(ownerEntitlements)
    .where(eq(ownerEntitlements.userId, userId))
    .limit(1);
  return row ?? null;
}

/** The owner's plan and its limits now; Free if it can't be read. */
export async function ownerPlan(userId: string, now = new Date()): Promise<{ plan: Plan; limits: PlanLimits }> {
  let plan: Plan = "free";
  try {
    plan = effectivePlan(await loadEntitlement(userId), now);
  } catch (err) {
    console.error(`[plan] Couldn't read ${userId}'s plan, treating it as Free:`, (err as Error).message);
  }
  return { plan, limits: limitsFor(plan) };
}

/**
 * The refusal at a plan limit. On Free it's "plan_limit" with the limit and
 * the plan, so the app opens the paywall; on Plus there's nothing to upgrade
 * to, and the route's usual calm refusal (`plusRefusal`) is used instead.
 */
export function planLimitError(limit: LimitName, plan: Plan, message: string, plusRefusal: ApiError): ApiError {
  if (plan === "plus") return plusRefusal;
  return new ApiError(403, "plan_limit", message, { limit, plan });
}

/** Whether a change the owner submitted is still on its way. */
export async function hasPendingChange(userId: string, now = new Date()): Promise<boolean> {
  const [row] = await db
    .select({ id: billingEvents.id })
    .from(billingEvents)
    .where(
      and(
        eq(billingEvents.userId, userId),
        isNull(billingEvents.appliedAt),
        gt(billingEvents.receivedAt, new Date(now.getTime() - PENDING_WINDOW_MS)),
      ),
    )
    .limit(1);
  return !!row;
}

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

/** Everything the app shows about the owner's plan, today being the owner's in `timeZone`. */
export async function entitlementView(userId: string, timeZone: string, now = new Date()): Promise<EntitlementView> {
  const day = utcToZonedParts(now, timeZone).date;
  const [row, pending, petCount, messages, reads] = await Promise.all([
    loadEntitlement(userId).catch((err: Error) => {
      console.error(`[plan] Couldn't read ${userId}'s plan, showing Free:`, err.message);
      return null;
    }),
    hasPendingChange(userId, now),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(pets)
      .where(and(eq(pets.userId, userId), isNull(pets.archivedAt))),
    db
      .select({ count: assistantUsage.count })
      .from(assistantUsage)
      .where(and(eq(assistantUsage.userId, userId), eq(assistantUsage.day, day))),
    db
      .select({ count: documentReadingUsage.count })
      .from(documentReadingUsage)
      .where(and(eq(documentReadingUsage.userId, userId), eq(documentReadingUsage.day, day))),
  ]);

  const plan = effectivePlan(row, now);
  const plus = plan === "plus" && row;
  return {
    plan,
    status: plus && row.status !== "expired" ? row.status : null,
    period: plus ? row.period : null,
    trialEndsAt: plus && row.status === "trialing" ? iso(row.trialEndsAt) : null,
    accessEndsAt: plus ? iso(accessEndsAt(row)) : null,
    trialAvailable: trialAvailable(row),
    source: plus ? row.source : null,
    limits: limitsFor(plan),
    usage: {
      pets: petCount[0]?.n ?? 0,
      assistantMessagesToday: messages[0]?.count ?? 0,
      documentReadsToday: reads[0]?.count ?? 0,
    },
    pending,
    provider: billingConfig().provider,
    mock: mockPurchasesEnabled(),
  };
}
