import { useAuth } from "@clerk/expo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { userKey } from "@/offline/user-storage";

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
