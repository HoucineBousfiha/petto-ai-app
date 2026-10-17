import type { OfferedActivity, OfferedHealthEntry } from "../assistant/types";
import type {
  DocumentExtraction,
  HealthEntryData,
  IntakeConfirmation,
  IntakeInput,
  IntakeProposal,
  IntakeUsage,
} from "../health/types";
import type { AgeEstimate } from "../../utils/pet-age";
import type { RoutineDraft } from "../care/routine-request";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  type AnyPgColumn,
  text,
  timestamp,
  numeric,
  primaryKey,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  clerkId: text("clerk_id").primaryKey(),
  email: text("email").notNull(),
  firstName: text("first_name"),
  lastName: text("last_name"),
  imageUrl: text("image_url"),
  timezone: text("timezone"),
  // The app's language ("en", "fr", "ar"), reported when a device registers for
  // reminders, so reminders are worded in it; null words them in English.
  language: text("language"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const pets = pgTable(
  "pets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    name: text("name").notNull(),
    species: text("species"),
    breed: text("breed"),
    // "YYYY-MM-DD", "YYYY-MM" or "YYYY", as precise as it was given. With an
    // age estimate it's the estimate's middle month, for the code that needs a date.
    birthdate: text("birthdate"),
    // An age the owner only estimated ("about 1 to 4 years"), kept as such so
    // the app never shows an invented birth date; null when the date is real.
    ageEstimate: jsonb("age_estimate").$type<AgeEstimate>(),
    sex: text("sex"),
    weightKg: numeric("weight_kg"),
    activityLevel: text("activity_level"),
    diet: text("diet"),
    allergies: text("allergies"),
    notes: text("notes"),
    aiSummary: text("ai_summary"),
    photoFileId: text("photo_file_id"),
    photoUrl: text("photo_url"),
    archivedAt: timestamp("archived_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("pets_user_id_idx").on(t.userId)],
);

export const petAiJobs = pgTable("pet_ai_jobs", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.clerkId, { onDelete: "cascade" }),
  description: text("description").notNull(),
  status: text("status").notNull().default("pending"),
  result: jsonb("result"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const carePlans = pgTable(
  "care_plans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    timesOfDay: jsonb("times_of_day").notNull().$type<string[]>(),
    timezone: text("timezone").notNull(),
    repeatRule: jsonb("repeat_rule")
      .notNull()
      .$type<{
        type: "once" | "daily" | "weekdays" | "interval";
        weekdays?: number[];
        intervalDays?: number;
        endDate?: string;
      }>(),
    startDate: text("start_date").notNull(),
    extraDetails: jsonb("extra_details").$type<Record<string, string>>(),
    // Minutes ahead of each occurrence to send a heads-up, on top of the
    // reminder at its time; null for none.
    remindBeforeMinutes: integer("remind_before_minutes"),
    // False sends no reminders for it at all: neither at its time nor a heads-up.
    // An edited occurrence can still turn its own back on.
    remindersEnabled: boolean("reminders_enabled").notNull().default(true),
    source: text("source").notNull().default("user"),
    // The health record entry it reminds of (a vaccination, its next dose, a
    // vet visit, its follow-up): one entry can have several.
    healthEntryId: uuid("health_entry_id").references((): AnyPgColumn => petHealthEntries.id, {
      onDelete: "set null",
    }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("care_plans_pet_id_idx").on(t.petId),
    index("care_plans_health_entry_idx").on(t.healthEntryId),
    index("care_plans_user_id_idx").on(t.userId),
    index("care_plans_active_idx").on(t.petId, t.isActive),
  ],
);

export const careOccurrenceOverrides = pgTable(
  "care_occurrence_overrides",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => carePlans.id, { onDelete: "cascade" }),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    occurrenceDate: text("occurrence_date").notNull(),
    occurrenceTime: text("occurrence_time").notNull(),
    status: text("status").notNull(),
    completedAt: timestamp("completed_at"),
    completedBy: text("completed_by"),
    rescheduledDate: text("rescheduled_date"),
    rescheduledTime: text("rescheduled_time"),
    snoozedUntil: text("snoozed_until"),
    notes: text("notes"),
    // This occurrence's own reminder settings, set by editing it; null follows
    // the plan. False turns off both its reminder and its heads-up.
    remindersEnabled: boolean("reminders_enabled"),
    // Its heads-up lead in minutes, 0 for none.
    remindBeforeMinutes: integer("remind_before_minutes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    // Set on every change: a phone's own reminders don't know about a change made after it synced.
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("overrides_plan_date_idx").on(t.planId, t.occurrenceDate),
    index("overrides_pet_date_idx").on(t.petId, t.occurrenceDate),
    uniqueIndex("overrides_unique_idx").on(
      t.planId,
      t.occurrenceDate,
      t.occurrenceTime,
    ),
  ],
);

export const careLogs = pgTable(
  "care_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    planId: uuid("plan_id"),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    // "completed", "skipped" or "missed" (written by mark-missed-care). A late
    // Done or Skip replaces "missed" in the same row.
    status: text("status").notNull(),
    // The occurrence's slot in its plan (not where an edit moved it): one row per
    // occurrence. Null on rows written before slots were recorded.
    occurrenceDate: text("occurrence_date"),
    occurrenceTime: text("occurrence_time"),
    // When it was due, in the plan's time zone.
    scheduledAt: timestamp("scheduled_at").notNull(),
    recordedAt: timestamp("recorded_at").defaultNow().notNull(),
    completedBy: text("completed_by"),
    notes: text("notes"),
    extraDetails: jsonb("extra_details").$type<Record<string, string>>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("care_logs_pet_id_idx").on(t.petId),
    index("care_logs_pet_date_idx").on(t.petId, t.scheduledAt),
    index("care_logs_user_id_idx").on(t.userId),
    uniqueIndex("care_logs_occurrence_idx").on(t.planId, t.occurrenceDate, t.occurrenceTime),
  ],
);

export const careSuggestions = pgTable(
  "care_suggestions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    suggestedTime: text("suggested_time").notNull(),
    // Every time of day for one that repeats several times a day (a pill at
    // 08:00 and 20:00); null means just suggested_time.
    timesOfDay: jsonb("times_of_day").$type<string[]>(),
    repeatRule: jsonb("repeat_rule")
      .notNull()
      .$type<{
        type: "once" | "daily" | "weekdays" | "interval";
        weekdays?: number[];
        intervalDays?: number;
        endDate?: string;
      }>(),
    extraDetails: jsonb("extra_details").$type<Record<string, string>>(),
    isPreselected: boolean("is_preselected").notNull().default(false),
    source: text("source").notNull().default("rules"),
    status: text("status").notNull().default("pending"),
    // The day the plan starts when accepted ("YYYY-MM-DD"); null starts it the
    // day it's accepted. A vaccine due in March starts in March.
    startDate: text("start_date"),
    // What proposed it, so a retried job proposes it once
    // ("<intakeId>:<reminderKey>", "entry:<entryId>").
    sourceKey: text("source_key"),
    // The health record entry it's for (a vaccine's next dose), linked to the
    // plan once accepted.
    healthEntryId: uuid("health_entry_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("care_suggestions_pet_idx").on(t.petId, t.status),
    uniqueIndex("care_suggestions_source_key_idx").on(t.sourceKey),
  ],
);

export const pushTokens = pgTable(
  "push_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    token: text("token").notNull(),
    platform: text("platform").notNull(),
    deviceName: text("device_name"),
    timezone: text("timezone"),
    lastSeenAt: timestamp("last_seen_at").defaultNow().notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    // The reminders this device scheduled on itself, so they fire offline: every
    // one due after `from` up to `until`, from care data as of `as_of`. The
    // server doesn't push those to it again (see local-coverage.ts).
    localRemindersFrom: timestamp("local_reminders_from"),
    localRemindersUntil: timestamp("local_reminders_until"),
    localRemindersAsOf: timestamp("local_reminders_as_of"),
  },
  (t) => [
    uniqueIndex("push_tokens_token_idx").on(t.token),
    index("push_tokens_user_idx").on(t.userId),
  ],
);

