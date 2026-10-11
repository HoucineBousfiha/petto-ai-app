// MOCK BILLING: no payment is taken. Tapping Subscribe in the app makes these
// events, and they go through the same pipeline a real provider's webhook
// would use (emit → Inngest → apply-billing-event). Only reachable from the
// mock routes, which answer 404 unless ENABLE_MOCK_PURCHASES=true.
// Pure, so the dates are tested (events.test.ts).

import { randomUUID } from "crypto";
import { TRIAL_DAYS, trialAvailable } from "../plan/limits";
import type { BillingEvent, EntitlementRecord } from "./events";
import type { BillingProvider, PurchaseRequest } from "./provider";

export const MOCK_SOURCE = "mock";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The same day `months` later (31 Jan + 1 month = 28/29 Feb, the month's last day). */
export function addMonths(date: Date, months: number): Date {
  const next = new Date(date.getTime());
  const day = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(day, lastDay));
  return next;
}

function mockId(kind: string): string {
  return `mock_${kind}_${randomUUID()}`;
}

/**
 * A purchase: the annual plan starts with the 7-day trial if the owner has
 * never had it, otherwise it's paid at once; monthly is paid at once.
 */
export function mockPurchase({ userId, period, current, now }: PurchaseRequest): BillingEvent {
  const occurredAt = now.toISOString();
  if (period === "annual" && trialAvailable(current)) {
    return {
      id: mockId("trial"),
      type: "trial.started",
      userId,
      source: MOCK_SOURCE,
      occurredAt,
      period,
      trialEnd: new Date(now.getTime() + TRIAL_DAYS * DAY_MS).toISOString(),
    };
  }
  return {
    id: mockId("subscribe"),
    type: "subscription.started",
    userId,
    source: MOCK_SOURCE,
    occurredAt,
    period,
    periodEnd: addMonths(now, period === "annual" ? 12 : 1).toISOString(),
  };
}

export function mockCancel(userId: string, now: Date): BillingEvent {
  return { id: mockId("cancel"), type: "canceled", userId, source: MOCK_SOURCE, occurredAt: now.toISOString() };
}

export function mockReset(userId: string, now: Date): BillingEvent {
  return { id: mockId("reset"), type: "reset", userId, source: MOCK_SOURCE, occurredAt: now.toISOString() };
}

/** Whether the mock may sell: Free, or a canceled Plus being taken up again. */
export function canMockPurchase(current: EntitlementRecord | null, plan: "free" | "plus"): boolean {
  return plan === "free" || current?.status === "canceled";
}

export const mockProvider: BillingProvider = {
  name: MOCK_SOURCE,
  translate() {
    // The mock has no webhook: its routes make the events themselves.
    throw new Error("The mock billing provider has no webhook");
  },
};
