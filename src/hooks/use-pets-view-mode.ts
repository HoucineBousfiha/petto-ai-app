import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useSyncExternalStore } from "react";

// How My Pets lays out the pets: as big cards, or as a compact list. The
// owner's last pick is kept, on this device only.

export type PetsViewMode = "cards" | "list";

const STORAGE_KEY = "petto_pets_view_v1";

let current: PetsViewMode = "cards";
let restored = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return current;
}

export function setPetsViewMode(mode: PetsViewMode): void {
  if (mode === current) return;
  current = mode;
  emit();
  AsyncStorage.setItem(STORAGE_KEY, mode).catch(() => {
    // Still applied for now; it just won't be remembered.
  });
}

export function usePetsViewMode(): PetsViewMode {
  // Read once per launch; later visits use the value already in memory.
  useEffect(() => {
    if (restored) return;
    restored = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if ((saved === "cards" || saved === "list") && saved !== current) {
          current = saved;
          emit();
        }
      })
      .catch(() => {});
  }, []);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
