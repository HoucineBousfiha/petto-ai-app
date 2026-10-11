// PETTO Plus's prices, for display only, in one place: when a store sells
// Plus, its localized prices (from the provider's SDK) replace these. Nothing
// is charged from them, and the server never reads them. Keep it free of
// React Native imports.

import type { BillingPeriod } from "@/server/plan/limits";

/** US dollars; no regional pricing. */
export const PLUS_PRICES: Record<BillingPeriod, number> = {
  monthly: 3.99,
  annual: 29.99,
};

/** The annual price per month, rounded to the cent: 29.99 / 12 → 2.50. */
export const ANNUAL_PER_MONTH = Math.round((PLUS_PRICES.annual / 12) * 100) / 100;

/** What annual saves over twelve months of monthly, in whole percent: 37. */
export const ANNUAL_SAVINGS_PERCENT = Math.floor((1 - PLUS_PRICES.annual / (PLUS_PRICES.monthly * 12)) * 100);
