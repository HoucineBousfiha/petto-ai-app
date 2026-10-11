// The owner's vet documents: private files in ImageKit, rows in pet_documents.
//
// Upload: the app asks for an upload (a row and a file name are reserved, and
// it gets a signature), uploads straight to ImageKit as a private file, then
// reports the file id. The server checks the file itself (where it went, that
// it's private, its size and type) before keeping it. Files are only ever
// shown through short-lived signed links, to their owner.

import { randomUUID } from "crypto";
import { and, eq } from "drizzle-orm";
import { db } from "../db";
import { petDocuments } from "../db/schema";
import { ApiError } from "../http";
import {
  deleteFromImageKit,
  DOCUMENTS_FOLDER,
  getAuthParams,
  getFileDetails,
  signedFileUrl,
} from "../imagekit";
import { countLooseDocuments } from "./caps";
import {
  checkDocumentFile,
  documentKind,
  DOCUMENT_MIME_TYPES,
  isDocumentMimeType,
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENTS_ANY_PLAN,
  type DocumentMimeType,
} from "@/utils/document-limits";

export type DocumentRow = typeof petDocuments.$inferSelect;

/** Uploaded documents waiting for a pet, across Add a pet attempts: enough for a retry or two. */
const MAX_LOOSE_DOCUMENTS = MAX_DOCUMENTS_ANY_PLAN * 3;

/** How long the app's links to a document work. */
const VIEW_SECONDS = 15 * 60;

/** HEIC and HEIF are one family; so are JPEG's two spellings. */
function sameFileType(declared: string, actual: string): boolean {
  const family = (mime: string) => (mime === "image/heif" ? "image/heic" : mime === "image/jpg" ? "image/jpeg" : mime);
  return family(declared) === family(actual);
}

/** The file name the owner sees: theirs, tidied; never used as a path. */
function displayName(name: string, mimeType: DocumentMimeType): string {
  const tidy = name.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 120);
  return tidy || `document.${DOCUMENT_MIME_TYPES[mimeType]}`;
}

export async function createUploadIntent(
  userId: string,
  file: { name: string; mimeType: string; sizeBytes: number },
) {
  const problem = checkDocumentFile(file, 0);
  if (problem === "unsupported_type") {
    throw new ApiError(422, "unsupported_type", "Only photos and PDF files can be added.");
  }
  if (problem === "too_large") {
    throw new ApiError(422, "too_large", `Files can be up to ${MAX_DOCUMENT_BYTES / 1024 / 1024} MB.`);
  }
  if ((await countLooseDocuments(userId)) >= MAX_LOOSE_DOCUMENTS) {
    throw new ApiError(422, "too_many", `A pet can have up to ${MAX_DOCUMENTS_ANY_PLAN} documents.`);
  }

  const mimeType = file.mimeType as DocumentMimeType;
  const id = randomUUID();
  // Named after the row, so an upload the app never reports can still be found and deleted.
  const fileName = `${id}.${DOCUMENT_MIME_TYPES[mimeType]}`;
  const [doc] = await db
    .insert(petDocuments)
    .values({
      id,
      userId,
      filePath: `${DOCUMENTS_FOLDER}/${fileName}`,
      displayName: displayName(file.name, mimeType),
      kind: documentKind(mimeType),
      mimeType,
      sizeBytes: file.sizeBytes,
      status: "uploading",
    })
    .returning();

  return {
    document: doc,
    upload: { ...getAuthParams(), fileName, folder: DOCUMENTS_FOLDER },
  };
}

/** Checks the uploaded file is the one reserved, private, and within limits; else deletes it. */
export async function completeUpload(doc: DocumentRow, fileId: string): Promise<DocumentRow> {
  if (doc.status !== "uploading") {
    if (doc.fileId === fileId && doc.status === "uploaded") return doc;
    throw new ApiError(409, "already_uploaded", "This document was already uploaded.");
  }

  const details = await getFileDetails(fileId);
  const problem = !details
    ? "missing"
    : details.filePath !== doc.filePath
      ? "wrong_path"
      : !details.isPrivateFile
        ? "not_private"
        : details.size > MAX_DOCUMENT_BYTES
          ? "too_large"
          : !isDocumentMimeType(details.mime) || !sameFileType(doc.mimeType, details.mime)
            ? "unsupported_type"
            : null;

  if (problem) {
    // Never keep a file that isn't what was reserved, wherever it landed.
    if (details && problem !== "wrong_path") await deleteFromImageKit(fileId).catch(() => {});
    await db
      .update(petDocuments)
      .set({ status: "failed", errorCode: problem, updatedAt: new Date() })
      .where(eq(petDocuments.id, doc.id));
    throw new ApiError(422, problem === "too_large" ? "too_large" : "invalid_file", "This file couldn't be added.");
  }

  const [updated] = await db
    .update(petDocuments)
    .set({ status: "uploaded", fileId, sizeBytes: details!.size, errorCode: null, updatedAt: new Date() })
    .where(and(eq(petDocuments.id, doc.id), eq(petDocuments.status, "uploading")))
    .returning();
  return updated ?? doc;
}

/** What the app shows for a document: no file path, and links that expire. */
export function documentView(doc: DocumentRow) {
  const viewable = !!doc.fileId && doc.status !== "uploading" && doc.status !== "removing";
  return {
    id: doc.id,
    petId: doc.petId,
    displayName: doc.displayName,
    kind: doc.kind as "image" | "pdf",
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    status: doc.status,
    errorCode: doc.errorCode,
    createdAt: doc.createdAt,
    thumbnailUrl:
      viewable && doc.kind === "image"
        ? signedFileUrl(doc.filePath, VIEW_SECONDS, "w-240,h-240,c-at_max,f-jpg,q-75")
        : null,
  };
}

export type DocumentView = ReturnType<typeof documentView>;

/** A link to the original, for viewing it next to what was read from it. */
export function documentFileUrl(doc: DocumentRow): string {
  if (!doc.fileId) throw new ApiError(409, "not_uploaded", "This document isn't uploaded yet.");
  // Photos come as a sharp JPEG any phone can show (HEIC included); PDFs as they are.
  return doc.kind === "image"
    ? signedFileUrl(doc.filePath, VIEW_SECONDS, "w-2400,h-2400,c-at_max,f-jpg,q-85")
    : signedFileUrl(doc.filePath, VIEW_SECONDS);
}
