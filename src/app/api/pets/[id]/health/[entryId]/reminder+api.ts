import { suggestReminderFor } from "@/server/health/records";
import { resolveTimeZone } from "@/server/care/timezone";
import { handleApiError, jsonResponse, requestLanguage, withAuth } from "@/server/http";
import { pathParam, requireOwnedHealthEntry } from "@/server/ownership";

/**
 * "Remind me" on a vaccine's next dose or a follow-up: a pending suggestion
 * the app then accepts through POST /api/care/suggestions, like any other.
 */
export const POST = withAuth(async ({ user }, request) => {
  try {
    const existing = await requireOwnedHealthEntry(user.clerkId, pathParam(request, 3), pathParam(request, 1));
    const timeZone = resolveTimeZone(new URL(request.url).searchParams.get("timezone"), user.timezone);
    return jsonResponse(await suggestReminderFor(existing, timeZone, requestLanguage(request)), 201);
  } catch (err) {
    return handleApiError(err);
  }
});
