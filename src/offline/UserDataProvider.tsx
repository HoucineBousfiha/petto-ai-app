import { useAuth } from "@clerk/expo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { IsRestoringProvider, onlineManager, QueryClientProvider } from "@tanstack/react-query";
import {
  persistQueryClientRestore,
  persistQueryClientSubscribe,
} from "@tanstack/react-query-persist-client";
import { useEffect, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { identifyPurchaser } from "@/billing/purchases";
import { useApi } from "@/hooks/use-api";
import { cancelLocalReminders } from "@/hooks/use-local-reminders";
import { careQueue, setCareQueueFetch, showPendingTaps } from "./care-queue";
import { takeInSnoozeInbox } from "@/notifications/reminder-actions";
import { startNetworkTracking } from "./network";
import {
  CACHE_BUSTER,
  CACHE_MAX_AGE_MS,
  persisterFor,
  queryClient,
  shouldPersistQuery,
  startFocusTracking,
} from "./query-client";
import { clearOtherUsersData } from "./user-storage";

startNetworkTracking();
startFocusTracking();

/** The account whose data the app holds now (undefined until known); checked before every device write. */
let currentUserId: string | null | undefined = undefined;

/**
 * Holds the signed-in owner's data on the device: the cached pets and days
 * (restored before the screens ask for them, so offline Home has them), and
 * the queue of Done/Skip taps. Signing out or switching account clears the
 * memory copies and removes every other owner's data from the device, and
 * moves RevenueCat to the new owner (or logs it out), so purchases follow the
 * account.
 */
export function UserDataProvider({ children }: { children: ReactNode }) {
  const { isLoaded, userId } = useAuth();
  const { apiFetch } = useApi();
  const [restoredFor, setRestoredFor] = useState<string | null>(null);

  useEffect(() => {
    setCareQueueFetch(apiFetch);
    return () => setCareQueueFetch(null);
  }, [apiFetch]);

  useEffect(() => {
    if (!isLoaded) return;
    const owner = userId ?? null;
    // Reminders scheduled on the phone belong to whoever was signed in.
    if (!owner || (currentUserId && currentUserId !== owner)) {
      void cancelLocalReminders();
    }
    currentUserId = owner;
    queryClient.clear();
    void careQueue.setUser(owner).then(() => careQueue.retryNow());
    void clearOtherUsersData(AsyncStorage, owner).catch(() => {});
    void identifyPurchaser(owner);
    if (!owner) return;

    let unsubscribe: (() => void) | null = null;
    let cancelled = false;
    const options = {
      queryClient,
      persister: persisterFor(owner, () => currentUserId === owner),
      maxAge: CACHE_MAX_AGE_MS,
      buster: CACHE_BUSTER,
      dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery },
    };
    void persistQueryClientRestore(options)
      .catch(() => {})
      .finally(() => {
        if (cancelled) return;
        // Snoozes tapped on a reminder while the app was closed join the queue before Home shows.
        void careQueue.setUser(owner).then(takeInSnoozeInbox).then(showPendingTaps);
        unsubscribe = persistQueryClientSubscribe(options);
        setRestoredFor(owner);
      });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [isLoaded, userId]);

  // Sends the queue when the connection comes back and when the app reopens.
  useEffect(() => {
    const offOnline = onlineManager.subscribe((online) => {
      if (online) void careQueue.retryNow();
    });
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") void takeInSnoozeInbox().then(() => careQueue.retryNow());
    });
    return () => {
      offOnline();
      appState.remove();
    };
  }, []);

  const restoring = isLoaded && !!userId && restoredFor !== userId;

  return (
    <QueryClientProvider client={queryClient}>
      <IsRestoringProvider value={restoring}>{children}</IsRestoringProvider>
    </QueryClientProvider>
  );
}
