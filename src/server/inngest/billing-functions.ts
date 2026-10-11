import { and, eq, inArray, isNotNull, lt, lte, ne, or } from "drizzle-orm";
import { NonRetriableError } from "inngest";
import { inngest } from "./client";
import { db } from "../db";
import { billingEvents, ownerEntitlements, users } from "../db/schema";
import { applyBillingEvent } from "../billing/apply";
import {
  BILLING_EVENT_RECEIVED,
  BILLING_EVENT_TYPES,
  ENTITLEMENT_CHANGED,
  type BillingEvent,
} from "../billing/events";
import { emitBillingEvent } from "../billing/emit";
import { neonBillingStore } from "../billing/neon-store";
import { billingConfig } from "../billing/config";
import {
  fetchRevenueCatSubscriptions,
  RevenueCatApiError,
  revenueCatApiConfig,
  syncedEvent,
} from "../billing/revenuecat-sync";
import { BILLING_SYNC_REQUESTED, finishBillingSync, type SyncRequest } from "../billing/sync";
import { billingEmailKind, renderBillingEmail } from "../email/billing-email";
import { EmailError, resendApiKey, sendEmail } from "../email/resend";
import { DEFAULT_LANGUAGE, toLanguage } from "../language";
import { resolveTimeZone } from "../care/timezone";

/** How long after a store period's end the expiry job waits for a late renewal. */
const STORE_RENEWAL_GRACE_MS = 60 * 60 * 1000;

