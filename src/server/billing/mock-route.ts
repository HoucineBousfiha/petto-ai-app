// MOCK BILLING ROUTES' shared shape. Each answers 404 (as if it didn't exist)
// unless ENABLE_MOCK_PURCHASES=true, so they can't work in production by
// accident; requires an Idempotency-Key, so a retried tap emits one event;
// and only emits the event and answers 202: the apply-billing-event job
// changes the plan.

import type { AuthenticatedUser } from "../auth";
import { errorResponse, handleApiError, jsonResponse, withAuth } from "../http";
import { IDEMPOTENCY_HEADER, isValidIdempotencyKey, runIdempotent } from "../idempotency-core";
import { idempotencyStore } from "../idempotency";
import { mockPurchasesEnabled } from "../plan/entitlement";
import { emitBillingEvent } from "./emit";
import type { BillingEvent } from "./events";

export function mockBillingRoute(
  endpoint: string,
  makeEvent: (user: AuthenticatedUser, body: unknown) => Promise<BillingEvent | Response>,
) {
  const handler = withAuth(async ({ user, body }, request) => {
    const key = request.headers.get(IDEMPOTENCY_HEADER);
    if (!key || !isValidIdempotencyKey(key)) {
      return errorResponse("An Idempotency-Key header is required", 400, "validation_error");
    }
    try {
      return await runIdempotent(idempotencyStore, key, user.clerkId, endpoint, async () => {
        try {
          const made = await makeEvent(user, body);
          if (made instanceof Response) return made;
          await emitBillingEvent(made);
          return jsonResponse({ eventId: made.id, type: made.type, mock: true }, 202);
        } catch (err) {
          return handleApiError(err);
        }
      });
    } catch (err) {
      return handleApiError(err);
    }
  });

  return (request: Request) =>
    mockPurchasesEnabled() ? handler(request) : Promise.resolve(errorResponse("Not found", 404));
}
