// MOCK: no payment is taken. Disabled (404) unless ENABLE_MOCK_PURCHASES=true.
import { z } from "zod";
import { mockBillingRoute } from "@/server/billing/mock-route";
import { canMockPurchase, mockPurchase } from "@/server/billing/mock-provider";
import { errorResponse, validateBody } from "@/server/http";
import { loadEntitlement } from "@/server/plan/entitlement";
import { effectivePlan } from "@/server/plan/limits";

const subscribeSchema = z.object({ period: z.enum(["monthly", "annual"]) });

/**
 * A pretend purchase of Plus. Annual starts the 7-day trial if the owner has
 * never had it, otherwise it's active at once; monthly is active for a month.
 * Answers 202 with the event id; the app polls GET /api/billing/entitlement
 * until `pending` clears.
 */
export const POST = mockBillingRoute("POST /api/billing/mock/subscribe", async (user, body) => {
  const { period } = validateBody(subscribeSchema, body);
  const now = new Date();
  const current = await loadEntitlement(user.clerkId);
  if (!canMockPurchase(current, effectivePlan(current, now))) {
    return errorResponse("You already have PETTO Plus.", 409, "already_plus");
  }
  return mockPurchase({ userId: user.clerkId, period, current, now });
});
