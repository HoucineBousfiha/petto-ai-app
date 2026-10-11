import { and, eq, inArray, lte, or } from "drizzle-orm";
import { NonRetriableError } from "inngest";
import { inngest } from "./client";
import { db } from "../db";
import { ownerEntitlements, users } from "../db/schema";
import { applyBillingEvent } from "../billing/apply";
import {
  BILLING_EVENT_RECEIVED,
  BILLING_EVENT_TYPES,
  ENTITLEMENT_CHANGED,
  type BillingEvent,
} from "../billing/events";
import { emitBillingEvent } from "../billing/emit";
import { neonBillingStore } from "../billing/neon-store";

function isBillingEvent(data: unknown): data is BillingEvent {
  const e = data as Partial<BillingEvent> | null;
  return (
    !!e &&
    typeof e.id === "string" &&
    typeof e.userId === "string" &&
    typeof e.source === "string" &&
    typeof e.occurredAt === "string" &&
    BILLING_EVENT_TYPES.includes(e.type as BillingEvent["type"])
  );
}

/**
 * The only writer of owner_entitlements. Applies one normalized billing event
 * (from a mock route today, a provider's webhook later) in one transaction:
 * once per event id, ignoring events older than the last one applied and a
 * second trial. Then tells whoever listens that the plan changed.
 */
export const applyBillingEventJob = inngest.createFunction(
  {
    id: "apply-billing-event",
    name: "Apply billing event",
    triggers: [{ event: BILLING_EVENT_RECEIVED }],
    retries: 4,
    // One owner's events apply one after the other.
    concurrency: { key: "event.data.userId", limit: 1 },
  },
  async ({ event, step }) => {
    if (!isBillingEvent(event.data)) throw new NonRetriableError("Not a billing event");
    const billing = event.data;

    const result = await step.run("apply", async () => {
      const [owner] = await db
        .select({ id: users.clerkId })
        .from(users)
        .where(eq(users.clerkId, billing.userId))
        .limit(1);
      // The account is gone (and its rows with it): nothing to apply.
      if (!owner) return { outcome: "no_owner" as const };
      const applied = await applyBillingEvent(neonBillingStore, billing, new Date());
      return applied.outcome === "applied"
        ? { outcome: applied.outcome, before: applied.before, after: applied.after }
        : applied;
    });

    if (result.outcome === "applied") {
      await step.sendEvent("entitlement-changed", {
        name: ENTITLEMENT_CHANGED,
        data: {
          userId: billing.userId,
          eventId: billing.id,
          type: billing.type,
          before: result.before,
          after: result.after,
        },
      });
    }
    console.log(`[billing] ${billing.type} ${billing.id}: ${result.outcome}`);
    return { eventId: billing.id, type: billing.type, ...result };
  },
);

/**
 * Trials and paid periods that have ended without a renewal go back to Free,
 * through the same path as any other change: one "expired" event each, its id
 * fixed by the owner and the end, so a rerun sends nothing new.
 */
export const expireEntitlements = inngest.createFunction(
  {
    id: "expire-entitlements",
    name: "Expire ended Plus periods",
    triggers: [{ cron: "*/30 * * * *" }],
  },
  async ({ step }) => {
    const ended = await step.run("find-ended", async () => {
      const now = new Date();
      const rows = await db
        .select({
          userId: ownerEntitlements.userId,
          status: ownerEntitlements.status,
          trialEndsAt: ownerEntitlements.trialEndsAt,
          currentPeriodEnd: ownerEntitlements.currentPeriodEnd,
          source: ownerEntitlements.source,
        })
        .from(ownerEntitlements)
        .where(
          and(
            eq(ownerEntitlements.plan, "plus"),
            or(
              and(eq(ownerEntitlements.status, "trialing"), lte(ownerEntitlements.trialEndsAt, now)),
              and(
                inArray(ownerEntitlements.status, ["active", "canceled"]),
                lte(ownerEntitlements.currentPeriodEnd, now),
              ),
            ),
          ),
        )
        .limit(500);
      return rows.map((r) => {
        const end = (r.status === "trialing" ? r.trialEndsAt : r.currentPeriodEnd)!;
        return { userId: r.userId, end: new Date(end).toISOString(), source: r.source };
      });
    });

    for (const row of ended) {
      await step.run(`expire-${row.userId}`, () =>
        emitBillingEvent({
          id: `expire_${row.userId}_${row.end}`,
          type: "expired",
          userId: row.userId,
          source: row.source,
          // When it ended: an expiry for a period renewed since is ignored.
          occurredAt: row.end,
        }),
      );
    }
    return { expired: ended.length };
  },
);
