import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { healthReports } from "@/server/db/schema";
import { errorResponse, handleApiError, jsonResponse, withAuth } from "@/server/http";
import { pathParam } from "@/server/ownership";

/** A report's progress; once it's ready, the document to print. */
export const GET = withAuth(async ({ user }, request) => {
  try {
    const reportId = pathParam(request, 0);
    const petId = pathParam(request, 2);
    if (!/^[0-9a-f-]{36}$/i.test(reportId)) return errorResponse("Invalid report id", 400, "validation_error");
    const [report] = await db
      .select({ status: healthReports.status, html: healthReports.html })
      .from(healthReports)
      .where(and(eq(healthReports.id, reportId), eq(healthReports.petId, petId), eq(healthReports.userId, user.clerkId)));
    if (!report) return errorResponse("Report not found", 404);
    return jsonResponse(report.status === "ready" ? { status: "ready", html: report.html } : { status: report.status });
  } catch (err) {
    return handleApiError(err);
  }
});
