// Dates read off vet documents. A wrong date is the worst thing PETTO can get
// wrong, so the server parses what the document says itself (the model copies
// it as written) and never settles an ambiguous one: 04/05/2025 on a document
// with no other clue is April 5 or May 4, and the owner picks. Calendar dates
// only, no time zone: "today" comes from the owner's zone (see todayIn).

import type { DateOrder, ReviewReason } from "./types";
import { utcToZonedParts } from "../care/timezone";

export type SettledDate = {
  /** "YYYY-MM-DD" when there's exactly one reading. */
  iso: string | null;
  /** Every day it could be, when there's more than one. */
  options: string[];
  reasons: ReviewReason[];
  /** The document's text, for showing the owner what was written. */
  raw: string | null;
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** The owner's date today, "YYYY-MM-DD", in their time zone. */
export function todayIn(timeZone: string, now = new Date()): string {
  return utcToZonedParts(now, timeZone).date;
}

/** Whether "YYYY-MM-DD" is a real day (no February 30). */
export function isRealDate(iso: string | null | undefined): iso is string {
  if (!iso || !ISO.test(iso)) return false;
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function toIso(year: number, month: number, day: number): string | null {
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return isRealDate(iso) ? iso : null;
}

/** "YYYY-MM-DD" plus whole days, in calendar days. */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

// Western digits for Arabic-Indic (٠-٩) and Persian (۰-۹) ones.
function westernDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
}

// Lowercase, without accents or Arabic hamza marks, so "Févr." and "فيفري",
// "أكتوبر" and "اكتوبر" match.
function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

// Month names in English, French and Arabic (Egyptian/Gulf, Levantine and
// Maghreb names), with the usual abbreviations. Longest first, so "كانون الثاني"
// wins over "كانون".
const MONTH_NAMES: [string, number][] = (
  [
    [["january", "jan", "janvier", "janv", "يناير", "كانون الثاني", "جانفي"], 1],
    [["february", "feb", "fevrier", "fevr", "fev", "فبراير", "شباط", "فيفري"], 2],
    [["march", "mar", "mars", "مارس", "آذار", "اذار"], 3],
    [["april", "apr", "avril", "avr", "أبريل", "ابريل", "نيسان", "أفريل", "افريل"], 4],
    [["may", "mai", "مايو", "أيار", "ايار", "ماي"], 5],
    [["june", "jun", "juin", "يونيو", "يونيه", "حزيران", "جوان"], 6],
    [["july", "jul", "juillet", "juil", "يوليو", "يوليه", "تموز", "جويلية"], 7],
    [["august", "aug", "aout", "أغسطس", "اغسطس", "آب", "اب", "أوت", "اوت"], 8],
    [["september", "sept", "sep", "septembre", "سبتمبر", "أيلول", "ايلول"], 9],
    [["october", "oct", "octobre", "أكتوبر", "اكتوبر", "تشرين الأول", "تشرين الاول"], 10],
    [["november", "nov", "novembre", "نوفمبر", "تشرين الثاني"], 11],
    [["december", "dec", "decembre", "ديسمبر", "كانون الأول", "كانون الاول"], 12],
  ] as [string[], number][]
)
  .flatMap(([names, month]) => names.map((name) => [fold(name), month] as [string, number]))
  .sort((a, b) => b[0].length - a[0].length);

function findMonthName(folded: string): { month: number; rest: string } | null {
  for (const [name, month] of MONTH_NAMES) {
    // Names must stand alone: "mar" not inside "marie", "اب" not inside "كتاب".
    const pattern = new RegExp(`(^|[^\\p{L}])${name.replace(/\s+/g, "\\s+")}\\.?(?=$|[^\\p{L}])`, "u");
    if (pattern.test(folded)) return { month, rest: folded.replace(pattern, " ") };
  }
  return null;
}

/** A two-digit year: this century unless that's more than 5 years ahead. */
function fullYear(year: number, currentYear: number): number {
  if (year >= 100) return year;
  const thisCentury = 2000 + year;
  return thisCentury <= currentYear + 5 ? thisCentury : 1900 + year;
}

type Reading = { iso: string; twoDigitYear: boolean };

/** Every way the text could be read as a full date. */
function readings(raw: string, order: DateOrder, currentYear: number): Reading[] | "month_only" | null {
  const text = westernDigits(raw).trim();

  // 2024-03-12, 2024/3/12, 2024.03.12
  const ymd = text.match(/(?:^|\D)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:\D|$)/);
  if (ymd) {
    const iso = toIso(+ymd[1], +ymd[2], +ymd[3]);
    return iso ? [{ iso, twoDigitYear: false }] : null;
  }

  // 12/03/2024, 3.12.24, 12-03-2024
  const numeric = text.match(/(?:^|\D)(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{2}|\d{4})(?:\D|$)/);
  if (numeric) {
    const a = +numeric[1];
    const b = +numeric[2];
    const twoDigitYear = numeric[3].length === 2;
    const year = fullYear(+numeric[3], currentYear);
    const dayFirst = toIso(year, b, a);
    const monthFirst = toIso(year, a, b);
    const candidates: string[] = [];
    if (a > 12 || b > 12 || a === b || order === "DMY" || order === "MDY") {
      // Only one reading is possible, or the document shows which order it uses.
      const preferDayFirst = a > 12 ? true : b > 12 ? false : order !== "MDY";
      const chosen = preferDayFirst ? dayFirst : monthFirst;
      if (chosen) candidates.push(chosen);
    } else {
      if (dayFirst) candidates.push(dayFirst);
      if (monthFirst && monthFirst !== dayFirst) candidates.push(monthFirst);
    }
    return candidates.length ? candidates.map((iso) => ({ iso, twoDigitYear })) : null;
  }

  // 12 March 2024, March 12, 2024, 12-mar-24, 12 مارس 2024
  const named = findMonthName(fold(text));
  if (named) {
    const numbers = (named.rest.match(/\d+/g) ?? []).map(Number);
    const yearIndex = numbers.findIndex((n) => n >= 1000);
    if (numbers.length >= 2) {
      const yearPos = yearIndex >= 0 ? yearIndex : numbers.length - 1;
      const yearValue = numbers[yearPos];
      const dayValue = numbers.find((_, i) => i !== yearPos);
      const twoDigitYear = yearValue < 100;
      const iso = dayValue != null ? toIso(fullYear(yearValue, currentYear), named.month, dayValue) : null;
      return iso ? [{ iso, twoDigitYear }] : null;
    }
    if (numbers.length === 1 && numbers[0] >= 1000) return "month_only";
    return null;
  }

  // 03/2025: a month and a year, no day.
  if (/(?:^|\D)\d{1,2}[-/.]\d{4}(?:\D|$)/.test(text)) return "month_only";
  return null;
}

