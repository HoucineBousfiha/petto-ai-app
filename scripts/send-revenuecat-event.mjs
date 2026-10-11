// Development only: sends a RevenueCat-shaped webhook to the local server, as
// RevenueCat would, so every path can be tried without a store: a renewal, a
// cancellation, turning renewal back on, a refund, an expiry, a billing grace
// period. The Test Store can't cancel or refund from a store page, so this
// is how those are tested (docs/billing.md, "Testing with the Test Store").
//
//   node --env-file=.env scripts/send-revenuecat-event.mjs <TYPE> <clerk user id> [options]
//
//   TYPE: INITIAL_PURCHASE, RENEWAL, CANCELLATION, UNCANCELLATION, EXPIRATION,
//         BILLING_ISSUE, PRODUCT_CHANGE, REFUND (a CANCELLATION with CUSTOMER_SUPPORT), TEST
//   --monthly        the monthly product (default annual)
//   --trial          INITIAL_PURCHASE as the 7-day trial
//   --url <url>      where to send it (default http://localhost:8081/api/webhooks/revenuecat)
//
// Events are marked SANDBOX, as the Test Store's are; a production server ignores them.

import { randomUUID } from "node:crypto";

const [type, userId, ...rest] = process.argv.slice(2);
if (!type || !userId) {
  console.error("Usage: node --env-file=.env scripts/send-revenuecat-event.mjs <TYPE> <clerk user id> [--monthly] [--trial]");
  process.exit(1);
}
const flag = (name) => rest.includes(name);
const option = (name) => {
  const i = rest.indexOf(name);
  return i >= 0 ? rest[i + 1] : undefined;
};

const secret = process.env.REVENUECAT_WEBHOOK_AUTH;
if (!secret) {
  console.error("REVENUECAT_WEBHOOK_AUTH isn't set in .env");
  process.exit(1);
}

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const monthly = flag("--monthly");
const trial = flag("--trial");
const productId = monthly
  ? process.env.EXPO_PUBLIC_REVENUECAT_PRODUCT_MONTHLY || "petto_plus_monthly"
  : process.env.EXPO_PUBLIC_REVENUECAT_PRODUCT_ANNUAL || "petto_plus_annual";
const length = trial ? 7 * DAY : monthly ? 30 * DAY : 365 * DAY;
const refund = type === "REFUND";

const event = {
  id: randomUUID(),
  type: refund ? "CANCELLATION" : type,
  app_user_id: userId,
  original_app_user_id: userId,
  aliases: [userId],
  event_timestamp_ms: now,
  purchased_at_ms: now,
  expiration_at_ms: type === "EXPIRATION" ? now : now + length,
  period_type: trial ? "TRIAL" : "NORMAL",
  environment: "SANDBOX",
  store: "TEST_STORE",
  product_id: productId,
  entitlement_ids: [process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID || "plus"],
  price_in_purchased_currency: trial ? 0 : monthly ? 3.99 : 29.99,
  currency: "USD",
  ...(type === "CANCELLATION" ? { cancel_reason: "UNSUBSCRIBE" } : {}),
  ...(refund ? { cancel_reason: "CUSTOMER_SUPPORT" } : {}),
  ...(type === "RENEWAL" ? { is_trial_conversion: false } : {}),
  ...(type === "BILLING_ISSUE" ? { grace_period_expiration_at_ms: now + 16 * DAY } : {}),
  ...(type === "PRODUCT_CHANGE" ? { new_product_id: productId } : {}),
};

const url = option("--url") ?? "http://localhost:8081/api/webhooks/revenuecat";
const res = await fetch(url, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: secret },
  body: JSON.stringify({ api_version: "1.0", event }),
});
console.log(res.status, await res.text());
