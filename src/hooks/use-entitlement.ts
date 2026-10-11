import { useAuth } from "@clerk/expo";
import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { queryClient, queryKeys } from "@/offline/query-client";
import { canAddPet, limitsFor, type Plan, type PlanLimits } from "@/server/plan/limits";
import type { EntitlementView } from "@/server/plan/types";
import { openPaywall } from "@/utils/paywall";
import { alertPetLimit } from "@/utils/pet-limit-alert";
import { setAssistantUsage } from "./use-assistant-usage";
import { useApi } from "./use-api";

// The owner's plan as the server last reported it. Display only: what the
// app shows and where it offers Plus. The server enforces every limit, and
// Done/Skip/Snooze, reminders and care never read this.

/** Seconds a fetched plan is fresh: a gate checked again right after uses it as is. */
const FRESH_MS = 30_000;

type ApiFetch = ReturnType<typeof useApi>["apiFetch"];

async function fetchEntitlement(apiFetch: ApiFetch, userId: string): Promise<EntitlementView> {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const data = (await apiFetch(`/api/billing/entitlement?timezone=${encodeURIComponent(timeZone)}`)) as {
    entitlement: EntitlementView;
  };
  const view = data.entitlement;
  // The assistant's usage card shows the same day's numbers.
  setAssistantUsage(userId, {
    used: view.usage.assistantMessagesToday,
    limit: view.limits.assistantMessagesPerDay,
    remaining: Math.max(0, view.limits.assistantMessagesPerDay - view.usage.assistantMessagesToday),
    plan: view.plan,
  });
  return view;
}

/** Fetches the plan again next time a screen asks, e.g. after a purchase. */
export function invalidateEntitlement() {
  void queryClient.invalidateQueries({ queryKey: ["entitlement"] });
}

/**
 * The owner's plan, its limits and today's usage. Refetched when the app comes
 * back to the foreground and after a purchase. Until it's known (or if it
 * can't be fetched) the plan reads as Free, so Plus is never shown by mistake.
 */
export function useEntitlement(): {
  entitlement: EntitlementView | null;
  plan: Plan;
  limits: PlanLimits;
  loading: boolean;
  refetch: () => Promise<EntitlementView | null>;
  /** The plan fresh from the server (or a recent copy), for a gate about to decide; null if it can't be had. */
  ensure: () => Promise<EntitlementView | null>;
} {
  const { apiFetch } = useApi();
  const { userId } = useAuth();
  const query = useQuery({
    queryKey: queryKeys.entitlement(userId),
    queryFn: () => fetchEntitlement(apiFetch, userId!),
    enabled: !!userId,
    staleTime: FRESH_MS,
    // Coming back to the app (focusManager follows AppState) checks again.
    refetchOnWindowFocus: true,
  });

  const entitlement = query.data ?? null;
  const plan = entitlement?.plan ?? "free";

  const refetchQuery = query.refetch;
  const refetch = useCallback(async () => {
    const result = await refetchQuery();
    return result.data ?? null;
  }, [refetchQuery]);

  const ensure = useCallback(async () => {
    if (!userId) return null;
    try {
      return await queryClient.fetchQuery({
        queryKey: queryKeys.entitlement(userId),
        queryFn: () => fetchEntitlement(apiFetch, userId),
        staleTime: FRESH_MS,
      });
    } catch {
      return queryClient.getQueryData<EntitlementView>(queryKeys.entitlement(userId)) ?? null;
    }
  }, [apiFetch, userId]);

  return {
    entitlement,
    plan,
    limits: entitlement?.limits ?? limitsFor(plan),
    loading: query.isLoading,
    refetch,
    ensure,
  };
}

/**
 * The check before Add a pet: true when another pet fits the owner's plan.
 * Otherwise Free gets the paywall (`afterSheet` when the caller just closed a
 * sheet) and Plus a calm note; nothing starts. The server checks again.
 */
export function useCanAddPet(): (petCount: number, options?: { afterSheet?: boolean }) => Promise<boolean> {
  const { ensure } = useEntitlement();
  return useCallback(
    async (petCount, options = {}) => {
      const view = await ensure();
      const plan = view?.plan ?? "free";
      if (canAddPet(plan, petCount)) return true;
      if (plan === "free") openPaywall("pets", options);
      else alertPetLimit(limitsFor(plan).pets);
      return false;
    },
    [ensure],
  );
}
