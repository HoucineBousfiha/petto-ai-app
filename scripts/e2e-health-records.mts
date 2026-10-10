import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "../src/server/db";
import { users, pets, petDocuments, petIntakes, petHealthEntries, careSuggestions, carePlans } from "../src/server/db/schema";
import { inngest } from "../src/server/inngest/client";
import { submitIntake, confirmIntake } from "../src/server/health/intake";
import { getFileDetails } from "../src/server/imagekit";

const SAMPLES = process.argv[2];
const KEY = process.env.IMAGEKIT_PRIVATE_KEY!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const userId = `test_health_records_${Date.now()}`;
const log = (...a: unknown[]) => console.log("•", ...a);

async function until<T>(label: string, fn: () => Promise<T | null | undefined | false>, ms = 180_000): Promise<T> {
  const start = Date.now();
  while (Date.now() - start < ms) {
    const v = await fn();
    if (v) return v as T;
    await sleep(1500);
  }
  throw new Error(`timed out: ${label}`);
}

async function addDoc(file: string, mime: string) {
  const id = randomUUID();
  const ext = file.split(".").pop();
  const form = new FormData();
  form.append("file", new Blob([readFileSync(`${SAMPLES}/${file}`)], { type: mime }), file);
  form.append("fileName", `${id}.${ext}`);
  form.append("folder", "/pet-documents");
  form.append("isPrivateFile", "true");
  form.append("useUniqueFileName", "false");
  const res = await fetch("https://upload.imagekit.io/api/v1/files/upload", { method: "POST", headers: { Authorization: "Basic " + Buffer.from(KEY + ":").toString("base64") }, body: form });
  const up = (await res.json()) as { fileId: string; filePath: string; size: number };
  await db.insert(petDocuments).values({ id, userId, fileId: up.fileId, filePath: up.filePath, displayName: file, kind: mime === "application/pdf" ? "pdf" : "image", mimeType: mime, sizeBytes: up.size, status: "uploaded" });
  return { id, fileId: up.fileId };
}

await db.insert(users).values({ clerkId: userId, email: `${userId}@example.invalid`, timezone: "Europe/Paris", language: "fr" });
log("test user", userId);

const card = await addDoc("01-typed-vaccine-card.png", "image/png");
const note = await addDoc("04-handwritten-note.jpg", "image/jpeg");
const blurry = await addDoc("05-unreadable.jpg", "image/jpeg");

// ── Intake (Describe) ──
const intake = await submitIntake({ userId, source: "describe", language: "fr", timeZone: "Europe/Paris",
  input: { description: "Moka est une golden retriever de 2 ans, très joueuse, elle mange des croquettes deux fois par jour.", documentIds: [card.id, note.id, blurry.id] } });
await inngest.send({ name: "pet/intake.submitted", data: { intakeId: intake.id } });
log("intake submitted", intake.id);
const ready = await until("intake ready", async () => {
  const [r] = await db.select().from(petIntakes).where(eq(petIntakes.id, intake.id));
  return r.status === "ready" || r.status === "failed" ? r : null;
});
log("intake status:", ready.status, ready.errorCode ?? "");
const p = ready.proposal!;
log("documents:", p.documents.map((d) => `${d.displayName}=${d.status}${d.errorCode ? `(${d.errorCode})` : ""}`).join(", "));
log("profile:", Object.entries(p.profile).filter(([, f]) => f.value || f.options).map(([k, f]) => `${k}=${f.value}${f.changedFrom ? ` (was ${f.changedFrom})` : ""}${f.origin ? ` [${f.origin}]` : ""}`).join("; "));
log("health items:", p.health.length, p.health.map((h) => h.entry.kind).join(","));
log("reminders:", p.reminders.map((r) => `${r.title} ${r.date ?? r.dateOptions.join("|")}${r.preselected ? " ✓" : ""}`).join(" / "));
log("summary:", p.summary ? "yes" : "no", "| usage:", JSON.stringify({ calls: ready.usage?.calls.map((c) => `${c.purpose}:${c.model}:$${c.costUsd}`), total: ready.usage?.totalCostUsd }));

