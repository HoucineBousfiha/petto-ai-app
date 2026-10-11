// What PETTO Plus is called in RevenueCat and the stores, in one place for the
// app and the server. Ids aren't secrets: they're EXPO_PUBLIC_ so the app
// bundle gets them too. The defaults are the names docs/billing.md tells the
// owner to create; set the variables only to use other names.
// Keep it free of React Native and server-only imports.

import type { BillingPeriod } from "../plan/limits";

// Read one by one: Expo only inlines `process.env.EXPO_PUBLIC_…` written out in full.
const env = {
  entitlement: process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID,
  offering: process.env.EXPO_PUBLIC_REVENUECAT_OFFERING_ID,
  monthly: process.env.EXPO_PUBLIC_REVENUECAT_PRODUCT_MONTHLY,
  annual: process.env.EXPO_PUBLIC_REVENUECAT_PRODUCT_ANNUAL,
};

/** The RevenueCat entitlement that means Plus. */
export const PLUS_ENTITLEMENT_ID = env.entitlement || "plus";

/** The RevenueCat offering the Plus page sells. */
export const PLUS_OFFERING_ID = env.offering || "default";

/** The store product id of each period (the same id in App Store Connect, Play Console and the Test Store). */
export const PLUS_PRODUCT_IDS: Record<BillingPeriod, string> = {
  monthly: env.monthly || "petto_plus_monthly",
  annual: env.annual || "petto_plus_annual",
};

/**
 * The period a store product sells, or null if it isn't one of ours. Google
 * Play names a subscription's base plan after a colon
 * ("petto_plus_annual:annual-base"), so only the part before it is compared.
 */
export function periodOfProduct(productId: string | null | undefined): BillingPeriod | null {
  if (!productId) return null;
  const id = productId.split(":")[0];
  if (id === PLUS_PRODUCT_IDS.annual) return "annual";
  if (id === PLUS_PRODUCT_IDS.monthly) return "monthly";
  return null;
}
