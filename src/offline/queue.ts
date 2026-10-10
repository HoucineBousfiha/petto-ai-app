/**
 * The offline queue's rules: what's kept when the owner taps again, what a
 * failed send means, how long to wait before the next try. No React, no
 * network, so they're tested on their own (`queue.test.ts`).
 */

import { applySnooze, isSnoozable } from "@/server/care/snooze";
import type { ClassifiedOccurrence } from "@/server/care/types";

/** The care actions that work offline: Done, Skip and Snooze. */
export type QueuedActionType = "completed" | "skipped" | "snoozed";

/** One tap on Done, Skip or Snooze, waiting to reach the server. */
export type QueuedAction = {
  /** Made on the device per tap; the server's idempotency key, so it's applied once. */
  key: string;
  petId: string;
  planId: string;
  occurrenceDate: string;
  occurrenceTime: string;
  action: QueuedActionType;
  /** A snooze's length; it counts from recordedAt, so a late sync rings at the same minute. */
  snoozeMinutes?: number;
  /** When the owner tapped it (ISO); the server records this, not the time it syncs. */
  recordedAt: string;
  /** Failed sends of any kind; spaces the next try. */
  attempts: number;
  /** Failed sends the server answered with an error (network failures don't count). */
  serverErrors: number;
  /** Not before this (ms since epoch); 0 for straight away. */
  nextAttemptAt: number;
};

/** How a send ended. `status` is missing when it never got an answer (no network, no token). */
export type SendOutcome =
  | { ok: true }
  | { ok: false; status?: number; code?: string };

/**
 * What to do with an item after a send:
 * - `done`: the server has it (or had it already); remove it.
 * - `retry`: try again later, same key.
 * - `reauth`: the token was refused; try again with a fresh one.
 * - `drop`: the server refused it for good (occurrence deleted, plan changed…); the server wins.
 */
export type Decision = "done" | "retry" | "reauth" | "drop";

/** After this many server errors in a row, an item is given up on. */
export const MAX_SERVER_ATTEMPTS = 20;

const BASE_DELAY_MS = 2_000;
const MAX_DELAY_MS = 5 * 60 * 1000;

export function slotKey(item: Pick<QueuedAction, "planId" | "occurrenceDate" | "occurrenceTime">) {
  return `${item.planId}|${item.occurrenceDate}|${item.occurrenceTime}`;
}

/**
 * Adds a tap to the queue. Taps on one occurrence collapse to its final state:
 * a waiting item for the same occurrence is replaced (or kept, if it's the same
 * Done or Skip, with its original tap time; a second snooze replaces the first,
 * since it counts from its own tap). An item already being sent can't be taken
 * back, so a different action is queued after it, in order.
 */
export function enqueue(
  queue: readonly QueuedAction[],
  item: QueuedAction,
  inFlightKey: string | null = null,
): QueuedAction[] {
  const slot = slotKey(item);
  let lastIndex = -1;
  for (let i = queue.length - 1; i >= 0; i--) {
    if (slotKey(queue[i]) === slot) {
      lastIndex = i;
      break;
    }
  }
  if (lastIndex === -1) return [...queue, item];

  const last = queue[lastIndex];
  if (last.action === item.action && item.action !== "snoozed") return [...queue];
  if (last.key === inFlightKey) return [...queue, item];

  const next = [...queue];
  next[lastIndex] = item;
  return next;
}

/** The last tap queued on an occurrence. */
export type PendingTap = Pick<QueuedAction, "action" | "recordedAt" | "snoozeMinutes">;

/** What each queued occurrence will be once sent, by slot: Home shows it straight away. */
export function pendingTaps(queue: readonly QueuedAction[], petId?: string): Map<string, PendingTap> {
  const taps = new Map<string, PendingTap>();
  for (const item of queue) {
    if (petId && item.petId !== petId) continue;
    taps.set(slotKey(item), { action: item.action, recordedAt: item.recordedAt, snoozeMinutes: item.snoozeMinutes });
  }
  return taps;
}

type OccurrenceLike = { planId: string; date: string; time: string; status: string };

function isClassified(o: OccurrenceLike): o is OccurrenceLike & ClassifiedOccurrence {
  return "dueAt" in o && "missedAt" in o && "timeZone" in o;
}

/**
 * Occurrences as they'll be once the queue is sent: Home shows a tap straight
 * away, also after a refetch that started before it, and after a restart. A
 * snooze moves the occurrence the way the server will (snooze.ts), unless it's
 * since been done or skipped.
 */
export function applyPending<T extends OccurrenceLike>(occurrences: readonly T[], taps: ReadonlyMap<string, PendingTap>): T[] {
  if (taps.size === 0) return [...occurrences];
  return occurrences.map((o) => {
    const tap = taps.get(slotKey({ planId: o.planId, occurrenceDate: o.date, occurrenceTime: o.time }));
    if (!tap) return o;
    if (tap.action === "snoozed") {
      if (!tap.snoozeMinutes || !isClassified(o) || !isSnoozable(o)) return o;
      return applySnooze(o, Date.parse(tap.recordedAt), tap.snoozeMinutes) as T;
    }
    return tap.action !== o.status ? { ...o, status: tap.action } : o;
  });
}

export function decide(outcome: SendOutcome, serverErrors: number): Decision {
  if (outcome.ok) return "done";
  const { status } = outcome;
  // No answer: offline, timed out, or no token yet. Never dropped for that.
  if (status === undefined) return "retry";
  if (status === 401) return "reauth";
  if (status === 408 || status === 429 || status >= 500) {
    return serverErrors + 1 >= MAX_SERVER_ATTEMPTS ? "drop" : "retry";
  }
  // 400, 403, 404, 409 (deleted, closed, key conflict), 422: final.
  if (status >= 400) return "drop";
  return "done";
}

/** Waits 2 s, 4 s, 8 s… up to 5 minutes between tries. */
export function retryDelayMs(attempts: number): number {
  return Math.min(BASE_DELAY_MS * 2 ** Math.max(0, attempts), MAX_DELAY_MS);
}

/** Reads a stored queue, keeping only well-formed items, so a bad write can't wedge it. */
export function parseQueue(raw: string | null): QueuedAction[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (i): i is QueuedAction =>
        !!i &&
        typeof i.key === "string" &&
        typeof i.petId === "string" &&
        typeof i.planId === "string" &&
        typeof i.occurrenceDate === "string" &&
        typeof i.occurrenceTime === "string" &&
        (i.action === "completed" ||
          i.action === "skipped" ||
          (i.action === "snoozed" && typeof i.snoozeMinutes === "number" && i.snoozeMinutes > 0)) &&
        typeof i.recordedAt === "string",
    ).map((i) => ({
      ...i,
      attempts: typeof i.attempts === "number" ? i.attempts : 0,
      serverErrors: typeof i.serverErrors === "number" ? i.serverErrors : 0,
      nextAttemptAt: typeof i.nextAttemptAt === "number" ? i.nextAttemptAt : 0,
    }));
  } catch {
    return [];
  }
}
