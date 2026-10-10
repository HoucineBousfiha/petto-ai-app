// A pet's age, told honestly. A birth date is kept as precise as it was given
// ("2014-02-25", "2014-02" or "2014"); an age the owner only estimated ("about
// 1 to 4 years") is kept as an estimate, with the day it was made so it grows
// with the pet, never turned into an invented birth date. Shared by the app
// and the server: no React Native imports.

import type { Messages } from "@/i18n";

/** An age range in months, as estimated on `asOf` ("YYYY-MM-DD"). */
export type AgeEstimate = { minMonths: number; maxMonths: number; asOf: string };

export type BirthPrecision = "day" | "month" | "year";

export type ParsedBirth = { year: number; month: number | null; day: number | null; precision: BirthPrecision };

/** "2014-02-25", "2014-02" or "2014" (month 1-based); null when it isn't one of those. */
export function parseBirth(value: string | null | undefined): ParsedBirth | null {
  const match = value ? /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value.trim()) : null;
  if (!match) return null;
  const year = Number(match[1]);
  const month = match[2] ? Number(match[2]) : null;
  const day = match[3] ? Number(match[3]) : null;
  if (month !== null && (month < 1 || month > 12)) return null;
  if (day !== null) {
    const date = new Date(Date.UTC(year, month! - 1, day));
    if (date.getUTCMonth() !== month! - 1 || date.getUTCDate() !== day) return null;
  }
  return { year, month, day, precision: day !== null ? "day" : month !== null ? "month" : "year" };
}

