import { useAuth } from "@clerk/expo";
import { useFocusEffect } from "expo-router";
import { useCallback, useSyncExternalStore } from "react";
import { useApi } from "./use-api";

// The in-app notification history: every reminder push the user was sent.
// It lives outside React so Home's bell, the menu, the history screen and the
// push handlers all share one copy.

export type AppNotification = {
  id: string;
  type: string;
  petId: string | null;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  readAt: string | null;
  createdAt: string;
};

type ApiFetch = ReturnType<typeof useApi>["apiFetch"];

type NotificationsState = {
  userId: string | null;
  /** Null until the first load. */
  items: AppNotification[] | null;
  /** Across the whole history, not just the loaded items. */
  unreadCount: number;
  error: string | null;
};

const EMPTY: NotificationsState = { userId: null, items: null, unreadCount: 0, error: null };

let state: NotificationsState = EMPTY;
const listeners = new Set<() => void>();
// Bumped when an edit starts and when it settles: a load that overlapped an
// edit may predate it on the server, so its result is dropped and the history
// reloads once no edit is in flight.
let editVersion = 0;
let editsInFlight = 0;
let reloadAfterEdits = false;
let load: { userId: string; version: number; promise: Promise<void> } | null = null;

function setState(next: NotificationsState) {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return state;
}

function reloadWhenSettled(apiFetch: ApiFetch, userId: string) {
  if (editsInFlight > 0) reloadAfterEdits = true;
  else void refreshNotifications(apiFetch, userId);
}

async function loadHistory(apiFetch: ApiFetch, userId: string, version: number): Promise<void> {
  // True when the result may not reflect the user's edits, or isn't theirs any more.
  const outdated = () => {
    if (state.userId !== userId) return true;
    if (editsInFlight === 0 && editVersion === version) return false;
    reloadWhenSettled(apiFetch, userId);
    return true;
  };
  try {
    const data = await apiFetch("/api/notifications");
    if (outdated()) return;
    setState({
      userId,
      items: data.notifications ?? [],
      unreadCount: data.unreadCount ?? 0,
      error: null,
    });
  } catch (err) {
    if (outdated()) return;
    setState({ ...state, error: (err as Error).message });
  }
}

/** Loads the latest history. Calls made while a load is running share it. */
export function refreshNotifications(apiFetch: ApiFetch, userId: string): Promise<void> {
  if (state.userId !== userId) setState({ ...EMPTY, userId });
  if (load && load.userId === userId && load.version === editVersion) return load.promise;

  const version = editVersion;
  const promise = loadHistory(apiFetch, userId, version).finally(() => {
    if (load?.promise === promise) load = null;
  });
  load = { userId, version, promise };
  return promise;
}

/**
 * Applies an edit on screen right away, then sends it. If the server refuses,
 * the history reloads so the screen shows what's really there, and the error
 * is rethrown for the caller to report.
 */
async function edit(
  apiFetch: ApiFetch,
  userId: string,
  apply: (s: NotificationsState) => NotificationsState,
  send: () => Promise<unknown>,
): Promise<void> {
  editVersion++;
  editsInFlight++;
  setState(apply(state));
  let failed = false;
  try {
    await send();
  } catch (err) {
    failed = true;
    throw err;
  } finally {
    editsInFlight--;
    editVersion++;
    if (failed || reloadAfterEdits) {
      reloadAfterEdits = false;
      reloadWhenSettled(apiFetch, userId);
    }
  }
}

