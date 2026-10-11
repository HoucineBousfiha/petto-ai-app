import { useAuth } from "@clerk/expo";
import { useFocusEffect } from "expo-router";
import { useCallback, useSyncExternalStore } from "react";
import type { AssistantUsage } from "@/server/assistant/types";
import { PLAN_LIMITS } from "@/server/plan/limits";
import { useApi } from "./use-api";

// Today's assistant allowance (the owner's plan's), shared by the chat and the
// account screen. It lives outside React so a sent message updates both at
// once; the plan's fetch (use-entitlement) updates it too.
let current: { userId: string; usage: AssistantUsage } | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Records the allowance as the server last reported it. */
export function setAssistantUsage(userId: string, usage: AssistantUsage) {
  current = { userId, usage };
  for (const listener of listeners) listener();
}

/** Records that today's allowance is all used, on the plan the server named. */
export function markAssistantLimitReached(userId: string, plan?: "free" | "plus") {
  const known = current?.userId === userId ? current.usage : null;
  const onPlan = plan ?? known?.plan ?? "free";
  const limit = known && known.plan === onPlan ? known.limit : PLAN_LIMITS[onPlan].assistantMessagesPerDay;
  setAssistantUsage(userId, { used: limit, limit, remaining: 0, plan: onPlan });
}

/** Today's assistant messages against the plan's daily allowance; null until first loaded. Refreshes on focus. */
export function useAssistantUsage() {
  const { apiFetch } = useApi();
  const { userId } = useAuth();
  const stored = useSyncExternalStore(subscribe, () => current);
  // Another account's numbers aren't this one's.
  const usage = stored && stored.userId === userId ? stored.usage : null;

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const data = await apiFetch(`/api/assistant/usage?timezone=${encodeURIComponent(timeZone)}`);
      setAssistantUsage(userId, data.usage as AssistantUsage);
    } catch {
      // Keeps what it last showed; the next focus tries again.
    }
  }, [apiFetch, userId]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  return { usage, refresh };
}
