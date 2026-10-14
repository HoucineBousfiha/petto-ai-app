import {
  decide,
  enqueue,
  parseQueue,
  retryDelayMs,
  type QueuedAction,
  type SendOutcome,
} from "./queue";
import { userKey, type KeyValueStorage } from "./user-storage";

/**
 * A tap to queue; the queue gives it its key. `recordedAt` is now unless the tap
 * happened earlier (a Snooze on a reminder while the app was closed).
 */
export type NewQueuedAction = Pick<
  QueuedAction,
  "petId" | "planId" | "occurrenceDate" | "occurrenceTime" | "action" | "snoozeMinutes"
> & { recordedAt?: string };

export type ActionQueueDeps = {
  storage: KeyValueStorage;
  /** Sends one item with its key. Throwing counts as no answer (retried). */
  send: (item: QueuedAction, options: { freshToken: boolean }) => Promise<SendOutcome>;
  newKey: () => string;
  now?: () => number;
  /** False while the device has no connection: nothing is sent. */
  isOnline?: () => boolean;
  setTimer?: (run: () => void, ms: number) => () => void;
  /** After the server took an item, or refused it for good. */
  onSettled?: (item: QueuedAction, result: "sent" | "dropped", outcome: SendOutcome) => void;
};

export type ActionQueueState = {
  items: readonly QueuedAction[];
  /** True while an item is on its way to the server. */
  sending: boolean;
};

const defaultTimer = (run: () => void, ms: number) => {
  const id = setTimeout(run, ms);
  return () => clearTimeout(id);
};

/**
 * The owner's Done, Skip and Snooze taps, saved on the device and sent in order, one
 * at a time, each with the key it got when tapped. A send cut short (app
 * killed, network gone) is sent again with the same key, which the server
 * applies once. No React here; `use-offline-queue` connects it to the app.
 */
export class ActionQueue {
  private userId: string | null = null;
  /** Bumped on every account change; work for an earlier account stops. */
  private generation = 0;
  private items: QueuedAction[] = [];
  private inFlightKey: string | null = null;
  private flushing: Promise<void> | null = null;
  private flushAgain = false;
  private cancelTimer: (() => void) | null = null;
  private freshToken = false;
  private loaded: Promise<void> = Promise.resolve();
  private writing: Promise<void> = Promise.resolve();
  private state: ActionQueueState = { items: [], sending: false };
  private listeners = new Set<() => void>();

  constructor(private deps: ActionQueueDeps) {}

  getState = (): ActionQueueState => this.state;

  /** The account whose queue this is; null when nobody is signed in to it. */
  getOwner = (): string | null => this.userId;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private now() {
    return this.deps.now?.() ?? Date.now();
  }

  private emit() {
    this.state = { items: this.items, sending: this.inFlightKey !== null };
    for (const listener of this.listeners) listener();
  }

  /**
   * Switches to an owner's queue, loading what was saved for them, or to none
   * (signed out). The previous owner's queue is forgotten here; its saved copy
   * is removed with the rest of their data (`clearOtherUsersData`).
   */
  setUser(userId: string | null): Promise<void> {
    if (userId === this.userId) return this.loaded;
    this.generation++;
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.userId = userId;
    this.items = [];
    this.inFlightKey = null;
    this.flushing = null;
    this.freshToken = false;
    this.emit();
    if (!userId) {
      this.loaded = Promise.resolve();
      return this.loaded;
    }
    const generation = this.generation;
    this.loaded = this.deps.storage
      .getItem(userKey(userId, "queue"))
      .then((raw) => {
        if (generation !== this.generation) return;
        this.items = parseQueue(raw);
        this.emit();
      })
      .catch(() => {});
    return this.loaded;
  }

