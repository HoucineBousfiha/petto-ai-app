// The health record's shapes, shared by the server and the app. Zod only: no
// server or React Native imports, so the app can import the types.

import { z } from "zod";
import type { AgeEstimate } from "@/utils/pet-age";
import type { SummaryBasis } from "./summary";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const isoDate = z.string().regex(DATE);
const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) => text(max).nullable().optional();
const optionalDate = isoDate.nullable().optional();

// ─── Health record entries ──────────────────────────────────────────────

export const HEALTH_KINDS = [
  "vaccination",
  "medication",
  "allergy",
  "condition",
  "vet_visit",
  "vet_contact",
  "microchip",
  "spay_neuter",
] as const;
export type HealthKind = (typeof HEALTH_KINDS)[number];

/**
 * One entry of the health record, by kind. Text is as the document or the
 * owner wrote it; dates are "YYYY-MM-DD". A medicine's instructions are the
 * document's own words, never rewritten.
 */
export const healthEntrySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("vaccination"),
    data: z.object({
      name: text(120).min(1),
      dateGiven: optionalDate,
      nextDue: optionalDate,
      clinic: optionalText(160),
    }),
  }),
  z.object({
    kind: z.literal("medication"),
    data: z.object({
      name: text(120).min(1),
      instructions: optionalText(500),
      startDate: optionalDate,
      endDate: optionalDate,
    }),
  }),
  z.object({
    kind: z.literal("allergy"),
    data: z.object({ name: text(120).min(1), notes: optionalText(500) }),
  }),
  z.object({
    kind: z.literal("condition"),
    data: z.object({ name: text(160).min(1), notes: optionalText(500) }),
  }),
  z.object({
    kind: z.literal("vet_visit"),
    data: z.object({
      date: optionalDate,
      clinic: optionalText(160),
      reason: optionalText(300),
      notes: optionalText(1000),
      followUpDate: optionalDate,
    }),
  }),
  z.object({
    kind: z.literal("vet_contact"),
    data: z.object({
      clinic: text(160).min(1),
      vetName: optionalText(120),
      phone: optionalText(40),
      address: optionalText(300),
    }),
  }),
  z.object({
    kind: z.literal("microchip"),
    data: z.object({ number: text(40).min(1) }),
  }),
  z.object({
    kind: z.literal("spay_neuter"),
    data: z.object({ status: z.enum(["yes", "no"]), date: optionalDate }),
  }),
]);

export type HealthEntryInput = z.infer<typeof healthEntrySchema>;
export type HealthEntryData = HealthEntryInput["data"];
export type HealthEntryOf<K extends HealthKind> = Extract<HealthEntryInput, { kind: K }>;

// ─── What the AI reads off one document ─────────────────────────────────

export const CONFIDENCE = ["high", "medium", "low"] as const;
export type Confidence = (typeof CONFIDENCE)[number];

/** How the document writes dates, judged from evidence on the page (a 25/03 can only be day first). */
export const DATE_ORDERS = ["DMY", "MDY", "YMD", "unknown"] as const;
export type DateOrder = (typeof DATE_ORDERS)[number];

// The model's answer is checked field by field, and anything off falls back to
// the cautious value rather than losing the whole document: a missing or odd
// confidence is "low" (so it's flagged "Please check"), an unknown date order
// is "unknown" (so the owner picks), a malformed entry in a list is dropped
// on its own. Nothing here can turn a wrong value into a trusted one.
const confidence = z.enum(CONFIDENCE).catch("low");
const where = z.string().nullable().catch(null);
const maybeText = z.string().nullable().catch(null);
const maybeNumber = z.number().nullable().catch(null);

/** A list whose malformed items are dropped one by one. */
function lenientList<T extends z.ZodTypeAny>(item: T) {
  return z
    .array(z.unknown())
    .catch([])
    .transform((items) =>
      items.flatMap((raw) => {
        const parsed = item.safeParse(raw);
        return parsed.success ? [parsed.data as z.output<T>] : [];
      }),
    );
}

// A date as the document has it. `raw` is copied exactly; the server parses it
// itself and only trusts `iso` when the two agree.
const documentDate = z
  .object({ raw: maybeText, iso: maybeText })
  .catch({ raw: null, iso: null });

const documentField = z
  .object({ value: maybeText, confidence, location: where })
  .catch({ value: null, confidence: "low", location: null });

