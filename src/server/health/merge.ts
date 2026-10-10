// Puts what the owner gave (their description, or the form) together with what
// their documents say, into the proposal they review. Pure: no database, no AI.
//
// The rules:
// - Never invent a value: a field stays empty unless something gave it.
// - A document beats a guess from the description or photo, and the owner is
//   shown what it replaced. A low-confidence reading doesn't: both are shown.
// - What the owner typed in the form is never overwritten: if a document says
//   otherwise, both are shown and the owner chooses.
// - Anything unsure is marked "Please check" (needsReview) with the reasons.

import { settleBirthDate, settleDocumentDate, type SettledDate } from "./dates";
import { checkBirth, fitsEstimate, localToday, type AgeEstimate } from "@/utils/pet-age";
import type { MedicationSchedule } from "./reminders";
import {
  PROFILE_FIELDS,
  type Confidence,
  type DocumentReading,
  type HealthEntryInput,
  type ProfileField,
  type ProfileValues,
  type ProposedField,
  type ProposedHealthItem,
  type ReviewReason,
  type SourceRef,
} from "./types";

export type MergeDocument = { id: string; reading: DocumentReading };

export type MergeInput = {
  /** "form": `base` is what the owner typed. "describe": what was read from their description. */
  source: "describe" | "form";
  base: Partial<ProfileValues>;
  /** The age the description gave, when it gave no birth date ("about 1 to 4 years"). */
  baseAgeEstimate?: AgeEstimate | null;
  documents: MergeDocument[];
  now?: Date;
};

export type MergeResult = {
  profile: Record<ProfileField, ProposedField>;
  health: ProposedHealthItem[];
  /** How often each medicine is taken, as the documents write it, by item key. */
  schedules: MedicationSchedule[];
};

const CONFIDENCE_RANK: Record<Confidence, number> = { high: 3, medium: 2, low: 1 };

function same(a: string, b: string): boolean {
  return normalizeText(a) === normalizeText(b);
}

