import { useAuth } from "@clerk/expo";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useApi } from "./use-api";

export type Pet = {
  id: string;
  userId: string;
  name: string;
  species: string | null;
  breed: string | null;
  birthdate: string | null;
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
