import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { focusManager, QueryClient, type Query } from "@tanstack/react-query";
import type { Persister } from "@tanstack/react-query-persist-client";
import { AppState } from "react-native";
import { userKey } from "./user-storage";

/** How long a cached day stays usable offline. */
export const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Bump when the cached shape changes, so an old cache is thrown away instead of misread. */
export const CACHE_BUSTER = "1";

/**
 * Only what Home, Pets and pet profiles need is kept on the device: the pets
 * and each pet's week of activities, and the owner's plan (shown on Account
 * offline; the server still decides every limit). History, plans, chat and
 * health records stay online-only.
 */
const PERSISTED_QUERIES = new Set(["pets", "occurrences", "entitlement"]);

export const queryKeys = {
  pets: (userId: string | null | undefined) => ["pets", userId ?? null] as const,
  occurrences: (userId: string | null | undefined, petId: string | null) =>
    ["occurrences", userId ?? null, petId] as const,
  entitlement: (userId: string | null | undefined) => ["entitlement", userId ?? null] as const,
};

export function shouldPersistQuery(query: Query): boolean {
  return query.state.status === "success" && PERSISTED_QUERIES.has(String(query.queryKey[0]));
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Kept as long as the device copy, so a pet you haven't opened today is still there offline.
      gcTime: CACHE_MAX_AGE_MS,
      retry: 1,
      // The screens refetch on focus themselves (useFocusEffect).
      refetchOnWindowFocus: false,
    },
  },
});

let focusStarted = false;

/** Reopening the app counts as focus, so stale queries refresh when the owner comes back. */
export function startFocusTracking() {
  if (focusStarted) return;
  focusStarted = true;
  focusManager.setEventListener((setFocused) => {
    const subscription = AppState.addEventListener("change", (state) =>
      setFocused(state === "active"),
    );
    return () => subscription.remove();
  });
}

/**
 * The owner's cache on the device. Writes for anyone but `isCurrent()` are
 * ignored: the persister writes a moment after a change, and that write must
 * not bring back an owner who just signed out.
 */
export function persisterFor(userId: string, isCurrent: () => boolean): Persister {
  return createAsyncStoragePersister({
    key: userKey(userId, "query-cache"),
    throttleTime: 1000,
    storage: {
      getItem: (key) => AsyncStorage.getItem(key),
      setItem: async (key, value) => {
        if (isCurrent()) await AsyncStorage.setItem(key, value);
      },
      removeItem: (key) => AsyncStorage.removeItem(key),
    },
  });
}
