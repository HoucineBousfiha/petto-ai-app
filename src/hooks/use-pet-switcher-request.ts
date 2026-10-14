import { useSyncExternalStore } from "react";

// A request to open Home's pet switcher (from a widget's Switch pet button),
// held until Home can show it. Outside React, like the care focus, so a link
// can set it before Home has mounted.

let pending: number | null = null;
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
  return pending;
}

export function requestPetSwitcher(): void {
  pending = nextId++;
  emit();
}

export function clearPetSwitcherRequest(): void {
  if (pending === null) return;
  pending = null;
  emit();
}

/** The open request's id, or null. */
export function usePetSwitcherRequest(): number | null {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
