import { eq, and, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { careSuggestions, carePlans, petHealthEntries } from "@/server/db/schema";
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
  // Off when accepting one batch must leave the others pending (reminders
  // from documents). Document suggestions are never dismissed in passing.
  dismissRemaining: z.boolean().optional(),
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
      const override = data.timeOverrides?.[s.id];
      const times: string[] = override ? [override] : (s.timesOfDay ?? [s.suggestedTime]);
      return {
        petId: data.petId,
        userId: user.clerkId,
        type: s.type,
        title: s.title,
        timesOfDay: times,
        timezone,
        repeatRule: s.repeatRule as {
          type: "once" | "daily" | "weekdays" | "interval";
          weekdays?: number[];
          intervalDays?: number;
          endDate?: string;
        },
        // A suggestion with its own day (a vaccine due in March) starts then.
        startDate: s.startDate ?? today,
        extraDetails: (s.extraDetails ?? null) as Record<string, string> | null,
        remindBeforeMinutes: defaultRemindBefore(s.type as CareType, s.repeatRule),
        source: "suggestion" as const,
        // A reminder for a health record entry stays linked to it.
        healthEntryId: s.healthEntryId ?? null,
        isActive: true,
      };
    });

    // The starter routine the owner picked replaces the stand-in one set up
    // with the pet (source "default"), which would otherwise repeat its meals.
    if (selected.some((s) => s.source === "ai" || s.source === "rules")) {
      const replaced = await db
        .delete(carePlans)
        .where(
          and(
            eq(carePlans.petId, data.petId),
            eq(carePlans.userId, user.clerkId),
            eq(carePlans.source, "default"),
          ),
        )
        .returning({ id: carePlans.id, title: carePlans.title });
      if (replaced.length > 0) {
        // Cancels the reminders already planned for them.
        await inngest
          .send(
            replaced.map((p) => ({
              name: "care/plan.deleted",
              data: { planId: p.id, petId: data.petId, userId: user.clerkId, title: p.title },
            })),
          )
          .catch((e) => console.error("[care/suggestions] Failed to send Inngest event:", e));
      }
    }

    const createdPlans = await db
      .insert(carePlans)
      .values(planRows)
      .returning();

    for (const [i, s] of selected.entries()) {
      await db
        .update(careSuggestions)
        .set({ status: "accepted" })
        .where(eq(careSuggestions.id, s.id));
      // The health record entry it reminds of now shows its reminder.
      if (s.healthEntryId && createdPlans[i]) {
        await db
          .update(petHealthEntries)
          .set({ carePlanId: createdPlans[i].id, updatedAt: new Date() })
          .where(and(eq(petHealthEntries.id, s.healthEntryId), eq(petHealthEntries.userId, user.clerkId)));
      }
    }

    const remaining =
      data.dismissRemaining === false
        ? []
        : suggestions.filter((s) => !data.selectedIds.includes(s.id) && s.source !== "document");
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

    // Skipping the starter routine leaves reminders from documents alone.
    await db
      .update(careSuggestions)
      .set({ status: "dismissed" })
      .where(
        and(
          eq(careSuggestions.petId, petId),
          eq(careSuggestions.userId, user.clerkId),
          eq(careSuggestions.status, "pending"),
          ne(careSuggestions.source, "document"),
        ),
      );

    return jsonResponse({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
});
