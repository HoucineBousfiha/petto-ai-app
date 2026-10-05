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
import { defaultRemindBefore, MAX_REMIND_BEFORE_MINUTES } from "@/server/care/remind-before";

const createPlanSchema = z.object({
  petId: z.string().uuid(),
  type: z.enum(["feeding", "medication", "exercise", "grooming", "appointment", "custom"]),
  title: z.string().min(1).max(100),
  description: z.string().max(500).nullable().optional(),
  timesOfDay: z.array(z.string().regex(/^\d{2}:\d{2}$/)).min(1).max(5),
  timezone: z.string().min(1).max(100),
  repeatRule: z.object({
    type: z.enum(["once", "daily", "weekdays", "interval"]),
    weekdays: z.array(z.number().min(0).max(6)).optional(),
    intervalDays: z.number().positive().optional(),
    endDate: z.string().optional(),
  }),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  extraDetails: z.record(z.string(), z.string()).nullable().optional(),
  // Null for no heads-up; left out, the activity gets its type's default.
  remindBeforeMinutes: z.number().int().min(1).max(MAX_REMIND_BEFORE_MINUTES).nullable().optional(),
  // False for no reminders at all; left out, it has them.
  remindersEnabled: z.boolean().optional(),
  source: z.enum(["user", "ai", "suggestion"]).optional(),
});

export const GET = withAuth(async ({ user }, request) => {
  try {
    const url = new URL(request.url);
    const petId = url.searchParams.get("petId");

    if (!petId) {
      return errorResponse("petId is required", 400);
    }

    const plans = await db
      .select()
      .from(carePlans)
      .where(
        and(
          eq(carePlans.petId, petId),
          eq(carePlans.userId, user.clerkId),
        ),
      )
      .orderBy(carePlans.createdAt);

    return jsonResponse({ plans });
  } catch (err) {
    return handleApiError(err);
  }
});

export const POST = withAuth(async ({ user, body }) => {
  try {
    const data = validateBody(createPlanSchema, body);

    const [plan] = await db
      .insert(carePlans)
      .values({
        petId: data.petId,
        userId: user.clerkId,
        type: data.type,
        title: data.title,
        description: data.description ?? null,
        timesOfDay: data.timesOfDay,
        timezone: data.timezone,
        repeatRule: data.repeatRule,
        startDate: data.startDate,
        extraDetails: data.extraDetails ?? null,
        remindBeforeMinutes:
          data.remindBeforeMinutes === undefined
            ? defaultRemindBefore(data.type, data.repeatRule)
            : data.remindBeforeMinutes,
        remindersEnabled: data.remindersEnabled ?? true,
        source: data.source ?? "user",
      })
      .returning();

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
      console.error("[care/plans] Failed to send Inngest event:", e);
    }

    return jsonResponse({ plan }, 201);
  } catch (err) {
    return handleApiError(err);
  }
});