const noDate = { raw: null, iso: null };

/**
 * The model's answer for one document. Deliberately has no place for a
 * diagnosis, an interpretation, a lab value or a dose of its own: only what is
 * written. Unknown keys are dropped.
 */
export const documentReadingSchema = z.object({
  readable: z.enum(["yes", "partly", "no"]).catch("partly"),
  documentType: z
    .enum(["vaccine_card", "vet_note", "invoice", "prescription", "lab_result", "other"])
    .catch("other"),
  dateOrder: z.enum(DATE_ORDERS).catch("unknown"),
  pet: z
    .object({
      name: documentField,
      species: documentField,
      breed: documentField,
      birthDate: z
        .object({ raw: maybeText, iso: maybeText, confidence, location: where })
        .catch({ ...noDate, confidence: "low", location: null }),
      sex: documentField,
      weight: z
        .object({
          value: maybeNumber,
          unit: z.enum(["kg", "lb", "g"]).nullable().catch(null),
          confidence,
          location: where,
        })
        .catch({ value: null, unit: null, confidence: "low", location: null }),
      microchip: documentField,
      spayNeuter: documentField,
    }),
  vaccinations: lenientList(
    z.object({
      name: z.string(),
      dateGiven: documentDate,
      nextDue: documentDate,
      clinic: maybeText,
      confidence,
      location: where,
    }),
  ),
  medications: lenientList(
    z.object({
      name: z.string(),
      instructionsAsWritten: maybeText,
      startDate: documentDate,
      timesPerDay: maybeNumber,
      everyNDays: maybeNumber,
      durationDays: maybeNumber,
      confidence,
      location: where,
    }),
  ),
  allergies: lenientList(z.object({ name: z.string(), confidence, location: where })),
  conditions: lenientList(z.object({ name: z.string(), confidence, location: where })),
  visits: lenientList(
    z.object({
      date: documentDate,
      clinic: maybeText,
      reason: maybeText,
      notesAsWritten: maybeText,
      followUpDate: documentDate,
      confidence,
      location: where,
    }),
  ),
  vetContact: z
    .object({
      clinic: maybeText,
      vetName: maybeText,
      phone: maybeText,
      address: maybeText,
      confidence,
      location: where,
    })
    .nullable()
    .catch(null),
  /** Lines copied exactly as written, so the server can check a medicine's instructions weren't rewritten. */
  verbatimLines: z.array(z.string()).catch([]),
  /** Parts that couldn't be read: "bottom half cut off", "handwritten dose illegible". */
  unreadableParts: z.array(z.string()).catch([]),
});

export type DocumentReading = z.infer<typeof documentReadingSchema>;
export type DocumentDate = z.infer<typeof documentDate>;

/**
 * Whether a document's reading is settled. A page that can't be read (blank,
 * too long, not a vet paper) stays as it is; one that failed on our side
 * (the answer didn't check out, the model declined, a network error) is read
 * again the next time the owner presses Continue.
 */
export function isSettledReading(status: string, errorCode: string | null): boolean {
  if (status === "read") return true;
  if (status !== "unreadable") return false;
  return !["invalid_output", "declined", "read_failed"].includes(errorCode ?? "");
}

/** What's saved on the document row: the validated reading. */
export type DocumentExtraction = DocumentReading;

// ─── The intake: input, proposal, confirmation ──────────────────────────

export const PROFILE_FIELDS = [
  "name",
  "species",
  "breed",
  "birthdate",
  "sex",
  "weightKg",
  "activityLevel",
  "diet",
  "allergies",
  "notes",
] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];
export type ProfileValues = Record<ProfileField, string>;

export const formFieldsSchema = z.object(
  Object.fromEntries(PROFILE_FIELDS.map((f) => [f, z.string().max(2000).optional()])) as Record<
    ProfileField,
    z.ZodOptional<z.ZodString>
  >,
);

/** "documents": vet documents added later to a pet that already exists (Health Records). */
export type IntakeSource = "describe" | "form" | "documents";

export type IntakeInput = {
  description?: string;
  fields?: Partial<ProfileValues>;
  routinePreferences?: Record<string, unknown>;
  photoUrl?: string;
  documentIds: string[];
  /** The owner's zone when they sent it: the routine drafted during the review counts days in it. */
  timezone?: string;
};

