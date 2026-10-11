import { inArray } from "drizzle-orm";
import { billingConfig } from "@/server/billing/config";
import { emitBillingEvent } from "@/server/billing/emit";
import { interpretRevenueCatWebhook, MalformedWebhookError } from "@/server/billing/revenuecat-provider";
import { isAuthorizedWebhook } from "@/server/billing/revenuecat-webhook";
import { requestBillingSync } from "@/server/billing/sync";
import { db } from "@/server/db";
import { users } from "@/server/db/schema";
import { reportServerError } from "@/server/report-error";
import { afterResponse } from "@/server/tracing";

const WHERE = "api POST /api/webhooks/revenuecat";

/**
 * RevenueCat's webhook: every purchase, trial, renewal, cancellation, refund
 * and expiry of PETTO Plus, from the App Store, Google Play or the Test Store.
 * Checks the Authorization header, translates the event into PETTO's billing
 * events (revenuecat-provider.ts) and hands them to Inngest, which changes the
 * plan. Never writes the plan itself. Answers 200 once they're on their way;
 * anything else makes RevenueCat retry (5 times, over about 2.5 hours).
 */
export async function POST(request: Request) {
  const secret = process.env.REVENUECAT_WEBHOOK_AUTH;
  if (!secret) {
    // Every purchase would wait for the expiry job or a sync to land.
    afterResponse(() => reportServerError(WHERE, new Error("REVENUECAT_WEBHOOK_AUTH is not set")));
    return Response.json({ error: "REVENUECAT_WEBHOOK_AUTH is not set" }, { status: 500 });
  }
  if (!isAuthorizedWebhook(request.headers.get("authorization"), secret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Not JSON" }, { status: 400 });
  }

  let meaning: ReturnType<typeof interpretRevenueCatWebhook>;
  try {
    meaning = interpretRevenueCatWebhook(body, { allowSandbox: billingConfig().allowSandbox });
  } catch (err) {
    if (err instanceof MalformedWebhookError) {
      afterResponse(() => reportServerError(WHERE, err));
      return Response.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }

  try {
    // Only owners who have an account: a deleted one's events have nowhere to go.
    const ids = [...new Set([...meaning.events.map((e) => e.userId), ...meaning.sync])];
    const known = ids.length
      ? new Set(
          (await db.select({ id: users.clerkId }).from(users).where(inArray(users.clerkId, ids))).map((u) => u.id),
        )
      : new Set<string>();
    const events = meaning.events.filter((e) => known.has(e.userId));
    for (const event of events) await emitBillingEvent(event);
    const sync = meaning.sync.filter((id) => known.has(id));
    for (const userId of sync) {
      await requestBillingSync({ userId, requestId: `sync_rc_${meaning.rcEventId}_${userId}`, reason: meaning.type });
    }
    console.log(
      `[billing] RevenueCat ${meaning.type} ${meaning.rcEventId}: ${events.length} event(s), ${sync.length} sync(s)` +
        (meaning.ignored ? `, ignored (${meaning.ignored})` : ""),
    );
    return Response.json({
      received: true,
      events: events.map((e) => e.type),
      sync: sync.length,
      ignored: meaning.ignored ?? (ids.length > known.size ? "no_owner" : undefined),
    });
  } catch (err) {
    afterResponse(() => reportServerError(WHERE, err, { rcEvent: meaning.type }));
    return Response.json({ error: "Couldn't queue the event" }, { status: 500 });
  }
}
