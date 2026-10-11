// Checking that a webhook really comes from RevenueCat. RevenueCat sends the
// Authorization header set on the webhook in its dashboard, word for word;
// the same value is the server's REVENUECAT_WEBHOOK_AUTH. Pure, tested
// (revenuecat-webhook.test.ts).

import { createHash, timingSafeEqual } from "crypto";

const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();

/**
 * Whether the request's Authorization header is the shared secret. Either the
 * secret as it is or "Bearer <secret>" is accepted, so the dashboard can hold
 * either. Compared in constant time.
 */
export function isAuthorizedWebhook(header: string | null | undefined, secret: string | null | undefined): boolean {
  if (!header || !secret || secret.trim().length < 16) return false;
  const expected = secret.trim();
  const given = header.trim();
  const bare = given.toLowerCase().startsWith("bearer ") ? given.slice(7).trim() : given;
  const expectedBare = expected.toLowerCase().startsWith("bearer ") ? expected.slice(7).trim() : expected;
  return timingSafeEqual(digest(bare), digest(expectedBare));
}