// Re-sending the same event is a no-op (idempotency on intakeId).
await inngest.send({ name: "pet/intake.submitted", data: { intakeId: intake.id } });

// ── Confirm on a test pet ──
const [pet] = await db.insert(pets).values({ userId, name: "Moka", species: "Dog" }).returning();
const confirmation = {
  healthItems: p.health.map((h) => ({ key: h.key, entry: h.entry })),
  reminders: p.reminders.map((r) => ({ key: r.key, title: r.title, date: r.date ?? r.dateOptions[0], times: r.times })),
};
log("confirmed:", await confirmIntake(ready, pet.id, confirmation), "| confirm again:", await confirmIntake(ready, pet.id, confirmation));
await inngest.send({ name: "pet/created", data: { petId: pet.id, userId, name: "Moka", intakeId: intake.id } });
await until("applied", async () => {
  const [r] = await db.select({ s: petIntakes.status }).from(petIntakes).where(eq(petIntakes.id, intake.id));
  return r.s === "applied";
});
const entries = await db.select().from(petHealthEntries).where(eq(petHealthEntries.petId, pet.id));
const sugg = await db.select().from(careSuggestions).where(and(eq(careSuggestions.petId, pet.id), eq(careSuggestions.source, "document")));
const linked = await db.select().from(petDocuments).where(eq(petDocuments.petId, pet.id));
log("applied: entries", entries.length, "| document suggestions", sugg.length, sugg.map((s) => `${s.title}@${s.startDate} ${JSON.stringify(s.timesOfDay)}`).join(" / "), "| docs linked", linked.length);

// Apply again: nothing doubles.
await inngest.send({ name: "pet/intake.confirmed", data: { intakeId: intake.id, userId, petId: pet.id } });
await sleep(6000);
const entries2 = await db.select().from(petHealthEntries).where(eq(petHealthEntries.petId, pet.id));
const sugg2 = await db.select().from(careSuggestions).where(and(eq(careSuggestions.petId, pet.id), eq(careSuggestions.source, "document")));
log("after re-apply: entries", entries2.length, "| suggestions", sugg2.length);

// ── Remove one document ──
await db.update(petDocuments).set({ status: "removing" }).where(eq(petDocuments.id, blurry.id));
await inngest.send({ name: "pet/document.removed", data: { documentId: blurry.id, userId } });
await until("doc removed", async () => (await db.select().from(petDocuments).where(eq(petDocuments.id, blurry.id))).length === 0);
log("removed doc: row gone, file:", (await getFileDetails(blurry.fileId)) ? "STILL THERE" : "gone");

// ── Delete the pet ──
await db.update(pets).set({ archivedAt: new Date() }).where(eq(pets.id, pet.id));
await inngest.send({ name: "pet/deleted", data: { petId: pet.id, userId, petName: "Moka" } });
await until("pet deleted", async () => (await db.select().from(pets).where(eq(pets.id, pet.id))).length === 0);
log("pet deleted: docs rows", (await db.select().from(petDocuments).where(eq(petDocuments.userId, userId))).length,
  "| entries", (await db.select().from(petHealthEntries).where(eq(petHealthEntries.userId, userId))).length,
  "| plans", (await db.select().from(carePlans).where(eq(carePlans.userId, userId))).length,
  "| files:", (await getFileDetails(card.fileId)) || (await getFileDetails(note.fileId)) ? "STILL THERE" : "gone");

// ── Delete the account, with a loose document still uploaded ──
const loose = await addDoc("03-invoice.pdf", "application/pdf");
await inngest.send({ name: "clerk/user.deleted", data: { id: userId } });
await until("user deleted", async () => (await db.select().from(users).where(eq(users.clerkId, userId))).length === 0);
log("account deleted: loose file", (await getFileDetails(loose.fileId)) ? "STILL THERE" : "gone",
  "| intakes", (await db.select().from(petIntakes).where(eq(petIntakes.userId, userId))).length);
process.exit(0);
