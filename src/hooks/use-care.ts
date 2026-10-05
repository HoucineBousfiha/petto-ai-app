import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useApi } from "./use-api";
import type { ComputedOccurrence, CareType } from "@/server/care/types";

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
  status: string;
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

type OccurrenceCache = {
  overdue: ComputedOccurrence[];
  today: ComputedOccurrence[];
  upcoming: ComputedOccurrence[];
};

const occurrenceCacheMap = new Map<string, OccurrenceCache>();

/** Open occurrences go overdue when their time passes, including one moved to a new time. */
function canBeOverdue(occ: ComputedOccurrence): boolean {
  return occ.status === "pending" || occ.status === "rescheduled";
}

function reclassify(cache: OccurrenceCache): OccurrenceCache {
  const now = new Date();
  const todayDate = todayStr();
  const nowMs = now.getTime();

  const all = [...cache.overdue, ...cache.today, ...cache.upcoming];
  const overdueList: ComputedOccurrence[] = [];
  const todayList: ComputedOccurrence[] = [];
  const upcomingList: ComputedOccurrence[] = [];

  for (const occ of all) {
    if (occ.dueDate < todayDate) {
      overdueList.push(occ);
    } else if (occ.dueDate === todayDate) {
      if (canBeOverdue(occ)) {
        const [h, m] = occ.dueTime.split(":").map(Number);
        const occMs = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0).getTime();
        if (occMs <= nowMs) {
          overdueList.push(occ);
        } else {
          todayList.push(occ);
        }
      } else {
        todayList.push(occ);
      }
    } else {
      upcomingList.push(occ);
    }
  }

  return { overdue: overdueList, today: todayList, upcoming: upcomingList };
}

function getNextTransitionMs(cache: OccurrenceCache): number | null {
  const now = new Date();
  const nowMs = now.getTime();
  const todayDate = todayStr();

  let nearest: number | null = null;

  const candidates = [...cache.today, ...cache.upcoming];
  for (const occ of candidates) {
    if (!canBeOverdue(occ) || occ.dueDate !== todayDate) continue;
    const [h, m] = occ.dueTime.split(":").map(Number);
    const occMs = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0).getTime();
    if (occMs > nowMs) {
      const diff = occMs - nowMs;
      if (nearest === null || diff < nearest) nearest = diff;
    }
  }

  return nearest;
}

export function useOccurrences(petId: string | null) {
  const { apiFetch } = useApi();
  const [overdue, setOverdue] = useState<ComputedOccurrence[]>([]);
  const [today, setToday] = useState<ComputedOccurrence[]>([]);
  const [upcoming, setUpcoming] = useState<ComputedOccurrence[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const prevPetIdRef = useRef<string | null>(null);
  const [dataVersion, setDataVersion] = useState(0);

  const applyCache = useCallback((result: OccurrenceCache) => {
    setOverdue(result.overdue);
    setToday(result.today);
    setUpcoming(result.upcoming);
  }, []);

  if (petId !== prevPetIdRef.current) {
    prevPetIdRef.current = petId;
    const cached = petId ? occurrenceCacheMap.get(petId) : null;
    if (cached && petId) {
      const fresh = reclassify(cached);
      occurrenceCacheMap.set(petId, fresh);
      applyCache(fresh);
      setLoading(false);
    } else {
      setOverdue([]);
      setToday([]);
      setUpcoming([]);
      setLoading(true);
    }
    setError(null);
  }

  const refetch = useCallback(async (): Promise<OccurrenceCache | null> => {
    if (!petId) return null;
    try {
      setError(null);
      const start = todayStr();
      const end = futureStr(7);
      const data = await apiFetch(
        `/api/care/occurrences?petId=${petId}&startDate=${start}&endDate=${end}&classify=true`,
      );
      const result: OccurrenceCache = {
        overdue: data.overdue ?? [],
        today: data.today ?? [],
        upcoming: data.upcoming ?? [],
      };
      occurrenceCacheMap.set(petId, result);
      applyCache(result);
      setDataVersion((v) => v + 1);
      return result;
    } catch (err) {
      setError((err as Error).message);
      return null;
    } finally {
      setLoading(false);
    }
  }, [petId, apiFetch, applyCache]);

  useEffect(() => {
    if (!petId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;

    function scheduleNext() {
      if (timer) clearTimeout(timer);
      const cached = occurrenceCacheMap.get(petId!);
      if (!cached) return;
      const ms = getNextTransitionMs(cached);
      if (ms === null) return;
      const delay = ms + 1000;
      timer = setTimeout(() => {
        const c = occurrenceCacheMap.get(petId!);
        if (c) {
          const fresh = reclassify(c);
          occurrenceCacheMap.set(petId!, fresh);
          applyCache(fresh);
        }
        void refetch();
        scheduleNext();
      }, delay);
    }

    scheduleNext();

    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        const cached = occurrenceCacheMap.get(petId);
        if (cached) {
          const fresh = reclassify(cached);
          occurrenceCacheMap.set(petId, fresh);
          applyCache(fresh);
        }
        void refetch();
        scheduleNext();
      }
    });

    return () => {
      if (timer) clearTimeout(timer);
      sub.remove();
    };
  }, [petId, applyCache, refetch, dataVersion]);

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  return { overdue, today, upcoming, loading, error, refetch };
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

