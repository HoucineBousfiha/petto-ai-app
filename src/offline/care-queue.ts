import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Sentry from "@sentry/react-native";
import { onlineManager } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { IDEMPOTENCY_HEADER } from "@/server/idempotency-core";
import { ActionQueue } from "./action-queue";
import { applyPending, pendingTaps, type QueuedAction, type SendOutcome } from "./queue";
import { queryClient } from "./query-client";

/** `apiFetch` from `useApi`, the one place that adds the token and the language. */
export type QueueApiFetch = (
  path: string,
  options?: RequestInit,
  config?: { freshToken?: boolean },
) => Promise<unknown>;

let apiFetch: QueueApiFetch | null = null;

/** Hands the queue the signed-in app's `apiFetch` (UserDataProvider does). */
export function setCareQueueFetch(fetcher: QueueApiFetch | null) {
  apiFetch = fetcher;
}

async function send(item: QueuedAction, options: { freshToken: boolean }): Promise<SendOutcome> {
  if (!apiFetch) return { ok: false };
  try {
    await apiFetch(
      "/api/care/occurrences/action",
      {
        method: "POST",
        headers: { [IDEMPOTENCY_HEADER]: item.key },
        body: JSON.stringify({
          planId: item.planId,
          occurrenceDate: item.occurrenceDate,
          occurrenceTime: item.occurrenceTime,
          action: item.action,
          recordedAt: item.recordedAt,
          ...(item.action === "snoozed" ? { snoozeMinutes: item.snoozeMinutes } : {}),
        }),
      },
      { freshToken: options.freshToken },
    );
    return { ok: true };
  } catch (err) {
    const e = err as { status?: number; code?: string };
    return { ok: false, status: e.status, code: e.code };
  }
}

/** A pet's cached activities, as [key, data]. */
function occurrenceQueries(petId: string) {
  return queryClient.getQueriesData<OccurrenceGroups>({
    queryKey: ["occurrences"],
    predicate: (q) => q.queryKey[2] === petId,
  });
}

export type OccurrenceGroups<T extends OccurrenceLike = OccurrenceLike> = {
  overdue: T[];
  today: T[];
  upcoming: T[];
};

type OccurrenceLike = { planId: string; date: string; time: string; status: string };

/** A pet's activities with its queued taps applied. */
export function withPendingTaps<G extends OccurrenceGroups<any>>(groups: G, petId: string): G {
  const taps = pendingTaps(careQueue.getState().items, petId);
  if (taps.size === 0) return groups;
  return {
    ...groups,
    overdue: applyPending(groups.overdue, taps),
    today: applyPending(groups.today, taps),
    upcoming: applyPending(groups.upcoming, taps),
  };
}

/** Shows queued taps in the cached activities, so Home, and Home after a restart, has them. */
export function showPendingTaps() {
  const { items } = careQueue.getState();
  const pets = new Set(items.map((i) => i.petId));
  for (const petId of pets) {
    for (const [key, data] of occurrenceQueries(petId)) {
      if (!data) continue;
      const next = withPendingTaps(data, petId);
      if (next !== data) queryClient.setQueryData(key, next);
    }
  }
}

export const careQueue = new ActionQueue({
  storage: AsyncStorage,
  send,
  newKey: randomUUID,
  isOnline: () => onlineManager.isOnline(),
  onSettled: (item, result, outcome) => {
    if (result === "dropped") {
      // The server's answer wins (deleted, plan changed…): nothing to show the
      // owner but the refreshed day. Ids only, never pet data.
      Sentry.captureMessage("Queued care action dropped", {
        level: "warning",
        tags: {
          status: outcome.ok ? "ok" : String(outcome.status ?? "none"),
          code: outcome.ok ? undefined : outcome.code,
        },
        extra: { key: item.key, planId: item.planId, action: item.action },
      });
    }
    void queryClient.invalidateQueries({
      queryKey: ["occurrences"],
      predicate: (q) => q.queryKey[2] === item.petId,
    });
  },
});

careQueue.subscribe(showPendingTaps);
