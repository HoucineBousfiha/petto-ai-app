import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TRIAL_DAYS } from "@/server/plan/limits";
import { ANNUAL_PER_MONTH, ANNUAL_SAVINGS_PERCENT, plainDollars, plusPriceView, savingsPercent, trialDaysOf, type StorePrice } from "./plus-prices";

const usd = (n: number) => `$${n.toFixed(2)}`;
const money = (n: number, c: string) => `${n.toFixed(2)} ${c}`;

const eur = (price: number, extra: Partial<StorePrice> = {}): StorePrice => ({
  price,
  priceString: `${price.toFixed(2).replace(".", ",")} €`,
  currencyCode: "EUR",
  ...extra,
});

describe("plus prices", () => {
  it("keeps the list figures: $2.50 a month, 37% off", () => {
    assert.equal(ANNUAL_PER_MONTH, 2.5);
    assert.equal(ANNUAL_SAVINGS_PERCENT, 37);
  });

  it("falls back to the list prices when the store's can't be had", () => {
    for (const store of [null, { monthly: null, annual: eur(29.99) }, { monthly: eur(3.99), annual: null }]) {
      const view = plusPriceView(store, usd, money);
      assert.deepEqual(view, {
        fromStore: false,
        annual: "$29.99",
        monthly: "$3.99",
        annualPerMonth: "$2.50",
        savingsPercent: 37,
        trialDays: TRIAL_DAYS,
      });
    }
  });

  it("shows the store's prices as the store writes them, the savings from the same prices", () => {
    const view = plusPriceView({ monthly: eur(4.49), annual: eur(34.99, { trialDays: 7 }) }, usd, money);
    assert.equal(view.fromStore, true);
    assert.equal(view.annual, "34,99 €");
    assert.equal(view.monthly, "4,49 €");
    assert.equal(view.annualPerMonth, "2.92 EUR");
    assert.equal(view.savingsPercent, savingsPercent(34.99, 4.49));
    assert.equal(view.trialDays, 7);
  });

  it("takes the store's own per-month figure when it gives one", () => {
    const view = plusPriceView({ monthly: eur(4.49), annual: eur(34.99, { pricePerMonthString: "2,92 €" }) }, usd, money);
    assert.equal(view.annualPerMonth, "2,92 €");
  });

  it("offers no trial when the store gives none", () => {
    assert.equal(plusPriceView({ monthly: eur(4.49), annual: eur(34.99, { trialDays: null }) }, usd, money).trialDays, null);
  });

  it("doesn't mix currencies", () => {
    const view = plusPriceView({ monthly: eur(4.49), annual: { ...eur(29.99), currencyCode: "USD" } }, usd, money);
    assert.equal(view.fromStore, false);
  });

  it("shows US dollars with just the dollar sign, and other currencies as the store writes them", () => {
    assert.equal(plainDollars("US$29,99", "USD"), "$29,99");
    assert.equal(plainDollars("US$ 29.99", "USD"), "$29.99");
    assert.equal(plainDollars("29,99 $US", "USD"), "29,99 $");
    assert.equal(plainDollars("$29.99", "USD"), "$29.99");
    assert.equal(plainDollars("29,99 $US", "CAD"), "29,99 $US");
    assert.equal(plainDollars("34,99 €", "EUR"), "34,99 €");
    const usd = (price: number, priceString: string, extra: Partial<StorePrice> = {}): StorePrice => ({ price, priceString, currencyCode: "USD", ...extra });
    const view = plusPriceView({ monthly: usd(3.99, "US$3,99"), annual: usd(29.99, "US$29,99", { pricePerMonthString: "US$2,49" }) }, usd as never, money);
    assert.deepEqual([view.annual, view.monthly, view.annualPerMonth], ["$29,99", "$3,99", "$2,49"]);
  });

  it("never shows a negative saving", () => {
    assert.equal(savingsPercent(60, 4), 0);
    assert.equal(savingsPercent(29.99, 0), 0);
  });

  it("reads a free intro offer as the trial's days", () => {
    assert.equal(trialDaysOf({ price: 0, periodUnit: "WEEK", periodNumberOfUnits: 1, cycles: 1 }), 7);
    assert.equal(trialDaysOf({ price: 0, periodUnit: "DAY", periodNumberOfUnits: 7, cycles: 1 }), 7);
    assert.equal(trialDaysOf({ price: 0.99, periodUnit: "WEEK", periodNumberOfUnits: 1 }), null);
    assert.equal(trialDaysOf(null), null);
  });
});
