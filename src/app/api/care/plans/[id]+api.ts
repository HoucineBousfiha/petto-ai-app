import { eq, and } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db";
import { carePlans } from "@/server/db/schema";
import {
  withAuth,
  validateBody,
  handleApiError,
  jsonResponse,
  errorResponse,
} from "@/server/http";
import { inngest } from "@/server/inngest/client";
import { MAX_REMIND_BEFORE_MINUTES } from "@/server/care/remind-before";

const updatePlanSchema = z.object({
  title: z.string().min(1).max(100).optional(),
  description: z.string().max(500).nullable().optional(),
  timesOfDay: z.array(z.string().regex(/^\d{2}:\d{2}$/)).min(1).max(5).optional(),
  repeatRule: z.object({
    type: z.enum(["once", "daily", "weekdays", "interval"]),
    weekdays: z.array(z.number().min(0).max(6)).optional(),
    intervalDays: z.number().positive().optional(),
    endDate: z.string().optional(),
  }).optional(),
  extraDetails: z.record(z.string(), z.string()).nullable().optional(),
  // Null turns the heads-up off.
  remindBeforeMinutes: z.number().int().min(1).max(MAX_REMIND_BEFORE_MINUTES).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const PUT = withAuth(async ({ user, body }, request) => {
  try {
    const url = new URL(request.url);
    const id = url.pathname.split("/").pop()!;
    const data = validateBody(updatePlanSchema, body);

    const values: Record<string, unknown> = { updatedAt: new Date() };
    if (data.title !== undefined) values.title = data.title;
    if (data.description !== undefined) values.description = data.description;
    if (data.timesOfDay !== undefined) values.timesOfDay = data.timesOfDay;
    if (data.repeatRule !== undefined) values.repeatRule = data.repeatRule;
    if (data.extraDetails !== undefined) values.extraDetails = data.extraDetails;
    if (data.remindBeforeMinutes !== undefined) values.remindBeforeMinutes = data.remindBeforeMinutes;
    if (data.isActive !== undefined) values.isActive = data.isActive;

    const [updated] = await db
      .update(carePlans)
      .set(values)
      .where(and(eq(carePlans.id, id), eq(carePlans.userId, user.clerkId)))
      .returning();

    if (!updated) {
      return errorResponse("Care plan not found", 404);
    }

    try {
      await inngest.send({
        name: "care/plan.updated",
        data: {
          planId: updated.id,
          petId: updated.petId,
          userId: user.clerkId,
          updatedFields: Object.keys(data),
        },
      });
    } catch (e) {
      console.error("[care/plans] Failed to send Inngest event:", e);
    }

    return jsonResponse({ plan: updated });
  } catch (err) {
    return handleApiError(err);
  }
});

export const DELETE = withAuth(async ({ user }, request) => {
  try {
    const url = new URL(request.url);
    const id = url.pathname.split("/").pop()!;

    const [deleted] = await db
      .delete(carePlans)
      .where(and(eq(carePlans.id, id), eq(carePlans.userId, user.clerkId)))
      .returning({ id: carePlans.id, title: carePlans.title, petId: carePlans.petId });

    if (!deleted) {
      return errorResponse("Care plan not found", 404);
    }

    try {
      await inngest.send({
        name: "care/plan.deleted",
        data: {
          planId: deleted.id,
          petId: deleted.petId,
          userId: user.clerkId,
          title: deleted.title,
        },
      });
    } catch (e) {
      console.error("[care/plans] Failed to send Inngest event:", e);
    }

    return jsonResponse({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
});
