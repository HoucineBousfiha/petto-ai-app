// PETTO Plus's prices, for display only, in one place. The stores' own
// localized prices (from RevenueCat's offerings) come first; these list
// prices are the fallback when the offerings can't load (offline, the mock in
// development, a store not set up yet), and what the assistant and the emails
// quote. Nothing is charged from them, and the server never enforces them.
// Pure, tested (plus-prices.test.ts). Keep it free of React Native imports.

import { TRIAL_DAYS, type BillingPeriod } from "@/server/plan/limits";

/** US dollars: the list price set in the stores. */
export const PLUS_PRICES: Record<BillingPeriod, number> = {
  monthly: 3.99,
  annual: 29.99,
};

/** The annual price per month, rounded to the cent: 29.99 / 12 → 2.50. */
export const ANNUAL_PER_MONTH = Math.round((PLUS_PRICES.annual / 12) * 100) / 100;

/** What annual saves over twelve months of monthly, in whole percent: 37. */
export const ANNUAL_SAVINGS_PERCENT = savingsPercent(PLUS_PRICES.annual, PLUS_PRICES.monthly);

/** Whole percent saved by paying `annual` once rather than `monthly` twelve times; 0 if it saves nothing. */
export function savingsPercent(annual: number, monthly: number): number {
  if (!(monthly > 0) || !(annual >= 0)) return 0;
  return Math.max(0, Math.floor((1 - annual / (monthly * 12)) * 100));
}

/** One plan's price as the store gives it (RevenueCat's StoreProduct). */
export type StorePrice = {
  /** The amount, in `currencyCode`. */
  price: number;
  /** Already written the store's way: "29,99 €", "US$29.99". */
  priceString: string;
  currencyCode: string;
  /** The store's own per-month figure, when it gives one. */
  pricePerMonthString?: string | null;
  /** The free trial the store would give, in days; null when it gives none. */
  trialDays?: number | null;
};

/**
 * A US-dollar price with just the dollar sign: stores outside the US write
 * "US$29.99" or "29,99 $US", and "$" is clear enough on PETTO's screens.
 * Other currencies are left as the store writes them.
 */
export function plainDollars(price: string, currencyCode: string): string {
  if (currencyCode.toUpperCase() !== "USD") return price;
  return price.replace(/US\s?\$\s?/g, "$").replace(/\$\s?US\b/g, "$");
}

/** The intro offer's length in days, if it's free (a trial); null otherwise. */
export function trialDaysOf(
  intro: { price: number; periodUnit: string; periodNumberOfUnits: number; cycles?: number } | null | undefined,
): number | null {
  if (!intro || intro.price > 0) return null;
  const unit = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 }[intro.periodUnit.toUpperCase()];
  if (!unit || !(intro.periodNumberOfUnits > 0)) return null;
  return unit * intro.periodNumberOfUnits * Math.max(1, intro.cycles ?? 1);
}

/** What the Plus page, the chat card and the timeline show. */
export type PlusPriceView = {
  /** True when these are the store's prices, false for the list prices. */
  fromStore: boolean;
  annual: string;
  monthly: string;
  /** The annual price a month: "$2.50". */
  annualPerMonth: string;
  /** Saved by annual against monthly, whole percent; 0 hides it. */
  savingsPercent: number;
  /** The annual plan's free trial in days, or null when the store gives none. */
  trialDays: number | null;
};

/**
 * The prices to show: the store's when both plans came back in one currency,
 * else the list prices (`listPrice` writes a dollar amount in the app's
 * language; `money` writes an amount in a currency).
 */
export function plusPriceView(
  store: { monthly: StorePrice | null; annual: StorePrice | null } | null,
  listPrice: (amount: number) => string,
  money: (amount: number, currency: string) => string,
): PlusPriceView {
  const annual = store?.annual;
  const monthly = store?.monthly;
  if (!annual || !monthly || annual.currencyCode !== monthly.currencyCode) {
    return {
      fromStore: false,
      annual: listPrice(PLUS_PRICES.annual),
      monthly: listPrice(PLUS_PRICES.monthly),
      annualPerMonth: listPrice(ANNUAL_PER_MONTH),
      savingsPercent: ANNUAL_SAVINGS_PERCENT,
      trialDays: TRIAL_DAYS,
    };
  }
  const currency = annual.currencyCode;
  return {
    fromStore: true,
    annual: plainDollars(annual.priceString, currency),
    monthly: plainDollars(monthly.priceString, currency),
    annualPerMonth: plainDollars(
      annual.pricePerMonthString || money(Math.round((annual.price / 12) * 100) / 100, currency),
      currency,
    ),
    savingsPercent: savingsPercent(annual.price, monthly.price),
    trialDays: annual.trialDays ?? null,
  };
}
