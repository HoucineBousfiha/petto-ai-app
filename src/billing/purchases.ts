// RevenueCat's SDK, which sells PETTO Plus through the App Store and Google
// Play (or RevenueCat's Test Store in a development build). Only this file
// talks to it. The app uses it to show the store's prices, open the store's
// purchase sheet, restore and find the store's subscription page; the plan
// itself always comes from the server, which hears of each change from
// RevenueCat's webhook (docs/billing.md).
//
// The RevenueCat app user id is the owner's Clerk id, so the webhook names
// the owner directly. Only public SDK keys live here; the secret key and the
// webhook secret stay on the server.

import { Platform } from "react-native";
import Purchases, {
  LOG_LEVEL,
  PURCHASES_ERROR_CODE,
  type PurchasesError,
  type PurchasesPackage,
  type PurchasesStoreProduct,
} from "react-native-purchases";
import { PLUS_OFFERING_ID, periodOfProduct } from "@/server/billing/ids";
import type { BillingPeriod } from "@/server/plan/limits";
import { trialDaysOf, type StorePrice } from "@/utils/plus-prices";
import { reportBillingProblem } from "./report-billing-problem";

// Read one by one: Expo only inlines `process.env.EXPO_PUBLIC_…` written out in full.
const KEYS = {
  testStore: process.env.EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY,
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY,
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY,
};

/** The store's own subscription pages, when RevenueCat has no management URL for the owner. */
export const STORE_SUBSCRIPTIONS_URL =
  Platform.OS === "ios"
    ? "https://apps.apple.com/account/subscriptions"
    : "https://play.google.com/store/account/subscriptions?package=com.houcinebousfiha.petto";

/**
 * The SDK key for this build: the Test Store's in a development build when
 * it's set (a release build with it crashes on purpose, so it's never used
 * there), else the platform's. Null when none is set: nothing is sold.
 */
function sdkKey(): string | null {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return null;
  if (__DEV__ && KEYS.testStore) return KEYS.testStore;
  return (Platform.OS === "ios" ? KEYS.ios : KEYS.android) || null;
}

/** Whose purchases the SDK holds: undefined until configured, null when signed out. */
let configuredFor: string | null | undefined;
let identifying: Promise<void> = Promise.resolve();

async function identify(userId: string | null): Promise<void> {
  const key = sdkKey();
  if (!key) return;
  if (configuredFor === undefined) {
    // Configured with the first owner, so no anonymous RevenueCat user is made.
    if (!userId) return;
    if (__DEV__) void Purchases.setLogLevel(LOG_LEVEL.WARN);
    // RevenueCat logs every store outcome, a simulated Test Store failure included, as a
    // console error, which a development build shows as a red error. Each outcome is
    // handled (outcomeOf below), so its logs go to Metro's terminal as plain lines.
    Purchases.setLogHandler((level, message) => {
      if (level === LOG_LEVEL.ERROR || level === LOG_LEVEL.WARN) console.log(`[RevenueCat] ${level}: ${message}`);
    });
    Purchases.configure({ apiKey: key, appUserID: userId });
    configuredFor = userId;
    return;
  }
  if (userId === configuredFor) return;
  if (userId) {
    await Purchases.logIn(userId);
  } else {
    // Already anonymous: nothing to log out of.
    await Purchases.logOut().catch(() => {});
  }
  configuredFor = userId;
}

/**
 * Points RevenueCat at the signed-in owner (their Clerk id), or at nobody
 * after sign-out, so one owner never sees or restores another's purchases.
 * Called with the per-owner clearing (UserDataProvider). Calls run in order.
 */
export function identifyPurchaser(userId: string | null): Promise<void> {
  identifying = identifying
    .then(() => identify(userId))
    .catch((err: Error & { code?: string }) => {
      console.warn("[billing] RevenueCat identify failed:", err.message);
      reportBillingProblem("identify_failed", { code: err.code, message: err.message });
    });
  return identifying;
}

/** Whether the SDK is set up for a signed-in owner. */
async function ready(): Promise<boolean> {
  await identifying;
  return !!configuredFor;
}

export type StorePlan = StorePrice & { package: PurchasesPackage };
export type StorePlans = Record<BillingPeriod, StorePlan | null>;

