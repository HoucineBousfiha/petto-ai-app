// Limits on the vet documents an owner adds to a pet. Shared by the app (which
// checks before uploading and explains them) and the server (which enforces
// them). Keep it free of React Native imports.

/** Documents one pet can have. */
export const MAX_DOCUMENTS_PER_PET = 5;

/** The largest file the app uploads, after shrinking a photo on the device. */
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

/** PDFs longer than this aren't read: vet papers are a few pages. */
export const MAX_PDF_PAGES = 20;

/** Documents the AI reads for one owner in one day (their time zone). */
export const DAILY_DOCUMENT_READS = 20;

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

/** Why a file can't be added, before anything is uploaded; null when it can. */
export function checkDocumentFile(
  file: { mimeType?: string | null; sizeBytes?: number | null },
  alreadyAdded: number,
): "unsupported_type" | "too_large" | "too_many" | null {
  if (alreadyAdded >= MAX_DOCUMENTS_PER_PET) return "too_many";
  if (!isDocumentMimeType(file.mimeType)) return "unsupported_type";
  if (file.sizeBytes != null && file.sizeBytes > MAX_DOCUMENT_BYTES) return "too_large";
  return null;
}
