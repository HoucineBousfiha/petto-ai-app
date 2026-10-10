import { useAuth } from "@clerk/expo";
import { onlineManager, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useApi } from "./use-api";
import { careQueue, withPendingTaps } from "@/offline/care-queue";
import { queryKeys } from "@/offline/query-client";
import { groupForHome, nextGroupChangeIn } from "@/server/care/occurrences";
import type { ClassifiedOccurrence, CareType } from "@/server/care/types";

export type CarePlanData = {
  id: string;
  petId: string;
  type: CareType;
  title: string;
  description: string | null;
  timesOfDay: string[];
  timezone: string;
  repeatRule: {
    type: "once" | "daily" | "weekdays" | "interval";
    weekdays?: number[];
    intervalDays?: number;
    endDate?: string;
  };
  startDate: string;
  extraDetails: Record<string, string> | null;
  /** Minutes ahead of each occurrence to send a heads-up; null for none. */
  remindBeforeMinutes: number | null;
  /** False for no reminders at all. */
  remindersEnabled: boolean;
  source: string;
  isActive: boolean;
  createdAt: string;
};

/** An occurrence as the edit sheet saves it: where it's due, and its reminders. */
export type OccurrenceEdit = {
  dueDate: string;
  dueTime: string;
  remindersEnabled: boolean;
  /** Null for no heads-up. */
  remindBeforeMinutes: number | null;
};

export type CareLogData = {
  id: string;
  planId: string | null;
  petId: string;
  type: string;
  title: string;
  /** "completed", "skipped" or "missed". */
  status: string;
  /** The occurrence's slot in its plan; null on entries from before slots were recorded. */
  occurrenceDate: string | null;
  occurrenceTime: string | null;
  scheduledAt: string;
  recordedAt: string;
  completedBy: string | null;
  notes: string | null;
  extraDetails: Record<string, string> | null;
};

export type CareSuggestionData = {
  id: string;
  petId: string;
  type: string;
  title: string;
  suggestedTime: string;
  repeatRule: {
    type: "once" | "daily" | "weekdays" | "interval";
    weekdays?: number[];
    intervalDays?: number;
  };
  extraDetails: Record<string, string> | null;
  isPreselected: boolean;
  source: string;
  status: string;
};

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function futureStr(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export type OccurrenceCache = {
  overdue: ClassifiedOccurrence[];
  today: ClassifiedOccurrence[];
  upcoming: ClassifiedOccurrence[];
  /** The server's time when it read this week; the phone's own reminders report it back. */
  asOf?: string | null;
};

type ApiFetch = ReturnType<typeof useApi>["apiFetch"];

/**
 * A pet's week (overdue, today and the next 7 days), with Done/Skip/Snooze taps still
 * in the offline queue applied. Home shows it; the phone's reminders are
 * scheduled from it.
 */
export async function fetchOccurrences(apiFetch: ApiFetch, petId: string): Promise<OccurrenceCache> {
  const start = todayStr();
  const end = futureStr(7);
  const data = await apiFetch(
    `/api/care/occurrences?petId=${petId}&startDate=${start}&endDate=${end}&classify=true`,
  );
  return withPendingTaps(
    {
      overdue: data.overdue ?? [],
      today: data.today ?? [],
      upcoming: data.upcoming ?? [],
      asOf: typeof data.asOf === "string" ? data.asOf : null,
    },
    petId,
  );
}

const NO_OCCURRENCES: OccurrenceCache = { overdue: [], today: [], upcoming: [] };

/** Regroups the cached occurrences as time passes, the way the server groups them. */
function reclassify(cache: OccurrenceCache): OccurrenceCache {
  const todayDate = todayStr();
  return groupForHome(
    [...cache.overdue, ...cache.today, ...cache.upcoming],
    Date.now(),
    () => todayDate,
  );
}

/** Until an activity next falls due, or leaves Overdue at midnight or after 48 hours. */
function getNextTransitionMs(cache: OccurrenceCache): number | null {
  return nextGroupChangeIn([...cache.overdue, ...cache.today, ...cache.upcoming], Date.now());
}

/**
 * A pet's overdue, today and upcoming activities: from the device cache first
 * (also offline, and regrouped for the time that has passed since), refreshed
 * from the server in the background. Done/Skip taps still in the offline
 * queue show as done/skipped.
 */
export function useOccurrences(petId: string | null) {
  const { apiFetch } = useApi();
  const { userId } = useAuth();
  // Bumped when a group change falls due, so the cached day is regrouped.
  const [clock, setClock] = useState(0);

  const {
    data,
    error: queryError,
    isPending,
    fetchStatus,
    dataUpdatedAt,
    refetch: refetchQuery,
  } = useQuery({
    queryKey: queryKeys.occurrences(userId, petId),
    queryFn: () => fetchOccurrences(apiFetch, petId!),
    enabled: !!userId && !!petId,
  });

  // `clock` is read so a timer tick regroups the same data.
  const groups = useMemo(
    () => (data && clock >= 0 ? reclassify(data) : NO_OCCURRENCES),
    [data, clock],
  );

  const queryClient = useQueryClient();
  const refetch = useCallback(async (): Promise<OccurrenceCache | null> => {
    if (!petId) return null;
    // Offline a refetch would wait for the network; the cached day is the answer.
    if (!onlineManager.isOnline()) {
      const cached = queryClient.getQueryData<OccurrenceCache>(queryKeys.occurrences(userId, petId));
      return cached ? reclassify(cached) : null;
    }
    const result = await refetchQuery({ cancelRefetch: false });
    return result.data ? reclassify(result.data) : null;
  }, [petId, userId, queryClient, refetchQuery]);

  useEffect(() => {
    if (!data) return;
    const ms = getNextTransitionMs(reclassify(data));
    if (ms === null) return;
    const timer = setTimeout(() => {
      setClock((c) => c + 1);
      void refetch();
    }, ms + 1000);
    return () => clearTimeout(timer);
  }, [data, dataUpdatedAt, clock, refetch]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        setClock((c) => c + 1);
        void refetch();
      }
    });
    return () => sub.remove();
  }, [refetch]);

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  // Offline with nothing cached for this pet: the fetch waits for the network.
  const unavailable = !!petId && isPending && fetchStatus === "paused";

  return {
    ...groups,
    loading: !!petId && isPending && !unavailable,
    /** True offline when this pet's day was never loaded on this device. */
    unavailable,
    // A failed refresh keeps the cached day on screen.
    error: data ? null : queryError ? (queryError as Error).message : null,
    refetch,
  };
}

