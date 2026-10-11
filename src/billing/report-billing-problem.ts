// Tells Sentry when buying or restoring PETTO Plus goes wrong on the phone, so
// a failed purchase is seen even when the owner never writes in. Tagged
// `alert: billing`, like the server's billing failures, so the same Sentry
// alert covers both (docs/observability.md).
//
// Only the unexpected: a closed sheet, a payment waiting for approval and no
// connection are normal and never sent. The Test Store's simulated failure is
// (development builds only), to try the alert.
// Codes and ids only, never a price or anything the owner typed.

import * as Sentry from "@sentry/react-native";
import { Platform } from "react-native";

export type BillingProblem =
  /** The store answered a purchase or restore with an error we don't expect. */
  | "store_error"
  /** RevenueCat couldn't be pointed at the signed-in owner. */
  | "identify_failed"
  /** The store's plans didn't load, so there was nothing to buy. */
  | "plans_unavailable"
  /** The store took the payment, but the server hadn't applied Plus after the wait. */
  | "not_confirmed"
  /** The store took the payment, but the server's plan didn't change. */
  | "not_applied"
  /** "Failed purchase" chosen on the Test Store's sheet: a development test. */
  | "test_store_failure";

const MESSAGES: Record<BillingProblem, string> = {
  store_error: "Plus store error",
  identify_failed: "RevenueCat identify failed",
  plans_unavailable: "Plus plans unavailable",
  not_confirmed: "Plus purchase not confirmed by the server",
  not_applied: "Plus purchase not applied by the server",
  test_store_failure: "TEST: Plus purchase failed (Test Store simulation)",
};

export function reportBillingProblem(
  problem: BillingProblem,
  details: { change?: string; code?: string | number | null; message?: string } = {},
): void {
  // One issue per kind of problem and store code, however many owners hit it.
  const code = details.code == null ? undefined : String(details.code);
  Sentry.captureMessage(MESSAGES[problem], {
    level: "error",
    fingerprint: ["billing-app", problem, code ?? "none"],
    tags: { alert: "billing", billing_problem: problem, change: details.change, store_code: code, store: Platform.OS },
    extra: details.message ? { storeMessage: details.message.slice(0, 300) } : undefined,
  });
}