function priceOf(product: PurchasesStoreProduct, pkg: PurchasesPackage): StorePlan {
  // iOS gives the trial as the intro price; Google Play as the free phase of the default offer.
  const freePhase = product.defaultOption?.freePhase;
  const trialDays =
    trialDaysOf(product.introPrice) ??
    (freePhase
      ? trialDaysOf({ price: 0, periodUnit: freePhase.billingPeriod.unit, periodNumberOfUnits: freePhase.billingPeriod.value })
      : null);
  return {
    price: product.price,
    priceString: product.priceString,
    currencyCode: product.currencyCode,
    pricePerMonthString: product.pricePerMonthString,
    trialDays,
    package: pkg,
  };
}

/** Plus's two plans as the store sells them (its prices, its trial), or null if they can't be had. */
export async function loadStorePlans(): Promise<StorePlans | null> {
  if (!(await ready())) return null;
  const offerings = await Purchases.getOfferings();
  const offering = offerings.all[PLUS_OFFERING_ID] ?? offerings.current;
  if (!offering) return null;
  const find = (period: BillingPeriod): StorePlan | null => {
    const pkg =
      offering.availablePackages.find((p) => periodOfProduct(p.product.identifier) === period) ??
      (period === "annual" ? offering.annual : offering.monthly);
    return pkg ? priceOf(pkg.product, pkg) : null;
  };
  return { monthly: find("monthly"), annual: find("annual") };
}

/** How a store sheet ended, in the words the purchase flow needs. */
export type StoreOutcome =
  /** Paid or restored: the server is told to read it. */
  | { kind: "done" }
  /** The owner closed the store sheet. */
  | { kind: "cancelled" }
  /** Waiting on someone else (Ask to Buy, a pending payment): the webhook brings it later. */
  | { kind: "pending" }
  | { kind: "failed"; offline: boolean };

function outcomeOf(err: unknown, change: "subscribe" | "restore"): StoreOutcome {
  const code = (err as Partial<PurchasesError> | null)?.code;
  switch (code) {
    case PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR:
      return { kind: "cancelled" };
    case PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR:
      return { kind: "pending" };
    // Already subscribed in this store account: the server reads it as a restore.
    case PURCHASES_ERROR_CODE.PRODUCT_ALREADY_PURCHASED_ERROR:
      return { kind: "done" };
    case PURCHASES_ERROR_CODE.NETWORK_ERROR:
    case PURCHASES_ERROR_CODE.OFFLINE_CONNECTION_ERROR:
      return { kind: "failed", offline: true };
    // "Failed purchase" chosen on the Test Store's sheet (development builds only):
    // reported under its own name, so the Sentry alert can be tried end to end.
    case PURCHASES_ERROR_CODE.TEST_STORE_SIMULATED_PURCHASE_ERROR:
      reportBillingProblem("test_store_failure", { change, code });
      return { kind: "failed", offline: false };
    default:
      console.warn("[billing] Store error:", code, (err as Error | null)?.message);
      reportBillingProblem("store_error", { change, code, message: (err as Error | null)?.message });
      return { kind: "failed", offline: false };
  }
}

/** Opens the store's purchase sheet for this plan. */
export async function buyStorePlan(plan: StorePlan): Promise<StoreOutcome> {
  if (!(await ready())) return { kind: "failed", offline: false };
  try {
    await Purchases.purchasePackage(plan.package);
    return { kind: "done" };
  } catch (err) {
    return outcomeOf(err, "subscribe");
  }
}

/** Finds the store account's purchases and gives them to the signed-in owner. */
export async function restoreStorePurchases(): Promise<StoreOutcome> {
  if (!(await ready())) return { kind: "failed", offline: false };
  try {
    await Purchases.restorePurchases();
    return { kind: "done" };
  } catch (err) {
    return outcomeOf(err, "restore");
  }
}

/** Where the owner manages (and cancels) their subscription: RevenueCat's link, else the store's page. */
export async function storeManagementUrl(): Promise<string> {
  try {
    if (await ready()) {
      const info = await Purchases.getCustomerInfo();
      if (info.managementURL) return info.managementURL;
    }
  } catch {
    // The store's own page does as well.
  }
  return STORE_SUBSCRIPTIONS_URL;
}

/** Whether this build can sell through RevenueCat at all (a key is set). */
export function storeAvailable(): boolean {
  return sdkKey() != null;
}
