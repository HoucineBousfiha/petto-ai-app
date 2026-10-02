import { eq, and } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { carePlans, careOccurrenceOverrides } from "@/server/db/schema";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
  errorResponse,
} from "@/server/http";
import { inngest } from "@/server/inngest/client";

const actionSchema = z.object({
  planId: z.string().uuid(),
  occurrenceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  occurrenceTime: z.string().regex(/^\d{2}:\d{2}$/),
  action: z.enum(["completed", "skipped", "snoozed", "rescheduled"]),
  rescheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  rescheduledTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  snoozedUntil: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  notes: z.string().max(500).optional(),
});

export const POST = withAuth(async ({ user, body }) => {
  try {
    const data = validateBody(actionSchema, body);

    const [plan] = await db
      .select()
      .from(carePlans)
      .where(
        and(eq(carePlans.id, data.planId), eq(carePlans.userId, user.clerkId)),
      );

    if (!plan) {
      return errorResponse("Care plan not found", 404);
    }

    const [override] = await db
      .insert(careOccurrenceOverrides)
      .values({
        planId: data.planId,
        petId: plan.petId,
        userId: user.clerkId,
        occurrenceDate: data.occurrenceDate,
        occurrenceTime: data.occurrenceTime,
        status: data.action,
        completedAt: data.action === "completed" ? new Date() : null,
        completedBy: data.action === "completed" ? user.clerkId : null,
        rescheduledDate: data.rescheduledDate ?? null,
        rescheduledTime: data.rescheduledTime ?? null,
        snoozedUntil: data.snoozedUntil ?? null,
        notes: data.notes ?? null,
      })
      .onConflictDoUpdate({
        target: [
          careOccurrenceOverrides.planId,
          careOccurrenceOverrides.occurrenceDate,
          careOccurrenceOverrides.occurrenceTime,
        ],
        set: {
          status: data.action,
          completedAt: data.action === "completed" ? new Date() : null,
          completedBy: data.action === "completed" ? user.clerkId : null,
          rescheduledDate: data.rescheduledDate ?? null,
          rescheduledTime: data.rescheduledTime ?? null,
          snoozedUntil: data.snoozedUntil ?? null,
          notes: data.notes ?? null,
        },
      })
      .returning();

    try {
      await inngest.send({
        name: "care/occurrence.acted",
        data: {
          planId: data.planId,
          petId: plan.petId,
          userId: user.clerkId,
          action: data.action,
          occurrenceDate: data.occurrenceDate,
          occurrenceTime: data.occurrenceTime,
          planTitle: plan.title,
          planType: plan.type,
          extraDetails: plan.extraDetails as Record<string, string> | null,
          rescheduledDate: data.rescheduledDate,
          rescheduledTime: data.rescheduledTime,
          snoozedUntil: data.snoozedUntil,
          notes: data.notes,
        },
      });
    } catch (e) {
      console.error("[care/action] Failed to send Inngest event:", e);
    }

    return jsonResponse({ override });
  } catch (err) {
    return handleApiError(err);
  }
});