/** Where an item came from on a document. */
export type SourceRef = {
  documentId: string;
  confidence: Confidence;
  location: string | null;
};

export type ReviewReason =
  | "low_confidence"
  | "ambiguous_date"
  | "two_digit_year"
  | "date_mismatch"
  | "unreadable_parts"
  | "documents_disagree"
  | "not_verbatim"
  | "past_date"
  | "far_future"
  | "age_mismatch"
  | "implausible_date";

/** "typed": the owner filled it in the form; "described": read from their description (or photo). */
export type FieldOrigin = "typed" | "described" | "document";

export type ProposedField = {
  value: string;
  origin: FieldOrigin | null;
  source?: SourceRef;
  /** A document replaced a guess from the description: what it was. */
  changedFrom?: string;
  /** The owner typed one value and a document says another: both, for them to choose. */
  conflict?: { typed: string; document: string; source: SourceRef };
  /** Values the documents allow when they disagree, or a date could be read two ways. */
  options?: string[];
  /** Birth date only: the age the description estimated, when no date was stated. */
  estimate?: AgeEstimate;
  needsReview?: boolean;
  reviewReasons?: ReviewReason[];
};

export type ProposedHealthItem = {
  key: string;
  entry: HealthEntryInput;
  source: SourceRef | null;
  needsReview: boolean;
  reviewReasons: ReviewReason[];
  /** A date the document gave that couldn't be settled: as written, and the days it could be. */
  unsettledDates?: Record<string, { raw: string; options: string[] }>;
};

export type ReminderRepeat = {
  type: "once" | "daily" | "interval";
  intervalDays?: number;
  endDate?: string;
};

export type ProposedReminder = {
  key: string;
  /** The health item it reminds of. */
  healthItemKey: string | null;
  type: "appointment" | "medication";
  /** Written by the server in the owner's language, around the document's own name for it. */
  title: string;
  /** The day, or null while the document's date is ambiguous and the owner must pick from `dateOptions`. */
  date: string | null;
  dateOptions: string[];
  /** "HH:MM" times of day, in the owner's zone. A medicine's are PETTO's default slots: the owner checks them. */
  times: string[];
  repeat: ReminderRepeat;
  /** Shown on the activity: a medicine's instructions as written, the clinic. */
  details: Record<string, string>;
  source: SourceRef | null;
  needsReview: boolean;
  reviewReasons: ReviewReason[];
  /** Ticked on the review screen to begin with. */
  preselected: boolean;
};

export type IntakeDocumentStatus = {
  id: string;
  displayName: string;
  kind: "image" | "pdf";
  status: "uploaded" | "reading" | "read" | "unreadable" | "failed";
  errorCode: string | null;
};

/** How often a medicine is taken, as a document writes it, for the item with this key. */
export type MedicationSchedule = {
  key: string;
  timesPerDay: number | null;
  everyNDays: number | null;
  durationDays: number | null;
};

export type IntakeProposal = {
  profile: Record<ProfileField, ProposedField>;
  /** The warm summary written from a description; null for the form. */
  summary: string | null;
  health: ProposedHealthItem[];
  reminders: ProposedReminder[];
  /** Kept for propose-document-reminders; not shown. */
  medicationSchedules?: MedicationSchedule[];
  documents: IntakeDocumentStatus[];
  /** The description couldn't be read; the profile holds only what the documents gave. */
  descriptionFailed: boolean;
  /** The summary and the facts it was written from, to write it again if the confirmed profile differs. */
  summaryBasis?: SummaryBasis | null;
};

export const confirmationSchema = z.object({
  id: z.string().uuid(),
  healthItems: z
    .array(z.object({ key: z.string().max(80), entry: healthEntrySchema }))
    .max(100),
  reminders: z
    .array(
      z.object({
        key: z.string().max(80),
        title: z.string().trim().min(1).max(100),
        date: isoDate,
        times: z.array(z.string().regex(TIME)).min(1).max(4),
      }),
    )
    .max(30),
});

export type IntakeConfirmation = Omit<z.infer<typeof confirmationSchema>, "id">;

export type ModelCall = {
  model: string;
  purpose: "read_document" | "parse_description" | "rewrite_summary";
  documentId?: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
};

export type IntakeUsage = { calls: ModelCall[]; totalCostUsd: number };
