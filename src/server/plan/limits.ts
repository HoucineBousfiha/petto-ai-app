// PETTO's two plans and what each allows: the one table the server enforces
// and the app shows. Pure (no database, no network, no React Native), so the
// app imports it too and the rules are tested (limits.test.ts).
//
// Never read here: care plans, reminders (server and on the phone), snooze,
// Done/Skip, the offline queue, History, missed tracking, manual health
// records and notifications. Those are free for everyone and must keep
// working whatever the plan says (see the reminder-path test in
// src/server/billing/reminder-path.test.ts).

export type Plan = "free" | "plus";
export type BillingPeriod = "monthly" | "annual";
export type EntitlementStatus = "active" | "trialing" | "canceled" | "expired";

export type PlanLimits = {
  /** Pets an owner can add. Owners already over it keep every pet. */
  pets: number;
  /** Assistant messages per owner per local day. */
  assistantMessagesPerDay: number;
  /** Vet documents one pet can hold. */
  documentsPerPet: number;
  /** Vet documents the AI reads per owner per local day. */
  documentReadsPerDay: number;
  /** The health record as a PDF. */
  healthReportExport: boolean;
};

/** Which limit a refusal is about; the app opens the paywall on it. */
export type LimitName = keyof PlanLimits;

export const PLAN_LIMITS: Record<Plan, PlanLimits> = {
  free: {
    pets: 1,
    assistantMessagesPerDay: 5,
    documentsPerPet: 3,
    documentReadsPerDay: 5,
    healthReportExport: false,
  },
  plus: {
    pets: 5,
    assistantMessagesPerDay: 25,
    documentsPerPet: 5,
    documentReadsPerDay: 20,
    healthReportExport: true,
  },
};

/** The annual plan's free trial, once per owner. Monthly has none. */
export const TRIAL_DAYS = 7;

/** An owner's entitlement as stored (owner_entitlements), dates as Date or ISO strings. */
export type EntitlementState = {
  plan: Plan;
  period: BillingPeriod | null;
  status: EntitlementStatus;
  trialEndsAt: Date | string | null;
  currentPeriodEnd: Date | string | null;
  hasUsedTrial: boolean;
};

function time(value: Date | string | null | undefined): number | null {
  if (value == null) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * When Plus stops for this row: the trial's end while trialing, else the end of
 * the paid period. A canceled subscription keeps Plus until then. Null when
 * there's no end on record.
 */
export function accessEndsAt(row: EntitlementState | null | undefined): Date | null {
  if (!row || row.plan !== "plus") return null;
  const end =
    row.status === "trialing"
      ? (time(row.trialEndsAt) ?? time(row.currentPeriodEnd))
      : (time(row.currentPeriodEnd) ?? time(row.trialEndsAt));
  return end == null ? null : new Date(end);
}

/**
 * The plan an owner has at `now`. No row, a free row, an expired one, or a
 * trial or period that has ended are all Free: anything unknown falls to Free.
 */
export function effectivePlan(row: EntitlementState | null | undefined, now: Date): Plan {
  if (!row || row.plan !== "plus" || row.status === "expired") return "free";
  const end = accessEndsAt(row);
  // Only an active subscription may lack an end (a provider that renews forever).
  if (end == null) return row.status === "active" ? "plus" : "free";
  return now.getTime() < end.getTime() ? "plus" : "free";
}

export function limitsFor(plan: Plan): PlanLimits {
  return PLAN_LIMITS[plan];
}

/** Whether another pet fits. Owners already over their plan's count keep their pets; only a new one is refused. */
export function canAddPet(plan: Plan, petCount: number): boolean {
  return petCount < PLAN_LIMITS[plan].pets;
}

export function canExportReport(plan: Plan): boolean {
  return PLAN_LIMITS[plan].healthReportExport;
}

/** Whether a pet holding `existing` documents can take `adding` more on this plan. */
export function canAddDocuments(plan: Plan, existing: number, adding: number): boolean {
  return existing + adding <= PLAN_LIMITS[plan].documentsPerPet;
}

/** Whether `wanted` more document reads fit today, `used` already taken. */
export function canReadDocuments(plan: Plan, used: number, wanted: number): boolean {
  return wanted <= 0 || used + wanted <= PLAN_LIMITS[plan].documentReadsPerDay;
}

export function canSendAssistantMessage(plan: Plan, usedToday: number): boolean {
  return usedToday < PLAN_LIMITS[plan].assistantMessagesPerDay;
}

/** Whether the annual plan would start with a free trial for this owner. */
export function trialAvailable(row: EntitlementState | null | undefined): boolean {
  return !row?.hasUsedTrial;
}