const plansCacheMap = new Map<string, CarePlanData[]>();

export function useCarePlans(petId: string | null) {
  const { apiFetch } = useApi();
  const cached = petId ? plansCacheMap.get(petId) : null;
  const [plans, setPlans] = useState<CarePlanData[]>(cached ?? []);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState<string | null>(null);
  const prevPetIdRef = useRef<string | null>(petId);

  if (petId !== prevPetIdRef.current) {
    prevPetIdRef.current = petId;
    const c = petId ? plansCacheMap.get(petId) : null;
    if (c) {
      setPlans(c);
      setLoading(false);
    } else {
      setPlans([]);
      setLoading(true);
    }
    setError(null);
  }

  const refetch = useCallback(async () => {
    if (!petId) return;
    try {
      setError(null);
      const data = await apiFetch(`/api/care/plans?petId=${petId}`);
      const result = data.plans ?? [];
      plansCacheMap.set(petId, result);
      setPlans(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [petId, apiFetch]);

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  return { plans, loading, error, refetch };
}

/** A pet's History as loaded so far: the pages in order, and where the next one starts. */
type LoadedLogs = { logs: CareLogData[]; nextCursor: string | null };

const logsCacheMap = new Map<string, LoadedLogs>();

/** History entries loaded per page. */
const LOGS_PAGE_SIZE = 50;

/** Local calendar days as YYYY-MM-DD, both ends inclusive. */
export type DateRange = { from: string; to: string };

function localDayStart(dateStr: string, addDays = 0): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d + addDays);
}

function logsCacheKey(petId: string, range: DateRange | null): string {
  return range ? `${petId}|${range.from}|${range.to}` : petId;
}

/**
 * A pet's History, newest first, loaded a page at a time: `loadMore` adds the
 * next page as the owner scrolls; `refetch` starts again from the newest.
 */
export function useCareLogs(petId: string | null, range: DateRange | null = null) {
  const { apiFetch } = useApi();
  const [loaded, setLoaded] = useState<LoadedLogs>({ logs: [], nextCursor: null });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only the next page failed: what's loaded stays, and the footer offers to try again.
  const [moreFailed, setMoreFailed] = useState(false);
  const from = range?.from ?? null;
  const to = range?.to ?? null;
  const cacheKey = petId ? logsCacheKey(petId, from && to ? { from, to } : null) : null;
  const prevKeyRef = useRef<string | null>(null);
  // The page being fetched, so a scroll can't ask for the same one twice.
  const loadingMoreRef = useRef<string | null>(null);

  if (cacheKey !== prevKeyRef.current) {
    prevKeyRef.current = cacheKey;
    const cached = cacheKey ? logsCacheMap.get(cacheKey) : null;
    if (cached) {
      setLoaded(cached);
      setLoading(false);
    } else {
      setLoaded({ logs: [], nextCursor: null });
      setLoading(true);
    }
    setLoadingMore(false);
    setMoreFailed(false);
    setError(null);
  }

  // Send the local days' bounds as instants, so the server needs no timezone.
  const pageUrl = useCallback(
    (cursor: string | null) => {
      const window =
        from && to
          ? `&after=${encodeURIComponent(localDayStart(from).toISOString())}` +
            `&before=${encodeURIComponent(localDayStart(to, 1).toISOString())}`
          : "";
      const after = cursor ? `&cursor=${encodeURIComponent(cursor)}` : "";
      return `/api/care/logs?petId=${petId}${window}&limit=${LOGS_PAGE_SIZE}${after}`;
    },
    [petId, from, to],
  );

  const store = useCallback((key: string, next: LoadedLogs) => {
    logsCacheMap.set(key, next);
    // A response for a pet or range the screen has since left is only cached.
    if (prevKeyRef.current === key) setLoaded(next);
  }, []);

  const refetch = useCallback(async () => {
    if (!petId) return;
    const key = logsCacheKey(petId, from && to ? { from, to } : null);
    try {
      setError(null);
      const data = await apiFetch(pageUrl(null));
      loadingMoreRef.current = null;
      if (prevKeyRef.current === key) setMoreFailed(false);
      store(key, { logs: data.logs ?? [], nextCursor: data.nextCursor ?? null });
    } catch (err) {
      if (prevKeyRef.current === key) setError((err as Error).message);
    } finally {
      if (prevKeyRef.current === key) setLoading(false);
    }
  }, [petId, from, to, apiFetch, pageUrl, store]);

  const loadMore = useCallback(async () => {
    if (!petId || !cacheKey) return;
    const current = logsCacheMap.get(cacheKey);
    const cursor = current?.nextCursor;
    if (!current || !cursor || loadingMoreRef.current === cursor) return;
    loadingMoreRef.current = cursor;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const data = await apiFetch(pageUrl(cursor));
      const latest = logsCacheMap.get(cacheKey);
      // Started over (a refresh) while this page was on its way: it no longer follows.
      if (latest?.nextCursor !== cursor) return;
      const known = new Set(latest.logs.map((l) => l.id));
      store(cacheKey, {
        logs: [...latest.logs, ...(data.logs ?? []).filter((l: CareLogData) => !known.has(l.id))],
        nextCursor: data.nextCursor ?? null,
      });
    } catch {
      if (prevKeyRef.current === cacheKey) setMoreFailed(true);
    } finally {
      if (loadingMoreRef.current === cursor) loadingMoreRef.current = null;
      if (prevKeyRef.current === cacheKey) setLoadingMore(false);
    }
  }, [petId, cacheKey, apiFetch, pageUrl, store]);

  /** Changes one loaded entry in place (a late fix), keeping the pages already loaded. */
  const updateLog = useCallback(
    (id: string, patch: Partial<CareLogData>) => {
      if (!cacheKey) return;
      const current = logsCacheMap.get(cacheKey);
      if (!current) return;
      store(cacheKey, { ...current, logs: current.logs.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
    },
    [cacheKey, store],
  );

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  return {
    logs: loaded.logs,
    loading,
    loadingMore,
    hasMore: !!loaded.nextCursor,
    moreFailed,
    error,
    refetch,
    loadMore,
    updateLog,
  };
}

const suggestionsCacheMap = new Map<string, CareSuggestionData[]>();

export function useCareSuggestions(petId: string | null) {
  const { apiFetch } = useApi();
  const cached = petId ? suggestionsCacheMap.get(petId) : null;
  const [suggestions, setSuggestions] = useState<CareSuggestionData[]>(cached ?? []);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState<string | null>(null);
  const prevPetIdRef = useRef<string | null>(petId);

  if (petId !== prevPetIdRef.current) {
    prevPetIdRef.current = petId;
    const c = petId ? suggestionsCacheMap.get(petId) : null;
    if (c) {
      setSuggestions(c);
      setLoading(false);
    } else {
      setSuggestions([]);
      setLoading(true);
    }
    setError(null);
  }

  const refetch = useCallback(async () => {
    if (!petId) return;
    try {
      setError(null);
      const data = await apiFetch(`/api/care/suggestions?petId=${petId}`);
      const result = data.suggestions ?? [];
      suggestionsCacheMap.set(petId, result);
      setSuggestions(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [petId, apiFetch]);

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  return { suggestions, loading, error, refetch };
}

/**
 * Done or Skip on Home: shown at once, kept in the device's queue (it survives
 * a restart) and sent when there's a connection, applied once by the server
 * however often it's retried. Works offline.
 */
export function queueCareAction(
  occ: Pick<ClassifiedOccurrence, "petId" | "planId" | "date" | "time">,
  action: "completed" | "skipped",
) {
  return careQueue.add({
    petId: occ.petId,
    planId: occ.planId,
    occurrenceDate: occ.date,
    occurrenceTime: occ.time,
    action,
  });
}

/**
 * Snooze on Home ("remind me again in 15 minutes"): queued like Done and Skip,
 * so it works offline; the activity moves at once and its reminder with it.
 */
export function queueSnooze(
  occ: Pick<ClassifiedOccurrence, "petId" | "planId" | "date" | "time">,
  snoozeMinutes: number,
) {
  return careQueue.add({
    petId: occ.petId,
    planId: occ.planId,
    occurrenceDate: occ.date,
    occurrenceTime: occ.time,
    action: "snoozed",
    snoozeMinutes,
  });
}

/** Everything else changes care on the server directly, and needs a connection. */
export function useCareActions() {
  const { apiFetch } = useApi();

  const completeOccurrence = useCallback(
    async (planId: string, date: string, time: string) => {
      return apiFetch("/api/care/occurrences/action", {
        method: "POST",
        body: JSON.stringify({
          planId,
          occurrenceDate: date,
          occurrenceTime: time,
          action: "completed",
        }),
      });
    },
    [apiFetch],
  );

  const skipOccurrence = useCallback(
    async (planId: string, date: string, time: string) => {
      return apiFetch("/api/care/occurrences/action", {
        method: "POST",
        body: JSON.stringify({
          planId,
          occurrenceDate: date,
          occurrenceTime: time,
          action: "skipped",
        }),
      });
    },
    [apiFetch],
  );

  const rescheduleOccurrence = useCallback(
    async (
      planId: string,
      date: string,
      time: string,
      newDate: string,
      newTime: string,
    ) => {
      return apiFetch("/api/care/occurrences/action", {
        method: "POST",
        body: JSON.stringify({
          planId,
          occurrenceDate: date,
          occurrenceTime: time,
          action: "rescheduled",
          rescheduledDate: newDate,
          rescheduledTime: newTime,
        }),
      });
    },
    [apiFetch],
  );

  // Edit and delete change this one occurrence only, never its plan.
  const editOccurrence = useCallback(
    async (planId: string, date: string, time: string, edit: OccurrenceEdit) => {
      return apiFetch("/api/care/occurrences/action", {
        method: "POST",
        body: JSON.stringify({
          planId,
          occurrenceDate: date,
          occurrenceTime: time,
          action: "edited",
          ...edit,
        }),
      });
    },
    [apiFetch],
  );

  const deleteOccurrence = useCallback(
    async (planId: string, date: string, time: string) => {
      return apiFetch("/api/care/occurrences/action", {
        method: "POST",
        body: JSON.stringify({
          planId,
          occurrenceDate: date,
          occurrenceTime: time,
          action: "deleted",
        }),
      });
    },
    [apiFetch],
  );

  const createPlan = useCallback(
    async (plan: Omit<CarePlanData, "id" | "createdAt" | "isActive" | "source"> & { source?: string }) => {
      return apiFetch("/api/care/plans", {
        method: "POST",
        body: JSON.stringify(plan),
      });
    },
    [apiFetch],
  );

  const updatePlan = useCallback(
    async (planId: string, updates: Partial<CarePlanData>) => {
      return apiFetch(`/api/care/plans/${planId}`, {
        method: "PUT",
        body: JSON.stringify(updates),
      });
    },
    [apiFetch],
  );

  const deletePlan = useCallback(
    async (planId: string) => {
      return apiFetch(`/api/care/plans/${planId}`, {
        method: "DELETE",
      });
    },
    [apiFetch],
  );

  const acceptSuggestions = useCallback(
    async (
      petId: string,
      selectedIds: string[],
      timezone: string,
      timeOverrides?: Record<string, string>,
    ) => {
      return apiFetch("/api/care/suggestions", {
        method: "POST",
        body: JSON.stringify({ petId, selectedIds, timezone, timeOverrides }),
      });
    },
    [apiFetch],
  );

  const dismissSuggestions = useCallback(
    async (petId: string) => {
      return apiFetch(`/api/care/suggestions?petId=${petId}`, {
        method: "DELETE",
      });
    },
    [apiFetch],
  );

  return {
    completeOccurrence,
    skipOccurrence,
    rescheduleOccurrence,
    editOccurrence,
    deleteOccurrence,
    createPlan,
    updatePlan,
    deletePlan,
    acceptSuggestions,
    dismissSuggestions,
  };
}
