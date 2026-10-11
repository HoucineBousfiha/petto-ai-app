import { randomUUID } from "expo-crypto";
import { useCallback, useEffect, useRef, useState } from "react";
import { buyStorePlan, loadStorePlans, restoreStorePurchases, type StoreOutcome } from "@/billing/purchases";
import { reportBillingProblem } from "@/billing/report-billing-problem";
import type { BillingPeriod } from "@/server/plan/limits";
import type { EntitlementView } from "@/server/plan/types";
import { requireOnline } from "@/offline/require-online";
import { invalidatePetsCache } from "./use-pets";
import { invalidateEntitlement, useEntitlement } from "./use-entitlement";
import { usePlusOffer } from "./use-plus-offer";
import { useApi } from "./use-api";

// A change to the owner's plan, start to finish: the purchase, then
// "Activating Plus…" while the server applies it, polled like an AI job, then
// the result from the server. The app never decides the plan itself.
//
// With RevenueCat (the server's `provider`), Subscribe and Restore open the
// store (RevenueCat's SDK), then ask the server to read the subscription
// (POST /api/billing/sync), so Plus lands even if the webhook is late; the
// webhook brings the same change, and each applies once. Cancelling happens
// in the store (ManageSubscriptionSheet).
//
// MOCK (development): the requests go to /api/billing/mock/*, which take no payment.

export type PlanChange = "subscribe" | "cancel" | "restore" | "reset";

export type PurchaseState =
  | { step: "idle" }
  | { step: "submitting"; change: PlanChange }
  /** Sent; waiting for the server to apply it. */
  | { step: "activating"; change: PlanChange }
  | { step: "done"; change: PlanChange; entitlement: EntitlementView }
  /** Still not applied after a while: nothing is lost, the owner can check again. */
  | { step: "slow"; change: PlanChange }
  /** Didn't go through (no connection, the server refused): calm, with a retry. */
  | { step: "failed"; change: PlanChange; reason: "offline" | "unavailable" | "not_applied" };

const POLL_MS = 1500;
/** Past this, "taking longer than usual", and the owner can check again. */
const GIVE_UP_MS = 30_000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const MOCK_PATHS: Record<Exclude<PlanChange, "restore">, string> = {
  subscribe: "/api/billing/mock/subscribe",
  cancel: "/api/billing/mock/cancel",
  reset: "/api/billing/mock/reset",
};

