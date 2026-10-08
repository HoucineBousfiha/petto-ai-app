import type { OfferedActivity } from "../assistant/types";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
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
    birthdate: text("birthdate"),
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
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("care_plans_pet_id_idx").on(t.petId),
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
    status: text("status").notNull(),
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
    repeatRule: jsonb("repeat_rule")
      .notNull()
      .$type<{
        type: "once" | "daily" | "weekdays" | "interval";
        weekdays?: number[];
        intervalDays?: number;
      }>(),
    extraDetails: jsonb("extra_details").$type<Record<string, string>>(),
    isPreselected: boolean("is_preselected").notNull().default(false),
    source: text("source").notNull().default("rules"),
    status: text("status").notNull().default("pending"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("care_suggestions_pet_idx").on(t.petId, t.status),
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
  },
  (t) => [
    uniqueIndex("push_tokens_token_idx").on(t.token),
    index("push_tokens_user_idx").on(t.userId),
  ],
);

// One row per reminder push. The unique reminder_key is the at-most-once guard
// for a reminder; status and tickets record what Expo/FCM did with it.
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

export const idempotencyKeys = pgTable("idempotency_keys", {
  key: text("key").primaryKey(),
  userId: text("user_id").notNull(),
  endpoint: text("endpoint").notNull(),
  responseStatus: text("response_status").notNull(),
  responseBody: jsonb("response_body").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