function normalizeText(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

function clean(value: string | null | undefined): string | null {
  const trimmed = value?.replace(/\s+/g, " ").trim();
  return trimmed ? trimmed : null;
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

// ─── Normalizing what documents write ───────────────────────────────────

// How vet papers name a species, in the app's three languages, to the app's own values.
const SPECIES_WORDS: [RegExp, string][] = [
  [/^(dog|canine|canin|k9|chien|chienne|كلب|كلبة)$/u, "Dog"],
  [/^(cat|feline|felin|chat|chatte|قط|قطة|هر|هرة)$/u, "Cat"],
  [/^(rabbit|lapin|lapine|أرنب|ارنب)$/u, "Rabbit"],
  [/^(bird|avian|oiseau|طائر|طير)$/u, "Bird"],
  [/^(parrot|perroquet|ببغاء)$/u, "Parrot"],
  [/^(ferret|furet|نمس)$/u, "Ferret"],
  [/^(horse|equine|cheval|jument|حصان|فرس)$/u, "Horse"],
  [/^(hamster|هامستر)$/u, "Hamster"],
  [/^(guinea pig|cochon d'inde|cobaye|خنزير غينيا)$/u, "Guinea Pig"],
  [/^(turtle|tortoise|tortue|سلحفاة)$/u, "Turtle"],
];

export function normalizeSpecies(value: string | null | undefined): string | null {
  const text = clean(value);
  if (!text) return null;
  const folded = normalizeText(text);
  for (const [pattern, species] of SPECIES_WORDS) if (pattern.test(folded)) return species;
  return text;
}

/** "M", "Male neutered", "Mâle", "ذكر" → "Male"; "F", "FS", "Femelle", "أنثى" → "Female". */
export function normalizeSex(value: string | null | undefined): string | null {
  const text = clean(value);
  if (!text) return null;
  const folded = normalizeText(text).normalize("NFD").replace(/\p{M}/gu, "");
  if (/^(f|fs|fn|female|femelle|femele|انثى|انثي|نثى)\b/u.test(folded) || /انث/u.test(folded)) return "Female";
  if (/^(m|mn|mc|male|mal|ذكر)\b/u.test(folded) || /ذكر/u.test(folded)) return "Male";
  return null;
}

/** "yes", "neutered", "stérilisée", "castré", "معقم" → "yes"; "intact", "entier", "no" → "no". */
export function normalizeSpayNeuter(value: string | null | undefined): "yes" | "no" | null {
  const text = clean(value);
  if (!text) return null;
  const folded = normalizeText(text).normalize("NFD").replace(/\p{M}/gu, "");
  if (/(^no$|^non$|intact|entier|entiere|not (spayed|neutered)|غير معقم|لا$)/u.test(folded)) return "no";
  if (/(^yes$|^oui$|spay|neuter|castr|steril|desex|fixed|معقم|مخصي|نعم)/u.test(folded)) return "yes";
  return null;
}

const KG_PER_UNIT = { kg: 1, g: 0.001, lb: 0.45359237 } as const;

/** A weight in kilograms as the profile keeps it ("12.5"), converted from the document's unit. */
export function toKilograms(value: number | null, unit: "kg" | "lb" | "g" | null): string | null {
  if (value == null || !Number.isFinite(value) || value <= 0 || !unit) return null;
  const kg = Math.round(value * KG_PER_UNIT[unit] * 10) / 10;
  return kg > 0 ? String(kg) : null;
}

/** Whether a medicine's instructions appear, word for word, among the lines copied from the document. */
export function isVerbatim(instructions: string, lines: string[]): boolean {
  const target = normalizeText(instructions).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  if (!target) return true;
  const page = lines.map((line) => normalizeText(line).replace(/[^\p{L}\p{N}]+/gu, " ").trim()).join(" ");
  return page.includes(target);
}

// ─── The profile ────────────────────────────────────────────────────────

type Candidate = { value: string; source: SourceRef; reasons: ReviewReason[]; options?: string[] };

function sourceRef(documentId: string, confidence: Confidence, location: string | null): SourceRef {
  return { documentId, confidence, location: clean(location) };
}

/** What each document says for each profile field. */
function profileCandidates(doc: MergeDocument, now: Date): Partial<Record<ProfileField, Candidate>> {
  const { pet } = doc.reading;
  const out: Partial<Record<ProfileField, Candidate>> = {};
  const add = (
    field: ProfileField,
    value: string | null,
    confidence: Confidence,
    location: string | null,
    reasons: ReviewReason[] = [],
    options?: string[],
  ) => {
    if (!value && !options?.length) return;
    out[field] = { value: value ?? "", source: sourceRef(doc.id, confidence, location), reasons, options };
  };

  add("name", clean(pet.name.value), pet.name.confidence, pet.name.location);
  add("species", normalizeSpecies(pet.species.value), pet.species.confidence, pet.species.location);
  add("breed", clean(pet.breed.value), pet.breed.confidence, pet.breed.location);
  add("sex", normalizeSex(pet.sex.value), pet.sex.confidence, pet.sex.location);
  add(
    "weightKg",
    toKilograms(pet.weight.value, pet.weight.unit),
    pet.weight.confidence,
    pet.weight.location,
  );

  // As precise as the document is: a day, a month or a year.
  const born = settleBirthDate(pet.birthDate, doc.reading.dateOrder, now);
  if (born.value || born.options.length) {
    add("birthdate", born.value, pet.birthDate.confidence, pet.birthDate.location, born.reasons, born.options.length ? born.options : undefined);
  }
  return out;
}

function pickCandidate(candidates: Candidate[]): Candidate {
  const distinct = unique(candidates.filter((c) => c.value).map((c) => normalizeText(c.value)));
  const best = [...candidates].sort(
    (a, b) => CONFIDENCE_RANK[b.source.confidence] - CONFIDENCE_RANK[a.source.confidence],
  )[0];
  if (distinct.length <= 1) return best;
  // Two documents disagree: offer both, starting from the clearer reading.
  const options = unique(candidates.filter((c) => c.value).map((c) => c.value));
  return { ...best, reasons: unique([...best.reasons, "documents_disagree"]), options };
}

function mergeField(
  field: ProfileField,
  baseValue: string,
  baseOrigin: "typed" | "described",
  candidates: Candidate[],
): ProposedField {
  if (candidates.length === 0) {
    return { value: baseValue, origin: baseValue ? baseOrigin : null };
  }

  const doc = pickCandidate(candidates);
  const reasons = [...doc.reasons];
  if (doc.source.confidence === "low") reasons.push("low_confidence");
  const flagged = (extra: Partial<ProposedField> = {}): ProposedField => {
    const all = unique(reasons);
    return {
      ...extra,
      value: extra.value ?? "",
      origin: extra.origin ?? null,
      ...(doc.options ? { options: doc.options } : {}),
      ...(all.length ? { needsReview: true, reviewReasons: all } : {}),
    };
  };

  // Nothing given before: the document fills it (or offers its options).
  if (!baseValue) {
    return flagged({ value: doc.value, origin: doc.value ? "document" : null, source: doc.source });
  }
  // The document agrees.
  if (doc.value && same(baseValue, doc.value)) {
    return flagged({ value: baseValue, origin: baseOrigin, source: doc.source });
  }
  // The document has no single value (an ambiguous date): keep what was given, offer the options.
  if (!doc.value) {
    return flagged({ value: baseValue, origin: baseOrigin, source: doc.source });
  }
  // The owner typed it: never overwritten.
  if (baseOrigin === "typed") {
    reasons.push("documents_disagree");
    return flagged({
      value: baseValue,
      origin: "typed",
      conflict: { typed: baseValue, document: doc.value, source: doc.source },
    });
  }
  // A guess from the description: a clear document replaces it, and says so.
  if (doc.source.confidence !== "low") {
    return flagged({ value: doc.value, origin: "document", source: doc.source, changedFrom: baseValue });
  }
  // A faint reading doesn't replace anything; the owner sees both.
  return flagged({
    value: baseValue,
    origin: "described",
    conflict: { typed: baseValue, document: doc.value, source: doc.source },
  });
}

// ─── The health record ──────────────────────────────────────────────────

type ItemDraft = {
  entry: HealthEntryInput;
  source: SourceRef;
  reasons: ReviewReason[];
  unsettled: Record<string, { raw: string; options: string[] }>;
  /** Identifies the same fact on two documents, so it's listed once. */
  identity: string;
  schedule?: Omit<MedicationSchedule, "key">;
};

function settle(
  draft: Pick<ItemDraft, "reasons" | "unsettled">,
  field: string,
  date: SettledDate,
): string | null {
  draft.reasons.push(...date.reasons);
  if (!date.iso && date.raw) {
    draft.unsettled[field] = { raw: date.raw, options: date.options };
  }
  return date.iso;
}

function healthDrafts(doc: MergeDocument, now: Date): ItemDraft[] {
  const r = doc.reading;
  const drafts: ItemDraft[] = [];
  const begin = (confidence: Confidence, location: string | null) => ({
    source: sourceRef(doc.id, confidence, location),
    reasons: (confidence === "low" ? ["low_confidence"] : []) as ReviewReason[],
    unsettled: {} as Record<string, { raw: string; options: string[] }>,
  });
  const date = (value: { raw: string | null; iso: string | null }) => settleDocumentDate(value, r.dateOrder, now);

  for (const v of r.vaccinations) {
    const name = clean(v.name);
    if (!name) continue;
    const d = begin(v.confidence, v.location);
    const dateGiven = settle(d, "dateGiven", date(v.dateGiven));
    const nextDue = settle(d, "nextDue", date(v.nextDue));
    drafts.push({
      ...d,
      entry: { kind: "vaccination", data: { name, dateGiven, nextDue, clinic: clean(v.clinic) } },
      identity: `vaccination|${normalizeText(name)}|${dateGiven ?? v.dateGiven.raw ?? ""}`,
    });
  }

  for (const m of r.medications) {
    const name = clean(m.name);
    if (!name) continue;
    const d = begin(m.confidence, m.location);
    const instructions = clean(m.instructionsAsWritten);
    // Instructions must be the document's own words; if they can't be found
    // among the copied lines, the owner checks them against the page.
    if (instructions && !isVerbatim(instructions, r.verbatimLines)) d.reasons.push("not_verbatim");
    const startDate = settle(d, "startDate", date(m.startDate));
    drafts.push({
      ...d,
      entry: { kind: "medication", data: { name, instructions, startDate, endDate: null } },
      identity: `medication|${normalizeText(name)}|${startDate ?? ""}`,
      schedule: {
        timesPerDay: wholeNumber(m.timesPerDay),
        everyNDays: wholeNumber(m.everyNDays),
        durationDays: wholeNumber(m.durationDays),
      },
    });
  }

  for (const a of r.allergies) {
    const name = clean(a.name);
    if (!name) continue;
    drafts.push({
      ...begin(a.confidence, a.location),
      entry: { kind: "allergy", data: { name, notes: null } },
      identity: `allergy|${normalizeText(name)}`,
    });
  }

  for (const c of r.conditions) {
    const name = clean(c.name);
    if (!name) continue;
    drafts.push({
      ...begin(c.confidence, c.location),
      entry: { kind: "condition", data: { name, notes: null } },
      identity: `condition|${normalizeText(name)}`,
    });
  }

  for (const v of r.visits) {
    const d = begin(v.confidence, v.location);
    const visitDate = settle(d, "date", date(v.date));
    const followUpDate = settle(d, "followUpDate", date(v.followUpDate));
    const clinic = clean(v.clinic);
    const reason = clean(v.reason);
    const notes = clean(v.notesAsWritten);
    if (!visitDate && !clinic && !reason && !notes && !followUpDate && !Object.keys(d.unsettled).length) continue;
    drafts.push({
      ...d,
      entry: { kind: "vet_visit", data: { date: visitDate, clinic, reason, notes, followUpDate } },
      identity: `vet_visit|${visitDate ?? v.date.raw ?? ""}|${normalizeText(clinic ?? "")}|${normalizeText(reason ?? "")}`,
    });
  }

  if (r.vetContact) {
    const c = r.vetContact;
    const clinic = clean(c.clinic) ?? clean(c.vetName);
    if (clinic) {
      drafts.push({
        ...begin(c.confidence, c.location),
        entry: {
          kind: "vet_contact",
          data: { clinic, vetName: clean(c.vetName), phone: clean(c.phone), address: clean(c.address) },
        },
        identity: `vet_contact|${normalizeText(clinic)}`,
      });
    }
  }

  const chip = clean(r.pet.microchip.value)?.replace(/\s+/g, "");
  if (chip) {
    drafts.push({
      ...begin(r.pet.microchip.confidence, r.pet.microchip.location),
      entry: { kind: "microchip", data: { number: chip } },
      identity: "microchip",
    });
  }

  const spay = normalizeSpayNeuter(r.pet.spayNeuter.value);
  if (spay) {
    drafts.push({
      ...begin(r.pet.spayNeuter.confidence, r.pet.spayNeuter.location),
      entry: { kind: "spay_neuter", data: { status: spay, date: null } },
      identity: "spay_neuter",
    });
  }

  return drafts;
}

function wholeNumber(value: number | null): number | null {
  return value != null && Number.isInteger(value) && value > 0 ? value : null;
}

/** One item per fact: the same fact on two documents is listed once; a microchip that differs is flagged. */
function combineDrafts(drafts: ItemDraft[]): { items: ProposedHealthItem[]; schedules: MedicationSchedule[] } {
  const byIdentity = new Map<string, ItemDraft[]>();
  for (const draft of drafts) {
    byIdentity.set(draft.identity, [...(byIdentity.get(draft.identity) ?? []), draft]);
  }

  const items: ProposedHealthItem[] = [];
  const schedules: MedicationSchedule[] = [];
  const counters = new Map<string, number>();
  for (const group of byIdentity.values()) {
    const sorted = [...group].sort(
      (a, b) => CONFIDENCE_RANK[b.source.confidence] - CONFIDENCE_RANK[a.source.confidence],
    );
    const best = sorted[0];
    const reasons = [...best.reasons];
    // Singletons (microchip, spay/neuter): documents that disagree.
    const values = unique(group.map((d) => JSON.stringify(d.entry.data)));
    if (values.length > 1) reasons.push("documents_disagree");

    const kind = best.entry.kind;
    const n = (counters.get(kind) ?? 0) + 1;
    counters.set(kind, n);
    const all = unique(reasons);
    const key = `${kind}-${n}`;
    if (best.schedule) schedules.push({ key, ...best.schedule });
    items.push({
      key,
      entry: best.entry,
      source: best.source,
      needsReview: all.length > 0,
      reviewReasons: all,
      ...(Object.keys(best.unsettled).length ? { unsettledDates: best.unsettled } : {}),
    });
  }
  return { items, schedules };
}

/** Two birth dates agree when they match as far as both go ("2014-02" and "2014-02-25"). */
function sameBirth(a: string, b: string): boolean {
  const n = Math.min(a.length, b.length);
  return a.slice(0, n) === b.slice(0, n);
}

/**
 * The birth date, which is a fact a document holds and a description only
 * guesses at. On top of the usual rules:
 * - a date that can't be this pet's (in the future, older than its kind lives) is never used;
 * - a document's date replaces an estimated age only when it fits it; when it
 *   doesn't (12 years against "about 1 to 4"), the paper may be another pet's,
 *   so the owner is asked, with both shown.
 */
function mergeBirthdate(
  base: string,
  baseOrigin: "typed" | "described",
  estimate: AgeEstimate | null,
  candidates: Candidate[],
  species: string,
  now: Date,
): ProposedField {
  const today = localToday(now);
  const withEstimate = (field: ProposedField): ProposedField => (estimate ? { ...field, estimate } : field);

  const plausible = candidates.filter((c) => !c.value || !checkBirth(c.value, species, today));
  const refused = candidates.length > plausible.length;
  if (!plausible.length) {
    const field = mergeField("birthdate", base, baseOrigin, []);
    return withEstimate(
      refused ? { ...field, needsReview: true, reviewReasons: ["implausible_date"] } : field,
    );
  }

  // A stated or typed date: the general rules, with dates compared at their common precision.
  if (base) {
    const doc = pickCandidate(plausible);
    if (doc.value && sameBirth(base, doc.value)) {
      // The document adds precision ("2014-02" → "2014-02-25") without changing anything.
      const value = doc.value.length > base.length ? doc.value : base;
      return { value, origin: baseOrigin, source: doc.source };
    }
    return mergeField("birthdate", base, baseOrigin, plausible);
  }

  const field = mergeField("birthdate", "", baseOrigin, plausible);
  if (!estimate) return field;
  // An estimate and a document's date: does the date fit what the description saw?
  if (field.value && !fitsEstimate(field.value, estimate, today)) {
    return {
      ...field,
      estimate,
      needsReview: true,
      reviewReasons: unique([...(field.reviewReasons ?? []), "age_mismatch"]),
    };
  }
  return { ...field, estimate };
}

export function mergeIntake({ source, base, baseAgeEstimate = null, documents, now = new Date() }: MergeInput): MergeResult {
  const baseOrigin = source === "form" ? "typed" : "described";
  const perDocument = documents.map((doc) => profileCandidates(doc, now));

  const profile = Object.fromEntries(
    PROFILE_FIELDS.map((field) => {
      const candidates = perDocument
        .map((c) => c[field])
        .filter((c): c is Candidate => !!c);
      if (field === "birthdate") {
        const species =
          clean(base.species) ?? perDocument.map((c) => c.species?.value).find((v): v is string => !!v) ?? "";
        return [field, mergeBirthdate(clean(base.birthdate) ?? "", baseOrigin, baseAgeEstimate, candidates, species, now)];
      }
      return [field, mergeField(field, clean(base[field]) ?? "", baseOrigin, candidates)];
    }),
  ) as Record<ProfileField, ProposedField>;

  const { items, schedules } = combineDrafts(documents.flatMap((doc) => healthDrafts(doc, now)));
  return { profile, health: items, schedules };
}