export function usePlusPurchase() {
  const { apiFetch } = useApi();
  const { refetch, ensure } = useEntitlement();
  const { plans } = usePlusOffer();
  const [state, setState] = useState<PurchaseState>({ step: "idle" });
  // One key per attempt: a tap retried after a lost answer emits nothing new.
  const attempt = useRef<{ change: PlanChange; body: string; key: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const set = useCallback((next: PurchaseState) => {
    if (alive.current) setState(next);
  }, []);

  /**
   * Polls the plan until the submitted change is applied. After a store
   * purchase (`untilApplied`), the webhook may not have arrived yet, so nothing
   * pending doesn't mean done: it keeps polling until Plus shows. Returns how it ended.
   */
  const waitForChange = useCallback(
    async (change: PlanChange, untilApplied = false): Promise<"done" | "not_applied" | "slow" | null> => {
      set({ step: "activating", change });
      const started = Date.now();
      while (Date.now() - started < GIVE_UP_MS) {
        await wait(POLL_MS);
        if (!alive.current) return null;
        const view = await refetch().catch(() => null);
        if (view && !view.pending) {
          const applied = change === "subscribe" ? view.plan === "plus" : change === "cancel" ? view.status === "canceled" || view.plan === "free" : true;
          if (!applied && untilApplied) continue;
          attempt.current = null;
          // Gated screens (pets, documents, the assistant's card) read the new plan.
          invalidatePetsCache();
          set(applied ? { step: "done", change, entitlement: view } : { step: "failed", change, reason: "not_applied" });
          return applied ? "done" : "not_applied";
        }
      }
      set({ step: "slow", change });
      return "slow";
    },
    [refetch, set],
  );

  /**
   * After the store sheet: has the server read the subscription, then waits
   * for it like any change. A store that's still waiting (Ask to Buy) shows
   * "Taking longer than usual"; a closed sheet goes back calmly.
   */
  const afterStore = useCallback(
    async (change: PlanChange, outcome: StoreOutcome) => {
      if (outcome.kind === "cancelled") {
        set({ step: "idle" });
        return;
      }
      if (outcome.kind === "pending") {
        set({ step: "slow", change });
        return;
      }
      if (outcome.kind === "failed") {
        set({ step: "failed", change, reason: outcome.offline ? "offline" : "unavailable" });
        return;
      }
      // If the sync can't start, the webhook still brings the change.
      await apiFetch("/api/billing/sync", { method: "POST", body: "{}" }).catch(() => null);
      invalidateEntitlement();
      // The store took the payment: Plus not showing is worth a look in Sentry.
      const ended = await waitForChange(change, change === "subscribe");
      if (ended === "slow" || ended === "not_applied") {
        reportBillingProblem(ended === "slow" ? "not_confirmed" : "not_applied", { change });
      }
    },
    [apiFetch, set, waitForChange],
  );

  const run = useCallback(
    async (change: PlanChange, body: Record<string, unknown> = {}) => {
      if (!requireOnline()) return;
      set({ step: "submitting", change });

      const view = change === "subscribe" || change === "restore" ? await ensure() : null;
      if (view?.provider === "revenuecat") {
        if (change === "restore") {
          await afterStore(change, await restoreStorePurchases());
          return;
        }
        const period = body.period as BillingPeriod;
        const plan = (plans ?? (await loadStorePlans().catch(() => null)))?.[period] ?? null;
        if (!plan) {
          // The store's plans didn't load: nothing to buy yet.
          reportBillingProblem("plans_unavailable", { change });
          set({ step: "failed", change, reason: "unavailable" });
          return;
        }
        await afterStore(change, await buyStorePlan(plan));
        return;
      }

      // Restore: nothing to buy, the server's answer is the truth.
      if (change === "restore") {
        invalidateEntitlement();
        const view = await refetch().catch(() => null);
        if (!view) set({ step: "failed", change, reason: "offline" });
        else if (view.pending) await waitForChange(change);
        else set({ step: "done", change, entitlement: view });
        return;
      }

      const json = JSON.stringify(body);
      if (!attempt.current || attempt.current.change !== change || attempt.current.body !== json) {
        attempt.current = { change, body: json, key: randomUUID() };
      }
      try {
        await apiFetch(MOCK_PATHS[change], {
          method: "POST",
          headers: { "Idempotency-Key": attempt.current.key },
          body: json,
        });
      } catch (err) {
        const e = err as Error & { code?: string };
        // Already done (a second tap, another device): show where things stand.
        if (e.code === "already_plus" || e.code === "not_subscribed") {
          attempt.current = null;
          const view = await refetch().catch(() => null);
          if (view) {
            set({ step: "done", change, entitlement: view });
            return;
          }
        }
        set({ step: "failed", change, reason: /network/i.test(e.message) ? "offline" : "unavailable" });
        return;
      }
      await waitForChange(change);
    },
    [afterStore, apiFetch, ensure, plans, refetch, set, waitForChange],
  );

  const dismiss = useCallback(() => set({ step: "idle" }), [set]);

  return {
    state,
    subscribe: (period: BillingPeriod) => run("subscribe", { period }),
    cancel: () => run("cancel"),
    restore: () => run("restore"),
    reset: () => run("reset"),
    /** "Check again" after a slow answer: polls a while longer. */
    checkAgain: () => {
      if (state.step === "slow" && requireOnline()) void waitForChange(state.change, state.change === "subscribe");
    },
    /** Back to the start, e.g. to try again after a failure. */
    dismiss,
  };
}
