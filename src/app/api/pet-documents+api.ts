import { z } from "zod";
import { createUploadIntent } from "@/server/health/documents";
import { handleApiError, jsonResponse, validateBody, withAuth } from "@/server/http";

const intentSchema = z.object({
  name: z.string().max(255),
  mimeType: z.string().max(100),
  sizeBytes: z.number().int().positive(),
});

/** Reserves an upload: the row, the private file's name, and a signature for ImageKit. */
export const POST = withAuth(async ({ user, body }) => {
  try {
    const data = validateBody(intentSchema, body);
    const { document, upload } = await createUploadIntent(user.clerkId, data);
    return jsonResponse({ documentId: document.id, upload }, 201);
  } catch (err) {
    return handleApiError(err);
  }
});
