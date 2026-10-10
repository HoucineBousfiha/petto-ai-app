import { useAuth } from "@clerk/expo";
import { onlineManager, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { useActivePet } from "./use-active-pet";
import { useApi } from "./use-api";
import { queryClient as appQueryClient, queryKeys } from "@/offline/query-client";

export type Pet = {
  id: string;
  userId: string;
  name: string;
  species: string | null;
  breed: string | null;
  birthdate: string | null;
  /** An age the owner only estimated; `birthdate` is then its middle month, never shown as a date. */
  ageEstimate: import("@/utils/pet-age").AgeEstimate | null;
  sex: string | null;
  weightKg: string | null;
  activityLevel: string | null;
  diet: string | null;
  allergies: string | null;
  notes: string | null;
  aiSummary: string | null;
  photoFileId: string | null;
  photoUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

type UsePetsReturn = {
  pets: Pet[];
  loading: boolean;
  /**
   * Only when there are no pets to show: "provisioning" while a new account is
   * set up, "offline" with no connection and nothing cached yet, else the message.
   */
  error: string | null;
  refetch: () => Promise<void>;
  /** Shows a change straight away, e.g. a saved edit, before the next fetch confirms it. */
  updatePets: (update: (pets: Pet[]) => Pet[]) => void;
  hasPets: boolean;
};

const NO_PETS: Pet[] = [];

/** Fetches the pets again next time a screen asks, e.g. after adding one. */
export function invalidatePetsCache() {
  void appQueryClient.invalidateQueries({ queryKey: ["pets"] });
}

/**
 * The owner's pets, from the device cache first (also offline), refreshed from
 * the server in the background. One query for every screen that shows them.
 */
function usePetsQuery() {
  const { apiFetch } = useApi();
  const { userId } = useAuth();
  return useQuery({
    queryKey: queryKeys.pets(userId),
    queryFn: async (): Promise<Pet[]> => {
      const data = await apiFetch("/api/pets");
      return data.pets ?? [];
    },
    enabled: !!userId,
    // A new account's 503 already waits and retries in apiFetch.
    retry: false,
  });
}

function errorOf(error: unknown): string | null {
  if (!error) return null;
  const e = error as Error & { code?: string };
  return e.code === "user_provisioning" ? "provisioning" : e.message;
}

export function usePets(): UsePetsReturn {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const query = usePetsQuery();
  const { data, error, isPending, fetchStatus, refetch: refetchQuery } = query;

  const refetch = useCallback(async () => {
    // Offline a refetch would wait for the network; the cached pets stay.
    if (!onlineManager.isOnline()) return;
    await refetchQuery({ cancelRefetch: false });
  }, [refetchQuery]);

  const updatePets = useCallback(
    (update: (pets: Pet[]) => Pet[]) => {
      queryClient.setQueryData<Pet[]>(queryKeys.pets(userId), (prev) => update(prev ?? []));
    },
    [queryClient, userId],
  );

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const pets = data ?? NO_PETS;
  // Offline with nothing cached, the fetch waits for the network instead of failing.
  const waitingForNetwork = isPending && fetchStatus === "paused";

  return {
    pets,
    loading: isPending && !waitingForNetwork,
    // Cached pets stay on screen when a refresh fails.
    error: data ? null : waitingForNetwork ? "offline" : errorOf(error),
    refetch,
    updatePets,
    hasPets: pets.length > 0,
  };
}

/**
 * The pets, and the pet picked last time, before the tabs show, so Home opens
 * on them instead of a spinner, and the tabs know whether a new owner needs
 * onboarding. `ready` once they're in (from the device cache or the server),
 * or once the fetch failed or can't run offline: Home then explains and retries.
 */
export function usePetsReady(): { ready: boolean; hasPets: boolean; failed: boolean } {
  const { data, isError, isPending, fetchStatus } = usePetsQuery();
  const { restored } = useActivePet();
  if (!restored) return { ready: false, hasPets: false, failed: false };
  if (data) return { ready: true, hasPets: data.length > 0, failed: false };
  if (isError || (isPending && fetchStatus === "paused")) {
    return { ready: true, hasPets: false, failed: true };
  }
  return { ready: false, hasPets: false, failed: false };
}
