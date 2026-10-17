import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * Pets whose starter routine is still being written on the server, from when
 * Create was tapped. Home shows a skeleton for them instead of "Nothing
 * planned", and looks again until the routine lands. Kept in memory only: a
 * relaunch long after has the routine, or the pet's empty day, as it really is.
 */
const pending = new Map<string, number>();
const listeners = new Set<() => void>();

/** Past this the routine isn't coming (the done screen gives up about then too). */
const MAX_WAIT_MS = 75_000;

function notify() {
  for (const listener of listeners) listener();
}

export function markRoutinePending(petId: string) {
  pending.set(petId, Date.now());
  notify();
}

export function clearRoutinePending(petId: string) {
  if (pending.delete(petId)) notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether this pet's routine is still on its way; turns false by itself once it's waited too long. */
export function useRoutinePending(petId: string | null): boolean {
  const startedAt = useSyncExternalStore(subscribe, () => (petId ? (pending.get(petId) ?? null) : null));
  // The wait this pet's routine ran out of, once it has.
  const [expired, setExpired] = useState<number | null>(null);

  useEffect(() => {
    if (startedAt == null) return;
    const timer = setTimeout(() => setExpired(startedAt), Math.max(0, startedAt + MAX_WAIT_MS - Date.now()));
    return () => clearTimeout(timer);
  }, [startedAt]);

  return startedAt != null && expired !== startedAt;
}