// One row per reminder push. The unique reminder_key is the at-most-once guard
// for a reminder; status and tickets record what Expo/FCM did with it. Status
// "local" means no push went out: every phone had scheduled it on itself.
export const careReminderDeliveries = pgTable(
  "care_reminder_deliveries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reminderKey: text("reminder_key").notNull(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => carePlans.id, { onDelete: "cascade" }),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    occurrenceDate: text("occurrence_date").notNull(),
    occurrenceTime: text("occurrence_time").notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    remindAt: timestamp("remind_at", { withTimezone: true }).notNull(),
    status: text("status").notNull(),
    title: text("title"),
    body: text("body"),
    tickets: jsonb("tickets").$type<
      {
        token: string;
        ticketId: string | null;
        status: "ok" | "error";
        error: string | null;
        receiptStatus?: "ok" | "error";
        receiptError?: string | null;
      }[]
    >(),
    error: text("error"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("care_reminder_deliveries_key_idx").on(t.reminderKey),
    index("care_reminder_deliveries_plan_idx").on(t.planId, t.occurrenceDate),
  ],
);

// The in-app notification history: one row per push the user was sent. Clearing
// a notification deletes its row; reading it sets read_at.
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    petId: uuid("pet_id").references(() => pets.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>(),
    // What produced the notification (for a care reminder, its reminder key), so
    // a retried send reuses the same row.
    dedupeKey: text("dedupe_key").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("notifications_dedupe_key_idx").on(t.dedupeKey),
    index("notifications_user_created_idx").on(t.userId, t.createdAt),
  ],
);

