import { useAuth } from "@clerk/expo";
import { useQuery } from "@tanstack/react-query";
import { loadStorePlans, storeAvailable, type StorePlans } from "@/billing/purchases";
import { useT } from "@/i18n";
import { plusPriceView, type PlusPriceView } from "@/utils/plus-prices";
import { useEntitlement } from "./use-entitlement";

// PETTO Plus as the store sells it: its localized prices, its trial, and the
// packages the purchase opens. Display only. When the store's offerings can't
// load (offline, the mock in development, no store set up yet), the list
// prices from plus-prices.ts show instead, and nothing can be bought from the
// store until they load.

/** Store prices change rarely: an hour before asking again. */
const FRESH_MS = 60 * 60 * 1000;

/** The money format of the app's language, for a per-month figure the store didn't write. */
function moneyFormatter(locale: string) {
  return (amount: number, currency: string) => {
    try {
      return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);
    } catch {
      return `${amount.toFixed(2)} ${currency}`;
    }
  };
}

export function usePlusOffer(): {
  prices: PlusPriceView;
  /** The store's plans to buy; null with the mock, or until they load. */
  plans: StorePlans | null;
  loading: boolean;
} {
  const t = useT();
  const { userId } = useAuth();
  const { entitlement } = useEntitlement();
  const store = entitlement?.provider === "revenuecat" && storeAvailable();
  const query = useQuery({
    queryKey: ["plus-offer", userId ?? null],
    queryFn: loadStorePlans,
    enabled: !!userId && store,
    staleTime: FRESH_MS,
    retry: 1,
  });
  const plans = store ? (query.data ?? null) : null;
  // The date picker's locale names the language; Arabic keeps Western digits.
  const picker = t.dates.pickerLocale;
  const locale = picker.startsWith("ar") ? "ar-u-nu-latn" : picker.replace("_", "-");
  return {
    prices: plusPriceView(plans, t.plus.price, moneyFormatter(locale)),
    plans,
    loading: store && query.isLoading,
  };
}
