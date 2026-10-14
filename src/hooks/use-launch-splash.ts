import { useSyncExternalStore } from "react";

// Whether the launch animation has lifted. Screens mount underneath it, so a
// sheet (a native modal, which shows above everything) waits for this.
let gone = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return gone;
}

export function markLaunchSplashGone(): void {
  if (gone) return;
  gone = true;
  for (const listener of listeners) listener();
}

export function useLaunchSplashGone(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