// The assistant chat, one conversation per pet. An assistant row starts
// "pending" while Inngest writes the reply, then turns "completed" or "failed".
export const assistantMessages = pgTable(
  "assistant_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    // "owner" or "assistant".
    role: text("role").notNull(),
    content: text("content").notNull().default(""),
    // A photo the owner sent with the message, in our ImageKit.
    imageUrl: text("image_url"),
    status: text("status").notNull().default("completed"),
    // The care activities the assistant offers under its reply, each shown as a
    // card the owner can add or dismiss; each keeps its own answer.
    activities: jsonb("activities").$type<OfferedActivity[]>().notNull().default([]),
    // The health record entries it offers the same way (a vaccine, a vet visit…).
    healthEntries: jsonb("health_entries").$type<OfferedHealthEntry[]>().notNull().default([]),
    // The reply offers the pet's health record as a PDF, shown as a download card.
    healthReport: boolean("health_report").notNull().default(false),
    // The reply answers a question about PETTO Plus, shown as a card that opens the Plus page.
    plusOffer: boolean("plus_offer").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("assistant_messages_pet_created_idx").on(t.petId, t.createdAt)],
);

// How many messages each owner sent the assistant on each day, for the daily
// allowance. Kept apart from the messages so clearing a chat doesn't reset it.
export const assistantUsage = pgTable(
  "assistant_usage",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    // The owner's date, "YYYY-MM-DD", in their time zone.
    day: text("day").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

// One per tap on Continue in the Add a pet flow: what the owner gave (their
// description or form answers, photo, documents) and, once the pet-intake job
// has read it all, the proposal they review. Nothing in it is live until they
// confirm; the pet is created then and pet_id set.
export const petIntakes = pgTable(
  "pet_intakes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    // Deleting the pet deletes its intake too: it holds what was read.
    petId: uuid("pet_id").references(() => pets.id, { onDelete: "cascade" }),
    // "describe" or "form".
    source: text("source").notNull(),
    input: jsonb("input").$type<IntakeInput>().notNull(),
    language: text("language").notNull().default("en"),
    // pending → reading → ready | failed; then confirmed → applied.
    status: text("status").notNull().default("pending"),
    proposal: jsonb("proposal").$type<IntakeProposal>(),
    // What the owner kept and edited on the review screen.
    confirmation: jsonb("confirmation").$type<IntakeConfirmation>(),
    // The starter routine written during the review (draft-intake-routine), for Create to save at once.
    routineDraft: jsonb("routine_draft").$type<RoutineDraft>(),
    // Tokens and estimated cost of every model call for this intake.
    usage: jsonb("usage").$type<IntakeUsage>(),
    errorCode: text("error_code"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("pet_intakes_user_idx").on(t.userId, t.createdAt),
    index("pet_intakes_pet_idx").on(t.petId),
  ],
);

// A vet document the owner uploaded: a private file in ImageKit's
// /pet-documents folder. Before the pet exists it belongs to its intake only.
export const petDocuments = pgTable(
  "pet_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    petId: uuid("pet_id").references(() => pets.id, { onDelete: "cascade" }),
    intakeId: uuid("intake_id").references(() => petIntakes.id, { onDelete: "set null" }),
    // ImageKit's id and path; null until the upload is checked.
    fileId: text("file_id"),
    filePath: text("file_path").notNull(),
    // The name the owner's file had, shown in the app.
    displayName: text("display_name").notNull(),
    // "image" or "pdf".
    kind: text("kind").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    // uploading → uploaded → reading → read | unreadable | failed.
    status: text("status").notNull().default("uploading"),
    extraction: jsonb("extraction").$type<DocumentExtraction>(),
    errorCode: text("error_code"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("pet_documents_pet_idx").on(t.petId),
    index("pet_documents_user_idx").on(t.userId, t.createdAt),
    index("pet_documents_intake_idx").on(t.intakeId),
  ],
);

// The pet's health record: vaccinations, medicines as written, allergies,
// conditions, vet visits, the vet's contact, microchip, spay/neuter. Rows come
// from a document the owner confirmed, or the owner typed them.
export const petHealthEntries = pgTable(
  "pet_health_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    data: jsonb("data").$type<HealthEntryData>().notNull(),
    // "document" (read by the AI, then confirmed) or "owner" (typed).
    origin: text("origin").notNull(),
    sourceDocumentId: uuid("source_document_id").references(() => petDocuments.id, {
      onDelete: "set null",
    }),
    confidence: text("confidence"),
    // Where on the document it was found ("top table, row 2").
    location: text("location"),
    needsReview: boolean("needs_review").notNull().default(false),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    // The care plan reminding of it (a vaccine's next dose), once accepted.
    carePlanId: uuid("care_plan_id").references(() => carePlans.id, { onDelete: "set null" }),
    // The intake and proposal item it came from, so a retried job writes it once.
    intakeId: uuid("intake_id"),
    itemKey: text("item_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("pet_health_entries_pet_idx").on(t.petId, t.kind),
    uniqueIndex("pet_health_entries_intake_item_idx").on(t.intakeId, t.itemKey),
  ],
);

// How many documents each owner had read on each day, for the daily cap.
export const documentReadingUsage = pgTable(
  "document_reading_usage",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    // The owner's date, "YYYY-MM-DD", in their time zone.
    day: text("day").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

export const idempotencyKeys = pgTable("idempotency_keys", {
  key: text("key").primaryKey(),
  userId: text("user_id").notNull(),
  endpoint: text("endpoint").notNull(),
  responseStatus: text("response_status").notNull(),
  responseBody: jsonb("response_body").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// A health record exported as a PDF. The build-health-report job writes the
// finished document (HTML in the owner's language); the app turns it into a
// PDF on the device and hands it to the share sheet. Kept a day, then deleted.
export const healthReports = pgTable(
  "health_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    petId: uuid("pet_id")
      .notNull()
      .references(() => pets.id, { onDelete: "cascade" }),
    language: text("language").notNull(),
    // pending → ready, or failed.
    status: text("status").notNull().default("pending"),
    html: text("html"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("health_reports_user_created_idx").on(t.userId, t.createdAt)],
);

// The owner's plan (Free or Plus), one row per owner. Written only by the
// apply-billing-event job, from normalized billing events; routes read it.
// No row means Free. See src/server/plan/limits.ts for what each plan allows
// and docs/billing.md for the flow.
export const ownerEntitlements = pgTable(
  "owner_entitlements",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    // "free" | "plus"
    plan: text("plan").$type<"free" | "plus">().notNull().default("free"),
    // "monthly" | "annual", null on Free.
    period: text("period").$type<"monthly" | "annual">(),
    // "active" | "trialing" | "canceled" (Plus until the period ends) | "expired"
    status: text("status").$type<"active" | "trialing" | "canceled" | "expired">().notNull().default("expired"),
    trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    // The annual trial is offered once per owner.
    hasUsedTrial: boolean("has_used_trial").notNull().default(false),
    // Where the last change came from: "mock" now, the provider's name later.
    source: text("source").notNull().default("mock"),
    // When the last applied event happened: older events arriving late are ignored.
    lastEventAt: timestamp("last_event_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("owner_entitlements_status_idx").on(t.status, t.currentPeriodEnd)],
);

// Every billing event, normalized (src/server/billing/events.ts): the audit
// trail, and the guard that applies each event once (its id is unique). A
// route that emits an event writes it here first, unapplied, so the app can
// tell the change is on its way (`pending`); the job marks it applied.
export const billingEvents = pgTable(
  "billing_events",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.clerkId, { onDelete: "cascade" }),
    type: text("type").notNull(),
    payload: jsonb("payload").notNull(),
    // "applied", or "ignored:<reason>" (stale, trial already used…). Null until applied.
    outcome: text("outcome"),
    receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
  },
  (t) => [index("billing_events_user_received_idx").on(t.userId, t.receivedAt)],
);