/** Today in the device's (or a given) calendar, "YYYY-MM-DD". */
export function localToday(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function splitIso(iso: string): [number, number, number] {
  const [y, m, d] = iso.split("-").map(Number);
  return [y, m, d];
}

/**
 * Whole months and days from a birth to `today`. An unknown day counts from
 * the 1st, an unknown month from January: the age is then at most a little
 * high, never invented.
 */
export function ageOn(birth: ParsedBirth, today: string): { months: number; days: number } | null {
  const [ty, tm, td] = splitIso(today);
  const bm = birth.month ?? 1;
  const bd = birth.day ?? 1;
  let months = (ty - birth.year) * 12 + (tm - bm);
  let days = td - bd;
  if (days < 0) {
    months -= 1;
    // Days since the same day last month.
    const lastMonthLength = new Date(Date.UTC(ty, tm - 1, 0)).getUTCDate();
    days += lastMonthLength;
  }
  if (months < 0) return null;
  return { months, days };
}

/** Months between two "YYYY-MM-DD" days, rounded down. */
export function monthsBetween(from: string, to: string): number {
  const birth = parseBirth(from);
  const age = birth ? ageOn(birth, to) : null;
  return age?.months ?? 0;
}

/** The estimate as it stands today: the pet has aged since it was made. */
export function estimateToday(estimate: AgeEstimate, today: string): { minMonths: number; maxMonths: number } {
  const passed = monthsBetween(estimate.asOf, today);
  return { minMonths: estimate.minMonths + passed, maxMonths: estimate.maxMonths + passed };
}

/**
 * The birth month an estimate points at (its middle), "YYYY-MM": what the
 * rest of the app (care plans, the assistant) reads as a birthdate, while the
 * profile itself still says "about".
 */
export function estimateMidpoint(estimate: AgeEstimate): string {
  const [y, m] = splitIso(estimate.asOf);
  const mid = Math.round((estimate.minMonths + estimate.maxMonths) / 2);
  const total = y * 12 + (m - 1) - mid;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

// ─── Species: life stages and lifespans ─────────────────────────────────

export type LifeStage = "baby" | "young" | "adult" | "senior";

export type DogSize = "small" | "medium" | "large" | "giant";

// Breeds by adult size, for a life stage without a weight. Only common ones;
// anything else counts as medium.
const SMALL_DOGS =
  /chihuahua|yorkshire|yorkie|pomeranian|shih ?tzu|maltese|bichon|toy|miniature|mini|dachshund|teckel|pug|carlin|papillon|havanese|lhasa|pekingese|p[ée]kinois|jack russell|cavalier|king charles|french bulldog|bouledogue fran|boston|west highland|westie|cairn|scottish terrier|schnauzer nain|minpin|spitz|coton|jack|terrier/i;
const LARGE_DOGS =
  /labrador|golden|german shepherd|berger allemand|malinois|shepherd|berger|rottweiler|boxer|doberman|husky|malamute|weimaraner|pointer|setter|retriever|akita|ridgeback|bernese|bouvier|dalmatian|dalmatien|collie|standard poodle|caniche royal|cane corso|kangal|anatolian/i;
const GIANT_DOGS =
  /great dane|dogue allemand|mastiff|mâtin|matin|saint[- ]bernard|newfoundland|terre[- ]neuve|leonberger|irish wolfhound|l[ée]vrier irlandais|great pyrenees|montagne des pyr[ée]n[ée]es|dogue de bordeaux|tibetan mastiff/i;

/** A dog's adult size: from its weight when it's grown, else from its breed. */
export function dogSize(breed: string | null | undefined, weightKg: number | null | undefined, ageMonths?: number): DogSize {
  const grown = ageMonths === undefined || ageMonths >= 12;
  if (grown && weightKg && weightKg > 0) {
    if (weightKg < 10) return "small";
    if (weightKg < 25) return "medium";
    if (weightKg < 45) return "large";
    return "giant";
  }
  const b = breed ?? "";
  if (GIANT_DOGS.test(b)) return "giant";
  if (LARGE_DOGS.test(b)) return "large";
  if (SMALL_DOGS.test(b)) return "small";
  return "medium";
}

type StageAges = { youngFrom: number; adultFrom: number; seniorFrom: number };

// Months at which each stage begins, from the usual vet guidance (AAHA, AAFP
// and the like). Rough on purpose: it's context for the owner, not a diagnosis.
const DOG_STAGES: Record<DogSize, StageAges> = {
  small: { youngFrom: 12, adultFrom: 36, seniorFrom: 120 },
  medium: { youngFrom: 12, adultFrom: 36, seniorFrom: 96 },
  large: { youngFrom: 15, adultFrom: 36, seniorFrom: 84 },
  giant: { youngFrom: 18, adultFrom: 36, seniorFrom: 72 },
};
const SPECIES_STAGES: Record<string, StageAges> = {
  cat: { youngFrom: 12, adultFrom: 36, seniorFrom: 132 },
  rabbit: { youngFrom: 6, adultFrom: 12, seniorFrom: 72 },
  "guinea pig": { youngFrom: 4, adultFrom: 12, seniorFrom: 60 },
  hamster: { youngFrom: 2, adultFrom: 4, seniorFrom: 18 },
  ferret: { youngFrom: 6, adultFrom: 12, seniorFrom: 60 },
  chinchilla: { youngFrom: 6, adultFrom: 12, seniorFrom: 120 },
  horse: { youngFrom: 12, adultFrom: 60, seniorFrom: 180 },
};

// The longest a pet of the kind plausibly lives, in years, to catch a date
// that can't be this pet's (a misread year, someone else's paper).
const MAX_AGE_YEARS: Record<string, number> = {
  dog: 25, cat: 30, rabbit: 16, "guinea pig": 10, hamster: 5, ferret: 12, chinchilla: 22,
  hedgehog: 9, horse: 45, pig: 25, goat: 22, chicken: 15, duck: 20, bird: 30, parrot: 90,
  fish: 30, turtle: 120, snake: 40, lizard: 30, frog: 25,
};

function speciesKey(species: string | null | undefined): string {
  return (species ?? "").trim().toLowerCase();
}

/** Where the pet is in its life, or null for kinds PETTO has no guide for (fish, parrots…). */
export function lifeStage(
  species: string | null | undefined,
  ageMonths: number,
  opts: { breed?: string | null; weightKg?: number | null } = {},
): LifeStage | null {
  const key = speciesKey(species);
  const ages = key === "dog" ? DOG_STAGES[dogSize(opts.breed, opts.weightKg, ageMonths)] : SPECIES_STAGES[key];
  if (!ages) return null;
  if (ageMonths < ages.youngFrom) return "baby";
  if (ageMonths < ages.adultFrom) return "young";
  if (ageMonths < ages.seniorFrom) return "adult";
  return "senior";
}

export type BirthProblem = "future" | "too_old";

/** A birth date that can't be right for this pet, or null when it can. */
export function checkBirth(value: string, species: string | null | undefined, today: string): BirthProblem | null {
  const birth = parseBirth(value);
  if (!birth) return null;
  const age = ageOn(birth, today);
  if (!age) return "future";
  const maxYears = MAX_AGE_YEARS[speciesKey(species)] ?? 120;
  return age.months > maxYears * 12 ? "too_old" : null;
}

/**
 * Whether a birth date fits an estimate: inside its range, give or take a
 * margin that grows with the range (a photo of an adult is a loose guess).
 */
export function fitsEstimate(value: string, estimate: AgeEstimate, today: string): boolean {
  const birth = parseBirth(value);
  const age = birth ? ageOn(birth, today) : null;
  if (!age) return false;
  const { minMonths, maxMonths } = estimateToday(estimate, today);
  const range = maxMonths - minMonths;
  // Tighter below than above: a puppy can't pass for a grown dog, while an
  // adult's age from a photo is often a few years off.
  const below = Math.max(2, Math.round(Math.min(range * 0.25, minMonths * 0.5)));
  const above = Math.max(6, Math.round(range * 0.5), Math.round(maxMonths * 0.25));
  return age.months >= minMonths - below && age.months <= maxMonths + above;
}

// ─── Words ──────────────────────────────────────────────────────────────

/** "12 years, 7 months", "1 year", "5 months", "3 weeks". */
export function formatAgeSpan(months: number, days: number, t: Messages, detailed = true): string {
  const a = t.petFacts;
  if (months < 2) {
    const weeks = Math.max(1, Math.floor((months * 30 + days) / 7));
    return a.ageWeeks(weeks);
  }
  if (months < 12) return a.ageMonths(months);
  const years = Math.floor(months / 12);
  const rest = months % 12;
  // In a list the years are enough; the profile adds the months.
  if (!detailed || rest === 0) return a.ageYears(years);
  return a.ageYearsMonths(years, rest);
}

/** "About 1–4 years", "About 6–10 months" for an estimate as it stands today. */
export function formatEstimate(estimate: AgeEstimate, t: Messages, today: string): string {
  const { minMonths, maxMonths } = estimateToday(estimate, today);
  // Under two years, or "up to 30 months" for a newborn range.
  if (maxMonths < 24 || minMonths === 0) return t.petFacts.ageAboutMonths(minMonths, maxMonths);
  // "About 6 months to 3 years": no "0 years".
  if (minMonths < 12) return t.petFacts.ageAboutMonthsToYears(minMonths, Math.round(maxMonths / 12));
  const lo = Math.floor(minMonths / 12);
  const hi = Math.max(lo, Math.round(maxMonths / 12));
  return t.petFacts.ageAboutYears(lo, hi);
}

/** "February 25, 2014", "February 2014" or "2014". */
export function formatBirth(birth: ParsedBirth, t: Messages): string {
  if (birth.precision === "year") return String(birth.year);
  if (birth.precision === "month") return t.dates.monthYear(birth.month! - 1, birth.year);
  return t.dates.dayMonth(new Date(birth.year, birth.month! - 1, birth.day!), true);
}

export type AgeDescription = {
  /** "February 25, 2014", or null for an estimate. */
  born: string | null;
  /** "12 years, 7 months", or "About 1–4 years" for an estimate. */
  age: string;
  estimated: boolean;
  /** "Senior", "Puppy"… or null. */
  stage: string | null;
  /** "February 25, 2014 · 12 years, 7 months · Senior". */
  summary: string;
};

/**
 * The pet's age in words, from a birth date or an estimate; null when there's
 * neither (or the date is in the future). `detailed` adds months to years.
 */
export function describeAge(
  pet: {
    birthdate?: string | null;
    ageEstimate?: AgeEstimate | null;
    species?: string | null;
    breed?: string | null;
    weightKg?: number | string | null;
  },
  t: Messages,
  { today = localToday(), detailed = true }: { today?: string; detailed?: boolean } = {},
): AgeDescription | null {
  const weightKg = pet.weightKg != null && pet.weightKg !== "" ? Number(pet.weightKg) : null;
  const stageLabel = (months: number) => {
    const stage = lifeStage(pet.species, months, { breed: pet.breed, weightKg });
    if (!stage) return null;
    const key = speciesKey(pet.species);
    if (stage === "baby") return key === "dog" ? t.petFacts.stages.puppy : key === "cat" ? t.petFacts.stages.kitten : t.petFacts.stages.baby;
    return t.petFacts.stages[stage];
  };

  if (pet.ageEstimate) {
    const now = estimateToday(pet.ageEstimate, today);
    const age = formatEstimate(pet.ageEstimate, t, today);
    const stage = stageLabel(Math.round((now.minMonths + now.maxMonths) / 2));
    const label = t.petFacts.estimated(age);
    return { born: null, age, estimated: true, stage, summary: [label, stage].filter(Boolean).join(" · ") };
  }

  const birth = parseBirth(pet.birthdate);
  const span = birth ? ageOn(birth, today) : null;
  if (!birth || !span) return null;
  // A bare year can only give whole years.
  const age =
    birth.precision === "year"
      ? t.petFacts.ageYears(Math.max(0, Math.floor(span.months / 12)))
      : formatAgeSpan(span.months, span.days, t, detailed);
  const stage = stageLabel(span.months);
  const born = formatBirth(birth, t);
  return { born, age, estimated: false, stage, summary: [born, age, stage].filter(Boolean).join(" · ") };
}
