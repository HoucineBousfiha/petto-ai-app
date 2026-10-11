// The entitlement as the app receives it (GET /api/billing/entitlement).
// Shared by the server and the app: keep it free of server-only imports.

import type { BillingPeriod, EntitlementStatus, LimitName, Plan, PlanLimits } from "./limits";

export type EntitlementView = {
  /** The plan in force now. Anything unknown is Free. */
  plan: Plan;
  /** Plus only: active, trialing or canceled (still Plus until `accessEndsAt`). Null on Free. */
  status: Exclude<EntitlementStatus, "expired"> | null;
  period: BillingPeriod | null;
  /** ISO, while trialing. */
  trialEndsAt: string | null;
  /** ISO: when Plus renews (active, trialing) or stops (canceled). Null on Free. */
  accessEndsAt: string | null;
  /** Whether the annual plan would start with the free trial. */
  trialAvailable: boolean;
  /** Who sold it: "mock", or the provider's name. Null on Free. */
  source: string | null;
  limits: PlanLimits;
  usage: {
    pets: number;
    /** Today in the owner's time zone. */
    assistantMessagesToday: number;
    documentReadsToday: number;
  };
  /** A plan change was submitted and isn't applied yet: poll until false. */
  pending: boolean;
  /**
   * Who sells Plus here: "revenuecat" (the app buys through RevenueCat's SDK,
   * the store sheet) or "mock" (development: the mock routes, no payment).
   */
  provider: "mock" | "revenuecat";
  /** The mock purchase endpoints are on (development): no payment is taken. */
  mock: boolean;
};

/** The JSON of a refusal at a plan limit (code "plan_limit"). */
export type PlanLimitRefusal = {
  error: string;
  code: "plan_limit";
  limit: LimitName;
  plan: Plan;
};
