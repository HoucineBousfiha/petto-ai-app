import { useAuth } from "@clerk/expo";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useApi } from "./use-api";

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
  error: string | null;
  refetch: () => Promise<void>;
  /** Shows a change straight away, e.g. a saved edit, before the next fetch confirms it. */
  updatePets: (update: (pets: Pet[]) => Pet[]) => void;
  hasPets: boolean;
};

/** The last pets fetched, with whose they are so another account doesn't start from them. */
let petsCache: { userId: string; pets: Pet[] } | null = null;

export function invalidatePetsCache() {
  petsCache = null;
}

export function usePets(): UsePetsReturn {
  const { apiFetch } = useApi();
  const { userId } = useAuth();
  const cached = petsCache && petsCache.userId === userId ? petsCache.pets : null;
  const [pets, setPets] = useState<Pet[]>(cached ?? []);
  const [loading, setLoading] = useState(cached === null);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    try {
      setError(null);
      const data = await apiFetch("/api/pets");
      petsCache = userId ? { userId, pets: data.pets } : null;
      setPets(data.pets);
    } catch (err) {
      const e = err as Error & { code?: string };
      if (e.code === "user_provisioning") {
        setError("provisioning");
      } else {
        setError(e.message);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch, userId]);

  const updatePets = useCallback((update: (pets: Pet[]) => Pet[]) => {
    setPets((prev) => {
      const next = update(prev);
      petsCache = userId ? { userId, pets: next } : null;
      return next;
    });
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  return {
    pets,
    loading,
    error,
    refetch,
    updatePets,
    hasPets: pets.length > 0,
  };
}

/**
 * Fetches the pets once, before the tabs show, so Home opens on them instead
 * of a spinner, and the tabs know whether a new owner needs onboarding.
 * `ready` once they're in, or once the fetch failed: Home then shows the
 * error and retries.
 */
export function usePetsReady(): { ready: boolean; hasPets: boolean; failed: boolean } {
  const { apiFetch } = useApi();
  const { userId } = useAuth();
  const cached = petsCache && petsCache.userId === userId ? petsCache.pets : null;
  const [result, setResult] = useState<{ userId: string; hasPets: boolean; failed: boolean } | null>(
    null,
  );

  useEffect(() => {
    if (!userId || cached) return;
    let cancelled = false;
    apiFetch("/api/pets")
      .then((data: { pets: Pet[] }) => {
        petsCache = { userId, pets: data.pets };
        if (!cancelled) setResult({ userId, hasPets: data.pets.length > 0, failed: false });
      })
      .catch(() => {
        if (!cancelled) setResult({ userId, hasPets: false, failed: true });
      });
    return () => {
      cancelled = true;
    };
  }, [apiFetch, userId, cached]);

  if (cached) return { ready: true, hasPets: cached.length > 0, failed: false };
  if (result && result.userId === userId) return { ready: true, ...result };
  return { ready: false, hasPets: false, failed: false };
}
