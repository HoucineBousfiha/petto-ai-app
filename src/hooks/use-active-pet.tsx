import { createContext, useCallback, useContext, useState } from "react";
import type { ReactNode } from "react";

type ActivePetContextValue = {
  activePetId: string | null;
  setActivePetId: (id: string) => void;
};

const ActivePetContext = createContext<ActivePetContextValue>({
  activePetId: null,
  setActivePetId: () => {},
});

export function ActivePetProvider({ children }: { children: ReactNode }) {
  const [activePetId, setActivePetIdState] = useState<string | null>(null);

  const setActivePetId = useCallback((id: string) => {
    setActivePetIdState(id);
  }, []);

  return (
    <ActivePetContext.Provider value={{ activePetId, setActivePetId }}>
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