  /** Queues a tap (collapsing taps on one occurrence), saves it, and starts sending. */
  async add(input: NewQueuedAction): Promise<QueuedAction | null> {
    if (!this.userId) return null;
    const generation = this.generation;
    const item: QueuedAction = {
      ...input,
      key: this.deps.newKey(),
      recordedAt: input.recordedAt ?? new Date(this.now()).toISOString(),
      attempts: 0,
      serverErrors: 0,
      nextAttemptAt: 0,
    };
    await this.loaded;
    if (generation !== this.generation) return null;
    this.items = enqueue(this.items, item, this.inFlightKey);
    this.emit();
    await this.persist(generation);
    void this.flush();
    return item;
  }

  /** Tries everything now, e.g. when the connection comes back or the app reopens. */
  retryNow(): Promise<void> {
    if (this.items.some((i) => i.nextAttemptAt > 0)) {
      this.items = this.items.map((i) => (i.nextAttemptAt > 0 ? { ...i, nextAttemptAt: 0 } : i));
      this.emit();
    }
    return this.flush();
  }

  /** Sends what's queued, in order. Only one run at a time. */
  flush(): Promise<void> {
    if (this.flushing) {
      // The run going on may already be past what this call wants sent.
      this.flushAgain = true;
      return this.flushing;
    }
    if (!this.userId) return Promise.resolve();
    const generation = this.generation;
    const run = (async () => {
      do {
        this.flushAgain = false;
        await this.run(generation);
      } while (this.flushAgain && generation === this.generation);
    })().finally(() => {
      if (generation !== this.generation) return;
      this.flushing = null;
      this.inFlightKey = null;
      this.emit();
    });
    this.flushing = run;
    return run;
  }

  private async run(generation: number) {
    await this.loaded;
    while (generation === this.generation) {
      const head = this.items[0];
      if (!head) return;
      if (this.deps.isOnline && !this.deps.isOnline()) return;
      const wait = head.nextAttemptAt - this.now();
      if (wait > 0) {
        this.schedule(wait);
        return;
      }

      this.inFlightKey = head.key;
      this.emit();
      let outcome: SendOutcome;
      try {
        outcome = await this.deps.send(head, { freshToken: this.freshToken });
      } catch {
        outcome = { ok: false };
      }
      if (generation !== this.generation) return;
      this.inFlightKey = null;

      let decision = decide(outcome, head.serverErrors);
      // A second refusal with a fresh token isn't a stale token: wait, then try again.
      if (decision === "reauth" && this.freshToken) decision = "retry";
      this.freshToken = decision === "reauth";

      if (decision === "done" || decision === "drop") {
        this.items = this.items.filter((i) => i.key !== head.key);
        this.emit();
        await this.persist(generation);
        try {
          this.deps.onSettled?.(head, decision === "done" ? "sent" : "dropped", outcome);
        } catch {
          // Refreshing the screens is best effort.
        }
        continue;
      }

      if (decision === "retry") {
        const answered = !outcome.ok && outcome.status !== undefined;
        const attempts = head.attempts + 1;
        const retried: QueuedAction = {
          ...head,
          attempts,
          serverErrors: answered ? head.serverErrors + 1 : head.serverErrors,
          nextAttemptAt: this.now() + retryDelayMs(attempts - 1),
        };
        this.items = this.items.map((i) => (i.key === head.key ? retried : i));
        this.emit();
        await this.persist(generation);
      }
      // "reauth" loops straight back with a fresh token.
    }
  }

  private schedule(ms: number) {
    this.cancelTimer?.();
    const setTimer = this.deps.setTimer ?? defaultTimer;
    this.cancelTimer = setTimer(() => {
      this.cancelTimer = null;
      void this.flush();
    }, ms);
  }

  /** Saves the queue as it is when the write runs; writes go one after another. */
  private persist(generation: number): Promise<void> {
    this.writing = this.writing
      .then(async () => {
        if (generation !== this.generation || !this.userId) return;
        const key = userKey(this.userId, "queue");
        if (this.items.length === 0) await this.deps.storage.removeItem(key);
        else await this.deps.storage.setItem(key, JSON.stringify(this.items));
      })
      .catch(() => {});
    return this.writing;
  }
}
