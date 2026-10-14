/**
 * What the home screen and lock screen widgets show, worked out in the app and
 * handed to them as one JSON file. The widgets run without the app (and
 * without JavaScript), so everything they need is decided here: which pet,
 * which activities in which order, every label already in the app's language,
 * and the colours of both schemes. They only draw it, pick the entry for the
 * current time, and remember the ticks made on them (see `taps.ts`) until the
 * app takes those in.
 *
 * No React, no native calls: `sync.ts` builds it from the app's data and
 * `snapshot.test.ts` checks it.
 */

import { groupForHome } from "@/server/care/occurrences";
import type { CareType, ClassifiedOccurrence } from "@/server/care/types";
import type { Messages } from "@/i18n/messages";

/** Bump when the shape changes; a widget that reads another version shows its set-up message. */
export const WIDGET_SNAPSHOT_VERSION = 1;

/** How far ahead the widgets have entries; after that they ask for the app to be opened. */
export const WIDGET_HORIZON_MS = 48 * 60 * 60 * 1000;

/**
 * How long a "loading" snapshot holds before the widgets give up on it (the
 * app was closed, or never reached the server) and ask for PETTO to be opened.
 */
export const WIDGET_LOADING_MS = 2 * 60 * 1000;

/** At most this many entries (iOS reads them all at once into a small memory budget). */
export const MAX_WIDGET_ENTRIES = 48;

/** The rows an entry lists; the biggest widget shows six. */
export const MAX_WIDGET_ROWS = 8;

/** The colour tokens the widgets draw with, from `src/theme/palette.js`. */
export const WIDGET_COLOR_TOKENS = [
  "background",
  "card",
  "primary",
  "primarySoft",
  "onPrimary",
  "success",
  "textPrimary",
  "textSecondary",
  "textMuted",
  "outline",
  "track",
  "danger",
  "tint",
  "line",
] as const;

export type WidgetColorToken = (typeof WIDGET_COLOR_TOKENS)[number];
export type WidgetColors = Record<WidgetColorToken, string>;

export type WidgetAppearance = "system" | "light" | "dark";

/** One activity the widgets may show. `key` names its slot, as the offline queue does. */
export type WidgetItem = {
  key: string;
  petId: string;
  planId: string;
  date: string;
  time: string;
  title: string;
  type: CareType;
  /** As the app shows it, queued taps included. */
  status: "open" | "completed" | "skipped";
  /** Done or skipped on this phone and not yet on the server. */
  pending: boolean;
  /** Its illustration's file in the widgets' image folder; null until downloaded. */
  image: string | null;
  /** The illustration's wash. */
  wash: { light: string; dark: string };
  /** Spoken by screen readers, by state. */
  a11y: { open: string; done: string; donePending: string; skipped: string };
};

/** An activity's place in one entry. */
export type WidgetRow = {
  key: string;
  /** "overdue" rows come first and aren't counted in the day's progress, as on Home. */
  group: "overdue" | "today";
  /** "8:00 AM", or "Yesterday, 8:00 AM" for one carried over. */
  label: string;
  /**
   * Whether it's in the day's "2 of 5 done", as on Home: today's always;
   * today's overdue ones once done (Home moves them back to today); ones
   * carried over from earlier days never.
   */
  counts: "always" | "whenDone" | "never";
};

/** What the widgets show from `at` until the next entry. */
export type WidgetEntry = {
  at: number;
  rows: WidgetRow[];
  /** The first activity due later than today (for "Next" once today is done). */
  upcoming: WidgetRow | null;
  /**
   * "2 of 5 done" by "done/total", for every count the widget can reach as
   * it's ticked (ticking an overdue one of today's adds it to the total).
   */
  progress: Record<string, string>;
};

export type WidgetState =
  /** A pet and its day. */
  | "ready"
  /** Nobody signed in: nothing about any pet. */
  | "signedOut"
  /** Signed in with no pets yet. */
  | "noPet"
  /** The pet's day was never loaded on this phone. */
  | "notLoaded"
  /**
   * Another account (or pet) is on show and its data is on its way: the
   * widgets draw a skeleton. `pet` is set once it's known. Older widgets,
   * which don't know this state, show `strings.message` instead.
   */
  | "loading";

export type WidgetStrings = {
  todaysCare: string;
  next: string;
  overdue: string;
  waitingToSync: string;
  nothingToday: string;
  allDone: string;
  switchPet: string;
  openAssistant: string;
  openHome: string;
  /** Signed out: over the sign-in screen's photo, with a button into the app. */
  signInTitle: string;
  signInBody: string;
  signInAction: string;
  /** The message for a state other than "ready" (or for a stale snapshot). */
  message: string | null;
  stale: string;
  dailyName: string;
  dailyDescription: string;
  nextName: string;
  nextDescription: string;
};

export type WidgetLinks = {
  home: string;
  pets: string;
  assistant: string;
  /** Opens Home on one activity; the widget fills in `{petId}`, `{planId}`, `{date}` and `{time}`. */
  task: string;
};