/**
 * A birth date from a document, as precise as it is written: a full day
 * ("2014-02-25"), a month ("March 2014" → "2014-03") or a year ("2014"). A
 * day/month that reads two ways keeps both months as options.
 */
export function settleBirthDate(
  date: { raw: string | null; iso: string | null } | null | undefined,
  order: DateOrder,
  now = new Date(),
): { value: string | null; options: string[]; reasons: ReviewReason[] } {
  const settled = settleDocumentDate(date, order, now);
  if (settled.iso) return { value: settled.iso, options: [], reasons: settled.reasons };
  if (settled.options.length) {
    const months = [...new Set(settled.options.map((d) => d.slice(0, 7)))];
    return months.length === 1
      ? { value: months[0], options: [], reasons: settled.reasons.filter((r) => r !== "ambiguous_date") }
      : { value: null, options: months, reasons: settled.reasons };
  }
  const raw = settled.raw;
  if (!raw) return { value: null, options: [], reasons: settled.reasons };
  const text = westernDigits(raw);
  const named = findMonthName(fold(text));
  const year = (named ? named.rest : text).match(/(?:^|\D)(\d{4})(?:\D|$)/)?.[1];
  if (named && year) return { value: `${year}-${String(named.month).padStart(2, "0")}`, options: [], reasons: [] };
  const numeric = text.match(/(?:^|\D)(\d{1,2})[-/.](\d{4})(?:\D|$)/);
  if (numeric && +numeric[1] >= 1 && +numeric[1] <= 12) {
    return { value: `${numeric[2]}-${numeric[1].padStart(2, "0")}`, options: [], reasons: [] };
  }
  if (/^\s*\d{4}\s*$/.test(text)) return { value: text.trim(), options: [], reasons: [] };
  return { value: null, options: [], reasons: settled.reasons };
}

/**
 * Settles a date from a document: `raw` as written, `modelIso` the model's own
 * reading, `order` how the document writes dates. Ambiguous readings are kept
 * as options, never chosen silently.
 */
export function settleDocumentDate(
  date: { raw: string | null; iso: string | null } | null | undefined,
  order: DateOrder,
  now = new Date(),
): SettledDate {
  const raw = date?.raw?.trim() || null;
  const modelIso = date?.iso && isRealDate(date.iso) ? date.iso : null;
  const currentYear = now.getUTCFullYear();

  if (!raw) {
    // A date with nothing written behind it can't be checked.
    return modelIso
      ? { iso: modelIso, options: [], reasons: ["date_mismatch"], raw: null }
      : { iso: null, options: [], reasons: [], raw: null };
  }

  const found = readings(raw, order, currentYear);
  if (found === "month_only") {
    // "03/2025" has no day, and PETTO doesn't guess one.
    return { iso: null, options: [], reasons: ["ambiguous_date"], raw };
  }
  if (!found || found.length === 0) {
    // Written in a way the server can't read: keep the model's reading, but ask.
    return modelIso
      ? { iso: modelIso, options: [], reasons: ["date_mismatch"], raw }
      : { iso: null, options: [], reasons: ["ambiguous_date"], raw };
  }

  const reasons: ReviewReason[] = [];
  if (found.some((r) => r.twoDigitYear)) reasons.push("two_digit_year");

  if (found.length > 1) {
    return {
      iso: null,
      options: found.map((r) => r.iso).sort(),
      reasons: [...reasons, "ambiguous_date"],
      raw,
    };
  }

  const iso = found[0].iso;
  if (modelIso && modelIso !== iso) reasons.push("date_mismatch");
  return { iso, options: [], reasons, raw };
}
