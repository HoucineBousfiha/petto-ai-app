import { useSyncExternalStore } from "react";

// The care activity a tapped reminder points at, held until Home can show it.
// It lives outside React so the tap handler can set it before Home has mounted.
export type CareFocus = {
  id: number;
  petId: string;
  planId: string;
  occurrenceDate: string;
  occurrenceTime: string;
};

let current: CareFocus | null = null;
let nextId = 1;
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

export function requestCareFocus(target: Omit<CareFocus, "id">): void {
  current = { ...target, id: nextId++ };
  emit();
}

export function clearCareFocus(): void {
  if (!current) return;
  current = null;
  emit();
}

export function useCareFocus(): CareFocus | null {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
