// Reading an owner's subscription from RevenueCat's REST API (v2), so a
// purchase or a restore lands on the server without waiting for the webhook.
// `syncedEvent` is pure and tested (revenuecat-sync.test.ts): RevenueCat's
// subscriptions become one `synced` event, the state RevenueCat reports.
// `fetchRevenueCatSubscriptions` is the HTTPS call (no SDK), run by the
// sync-billing-customer job. docs/billing.md has the flow.

import type { EntitlementStatus } from "../plan/limits";
import type { BillingEvent } from "./events";
import { PLUS_ENTITLEMENT_ID, periodOfProduct } from "./ids";
import { periodOf, REVENUECAT_SOURCE } from "./revenuecat-provider";

/** The fields of a RevenueCat v2 subscription we read (https://www.revenuecat.com/docs/api-v2). */
export type RevenueCatSubscription = {
  id: string;
  product_id?: string | null;
  starts_at?: number | null;
  current_period_starts_at?: number | null;
  current_period_ends_at?: number | null;
  ends_at?: number | null;
  gives_access?: boolean;
  status?: string;
  auto_renewal_status?: string;
  environment?: string;
  entitlements?: { items?: { lookup_key?: string; id?: string }[] } | null;
};

function isPlus(sub: RevenueCatSubscription): boolean {
  const keys = sub.entitlements?.items?.map((e) => e.lookup_key) ?? [];
  return keys.includes(PLUS_ENTITLEMENT_ID) || periodOfProduct(sub.product_id) != null;
}

const RANK = (sub: RevenueCatSubscription) => sub.current_period_ends_at ?? sub.ends_at ?? 0;

/**
 * The owner's Plus as RevenueCat reports it now, as one `synced` event, or
 * null when it has nothing to say (no Plus subscription ever, or only sandbox
 * ones a production server refuses). Its id is fixed by the state, so the same
 * state read twice applies once; it happens when the period began (or ended,
 * for an ended one), so a webhook about the same purchase still applies, and
 * one about an earlier state is ignored as stale.
 */
export function syncedEvent(
  userId: string,
  subscriptions: RevenueCatSubscription[],
  options: { allowSandbox: boolean },
): BillingEvent | null {
  const ours = subscriptions.filter(
    (s) => isPlus(s) && (options.allowSandbox || s.environment !== "sandbox"),
  );
  if (!ours.length) return null;
  // The one giving access, latest end first; else the one that ended last.
  const live = ours.filter((s) => s.gives_access).sort((a, b) => RANK(b) - RANK(a));
  const sub = live[0] ?? [...ours].sort((a, b) => RANK(b) - RANK(a))[0];

  const start = sub.current_period_starts_at ?? sub.starts_at ?? null;
  const end = sub.current_period_ends_at ?? sub.ends_at ?? null;
  const trial = sub.status === "trialing";
  const renewing = sub.auto_renewal_status !== "will_not_renew";

  let status: EntitlementStatus;
  let occurredMs: number | null;
  if (!sub.gives_access || end == null) {
    status = "expired";
    occurredMs = end ?? start;
  } else {
    status = !renewing ? "canceled" : trial ? "trialing" : "active";
    occurredMs = start;
  }
  if (occurredMs == null) return null;

  const periodEnd = end == null ? undefined : new Date(end).toISOString();
  return {
    id: `rcsync_${sub.id}_${status}_${start ?? 0}_${end ?? 0}`,
    type: "synced",
    userId,
    source: REVENUECAT_SOURCE,
    occurredAt: new Date(occurredMs).toISOString(),
    status,
    period: periodOf(sub.product_id ?? null, start, end, trial),
    periodEnd,
    trialEnd: trial ? periodEnd : undefined,
  };
}

export class RevenueCatApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = "RevenueCatApiError";
  }
}

/** The secret API key and project, or null when the server isn't set up to read RevenueCat. */
export function revenueCatApiConfig(): { key: string; projectId: string } | null {
  const key = process.env.REVENUECAT_SECRET_API_KEY;
  const projectId = process.env.REVENUECAT_PROJECT_ID;
  return key && projectId ? { key, projectId } : null;
}

/** Every subscription RevenueCat has for this owner (its app user id is the Clerk id). */
export async function fetchRevenueCatSubscriptions(
  userId: string,
  config: { key: string; projectId: string },
): Promise<RevenueCatSubscription[]> {
  const items: RevenueCatSubscription[] = [];
  let path: string | null =
    `/v2/projects/${encodeURIComponent(config.projectId)}/customers/${encodeURIComponent(userId)}/subscriptions`;
  // A few pages at most: an owner has one Plus subscription, plus any ended ones.
  for (let page = 0; path && page < 5; page++) {
    const res = await fetch(`https://api.revenuecat.com${path}`, {
      headers: { Authorization: `Bearer ${config.key}`, Accept: "application/json" },
    });
    // Never bought anything: RevenueCat doesn't know the customer.
    if (res.status === 404) return items;
    if (!res.ok) {
      const retryable = res.status === 429 || res.status >= 500;
      throw new RevenueCatApiError(`RevenueCat answered ${res.status}`, res.status, retryable);
    }
    const data = (await res.json()) as { items?: RevenueCatSubscription[]; next_page?: string | null };
    items.push(...(data.items ?? []));
    path = data.next_page ?? null;
  }
  return items;
}
