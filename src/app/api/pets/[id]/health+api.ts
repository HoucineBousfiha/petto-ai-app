import { resolveTimeZone } from "@/server/care/timezone";
import { addHealthEntry, getHealthRecord, queueEntryReminder } from "@/server/health/records";
import { healthEntrySchema } from "@/server/health/types";
import { handleApiError, jsonResponse, requestLanguage, validateBody, withAuth } from "@/server/http";
import { pathParam, requireOwnedPet } from "@/server/ownership";

/** The pet's health record: entries and documents. */
export const GET = withAuth(async ({ user }, request) => {
  try {
    const pet = await requireOwnedPet(user.clerkId, pathParam(request, 1));
    return jsonResponse(await getHealthRecord(pet.id, user.clerkId));
  } catch (err) {
    return handleApiError(err);
  }
});

/** An entry the owner adds by hand; a date ahead gets its reminder by itself. */
export const POST = withAuth(async ({ user, body }, request) => {
  try {
    const pet = await requireOwnedPet(user.clerkId, pathParam(request, 1));
    const entry = validateBody(healthEntrySchema, body);
    const row = await addHealthEntry(pet.id, user.clerkId, entry);
    const timeZone = resolveTimeZone(new URL(request.url).searchParams.get("timezone"), user.timezone);
    await queueEntryReminder(row, timeZone, requestLanguage(request));
    return jsonResponse({ entry: row }, 201);
  } catch (err) {
    return handleApiError(err);
  }
});
