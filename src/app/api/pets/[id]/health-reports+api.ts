import { and, eq, lt } from "drizzle-orm";
import { db } from "@/server/db";
import { healthReports } from "@/server/db/schema";
import { resolveTimeZone } from "@/server/care/timezone";
import { inngest } from "@/server/inngest/client";
import { ApiError, handleApiError, jsonResponse, requestLanguage, withAuth } from "@/server/http";
import { ownerPlan, planLimitError } from "@/server/plan/entitlement";
import { canExportReport } from "@/server/plan/limits";
import { pathParam, requireOwnedPet } from "@/server/ownership";

/** A report is only needed while the app turns it into a PDF. */
const KEEP_MS = 24 * 60 * 60 * 1000;

/**
 * Asks for the pet's health record as a PDF, in the app's language (Plus; Free
 * gets "plan_limit", and the app offers Plus). Inngest
 * writes the document; the app polls GET …/health-reports/[reportId] until it's ready.
 */
export const POST = withAuth(async ({ user }, request) => {
  try {
    const pet = await requireOwnedPet(user.clerkId, pathParam(request, 1));
    // The PDF is a Plus feature; the record itself stays free to read and edit.
    const { plan } = await ownerPlan(user.clerkId);
    if (!canExportReport(plan)) {
      throw planLimitError(
        "healthReportExport",
        plan,
        "Exporting the health record as a PDF is part of PETTO Plus.",
        new ApiError(403, "plan_limit", "Exporting the health record as a PDF is part of PETTO Plus."),
      );
    }
    const timeZone = resolveTimeZone(new URL(request.url).searchParams.get("timezone"), user.timezone);

    // The owner's old reports go: each holds a copy of the record.
    await db
      .delete(healthReports)
      .where(and(eq(healthReports.userId, user.clerkId), lt(healthReports.createdAt, new Date(Date.now() - KEEP_MS))));

    const [report] = await db
      .insert(healthReports)
      .values({ userId: user.clerkId, petId: pet.id, language: requestLanguage(request) })
      .returning({ id: healthReports.id });

    try {
      await inngest.send({ name: "health/report.requested", data: { reportId: report.id, timeZone } });
    } catch (err) {
      console.error(`[health] Couldn't start report ${report.id}:`, err);
      await db.update(healthReports).set({ status: "failed" }).where(eq(healthReports.id, report.id));
      return jsonResponse({ reportId: report.id, status: "failed" }, 201);
    }
    return jsonResponse({ reportId: report.id, status: "pending" }, 201);
  } catch (err) {
    return handleApiError(err);
  }
});