export type WidgetSnapshot = {
  version: number;
  generatedAt: number;
  /** After this the widgets show `strings.stale` instead of a day that may have changed. */
  staleAt: number;
  state: WidgetState;
  /** The account it's for; ticks on the widget carry it, so no other account takes them in. */
  userId: string | null;
  language: string;
  rtl: boolean;
  appearance: WidgetAppearance;
  pet: { id: string; name: string; image: string | null } | null;
  /** The sign-in screen's photo, behind the signed-out widget; null until downloaded. */
  backdrop: string | null;
  /** The app's logo, beside "PETTO" on the signed-out widget; null until downloaded. */
  logo: string | null;
  items: WidgetItem[];
  entries: WidgetEntry[];
  strings: WidgetStrings;
  colors: { light: WidgetColors; dark: WidgetColors };
  links: WidgetLinks;
};

export type WidgetPet = { id: string; name: string };

export type BuildSnapshotInput = {
  now: number;
  userId: string | null;
  /** The pet the app is showing; null with no pets. */
  pet: WidgetPet | null;
  /** That pet's cached week, queued taps applied; null when never loaded here. */
  occurrences: readonly ClassifiedOccurrence[] | null;
  /** The account's pets or the pet's day are being fetched: a skeleton rather than a message. */
  loading?: boolean;
  /** Slots with a tap still in the offline queue. */
  pendingKeys: ReadonlySet<string>;
  t: Messages;
  language: string;
  rtl: boolean;
  appearance: WidgetAppearance;
  colors: { light: WidgetColors; dark: WidgetColors };
  washes: (type: CareType) => { light: string; dark: string };
  /** Downloaded pictures' file names, or null while they aren't there. */
  petImage: string | null;
  careImage: (type: CareType) => string | null;
  backdrop: string | null;
  logo: string | null;
};

export function widgetSlotKey(o: { planId: string; date: string; time: string }): string {
  return `${o.planId}|${o.date}|${o.time}`;
}

const LINK_BASE = "petto://widget";

export const WIDGET_LINKS: WidgetLinks = {
  home: `${LINK_BASE}/home`,
  pets: `${LINK_BASE}/pets`,
  assistant: `${LINK_BASE}/assistant`,
  task: `${LINK_BASE}/task?petId={petId}&planId={planId}&date={date}&time={time}`,
};

/** The device's calendar day at `ms`, as Home counts today. */
export function localDateStr(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function localMidnightsAfter(now: number, until: number): number[] {
  const out: number[] = [];
  const d = new Date(now);
  for (let i = 1; ; i++) {
    const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i).getTime();
    if (midnight > until) return out;
    out.push(midnight);
  }
}

/**
 * When the widgets' content changes in the next `WIDGET_HORIZON_MS`: an open
 * activity falls due (it turns overdue) or is missed (it leaves), and each
 * midnight (a new day). The first is now.
 */
export function entryTimes(occurrences: readonly ClassifiedOccurrence[], now: number): number[] {
  const until = now + WIDGET_HORIZON_MS;
  const times = new Set<number>([now, ...localMidnightsAfter(now, until)]);
  for (const o of occurrences) {
    if (o.status === "completed" || o.status === "skipped") continue;
    for (const at of [Date.parse(o.dueAt), Date.parse(o.missedAt)]) {
      if (Number.isFinite(at) && at > now && at <= until) times.add(at);
    }
  }
  return [...times].sort((a, b) => a - b).slice(0, MAX_WIDGET_ENTRIES);
}

function itemStatus(status: string): WidgetItem["status"] {
  return status === "completed" || status === "skipped" ? status : "open";
}

function timeLabel(o: ClassifiedOccurrence, at: number, t: Messages): string {
  const [h, m] = o.dueTime.split(":").map(Number);
  const time = t.dates.time(h, m);
  const today = localDateStr(at);
  if (o.dueDate === today) return time;
  const tomorrow = localDateStr(new Date(at).setHours(24, 0, 0, 0));
  const yesterday = localDateStr(new Date(at).setHours(-24, 0, 0, 0));
  const [y, mo, d] = o.dueDate.split("-").map(Number);
  const day =
    o.dueDate === tomorrow
      ? t.dates.tomorrow
      : o.dueDate === yesterday
        ? t.dates.yesterday
        : t.dates.weekdayDayMonth(new Date(y, mo - 1, d));
  return t.dates.dayAndTime(day, time);
}

const byDue = (a: ClassifiedOccurrence, b: ClassifiedOccurrence) =>
  Date.parse(a.dueAt) - Date.parse(b.dueAt);

