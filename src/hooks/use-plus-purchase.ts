import { randomUUID } from "expo-crypto";
import { useCallback, useEffect, useRef, useState } from "react";
import type { BillingPeriod } from "@/server/plan/limits";
import type { EntitlementView } from "@/server/plan/types";
import { requireOnline } from "@/offline/require-online";
import { invalidatePetsCache } from "./use-pets";
import { invalidateEntitlement, useEntitlement } from "./use-entitlement";
import { useApi } from "./use-api";

// A change to the owner's plan, start to finish: the request (which only
// emits an event), then "Activating Plus…" while the apply-billing-event job
// runs, polled like an AI job, then the result from the server. The app never
// decides the plan itself.
//
// MOCK: the requests go to /api/billing/mock/*, which take no payment. A real
// provider replaces `request` with its SDK's purchase (the store sheet), then
// waits here the same way for its webhook's event to land.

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
  const { refetch } = useEntitlement();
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

  /** Polls the plan until the submitted change is applied. */
  const waitForChange = useCallback(
    async (change: PlanChange) => {
      set({ step: "activating", change });
      const started = Date.now();
      while (Date.now() - started < GIVE_UP_MS) {
        await wait(POLL_MS);
        if (!alive.current) return;
        const view = await refetch().catch(() => null);
        if (view && !view.pending) {
          attempt.current = null;
          const applied = change === "subscribe" ? view.plan === "plus" : change === "cancel" ? view.status === "canceled" || view.plan === "free" : true;
          // Gated screens (pets, documents, the assistant's card) read the new plan.
          invalidatePetsCache();
          set(applied ? { step: "done", change, entitlement: view } : { step: "failed", change, reason: "not_applied" });
          return;
        }
      }
      set({ step: "slow", change });
    },
    [refetch, set],
  );

  const run = useCallback(
    async (change: PlanChange, body: Record<string, unknown> = {}) => {
      if (!requireOnline()) return;
      set({ step: "submitting", change });

      // Restore: nothing to buy, the server's answer is the truth (a store's SDK would restore first).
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
    [apiFetch, refetch, set, waitForChange],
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
      if (state.step === "slow" && requireOnline()) void waitForChange(state.change);
    },
    /** Back to the start, e.g. to try again after a failure. */
    dismiss,
  };
}
