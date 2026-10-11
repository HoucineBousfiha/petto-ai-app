import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveBillingConfig } from "./config";

describe("resolveBillingConfig", () => {
  it("sells through RevenueCat by default", () => {
    assert.equal(resolveBillingConfig({}).provider, "revenuecat");
    assert.equal(resolveBillingConfig({ BILLING_PROVIDER: "revenuecat" }).provider, "revenuecat");
  });

  it("uses the mock in development only when it's switched on", () => {
    assert.equal(resolveBillingConfig({ ENABLE_MOCK_PURCHASES: "true" }).provider, "mock");
    assert.equal(resolveBillingConfig({ ENABLE_MOCK_PURCHASES: "true", BILLING_PROVIDER: "mock" }).provider, "mock");
    // Asked for, but not switched on.
    assert.equal(resolveBillingConfig({ BILLING_PROVIDER: "mock" }).provider, "revenuecat");
    // Switched on, but RevenueCat asked for.
    assert.equal(resolveBillingConfig({ ENABLE_MOCK_PURCHASES: "true", BILLING_PROVIDER: "revenuecat" }).provider, "revenuecat");
  });

  it("never uses the mock in production, whatever the variables say", () => {
    for (const marker of [{ NODE_ENV: "production" }, { APP_ENV: "production" }]) {
      const config = resolveBillingConfig({ ...marker, ENABLE_MOCK_PURCHASES: "true", BILLING_PROVIDER: "mock" });
      assert.equal(config.provider, "revenuecat");
      assert.equal(config.production, true);
    }
  });

  it("takes sandbox purchases in development, and in production only when allowed", () => {
    assert.equal(resolveBillingConfig({}).allowSandbox, true);
    assert.equal(resolveBillingConfig({ APP_ENV: "production" }).allowSandbox, false);
    assert.equal(resolveBillingConfig({ APP_ENV: "production", REVENUECAT_ALLOW_SANDBOX: "true" }).allowSandbox, true);
  });
});
