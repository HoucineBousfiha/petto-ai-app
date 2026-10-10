// Limits on the photos the app uploads to ImageKit (pet photos, the pet photo
// scan, photos sent to the assistant). Each is shrunk on the device first;
// vet documents have their own, larger limits (document-limits.ts). Keep it
// free of React Native imports.

/**
 * Photos are shrunk to this long edge before upload. Pets are shown at most
 * 960×1200 (sharp at 3x), and the assistant's model reads photos at about
 * 1568 px, so more is only bytes.
 */
export const PHOTO_MAX_EDGE = 1600;

/** JPEG quality after shrinking: no visible loss at this size. */
export const PHOTO_COMPRESS = 0.8;

/** A photo still bigger than this after shrinking isn't uploaded. */
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

/** The size to shrink a photo to (its long edge at most `maxEdge`), or null when it's small enough. */
export function photoResize(
  width: number,
  height: number,
  maxEdge = PHOTO_MAX_EDGE,
): { width: number } | { height: number } | null {
  if (!(width > 0) || !(height > 0)) return null;
  if (Math.max(width, height) <= maxEdge) return null;
  return width >= height ? { width: maxEdge } : { height: maxEdge };
}

/** Whether a photo of this many bytes may be uploaded; an unknown size is let through (the upload has its own limit). */
export function photoFits(sizeBytes: number | null | undefined, limit = MAX_PHOTO_BYTES): boolean {
  return sizeBytes == null || sizeBytes <= limit;
}
