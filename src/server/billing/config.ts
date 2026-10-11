// Who sells Plus on this server: RevenueCat (the App Store and Google Play, or
// RevenueCat's Test Store in development), or the mock (development only, no
// payment). Pure over the environment it's given, so the rules are tested
// (config.test.ts): above all, production can never sell through the mock.

export type BillingProviderName = "mock" | "revenuecat";

export type BillingConfig = {
  provider: BillingProviderName;
  /** A production server: the mock is impossible and sandbox purchases are refused unless allowed. */
  production: boolean;
  /** Whether purchases made in a store's sandbox (and RevenueCat's Test Store) change a plan. */
  allowSandbox: boolean;
};

type Env = Record<string, string | undefined>;

/** APP_ENV=production marks a production server; NODE_ENV=production does too. */
export function isProduction(env: Env): boolean {
  return env.APP_ENV === "production" || env.NODE_ENV === "production";
}

/**
 * BILLING_PROVIDER picks the provider ("revenuecat" by default). The mock
 * needs BILLING_PROVIDER=mock (or unset) and ENABLE_MOCK_PURCHASES=true, and
 * never runs in production, whatever the variables say.
 */
export function resolveBillingConfig(env: Env): BillingConfig {
  const production = isProduction(env);
  const requested = (env.BILLING_PROVIDER ?? "").trim().toLowerCase();
  const mock =
    !production && env.ENABLE_MOCK_PURCHASES === "true" && (requested === "" || requested === "mock");
  return {
    provider: mock ? "mock" : "revenuecat",
    production,
    allowSandbox: !production || env.REVENUECAT_ALLOW_SANDBOX === "true",
  };
}

export function billingConfig(): BillingConfig {
  return resolveBillingConfig(process.env);
}
