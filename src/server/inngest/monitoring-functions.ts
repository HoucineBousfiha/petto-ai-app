import { inngest } from "./client";
import { failureTags } from "../alert-group";
import { reportServerError } from "../report-error";

const SELF = "report-failed-jobs";

/**
 * Every job that fails for good (its retries used up) goes to Sentry, tagged
 * with its alert group (reminders, ai, billing, other; see alert-group.ts) and the ids its
 * event carried. One place, so a new job is covered without doing anything.
 */
export const reportFailedJobs = inngest.createFunction(
  {
    id: SELF,
    name: "Report failed jobs to Sentry",
    triggers: [{ event: "inngest/function.failed" }],
    retries: 1,
  },
  async ({ event, step }) => {
    const { function_id, run_id, error, event: original } = event.data as {
      function_id: string;
      run_id: string;
      error: { name?: string; message?: string };
      event?: { name?: string; data?: unknown };
    };
    const job = function_id.replace(/^petto-/, "");
    // Its own failure would trigger it again.
    if (job === SELF) return { skipped: true };

    const failure = new Error(error?.message ?? "Job failed");
    failure.name = error?.name ?? "Error";
    await step.run("report", () =>
      reportServerError(job, failure, {
        runId: run_id,
        trigger: original?.name,
        ...failureTags(original?.data),
      }),
    );
    return { reported: job };
  },
);
