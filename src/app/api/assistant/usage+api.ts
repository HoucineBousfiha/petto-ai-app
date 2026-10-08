import { getAssistantUsage } from "@/server/assistant/usage";
import { resolveTimeZone } from "@/server/care/timezone";
import { withAuth, handleApiError, jsonResponse } from "@/server/http";

/** Today's assistant messages against the daily allowance; ?timezone= sets when "today" began. */
export const GET = withAuth(async ({ user }, request) => {
  try {
    const timeZone = resolveTimeZone(new URL(request.url).searchParams.get("timezone"), user.timezone);
    return jsonResponse({ usage: await getAssistantUsage(user.clerkId, timeZone) });
  } catch (err) {
    return handleApiError(err);
  }
});
