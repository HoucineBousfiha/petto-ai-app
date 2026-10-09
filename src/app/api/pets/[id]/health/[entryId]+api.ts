import { resolveTimeZone } from "@/server/care/timezone";
import { todayIn } from "@/server/health/dates";
import { deleteHealthEntry, queueEntryReminder, updateHealthEntry } from "@/server/health/records";
import { healthEntrySchema } from "@/server/health/types";
import { handleApiError, jsonResponse, requestLanguage, validateBody, withAuth } from "@/server/http";
import { pathParam, requireOwnedHealthEntry } from "@/server/ownership";

export const PUT = withAuth(async ({ user, body }, request) => {
  try {
    const existing = await requireOwnedHealthEntry(user.clerkId, pathParam(request, 2), pathParam(request, 0));
    const entry = validateBody(healthEntrySchema, body);
    const result = await updateHealthEntry(existing, entry);
    // Its reminders follow its dates: new ones added, moved ones moved.
    const timeZone = resolveTimeZone(new URL(request.url).searchParams.get("timezone"), user.timezone);
    await queueEntryReminder(result.entry, timeZone, requestLanguage(request));
    return jsonResponse(result);
  } catch (err) {
    return handleApiError(err);
  }
});

export const DELETE = withAuth(async ({ user }, request) => {
  try {
    const existing = await requireOwnedHealthEntry(user.clerkId, pathParam(request, 2), pathParam(request, 0));
    const timeZone = resolveTimeZone(new URL(request.url).searchParams.get("timezone"), user.timezone);
    return jsonResponse(await deleteHealthEntry(existing, todayIn(timeZone)));
  } catch (err) {
    return handleApiError(err);
  }
});
