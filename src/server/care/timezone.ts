// Wall-clock <-> instant conversion for IANA time zones, using only Intl so it
// runs anywhere the API routes and Inngest functions do. Care plans store dates
// ("YYYY-MM-DD") and times ("HH:MM") in the owner's zone; reminders need the
// real instant, independent of the server's own zone.

const HOUR_MS = 60 * 60 * 1000;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

type WallClock = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function wallClockAt(instantMs: number, timeZone: string): WallClock {
  const parts = getFormatter(timeZone).formatToParts(new Date(instantMs));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  return {
    year: part("year"),
    month: part("month"),
    day: part("day"),
    hour: part("hour") % 24,
    minute: part("minute"),
    second: part("second"),
  };
}

function offsetMsAt(instantMs: number, timeZone: string): number {
  const wall = wallClockAt(instantMs, timeZone);
  const wallAsUtc = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second,
  );
  return wallAsUtc - Math.floor(instantMs / 1000) * 1000;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function isValidTimeZone(timeZone: string | null | undefined): timeZone is string {
  if (!timeZone) return false;
  try {
    getFormatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** The first valid zone among the candidates, else the server's zone, else UTC. */
export function resolveTimeZone(...candidates: (string | null | undefined)[]): string {
  for (const candidate of candidates) {
    if (isValidTimeZone(candidate)) return candidate;
  }
  const serverZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return isValidTimeZone(serverZone) ? serverZone : "UTC";
}

/**
 * The instant at which `date` + `time` occurs on the wall clock in `timeZone`.
 * Times skipped by a DST jump resolve forward (02:30 becomes 03:30); times
 * repeated when clocks fall back resolve to the first occurrence.
 */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const naive = Date.UTC(year, month - 1, day, hour, minute);

  // Offsets in effect a day and a half either side bracket any DST transition
  // near the target; at most one of them (two during an overlap) maps back to it.
  const offsetBefore = offsetMsAt(naive - 36 * HOUR_MS, timeZone);
  const offsetAfter = offsetMsAt(naive + 36 * HOUR_MS, timeZone);
  const matches = [...new Set([offsetBefore, offsetAfter])]
    .map((offset) => naive - offset)
    .filter((instant) => {
      const wall = wallClockAt(instant, timeZone);
      return (
        wall.year === year &&
        wall.month === month &&
        wall.day === day &&
        wall.hour === hour &&
        wall.minute === minute
      );
    })
    .sort((a, b) => a - b);

  return new Date(matches[0] ?? naive - offsetBefore);
}

/** The wall-clock date ("YYYY-MM-DD") and time ("HH:MM") of `instant` in `timeZone`. */
export function utcToZonedParts(
  instant: Date,
  timeZone: string,
): { date: string; time: string } {
  const wall = wallClockAt(instant.getTime(), timeZone);
  return {
    date: `${wall.year}-${pad2(wall.month)}-${pad2(wall.day)}`,
    time: `${pad2(wall.hour)}:${pad2(wall.minute)}`,
  };
}

/** Calendar arithmetic on "YYYY-MM-DD" strings, unaffected by any time zone. */
export function addDaysToDate(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}
