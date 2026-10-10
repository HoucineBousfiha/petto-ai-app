import { eq, and, between, or } from "drizzle-orm";
import { db } from "@/server/db";
import { carePlans, careOccurrenceOverrides } from "@/server/db/schema";
import {
  withAuth,
  handleApiError,
  jsonResponse,
  errorResponse,
} from "@/server/http";
import { computeOccurrencesDueIn } from "@/server/care/occurrences";
import { CARRY_OVER_DAYS, classifyOccurrences } from "@/server/care/missed";
import { addDaysToDate } from "@/server/care/timezone";
import type { CarePlan } from "@/server/care/types";

export const GET = withAuth(async ({ user }, request) => {
  try {
    const url = new URL(request.url);
    const petId = url.searchParams.get("petId");
    const requestedStart = url.searchParams.get("startDate");
    const endDate = url.searchParams.get("endDate");
    const classify = url.searchParams.get("classify") === "true";

    // The server's time as the data is read: the app tells the server which
    // reminders it scheduled on the phone from data as of this moment.
    const asOf = new Date().toISOString();

    if (!petId || !requestedStart || !endDate) {
      return errorResponse("petId, startDate, and endDate are required", 400);
    }
    // Home's Overdue group carries medication and appointments over from the
    // days before, so it reads those days too.
    const startDate = classify ? addDaysToDate(requestedStart, -CARRY_OVER_DAYS) : requestedStart;

    const plans = await db
      .select()
      .from(carePlans)
      .where(
        and(
          eq(carePlans.petId, petId),
          eq(carePlans.userId, user.clerkId),
          eq(carePlans.isActive, true),
        ),
      );

    const overrides = await db
      .select()
      .from(careOccurrenceOverrides)
      .where(
        and(
          eq(careOccurrenceOverrides.petId, petId),
          eq(careOccurrenceOverrides.userId, user.clerkId),
          // Including those moved into the range from a slot outside it.
          or(
            between(careOccurrenceOverrides.occurrenceDate, startDate, endDate),
            between(careOccurrenceOverrides.rescheduledDate, startDate, endDate),
          ),
        ),
      );

    const occurrences = computeOccurrencesDueIn(
      plans as unknown as CarePlan[],
      startDate,
      endDate,
      overrides,
    );

    if (classify) {
      // Each in its plan's time zone, never the server's.
      const classified = classifyOccurrences(occurrences, new Date());
      return jsonResponse({ ...classified, total: occurrences.length, asOf });
    }

    return jsonResponse({ occurrences, asOf });
  } catch (err) {
    return handleApiError(err);
  }
});
