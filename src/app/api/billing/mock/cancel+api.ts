// MOCK: stands in for cancelling in the store. Disabled (404) unless ENABLE_MOCK_PURCHASES=true.
import { mockBillingRoute } from "@/server/billing/mock-route";
import { mockCancel } from "@/server/billing/mock-provider";
import { errorResponse } from "@/server/http";
import { loadEntitlement } from "@/server/plan/entitlement";
import { effectivePlan } from "@/server/plan/limits";

/** Turns renewal off: Plus stays until the period (or the trial) ends, then the expiry job ends it. */
export const POST = mockBillingRoute("POST /api/billing/mock/cancel", async (user) => {
  const now = new Date();
  const current = await loadEntitlement(user.clerkId);
  if (effectivePlan(current, now) !== "plus" || current?.status === "canceled") {
    return errorResponse("There's no subscription to cancel.", 409, "not_subscribed");
  }
  return mockCancel(user.clerkId, now);
});
