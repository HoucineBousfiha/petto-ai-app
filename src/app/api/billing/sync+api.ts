import { randomUUID } from "crypto";
import { billingConfig } from "@/server/billing/config";
import { revenueCatApiConfig } from "@/server/billing/revenuecat-sync";
import { requestBillingSync } from "@/server/billing/sync";
import { errorResponse, handleApiError, jsonResponse, withAuth } from "@/server/http";

/**
 * After a purchase or a restore in the app: reads the owner's subscription
 * from RevenueCat (the sync-billing-customer job), so Plus lands without
 * waiting for the webhook. Answers 202 at once; `pending` shows on
 * GET /api/billing/entitlement until it's done. The webhook may bring the
 * same change too: each applies once.
 */
export const POST = withAuth(async ({ user }) => {
  try {
    if (billingConfig().provider !== "revenuecat") return errorResponse("Not found", 404);
    // Not set up to read RevenueCat: the webhook alone brings the change.
    if (!revenueCatApiConfig()) return jsonResponse({ sync: false }, 202);
    const requestId = `sync_app_${user.clerkId}_${randomUUID()}`;
    await requestBillingSync({ userId: user.clerkId, requestId, reason: "app" });
    return jsonResponse({ sync: true, requestId }, 202);
  } catch (err) {
    return handleApiError(err);
  }
});
