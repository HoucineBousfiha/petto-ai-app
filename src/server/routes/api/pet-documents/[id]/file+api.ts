import { documentFileUrl } from "@/server/health/documents";
import { handleApiError, jsonResponse, withAuth } from "@/server/http";
import { pathParam, requireOwnedDocument } from "@/server/ownership";

/** A short-lived link to the original, for its owner only. */
export const GET = withAuth(async ({ user }, request) => {
  try {
    const doc = await requireOwnedDocument(user.clerkId, pathParam(request, 1));
    return jsonResponse({ url: documentFileUrl(doc), kind: doc.kind, displayName: doc.displayName });
  } catch (err) {
    return handleApiError(err);
  }
});
