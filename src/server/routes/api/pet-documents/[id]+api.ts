import { inngest } from "@/server/inngest/client";
import { handleApiError, jsonResponse, withAuth } from "@/server/http";
import { pathParam, requireOwnedDocument } from "@/server/ownership";
import { markDocumentRemoving } from "@/server/health/records";

/** Removes a document: it disappears at once; remove-pet-document deletes the file and row. */
export const DELETE = withAuth(async ({ user }, request) => {
  try {
    const doc = await requireOwnedDocument(user.clerkId, pathParam(request, 0));
    await markDocumentRemoving(doc.id);
    await inngest.send({
      name: "pet/document.removed",
      data: { documentId: doc.id, userId: user.clerkId },
    });
    return jsonResponse({ success: true }, 202);
  } catch (err) {
    return handleApiError(err);
  }
});
