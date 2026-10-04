import { eq, and } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { careSuggestions, carePlans } from "@/server/db/schema";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
  errorResponse,
} from "@/server/http";
import { inngest } from "@/server/inngest/client";
import { resolveTimeZone, utcToZonedParts } from "@/server/care/timezone";
import { defaultRemindBefore } from "@/server/care/remind-before";
import type { CareType } from "@/server/care/types";

export const GET = withAuth(async ({ user }, request) => {
  try {
    const url = new URL(request.url);
    const petId = url.searchParams.get("petId");

    if (!petId) {
      return errorResponse("petId is required", 400);
    }

    const suggestions = await db
      .select()
      .from(careSuggestions)
      .where(
        and(
          eq(careSuggestions.petId, petId),
          eq(careSuggestions.userId, user.clerkId),
          eq(careSuggestions.status, "pending"),
        ),
      )
      .orderBy(careSuggestions.suggestedTime);

    return jsonResponse({ suggestions });
  } catch (err) {
    return handleApiError(err);
  }
});

const acceptSuggestionsSchema = z.object({
  petId: z.string().uuid(),
  selectedIds: z.array(z.string().uuid()).min(1),
  timezone: z.string().min(1).max(100),
  timeOverrides: z.record(z.string(), z.string().regex(/^\d{2}:\d{2}$/)).optional(),
});

export const POST = withAuth(async ({ user, body }) => {
  try {
    const data = validateBody(acceptSuggestionsSchema, body);
    // "Today" in the owner's zone; the server's own date can be a day off.
    const timezone = resolveTimeZone(data.timezone);
    const today = utcToZonedParts(new Date(), timezone).date;

    const suggestions = await db
      .select()
      .from(careSuggestions)
      .where(
        and(
          eq(careSuggestions.petId, data.petId),
          eq(careSuggestions.userId, user.clerkId),
          eq(careSuggestions.status, "pending"),
        ),
      );

    const selected = suggestions.filter((s) => data.selectedIds.includes(s.id));
    if (selected.length === 0) {
      return errorResponse("No valid suggestions found", 404);
    }

    const planRows = selected.map((s) => {
      const time: string = data.timeOverrides?.[s.id] ?? s.suggestedTime;
      return {
        petId: data.petId,
        userId: user.clerkId,
        type: s.type,
        title: s.title,
        timesOfDay: [time] as string[],
        timezone,
        repeatRule: s.repeatRule as {
          type: "once" | "daily" | "weekdays" | "interval";
          weekdays?: number[];
          intervalDays?: number;
        },
        startDate: today,
        extraDetails: (s.extraDetails ?? null) as Record<string, string> | null,
        remindBeforeMinutes: defaultRemindBefore(s.type as CareType, s.repeatRule),
        source: "suggestion" as const,
        isActive: true,
      };
    });

    const createdPlans = await db
      .insert(carePlans)
      .values(planRows)
      .returning();

    for (const s of selected) {
      await db
        .update(careSuggestions)
        .set({ status: "accepted" })
        .where(eq(careSuggestions.id, s.id));
    }

    const remaining = suggestions.filter(
      (s) => !data.selectedIds.includes(s.id),
    );
    for (const s of remaining) {
      await db
        .update(careSuggestions)
        .set({ status: "dismissed" })
        .where(eq(careSuggestions.id, s.id));
    }

    for (const plan of createdPlans) {
      try {
        await inngest.send({
          name: "care/plan.created",
          data: {
            planId: plan.id,
            petId: plan.petId,
            userId: user.clerkId,
            title: plan.title,
            type: plan.type,
          },
        });
      } catch (e) {
        console.error("[care/suggestions] Failed to send Inngest event:", e);
      }
    }

    return jsonResponse({ plans: createdPlans }, 201);
  } catch (err) {
    return handleApiError(err);
  }
});

export const DELETE = withAuth(async ({ user }, request) => {
  try {
    const url = new URL(request.url);
    const petId = url.searchParams.get("petId");

    if (!petId) {
      return errorResponse("petId is required", 400);
    }

    await db
      .update(careSuggestions)
      .set({ status: "dismissed" })
      .where(
        and(
          eq(careSuggestions.petId, petId),
          eq(careSuggestions.userId, user.clerkId),
          eq(careSuggestions.status, "pending"),
        ),
      );

    return jsonResponse({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
});
