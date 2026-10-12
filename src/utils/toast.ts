// PETTO's toasts: a small coloured pill at the top of the screen after a main
// action (an activity created, a pet saved, the chat cleared), or when one
// fails. A glance, not a read: a few words on one line, the colour and icon
// say how it went. Callable from anywhere: toast.success(t.toast.petSaved).
//
// One toast shows at a time, and only once:
// - The same toast again, while it shows or waits, isn't added a second time;
//   one that shows starts its time over instead.
// - Toasts sharing an `id` (e.g. "active-pet") replace each other, so switching
//   pets three times quickly shows the last pet, not three toasts in a row.
// - Each one stays at least MIN_VISIBLE_MS once it has slid in; one waiting
//   behind it cuts it short, but never below that.
//
// Sheets are native modals that cover the root of the app, so each open sheet
// has its own viewport, and the toast shows in the topmost one.

export type ToastType = "success" | "error" | "warning" | "info";

export type ToastInput = {
  title: string;
  /** Toasts with the same id replace each other instead of queuing. */
  id?: string;
};

export type Toast = ToastInput & {
  type: ToastType;
  /** Changes for each new toast, so it animates in; kept when one is refreshed in place. */
  key: number;
  duration: number;
};

/** Time to take in a toast, counted once it has slid in. */
const MIN_VISIBLE_MS = 1500;
export const ENTER_MS = 180;
/** Time for the toast leaving to slide out before the next comes in. */
export const EXIT_MS = 150;
/** Something went wrong: a moment longer, so it isn't missed. */
const ALERT_VISIBLE_MS = 2200;
const MAX_QUEUE = 3;

const readingTime = (type: ToastType) =>
  type === "error" || type === "warning" ? ALERT_VISIBLE_MS : MIN_VISIBLE_MS;

const sameToast = (a: Toast, b: Omit<Toast, "key" | "duration">) =>
  (a.id !== undefined && a.id === b.id) || (a.type === b.type && a.title === b.title);

type State = { toast: Toast | null; viewport: number | null };

let state: State = { toast: null, viewport: null };
let queue: Toast[] = [];
let nextKey = 1;
/** When the toast on screen has had its minimum time to be read. */
let readBy = 0;
let endsAt = 0;
let hideTimer: ReturnType<typeof setTimeout> | null = null;
let nextTimer: ReturnType<typeof setTimeout> | null = null;
const viewports: number[] = [];
let nextViewport = 1;
const listeners = new Set<() => void>();

function setState(next: Partial<State>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

function hideIn(ms: number) {
  if (hideTimer) clearTimeout(hideTimer);
  endsAt = Date.now() + ms;
  hideTimer = setTimeout(hide, ms);
}

function showNext() {
  nextTimer = null;
  const toast = queue.shift() ?? null;
  setState({ toast });
  if (!toast) return;
  readBy = Date.now() + ENTER_MS + MIN_VISIBLE_MS;
  hideIn(ENTER_MS + toast.duration);
}

function hide() {
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = null;
  if (!state.toast) return;
  setState({ toast: null });
  // The next one waits for this one to slide out.
  if (queue.length > 0 && !nextTimer) nextTimer = setTimeout(showNext, EXIT_MS);
}

function show(type: ToastType, input: ToastInput) {
  const incoming = { ...input, type };
  const duration = readingTime(type);
  const current = state.toast;

  // Already on screen: show the latest wording and give it its full time again.
  if (current && sameToast(current, incoming)) {
    setState({ toast: { ...incoming, key: current.key, duration } });
    // The new wording gets its own reading time, never less than what was left.
    readBy = Math.max(readBy, Date.now() + MIN_VISIBLE_MS);
    hideIn(Math.max(endsAt - Date.now(), duration));
    return;
  }

  queue = queue.filter((waiting) => !sameToast(waiting, incoming));
  queue.push({ ...incoming, key: nextKey++, duration });
  if (queue.length > MAX_QUEUE) queue.shift();

  if (!current) {
    if (!nextTimer) showNext();
    return;
  }
  // Something is waiting: the toast on screen gives way once it's been read.
  if (readBy < endsAt) hideIn(Math.max(0, readBy - Date.now()));
}

export const toast = {
  success: (title: string, options?: Omit<ToastInput, "title">) => show("success", { title, ...options }),
  error: (title: string, options?: Omit<ToastInput, "title">) => show("error", { title, ...options }),
  warning: (title: string, options?: Omit<ToastInput, "title">) => show("warning", { title, ...options }),
  info: (title: string, options?: Omit<ToastInput, "title">) => show("info", { title, ...options }),
  /** Closes the toast on screen; the next one waiting, if any, follows. */
  dismiss: hide,
};

export function subscribeToToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getToastState(): State {
  return state;
}

/** An id for a place the toast can show. */
export function newToastViewportId(): number {
  return nextViewport++;
}

/** The last viewport opened (the topmost sheet) shows the toast. Returns the release. */
export function openToastViewport(id: number): () => void {
  viewports.push(id);
  setState({ viewport: id });
  return () => {
    const index = viewports.indexOf(id);
    if (index >= 0) viewports.splice(index, 1);
    setState({ viewport: viewports[viewports.length - 1] ?? null });
  };
}
