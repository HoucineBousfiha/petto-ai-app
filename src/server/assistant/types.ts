// The assistant chat's shapes, shared by the server and the app. Keep it free
// of server-only imports.
import type { CareType } from "../care/types";
import type { HealthEntryInput } from "../health/types";

/** A care activity the assistant offers to add to the pet's routine. */
export type AssistantSuggestion = {
  type: CareType;
  title: string;
  /** "HH:MM", in the owner's time zone. */
  timesOfDay: string[];
  repeatRule: {
    type: "once" | "daily" | "weekdays" | "interval";
    /** Sunday = 0. */
    weekdays?: number[];
    intervalDays?: number;
    /** "YYYY-MM-DD": its last day, for a course of medicine. */
    endDate?: string;
  };
  /** "YYYY-MM-DD": the day it starts, or its only day when it happens once. */
  startDate: string;
  /**
   * What it is for the health record, when it's health care: a vet visit, a
   * vaccination, a spay/neuter surgery or a medicine. Added, it goes in the
   * health record too, on the same reminder.
   */
  healthKind?: ActivityHealthKind;
};

export type ActivityHealthKind = "vet_visit" | "vaccination" | "spay_neuter" | "medication";

export type SuggestionStatus = "pending" | "added" | "dismissed";

/** One activity offered in a reply, with what the owner did with its card. */
export type OfferedActivity = AssistantSuggestion & {
  id: string;
  /** "pending" until the owner adds it or dismisses it. */
  status: SuggestionStatus;
  /** The plan it became once added. */
  planId?: string;
};

/**
 * An entry the assistant offers to add to the pet's health record (a vaccine,
 * a vet visit, an allergy…), shown as a card the owner adds or dismisses.
 */
export type OfferedHealthEntry = {
  id: string;
  entry: HealthEntryInput;
  status: SuggestionStatus;
  /** The health record entry it became once added. */
  entryId?: string;
};

export type AssistantMessageStatus = "pending" | "completed" | "failed";

export type AssistantMessage = {
  id: string;
  petId: string;
  role: "owner" | "assistant";
  content: string;
  /** A photo the owner sent with the message. */
  imageUrl: string | null;
  status: AssistantMessageStatus;
  /** The care activities offered under the reply, each its own card. */
  activities: OfferedActivity[];
  /** The health record entries offered under the reply, each its own card. */
  healthEntries: OfferedHealthEntry[];
  /** The reply offers the health record as a PDF: a card that downloads it. */
  healthReport: boolean;
  /** The reply answers a question about PETTO Plus: a card that opens the Plus page. */
  plusOffer: boolean;
  createdAt: string;
};

/** The owner's assistant messages today, against their plan's daily allowance. */
export type AssistantUsage = {
  used: number;
  limit: number;
  remaining: number;
  /**
   * The plan the limit comes from (src/server/plan/limits.ts): on Free the
   * usage card offers Plus. Spelled out, not imported: the database schema
   * imports this file, and the reminder path must never reach the plan code.
   */
  plan: "free" | "plus";
};
