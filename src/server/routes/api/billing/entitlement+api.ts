import { resolveTimeZone } from "@/server/care/timezone";
import { handleApiError, jsonResponse, withAuth } from "@/server/http";
import { entitlementView } from "@/server/plan/entitlement";

/**
 * The owner's plan as the server sees it: plan, status, period, dates, the
 * plan's limits, today's usage (?timezone= sets when today began), and
 * `pending` while a submitted change isn't applied yet. Read only: changes
 * go through Inngest (apply-billing-event).
 */
export const GET = withAuth(async ({ user }, request) => {
  try {
    const timeZone = resolveTimeZone(new URL(request.url).searchParams.get("timezone"), user.timezone);
    return jsonResponse({ entitlement: await entitlementView(user.clerkId, timeZone) });
  } catch (err) {
    return handleApiError(err);
  }
});