/** Rows whose trial or period ended by `cutoff`. */
function endedBy(cutoff: Date) {
  return or(
    and(eq(ownerEntitlements.status, "trialing"), lte(ownerEntitlements.trialEndsAt, cutoff)),
    and(inArray(ownerEntitlements.status, ["active", "canceled"]), lte(ownerEntitlements.currentPeriodEnd, cutoff)),
  );
}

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
 * (from RevenueCat's webhook, a sync, the expiry job or a mock route) in one transaction:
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
 * Reads an owner's subscription from RevenueCat's API and emits what it found
 * (one `synced` event), so a purchase or a restore lands without waiting for
 * the webhook. Then marks the request done, and the app stops showing
 * "Activating Plus…". Never writes the plan itself.
 */
export const syncBillingCustomer = inngest.createFunction(
  {
    id: "sync-billing-customer",
    name: "Read an owner's subscription from RevenueCat",
    triggers: [{ event: BILLING_SYNC_REQUESTED }],
    retries: 4,
    concurrency: { key: "event.data.userId", limit: 1 },
  },
  async ({ event, step }) => {
    const { userId, requestId } = event.data as SyncRequest;
    if (typeof userId !== "string" || typeof requestId !== "string") throw new NonRetriableError("Not a sync request");

    const found = await step.run("read-revenuecat", async () => {
      const api = revenueCatApiConfig();
      if (!api) return { skipped: "not_configured" as const };
      try {
        const subscriptions = await fetchRevenueCatSubscriptions(userId, api);
        return { event: syncedEvent(userId, subscriptions, { allowSandbox: billingConfig().allowSandbox }) };
      } catch (err) {
        // A wrong key or project won't get better by retrying.
        if (err instanceof RevenueCatApiError && !err.retryable) {
          await finishBillingSync(requestId, `failed:${err.status}`);
          throw new NonRetriableError(err.message);
        }
        throw err;
      }
    });

    const synced = "event" in found ? found.event : null;
    if (synced) await step.run("emit", () => emitBillingEvent(synced));
    await step.run("finish", () =>
      finishBillingSync(requestId, "skipped" in found ? `skipped:${found.skipped}` : synced ? `synced:${synced.status}` : "synced:none"),
    );
    return { userId, requestId, status: synced?.status ?? null };
  },
);

/**
 * Trials and paid periods that have ended without a renewal go back to Free,
 * through the same path as any other change: one "expired" event each, its id
 * fixed by the owner and the end, so a rerun sends nothing new. With RevenueCat,
 * whose own EXPIRATION normally comes first, it's the safety net: a store's
 * renewal can land a little after the period's end, so those wait an hour.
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
      const storeCutoff = new Date(now.getTime() - STORE_RENEWAL_GRACE_MS);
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
              and(eq(ownerEntitlements.source, "mock"), endedBy(now)),
              and(ne(ownerEntitlements.source, "mock"), endedBy(storeCutoff)),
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

/**
 * Emails the owner about each change to their Plus subscription, in the app's
 * language: welcome (first time) or welcome back, the free trial, a renewal
 * (each with its receipt), a cancellation and the end of Plus. One email per
 * event: Resend's idempotency key is the event id, so a retry never sends twice.
 */
export const sendBillingEmail = inngest.createFunction(
  {
    id: "send-billing-email",
    name: "Email a Plus change",
    triggers: [{ event: ENTITLEMENT_CHANGED }],
    retries: 4,
  },
  async ({ event, step }) => {
    const { userId, eventId, type } = event.data as { userId: string; eventId: string; type: BillingEvent["type"] };
    if (!resendApiKey()) return { skipped: "no_resend_key" };

    const prepared = await step.run("prepare", async () => {
      const [owner] = await db
        .select({ email: users.email, firstName: users.firstName, language: users.language, timezone: users.timezone })
        .from(users)
        .where(eq(users.clerkId, userId))
        .limit(1);
      if (!owner?.email) return null;

      const [applied] = await db
        .select({ payload: billingEvents.payload, appliedAt: billingEvents.appliedAt })
        .from(billingEvents)
        .where(eq(billingEvents.id, eventId))
        .limit(1);
      // Had Plus started before this event? Then a new start is a welcome back.
      const earlier = applied?.appliedAt
        ? await db
            .select({ id: billingEvents.id })
            .from(billingEvents)
            .where(
              and(
                eq(billingEvents.userId, userId),
                ne(billingEvents.id, eventId),
                eq(billingEvents.outcome, "applied"),
                inArray(billingEvents.type, ["subscription.started", "trial.started", "renewed"]),
                isNotNull(billingEvents.appliedAt),
                lt(billingEvents.appliedAt, applied.appliedAt),
              ),
            )
            .limit(1)
        : [];
      const kind = billingEmailKind(type, earlier.length > 0);
      if (!kind) return null;

      const [row] = await db.select().from(ownerEntitlements).where(eq(ownerEntitlements.userId, userId)).limit(1);
      const billing = applied?.payload as BillingEvent | undefined;
      const periodEnd =
        billing?.trialEnd ?? billing?.periodEnd ?? (row?.status === "trialing" ? row?.trialEndsAt : row?.currentPeriodEnd)?.toISOString() ?? null;

      return {
        to: owner.email,
        kind,
        email: renderBillingEmail({
          kind,
          language: toLanguage(owner.language) ?? DEFAULT_LANGUAGE,
          firstName: owner.firstName,
          timeZone: resolveTimeZone(owner.timezone, null),
          period: billing?.period ?? row?.period ?? null,
          occurredAt: billing?.occurredAt ?? new Date().toISOString(),
          periodEnd,
          receiptId: eventId,
          mock: (billing?.source ?? row?.source) === "mock",
          price: billing?.price ?? null,
        }),
      };
    });
    if (!prepared) return { skipped: "nothing_to_send" };

    const sent = await step.run("send", async () => {
      try {
        return await sendEmail({
          to: prepared.to,
          ...prepared.email,
          idempotencyKey: `billing-email/${eventId}`,
          tags: { category: "billing", kind: prepared.kind },
        });
      } catch (err) {
        // No verified domain yet: Resend only delivers to its own account's address. A setup
        // state (docs/billing.md, Emails), not a failure to page about.
        if (err instanceof EmailError && err.testModeOnly) {
          console.warn(`[billing-email] Not sent (${prepared.kind}): Resend is in test mode. Verify a domain, or set EMAIL_TEST_RECIPIENT in development.`);
          return null;
        }
        // A bad address or key won't get better by retrying.
        if (err instanceof EmailError && !err.retryable) throw new NonRetriableError(err.message);
        throw err;
      }
    });
    if (!sent) return { kind: prepared.kind, skipped: "resend_test_mode" };
    return { kind: prepared.kind, emailId: sent.id, redirected: sent.to !== prepared.to };
  },
);
