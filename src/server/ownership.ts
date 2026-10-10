// Who may touch what: every route that takes a pet, a document, an intake or a
// health entry checks it belongs to the signed-in owner here, and nowhere
// else. When pets are shared with a household (v2), this is the one place
// that learns about it.

import { and, eq, isNull } from "drizzle-orm";
import { db } from "./db";
import { petDocuments, petHealthEntries, petIntakes, pets } from "./db/schema";
import { ApiError } from "./http";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function notFound(what: string): ApiError {
  return new ApiError(404, "not_found", `${what} not found`);
}

/** The owner's pet, not deleted; null when it isn't theirs or doesn't exist. */
export async function findOwnedPet(userId: string, petId: string) {
  if (!UUID.test(petId)) return null;
  const [pet] = await db
    .select()
    .from(pets)
    .where(and(eq(pets.id, petId), eq(pets.userId, userId), isNull(pets.archivedAt)))
    .limit(1);
  return pet ?? null;
}

export async function requireOwnedPet(userId: string, petId: string) {
  const pet = await findOwnedPet(userId, petId);
  if (!pet) throw notFound("Pet");
  return pet;
}

export async function requireOwnedDocument(userId: string, documentId: string) {
  if (!UUID.test(documentId)) throw notFound("Document");
  const [doc] = await db
    .select()
    .from(petDocuments)
    .where(and(eq(petDocuments.id, documentId), eq(petDocuments.userId, userId)))
    .limit(1);
  if (!doc) throw notFound("Document");
  // A document of a pet that's been deleted goes with it.
  if (doc.petId && !(await findOwnedPet(userId, doc.petId))) throw notFound("Document");
  return doc;
}

export async function requireOwnedIntake(userId: string, intakeId: string) {
  if (!UUID.test(intakeId)) throw notFound("Intake");
  const [intake] = await db
    .select()
    .from(petIntakes)
    .where(and(eq(petIntakes.id, intakeId), eq(petIntakes.userId, userId)))
    .limit(1);
  if (!intake) throw notFound("Intake");
  return intake;
}

export async function requireOwnedHealthEntry(userId: string, petId: string, entryId: string) {
  await requireOwnedPet(userId, petId);
  if (!UUID.test(entryId)) throw notFound("Entry");
  const [entry] = await db
    .select()
    .from(petHealthEntries)
    .where(
      and(
        eq(petHealthEntries.id, entryId),
        eq(petHealthEntries.petId, petId),
        eq(petHealthEntries.userId, userId),
      ),
    )
    .limit(1);
  if (!entry) throw notFound("Entry");
  return entry;
}

/** A path segment counted from the end, 0 being the last ("/api/pets/<id>/health", 1 → the id). */
export function pathParam(request: Request, segmentsFromEnd: number): string {
  const segments = new URL(request.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[segments.length - 1 - segmentsFromEnd] ?? "");
}
