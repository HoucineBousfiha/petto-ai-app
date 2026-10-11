// MOCK, development only: back to Free as if Plus had never been bought (the
// trial can be tried again). Disabled (404) unless ENABLE_MOCK_PURCHASES=true.
// Pets, plans and reminders are untouched.
import { mockBillingRoute } from "@/server/billing/mock-route";
import { mockReset } from "@/server/billing/mock-provider";

export const POST = mockBillingRoute("POST /api/billing/mock/reset", async (user) =>
  mockReset(user.clerkId, new Date()),
);
