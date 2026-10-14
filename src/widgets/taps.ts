/**
 * Ticks made on a home screen widget. The widget can't reach the server (it
 * has no sign-in, and on iOS no app running), so each tick is saved by the
 * widget as a small file of its own in the widgets' folder; the app takes them
 * into the offline queue (`careQueue`) the next time it runs, which sends them
 * like a tick on Home: once, with the time it was made. Until then the widget
 * shows them as done and waiting to sync.
 *
 * One file per tick, never edited, so the widget writing one and the app
 * reading the others can't overwrite each other.
 */

import type { NewQueuedAction } from "@/offline/action-queue";

/** A tick as the widget saves it (iOS `WidgetTap`, Android `WidgetTaps.kt`). */
export type WidgetTap = {
  id: string;
  userId: string;
  petId: string;
  planId: string;
  date: string;
  time: string;
  action: "completed";
  /** When it was ticked (ISO), so History shows that time however late it syncs. */
  recordedAt: string;
};

export type StoredTap = { name: string; json: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

/** A saved tick, or null for one that's unreadable or incomplete (it's removed). */
export function parseWidgetTap(json: string): WidgetTap | null {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Record<string, unknown>;
  const str = (k: string) => (typeof t[k] === "string" && (t[k] as string).length > 0 ? (t[k] as string) : null);
  const id = str("id");
  const userId = str("userId");
  const petId = str("petId");
  const planId = str("planId");
  const date = str("date");
  const time = str("time");
  const recordedAt = str("recordedAt");
  if (!id || !userId || !petId || !planId || !date || !time || !recordedAt) return null;
  if (!DATE.test(date) || !TIME.test(time) || Number.isNaN(Date.parse(recordedAt))) return null;
  if (t.action !== "completed") return null;
  return { id, userId, petId, planId, date, time, action: "completed", recordedAt };
}

export type TakeInDeps = {
  readTaps: () => StoredTap[];
  removeTaps: (names: string[]) => void;
  /** The account the queue is for now; null while nobody is signed in to it. */
  owner: () => string | null;
  add: (action: NewQueuedAction) => Promise<unknown>;
  /** Writes the widgets' snapshot (the ticks now pending in the queue) before their files go. */
  refreshWidgets: () => Promise<void>;
};

/**
 * Moves the widget's ticks into the owner's queue. Ticks made for another
 * account (signed out since, or switched) are dropped, never sent as this
 * one. With nobody signed in to the queue yet, they wait.
 */
export async function takeInWidgetTaps(deps: TakeInDeps): Promise<number> {
  const owner = deps.owner();
  if (!owner) return 0;
  const stored = deps.readTaps();
  if (stored.length === 0) return 0;

  const taken: string[] = [];
  const done: string[] = [];
  for (const { name, json } of stored) {
    const tap = parseWidgetTap(json);
    if (!tap || tap.userId !== owner) {
      done.push(name);
      continue;
    }
    const queued = await deps.add({
      petId: tap.petId,
      planId: tap.planId,
      occurrenceDate: tap.date,
      occurrenceTime: tap.time,
      action: tap.action,
      recordedAt: tap.recordedAt,
    });
    // The owner signed out while this ran: the tick waits for whoever signs in.
    if (!queued) continue;
    taken.push(name);
  }

  // The widget keeps showing a tick from its file; the snapshot shows it from the
  // queue once written, so it's written first and the tick never flickers off.
  if (taken.length > 0) await deps.refreshWidgets().catch(() => {});
  if (taken.length + done.length > 0) deps.removeTaps([...taken, ...done]);
  return taken.length;
}
