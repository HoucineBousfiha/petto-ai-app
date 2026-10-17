// Which Sentry alert a server failure belongs to, and how its reports group.
// Pure, so the rules are tested (alert-group.test.ts). The alert rules in Sentry
// match the `alert` tag: see docs/observability.md.

export type AlertGroup = "reminders" | "ai" | "billing" | "api" | "other";

/** Jobs whose failure can mean a care reminder doesn't ring, or rings wrong. */
const REMINDER_JOBS = new Set([
  "plan-care-reminders",
  "deliver-care-reminder",
  "mark-missed-care",
  "remind-health-entry",
]);

/** Jobs that call Claude: a failure leaves an owner waiting on the AI. */
const AI_JOBS = new Set([
  "parse-pet-description",
  "describe-pet-photo",
  "polish-voice-description",
  "generate-routine",
  "draft-intake-routine",
  "assistant-reply",
  "read-pet-documents",
  "pet-intake",
  "apply-pet-intake",
]);

/** Jobs that change an owner's plan: a failure can leave someone who paid on Free. */
const BILLING_JOBS = new Set([
  "apply-billing-event",
  "expire-entitlements",
  "send-billing-email",
  "sync-billing-customer",
]);

/** Routes that sell or check Plus: RevenueCat's webhook and /api/billing/*. */
const BILLING_ROUTE = /^api \S+ \/api\/(billing\/|webhooks\/revenuecat\b)/;

/** `where` is a job's id (without the app's "petto-" prefix) or "api …" for a route. */
export function alertGroup(where: string): AlertGroup {
  if (BILLING_ROUTE.test(where)) return "billing";
  if (where === "api" || where.startsWith("api ")) return "api";
  const job = where.replace(/^petto-/, "").replace(/-failure$/, "");
  if (REMINDER_JOBS.has(job)) return "reminders";
  if (AI_JOBS.has(job)) return "ai";
  if (BILLING_JOBS.has(job)) return "billing";
  return "other";
}

/**
 * Groups reports by place, error kind and message with its ids taken out, so
 * "Pet 3f2a… not found" for two pets is one Sentry issue (and one alert), not two.
 */
export function errorFingerprint(where: string, name: string, message: string): string[] {
  const shape = message
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<id>")
    .replace(/\b(user|pet|img|doc)_[A-Za-z0-9]+/g, "<id>")
    .replace(/\d+/g, "<n>")
    .slice(0, 200);
  return [where, name, shape];
}

/**
 * Tags for a job that failed for good: the ids its event carried (intakeId,
 * petId, reminderKey…), never other fields, which can hold what an owner typed.
 */
export function failureTags(eventData: unknown): Record<string, string> {
  if (!eventData || typeof eventData !== "object") return {};
  const tags: Record<string, string> = {};
  for (const [key, value] of Object.entries(eventData)) {
    if ((/Id$/.test(key) || key === "reminderKey") && typeof value === "string" && value.length <= 120) {
      tags[key] = value;
    }
  }
  return tags;
}
