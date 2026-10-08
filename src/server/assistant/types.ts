// The assistant chat's shapes, shared by the server and the app. Keep it free
// of server-only imports.
import type { CareType } from "../care/types";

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
  };
  /** "YYYY-MM-DD": the day it starts, or its only day when it happens once. */
  startDate: string;
};

export type SuggestionStatus = "pending" | "added" | "dismissed";

/** One activity offered in a reply, with what the owner did with its card. */
export type OfferedActivity = AssistantSuggestion & {
  id: string;
  /** "pending" until the owner adds it or dismisses it. */
  status: SuggestionStatus;
  /** The plan it became once added. */
  planId?: string;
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
  createdAt: string;
};

/** The owner's assistant messages today, against the free plan's daily allowance. */
export type AssistantUsage = {
  used: number;
  limit: number;
  remaining: number;
};
