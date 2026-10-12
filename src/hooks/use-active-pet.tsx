import { useAuth } from "@clerk/expo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { getT } from "@/i18n";
import { userKey } from "@/offline/user-storage";
import { toast } from "@/utils/toast";

type ActivePetContextValue = {
  activePetId: string | null;
  setActivePetId: (id: string) => void;
  /** False until the pet picked last time is read back, so Home doesn't open on another one first. */
  restored: boolean;
};

const SIGNED_OUT = { userId: null, petId: null };

const ActivePetContext = createContext<ActivePetContextValue>({
  activePetId: null,
  setActivePetId: () => {},
  restored: true,
});

/**
 * The pet the owner picked, kept on the device per account, so the app (and
 * offline Home) reopens on it. Signing out removes it with the owner's other data.
 */
export function ActivePetProvider({ children }: { children: ReactNode }) {
  const { isLoaded, userId } = useAuth();
  const owner = userId ?? null;
  const [picked, setPicked] = useState<{ userId: string | null; petId: string | null } | null>(
    null,
  );

  useEffect(() => {
    if (!isLoaded || !owner) return;
    let cancelled = false;
    AsyncStorage.getItem(userKey(owner, "active-pet"))
      .catch(() => null)
      .then((petId) => {
        if (cancelled) return;
        // A tap made while it loaded wins over the saved one.
        setPicked((prev) => (prev?.userId === owner ? prev : { userId: owner, petId }));
      });
    return () => {
      cancelled = true;
    };
  }, [isLoaded, owner]);

  const setActivePetId = useCallback(
    (id: string) => {
      setPicked({ userId: owner, petId: id });
      if (owner) void AsyncStorage.setItem(userKey(owner, "active-pet"), id).catch(() => {});
    },
    [owner],
  );

  // Signed out there's nothing to read back.
  const current = !owner ? SIGNED_OUT : picked?.userId === owner ? picked : null;

  return (
    <ActivePetContext.Provider
      value={{
        activePetId: current?.petId ?? null,
        setActivePetId,
        restored: current !== null,
      }}
    >
      {children}
    </ActivePetContext.Provider>
  );
}

export function useActivePet() {
  return useContext(ActivePetContext);
}

/**
 * The pet the app is about: the one the owner picked, or else the newest.
 * Every screen picks it this way, so Home, Health Records and the assistant
 * always show the same pet.
 */
export function pickActivePet<P extends { id: string }>(pets: P[], activePetId: string | null) {
  return pets.find((p) => p.id === activePetId) ?? pets[pets.length - 1] ?? null;
}

/**
 * For the owner picking another pet: makes it the active one and names it in a
 * toast, so it's clear the whole app now shows that pet. Picking the pet already
 * shown does nothing.
 */
export function useSwitchPet<P extends { id: string; name: string }>(pets: P[]) {
  const { activePetId, setActivePetId } = useActivePet();
  const currentId = pickActivePet(pets, activePetId)?.id ?? null;
  return useCallback(
    (petId: string) => {
      const pet = pets.find((p) => p.id === petId);
      if (!pet || pet.id === currentId) return;
      setActivePetId(pet.id);
      // One id, so switching several times quickly names only the last pet.
      toast.info(getT().toast.petSwitched(pet.name), { id: "active-pet" });
    },
    [pets, currentId, setActivePetId],
  );
}