export function setNotificationRead(
  apiFetch: ApiFetch,
  userId: string,
  id: string,
  read: boolean,
): Promise<void> {
  return edit(
    apiFetch,
    userId,
    (s) => {
      const target = s.items?.find((n) => n.id === id);
      if (!target || !!target.readAt === read) return s;
      return {
        ...s,
        items: s.items!.map((n) =>
          n.id === id ? { ...n, readAt: read ? new Date().toISOString() : null } : n,
        ),
        unreadCount: Math.max(0, s.unreadCount + (read ? -1 : 1)),
      };
    },
    async () => {
      const data = await apiFetch(`/api/notifications/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ read }),
      });
      // Already cleared, maybe on another screen or device: reload to drop it here too.
      if (!data.notification) reloadAfterEdits = true;
    },
  );
}

/**
 * Marks read the history entry of a reminder the phone rang by itself: it
 * carries no entry id (the server writes the entry when the reminder is due),
 * so it's found by its activity and kind. Best effort: offline, or before the
 * server has written it, there's nothing to mark.
 */
export async function markCareReminderRead(
  apiFetch: ApiFetch,
  userId: string,
  reminder: { planId: string; occurrenceDate: string; occurrenceTime: string; kind?: string },
): Promise<void> {
  await refreshNotifications(apiFetch, userId);
  const entry = state.items?.find((n) => {
    const d = n.data ?? {};
    return (
      !n.readAt &&
      d.planId === reminder.planId &&
      d.occurrenceDate === reminder.occurrenceDate &&
      d.occurrenceTime === reminder.occurrenceTime &&
      (d.kind ?? "due") === (reminder.kind ?? "due")
    );
  });
  if (entry) await setNotificationRead(apiFetch, userId, entry.id, true);
}

function newestSeen(): string | null {
  return state.items?.[0]?.createdAt ?? null;
}

export function useNotifications() {
  const { apiFetch } = useApi();
  const { userId } = useAuth();
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const mine = userId && snapshot.userId === userId ? snapshot : EMPTY;

  const refetch = useCallback(async () => {
    if (userId) await refreshNotifications(apiFetch, userId);
  }, [apiFetch, userId]);

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const setRead = useCallback(
    async (id: string, read: boolean) => {
      if (userId) await setNotificationRead(apiFetch, userId, id, read);
    },
    [apiFetch, userId],
  );

  const remove = useCallback(
    async (id: string) => {
      if (!userId) return;
      await edit(
        apiFetch,
        userId,
        (s) => {
          const target = s.items?.find((n) => n.id === id);
          if (!target) return s;
          return {
            ...s,
            items: s.items!.filter((n) => n.id !== id),
            unreadCount: Math.max(0, s.unreadCount - (target.readAt ? 0 : 1)),
          };
        },
        () => apiFetch(`/api/notifications/${id}`, { method: "DELETE" }),
      );
    },
    [apiFetch, userId],
  );

  const readAll = useCallback(async () => {
    const upTo = newestSeen();
    if (!userId || !upTo) return;
    const now = new Date().toISOString();
    await edit(
      apiFetch,
      userId,
      (s) => ({
        ...s,
        items: s.items?.map((n) => (n.readAt ? n : { ...n, readAt: now })) ?? null,
        unreadCount: 0,
      }),
      () =>
        apiFetch("/api/notifications", {
          method: "PATCH",
          body: JSON.stringify({ read: true, upTo }),
        }),
    );
  }, [apiFetch, userId]);

  const clearAll = useCallback(async () => {
    const upTo = newestSeen();
    if (!userId || !upTo) return;
    await edit(
      apiFetch,
      userId,
      (s) => ({ ...s, items: [], unreadCount: 0 }),
      () =>
        apiFetch("/api/notifications", {
          method: "DELETE",
          body: JSON.stringify({ upTo }),
        }),
    );
  }, [apiFetch, userId]);

  return {
    notifications: mine.items ?? [],
    loading: mine.items === null && !mine.error,
    error: mine.items === null ? mine.error : null,
    unreadCount: mine.unreadCount,
    refetch,
    setRead,
    remove,
    readAll,
    clearAll,
  };
}

/** The unread count, without loading anything; for badges inside a screen that does. */
export function useUnreadNotificationCount(): number {
  const { userId } = useAuth();
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return userId && snapshot.userId === userId ? snapshot.unreadCount : 0;
}
