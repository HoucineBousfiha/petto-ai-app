import { eq, and, between, or } from "drizzle-orm";
import { db } from "@/server/db";
import { carePlans, careOccurrenceOverrides } from "@/server/db/schema";
import {
  withAuth,
  handleApiError,
  jsonResponse,
  errorResponse,
} from "@/server/http";
import { computeOccurrencesDueIn, classifyOccurrences } from "@/server/care/occurrences";
import type { CarePlan } from "@/server/care/types";

export const GET = withAuth(async ({ user }, request) => {
  try {
    const url = new URL(request.url);
    const petId = url.searchParams.get("petId");
    const startDate = url.searchParams.get("startDate");
    const endDate = url.searchParams.get("endDate");
    const classify = url.searchParams.get("classify") === "true";

    if (!petId || !startDate || !endDate) {
      return errorResponse("petId, startDate, and endDate are required", 400);
    }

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
      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      const nowTimeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

      const classified = classifyOccurrences(occurrences, todayStr, nowTimeStr);
      return jsonResponse({ ...classified, total: occurrences.length });
    }

    return jsonResponse({ occurrences });
  } catch (err) {
    return handleApiError(err);
  }
});
