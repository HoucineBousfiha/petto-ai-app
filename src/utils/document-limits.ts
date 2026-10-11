// Limits on the vet documents an owner adds to a pet. Shared by the app (which
// checks before uploading and explains them) and the server (which enforces
// them). Keep it free of React Native imports. How many documents a pet holds
// and how many are read a day depend on the owner's plan: see
// src/server/plan/limits.ts.

import { PLAN_LIMITS } from "@/server/plan/limits";

/** The most documents any plan lets one pet have (Plus's). */
export const MAX_DOCUMENTS_ANY_PLAN = PLAN_LIMITS.plus.documentsPerPet;

/** The largest file the app uploads, after shrinking a photo on the device. */
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

/** PDFs longer than this aren't read: vet papers are a few pages. */
export const MAX_PDF_PAGES = 20;

/** Photos are shrunk on the device to this long edge before they're uploaded. */
export const DOCUMENT_PHOTO_MAX_EDGE = 2400;

export const DOCUMENT_MIME_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "application/pdf": "pdf",
} as const;

export type DocumentMimeType = keyof typeof DOCUMENT_MIME_TYPES;

export function isDocumentMimeType(value: unknown): value is DocumentMimeType {
  return typeof value === "string" && value in DOCUMENT_MIME_TYPES;
}

export function documentKind(mimeType: DocumentMimeType): "image" | "pdf" {
  return mimeType === "application/pdf" ? "pdf" : "image";
}

/** Why a file can't be added, before anything is uploaded; null when it can. `limit` is the plan's per pet. */
export function checkDocumentFile(
  file: { mimeType?: string | null; sizeBytes?: number | null },
  alreadyAdded: number,
  limit = MAX_DOCUMENTS_ANY_PLAN,
): "unsupported_type" | "too_large" | "too_many" | null {
  if (alreadyAdded >= limit) return "too_many";
  if (!isDocumentMimeType(file.mimeType)) return "unsupported_type";
  if (file.sizeBytes != null && file.sizeBytes > MAX_DOCUMENT_BYTES) return "too_large";
  return null;
}
