import { getAssistantUsage } from "@/server/assistant/usage";
import { resolveTimeZone } from "@/server/care/timezone";
import { withAuth, handleApiError, jsonResponse } from "@/server/http";
import { limitsFor } from "@/server/plan/limits";

/**
 * Today's assistant messages against the owner's plan's daily allowance, and
 * that plan's limits, so the usage card is drawn from them. ?timezone= sets
 * when "today" began.
 */
export const GET = withAuth(async ({ user }, request) => {
  try {
    const timeZone = resolveTimeZone(new URL(request.url).searchParams.get("timezone"), user.timezone);
    const usage = await getAssistantUsage(user.clerkId, timeZone);
    return jsonResponse({ usage, plan: usage.plan, limits: limitsFor(usage.plan) });
  } catch (err) {
    return handleApiError(err);
  }
});
