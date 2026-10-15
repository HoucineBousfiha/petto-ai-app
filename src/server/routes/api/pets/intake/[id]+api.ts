import { intakeView } from "@/server/health/intake";
import { handleApiError, jsonResponse, withAuth } from "@/server/http";
import { pathParam, requireOwnedIntake } from "@/server/ownership";

/** What the review screen polls: progress while reading, then the proposal. */
export const GET = withAuth(async ({ user }, request) => {
  try {
    const intake = await requireOwnedIntake(user.clerkId, pathParam(request, 0));
    return jsonResponse(await intakeView(intake));
  } catch (err) {
    return handleApiError(err);
  }
});