/** One entry: Home's grouping at `at`, open activities first. */
function entryAt(occurrences: ClassifiedOccurrence[], at: number, t: Messages): WidgetEntry {
  const today = localDateStr(at);
  const groups = groupForHome(occurrences, at, () => today);
  const overdue = [...groups.overdue].sort(byDue);
  const todays = [...groups.today].sort(byDue);
  const openToday = todays.filter((o) => itemStatus(o.status) === "open");
  const closedToday = todays.filter((o) => itemStatus(o.status) !== "open");
  const row = (o: ClassifiedOccurrence, group: WidgetRow["group"]): WidgetRow => ({
    key: widgetSlotKey(o),
    group,
    label: timeLabel(o, at, t),
    counts: group === "today" ? "always" : o.dueDate === today ? "whenDone" : "never",
  });

  const rows = [
    ...overdue.map((o) => row(o, "overdue")),
    ...openToday.map((o) => row(o, "today")),
    ...closedToday.map((o) => row(o, "today")),
  ];
  // Home counts today's activities only; overdue ones sit apart until they're done.
  const total = todays.length;
  const canJoin = overdue.filter((o) => o.dueDate === today).length;
  const progress: Record<string, string> = {};
  for (let n = total; n <= total + canJoin; n++) {
    for (let done = 0; done <= n; done++) progress[`${done}/${n}`] = t.home.doneCount(done, n);
  }
  const nextUp = [...groups.upcoming].filter((o) => itemStatus(o.status) === "open").sort(byDue)[0];

  return {
    at,
    // Today's rows are all kept (the widget counts ticks against them); overdue ones are capped.
    rows: rows.filter((r, i) => r.group === "today" || i < MAX_WIDGET_ROWS),
    upcoming: nextUp ? row(nextUp, "today") : null,
    progress,
  };
}

function strings(t: Messages, petName: string | null, message: string | null): WidgetStrings {
  return {
    todaysCare: t.widget.todaysCare,
    next: t.widget.next,
    overdue: t.home.overdue,
    waitingToSync: t.widget.waitingToSync,
    nothingToday: t.widget.nothingToday,
    allDone: t.home.allDoneToday,
    switchPet: t.widget.switchPet,
    openAssistant: t.widget.openAssistant,
    openHome: t.widget.openHome,
    signInTitle: t.widget.signInTitle,
    signInBody: t.widget.signInBody,
    signInAction: t.widget.signInAction,
    message,
    stale: petName ? t.widget.stale(petName) : t.widget.setUp,
    dailyName: t.widget.dailyName,
    dailyDescription: t.widget.dailyDescription,
    nextName: t.widget.nextName,
    nextDescription: t.widget.nextDescription,
  };
}

export function buildWidgetSnapshot(input: BuildSnapshotInput): WidgetSnapshot {
  const { now, t, pet } = input;
  const base = {
    version: WIDGET_SNAPSHOT_VERSION,
    generatedAt: now,
    staleAt: now + WIDGET_HORIZON_MS,
    language: input.language,
    rtl: input.rtl,
    appearance: input.appearance,
    colors: input.colors,
    links: WIDGET_LINKS,
    backdrop: input.backdrop,
    logo: input.logo,
  };

  // Signed out, nothing about the last account's pets is kept: no user, no pet, no items.
  if (!input.userId) {
    return {
      ...base,
      state: "signedOut",
      userId: null,
      pet: null,
      items: [],
      entries: [],
      strings: strings(t, null, t.widget.signedOut),
    };
  }
  if (input.loading && (!pet || !input.occurrences)) {
    return {
      ...base,
      staleAt: now + WIDGET_LOADING_MS,
      state: "loading",
      userId: input.userId,
      pet: pet ? { id: pet.id, name: pet.name, image: input.petImage } : null,
      items: [],
      entries: [],
      strings: strings(t, pet?.name ?? null, pet ? t.widget.loadingPet(pet.name) : t.widget.loading),
    };
  }
  if (!pet) {
    return {
      ...base,
      state: "noPet",
      userId: input.userId,
      pet: null,
      items: [],
      entries: [],
      strings: strings(t, null, t.widget.noPet),
    };
  }

  const petInfo = { id: pet.id, name: pet.name, image: input.petImage };
  if (!input.occurrences) {
    return {
      ...base,
      state: "notLoaded",
      userId: input.userId,
      pet: petInfo,
      items: [],
      entries: [],
      strings: strings(t, pet.name, t.widget.notLoaded(pet.name)),
    };
  }

  // Only this pet's activities, so a pet switch never shows the last pet's.
  const occurrences = input.occurrences.filter((o) => o.petId === pet.id);
  const entries = entryTimes(occurrences, now).map((at) => entryAt(occurrences, at, t));
  const shown = new Set<string>();
  for (const e of entries) {
    for (const r of e.rows) shown.add(r.key);
    if (e.upcoming) shown.add(e.upcoming.key);
  }

  const items: WidgetItem[] = occurrences
    .filter((o) => shown.has(widgetSlotKey(o)))
    .map((o) => {
      const key = widgetSlotKey(o);
      return {
        key,
        petId: o.petId,
        planId: o.planId,
        date: o.date,
        time: o.time,
        title: o.title,
        type: o.type,
        status: itemStatus(o.status),
        pending: input.pendingKeys.has(key),
        image: input.careImage(o.type),
        wash: input.washes(o.type),
        a11y: {
          open: t.widget.markDone(o.title),
          done: t.widget.done(o.title),
          donePending: t.widget.doneWaiting(o.title),
          skipped: t.widget.skipped(o.title),
        },
      };
    });

  return {
    ...base,
    state: "ready",
    userId: input.userId,
    pet: petInfo,
    items,
    entries,
    strings: strings(t, pet.name, null),
  };
}
