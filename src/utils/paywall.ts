// Opening PETTO Plus from anywhere: the full-screen Plus page (src/app/plus.tsx),
// or the Manage subscription sheet, kept outside React so any screen, hook or
// alert can open it (PlusSheets, in the root layout, shows the sheet).
// Display only: the server decides every limit.

import { router } from "expo-router";
import { useSyncExternalStore } from "react";
import { requireOnline } from "@/offline/require-online";
import type { LimitName } from "@/server/plan/limits";

export type PlusSheet = { kind: "manage" } | null;

let current: PlusSheet = null;
const listeners = new Set<() => void>();

function set(next: PlusSheet) {
  current = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** A sheet closing under the paywall needs this long to slide away first. */
export const AFTER_SHEET_MS = 400;

/** Whether the Plus page is showing, so a second limit doesn't stack another one. */
let paywallOpen = false;

export function setPaywallOpen(open: boolean) {
  paywallOpen = open;
}

/**
 * Opens the full-screen Plus page, saying which limit brought the owner there.
 * `afterSheet` waits for a sheet the caller just closed. Never at sign-up or
 * launch: only from a limit or a Plus row the owner tapped.
 */
export function openPaywall(
  reason: LimitName | null = null,
  options: { afterSheet?: boolean; /** Straight to the plans, past "why Plus". */ plans?: boolean } = {},
) {
  // Buying needs a connection: offline, a calm note instead.
  if (!requireOnline()) return;
  const open = () => {
    if (paywallOpen) return;
    // Typed routes list /plus once Metro has seen it.
    const params = { ...(reason ? { reason } : {}), ...(options.plans ? { step: "plans" } : {}) };
    router.push({ pathname: "/plus", params } as never);
  };
  if (options.afterSheet) setTimeout(open, AFTER_SHEET_MS);
  else open();
}

export function openManageSubscription() {
  if (!requireOnline()) return;
  set({ kind: "manage" });
}

export function closePlusSheet() {
  set(null);
}

export function usePlusSheet(): PlusSheet {
  return useSyncExternalStore(subscribe, () => current);
}

type PlanLimitError = { code?: string; limit?: string; plan?: string };

/**
 * For a refusal from the server: at a plan limit on Free it opens the paywall
 * and returns true (the caller says nothing more); anything else is the
 * caller's to explain.
 */
export function handlePlanLimit(err: unknown, options: { afterSheet?: boolean } = {}): boolean {
  const e = err as PlanLimitError | null;
  if (e?.code !== "plan_limit") return false;
  openPaywall((e.limit as LimitName | undefined) ?? null, options);
  return true;
}
