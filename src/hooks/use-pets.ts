import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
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
  hasPets: boolean;
};

export function usePets(): UsePetsReturn {
  const { apiFetch } = useApi();
  const [pets, setPets] = useState<Pet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const isInitial = useRef(true);

  const refetch = useCallback(async () => {
    try {
      if (isInitial.current) setLoading(true);
      setError(null);
      const data = await apiFetch("/api/pets");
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
      isInitial.current = false;
    }
  }, [apiFetch]);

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
    hasPets: pets.length > 0,
  };
}
