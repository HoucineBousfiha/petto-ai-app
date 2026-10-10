import { z } from "zod";
import { completeUpload, documentView } from "@/server/health/documents";
import { handleApiError, jsonResponse, validateBody, withAuth } from "@/server/http";
import { pathParam, requireOwnedDocument } from "@/server/ownership";

const completeSchema = z.object({ fileId: z.string().min(1).max(100) });

/** The app reports its upload; the server checks the file before keeping it. */
export const POST = withAuth(async ({ user, body }, request) => {
  try {
    const { fileId } = validateBody(completeSchema, body);
    const doc = await requireOwnedDocument(user.clerkId, pathParam(request, 1));
    const done = await completeUpload(doc, fileId);
    return jsonResponse({ document: documentView(done) });
  } catch (err) {
    return handleApiError(err);
  }
});