const logsCacheMap = new Map<string, CareLogData[]>();

/** Local calendar days as YYYY-MM-DD, both ends inclusive. */
export type DateRange = { from: string; to: string };

function localDayStart(dateStr: string, addDays = 0): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d + addDays);
}

function logsCacheKey(petId: string, range: DateRange | null): string {
  return range ? `${petId}|${range.from}|${range.to}` : petId;
}

export function useCareLogs(petId: string | null, range: DateRange | null = null) {
  const { apiFetch } = useApi();
  const [logs, setLogs] = useState<CareLogData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const from = range?.from ?? null;
  const to = range?.to ?? null;
  const cacheKey = petId ? logsCacheKey(petId, from && to ? { from, to } : null) : null;
  const prevKeyRef = useRef<string | null>(null);

  if (cacheKey !== prevKeyRef.current) {
    prevKeyRef.current = cacheKey;
    const cached = cacheKey ? logsCacheMap.get(cacheKey) : null;
    if (cached) {
      setLogs(cached);
      setLoading(false);
    } else {
      setLogs([]);
      setLoading(true);
    }
    setError(null);
  }

  const refetch = useCallback(async () => {
    if (!petId) return;
    const key = logsCacheKey(petId, from && to ? { from, to } : null);
    // Send the local days' bounds as instants, so the server needs no timezone.
    const query =
      from && to
        ? `&after=${encodeURIComponent(localDayStart(from).toISOString())}` +
          `&before=${encodeURIComponent(localDayStart(to, 1).toISOString())}&limit=100`
        : "";
    try {
      setError(null);
      const data = await apiFetch(`/api/care/logs?petId=${petId}${query}`);
      const result = data.logs ?? [];
      logsCacheMap.set(key, result);
      // A response for a pet or range the screen has since left is only cached.
      if (prevKeyRef.current === key) setLogs(result);
    } catch (err) {
      if (prevKeyRef.current === key) setError((err as Error).message);
    } finally {
      if (prevKeyRef.current === key) setLoading(false);
    }
  }, [petId, from, to, apiFetch]);

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  return { logs, loading, error, refetch };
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

  const snoozeOccurrence = useCallback(
    async (planId: string, date: string, time: string, snoozedUntil: string) => {
      return apiFetch("/api/care/occurrences/action", {
        method: "POST",
        body: JSON.stringify({
          planId,
          occurrenceDate: date,
          occurrenceTime: time,
          action: "snoozed",
          snoozedUntil,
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
    snoozeOccurrence,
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
