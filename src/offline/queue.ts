/**
 * The offline queue's rules: what's kept when the owner taps again, what a
 * failed send means, how long to wait before the next try. No React, no
 * network, so they're tested on their own (`queue.test.ts`).
 */

/** The only care actions that work offline. */
export type QueuedActionType = "completed" | "skipped";

/** One tap on Done or Skip, waiting to reach the server. */
export type QueuedAction = {
  /** Made on the device per tap; the server's idempotency key, so it's applied once. */
  key: string;
  petId: string;
  planId: string;
  occurrenceDate: string;
  occurrenceTime: string;
  action: QueuedActionType;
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
 * action, with its original tap time). An item already being sent can't be
 * taken back, so a different action is queued after it, in order.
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
  if (last.action === item.action) return [...queue];
  if (last.key === inFlightKey) return [...queue, item];

  const next = [...queue];
  next[lastIndex] = item;
  return next;
}

/** What each queued occurrence will be once sent, by slot: Home shows it straight away. */
export function pendingStatuses(
  queue: readonly QueuedAction[],
  petId?: string,
): Map<string, QueuedActionType> {
  const statuses = new Map<string, QueuedActionType>();
  for (const item of queue) {
    if (petId && item.petId !== petId) continue;
    statuses.set(slotKey(item), item.action);
  }
  return statuses;
}

/**
 * Occurrences as they'll be once the queue is sent: Home shows a tap straight
 * away, also after a refetch that started before it, and after a restart.
 */
export function applyPending<T extends { planId: string; date: string; time: string; status: string }>(
  occurrences: readonly T[],
  statuses: ReadonlyMap<string, QueuedActionType>,
): T[] {
  if (statuses.size === 0) return [...occurrences];
  return occurrences.map((o) => {
    const status = statuses.get(
      slotKey({ planId: o.planId, occurrenceDate: o.date, occurrenceTime: o.time }),
    );
    return status && status !== o.status ? { ...o, status } : o;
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
        (i.action === "completed" || i.action === "skipped") &&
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
