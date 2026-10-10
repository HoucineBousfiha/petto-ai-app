// The health record as a printable document: one A4 page or more, in the
// owner's language, in PETTO's colours. Pure: it takes the record and gives
// back HTML, which the app turns into a PDF on the device (WebKit on iOS, the
// WebView on Android), where Arabic is shaped and laid out right to left.

import type { Messages } from "@/i18n";
import { entryTitle, formatDay, ltr } from "@/components/health/format";
import type { HealthEntryInput, HealthKind } from "./types";
import { describeAge } from "@/utils/pet-age";
import { translateValue } from "@/utils/pet-details";
import { daysBetween, latestDoseIds, vaccineStatus, DUE_SOON_DAYS, type VaccineStatus } from "@/utils/health-status";
import palette from "@/theme/palette";

/** A4 at 72 points per inch, as expo-print measures it. */
export const REPORT_PAGE = { width: 595, height: 842, margin: 32 } as const;

const C = palette.light;

export type ReportEntry = {
  id: string;
  kind: HealthKind;
  data: unknown;
  fromDocument: boolean;
};

export type ReportInput = {
  t: Messages;
  language: "en" | "fr" | "ar";
  /** The owner's date, "YYYY-MM-DD". */
  today: string;
  reference: string;
  pet: {
    name: string;
    species: string | null;
    breed: string | null;
    sex: string | null;
    birthdate: string | null;
    ageEstimate: Parameters<typeof describeAge>[0]["ageEstimate"];
    weightKg: string | null;
  };
  ownerName: string | null;
  entries: ReportEntry[];
  documents: string[];
  /** Data URIs, so the document never waits on the network. */
  images: { logo: string | null; pet: string | null };
};

const escapeMap: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/** Everything the owner or a document wrote goes through this. */
function esc(value: string | null | undefined): string {
  return (value ?? "").replace(/[&<>"']/g, (c) => escapeMap[c]);
}

/**
 * Text the owner or a document wrote, isolated so it keeps its own direction:
 * English notes inside an Arabic page don't get their full stop or leading
 * number moved to the wrong end. Empty when there's nothing.
 */
function own(value: string | null | undefined): string {
  return value ? `<bdi>${esc(value)}</bdi>` : "";
}

type Data = Record<string, string | null | undefined>;
const field = (e: ReportEntry, key: string) => (e.data as Data)[key] ?? null;
const input = (e: ReportEntry) => ({ kind: e.kind, data: e.data }) as HealthEntryInput;
const newestFirst = (key: string) => (a: ReportEntry, b: ReportEntry) =>
  String(field(b, key) ?? "").localeCompare(String(field(a, key) ?? ""));

function statusPill(status: VaccineStatus, t: Messages): string {
  return `<span class="pill pill-${status}">${esc(t.healthRecords.screen[status])}</span>`;
}

function dateCell(iso: string | null, t: Messages): string {
  return iso ? `<span class="nowrap">${esc(formatDay(iso, t))}</span>` : `<span class="muted">—</span>`;
}

function sourceMark(e: ReportEntry, t: Messages): string {
  return e.fromDocument ? `<div class="source">${esc(t.healthRecords.report.fromDocument)}</div>` : "";
}

function section(title: string, body: string, count?: number): string {
  const badge = count ? `<span class="count">${count}</span>` : "";
  return `<section><h2><span>${esc(title)}</span>${badge}</h2>${body}</section>`;
}

function emptyLine(t: Messages): string {
  return `<p class="empty">${esc(t.healthRecords.report.none)}</p>`;
}

export function renderHealthReport(input_: ReportInput): string {
  const { t, language, today, pet, entries } = input_;
  const r = t.healthRecords.report;
  const rtl = language === "ar";
  const byKind = (...kinds: HealthKind[]) => entries.filter((e) => kinds.includes(e.kind));

  const vaccinations = byKind("vaccination").sort(newestFirst("dateGiven"));
  const visits = byKind("vet_visit").sort(newestFirst("date"));
  const medicines = byKind("medication").sort(newestFirst("startDate"));
  const allergies = byKind("allergy", "condition");
  const contacts = byKind("vet_contact");
  const microchip = byKind("microchip")[0];
  const spay = byKind("spay_neuter")[0];
  const latest = latestDoseIds(vaccinations);

  // ── Identity ──
  const age = describeAge(
    { birthdate: pet.birthdate, ageEstimate: pet.ageEstimate, species: pet.species, breed: pet.breed, weightKg: pet.weightKg },
    t,
    { today },
  );
  const facts: [string, string | null][] = [
    [r.species, pet.species ? translateValue(t.petFacts.species, pet.species) : null],
    [r.breed, pet.breed],
    [r.sex, pet.sex ? translateValue(t.petFacts.sex, pet.sex) : null],
    [r.born, age?.born ?? null],
    [r.age, age?.age ?? null],
    [r.weight, pet.weightKg ? r.weightKg(String(Number(pet.weightKg))) : null],
    [r.microchip, microchip ? ltr(String(field(microchip, "number"))) : null],
    [r.neutered, spay ? (field(spay, "status") === "yes" ? r.yes : r.no) : null],
    [r.owner, input_.ownerName],
  ];
  const factCells = facts
    .map(
      ([label, value]) =>
        `<div class="fact"><div class="label">${esc(label)}</div><div class="value${value ? "" : " muted"}">${value ? own(value) : esc(r.notRecorded)}</div></div>`,
    )
    .join("");
  const photo = input_.images.pet
    ? `<img class="photo" src="${input_.images.pet}" alt="" />`
    : `<div class="photo photo-empty">${esc(pet.name.slice(0, 1).toUpperCase())}</div>`;

  // ── At a glance ──
  const upcoming = [
    ...vaccinations
      .filter((e) => latest.has(e.id) && field(e, "nextDue"))
      .map((e) => ({ e, date: field(e, "nextDue")!, label: entryTitle(input(e), t) })),
    ...visits
      .filter((e) => field(e, "followUpDate") && field(e, "followUpDate")! >= today)
      .map((e) => ({ e, date: field(e, "followUpDate")!, label: t.healthRecords.screen.followUp })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const next = upcoming.find((u) => daysBetween(today, u.date) >= -180);
  const nextTone = next
    ? daysBetween(today, next.date) < 0
      ? "overdue"
      : daysBetween(today, next.date) <= DUE_SOON_DAYS
        ? "dueSoon"
        : "upToDate"
    : null;
  const glance = `
    <div class="glance">
      <div class="stat"><div class="num">${vaccinations.length}</div><div class="label">${esc(t.healthRecords.screen.statVaccines)}</div></div>
      <div class="stat"><div class="num">${visits.length}</div><div class="label">${esc(t.healthRecords.screen.statVisits)}</div></div>
      <div class="stat"><div class="num">${input_.documents.length}</div><div class="label">${esc(t.healthRecords.screen.statDocuments)}</div></div>
      <div class="stat stat-next">
        <div class="label">${esc(r.nextDue)}</div>
        ${
          next
            ? `<div class="next tone-${nextTone}">${own(next.label)}</div><div class="next-date">${esc(formatDay(next.date, t))}</div>`
            : `<div class="next muted">${esc(r.nothingDue)}</div>`
        }
      </div>
    </div>`;

  // ── Vaccinations ──
  const vaccineRows = vaccinations
    .map((e) => {
      const nextDue = field(e, "nextDue");
      const status = latest.has(e.id) && nextDue ? statusPill(vaccineStatus(nextDue, today), t) : "";
      return `<tr>
        <td><div class="strong">${own(field(e, "name"))}</div>${sourceMark(e, t)}</td>
        <td>${dateCell(field(e, "dateGiven"), t)}</td>
        <td>${dateCell(nextDue, t)}</td>
        <td>${own(field(e, "clinic")) || `<span class="muted">—</span>`}</td>
        <td>${status}</td>
      </tr>`;
    })
    .join("");
  const vaccineTable = vaccinations.length
    ? `<table><thead><tr><th>${esc(r.vaccine)}</th><th>${esc(r.given)}</th><th>${esc(r.nextDose)}</th><th>${esc(r.clinic)}</th><th>${esc(r.status)}</th></tr></thead><tbody>${vaccineRows}</tbody></table>`
    : emptyLine(t);

  // ── Vet visits ──
  const visitRows = visits
    .map(
      (e) => `<tr>
        <td>${dateCell(field(e, "date"), t)}</td>
        <td><div class="strong">${own(field(e, "reason")) || `<span class="muted">—</span>`}</div>${
          field(e, "notes") ? `<div class="note">${own(field(e, "notes"))}</div>` : ""
        }${sourceMark(e, t)}</td>
        <td>${own(field(e, "clinic")) || `<span class="muted">—</span>`}</td>
        <td>${dateCell(field(e, "followUpDate"), t)}</td>
      </tr>`,
    )
    .join("");
  const visitTable = visits.length
    ? `<table><thead><tr><th>${esc(r.date)}</th><th>${esc(r.reason)}</th><th>${esc(r.clinic)}</th><th>${esc(r.followUp)}</th></tr></thead><tbody>${visitRows}</tbody></table>`
    : emptyLine(t);

  // ── Medicines ──
  const medicineRows = medicines
    .map((e) => {
      const from = field(e, "startDate");
      const until = field(e, "endDate");
      const period =
        from && until
          ? t.dates.range(formatDay(from, t), formatDay(until, t))
          : from
            ? t.healthRecords.started(formatDay(from, t))
            : null;
      return `<tr>
        <td><div class="strong">${own(field(e, "name"))}</div>${sourceMark(e, t)}</td>
        <td>${own(field(e, "instructions")) || `<span class="muted">—</span>`}</td>
        <td>${period ? `<span class="nowrap">${esc(period)}</span>` : `<span class="muted">—</span>`}</td>
      </tr>`;
    })
    .join("");
  const medicineTable = medicines.length
    ? `<table><thead><tr><th>${esc(r.medicine)}</th><th>${esc(r.instructions)}</th><th>${esc(r.period)}</th></tr></thead><tbody>${medicineRows}</tbody></table>`
    : emptyLine(t);

  // ── Allergies and conditions ──
  const allergyItems = allergies
    .map(
      (e) => `<div class="item">
        <div class="item-kind kind-${e.kind}">${esc(t.healthRecords.kinds[e.kind])}</div>
        <div class="item-body"><div class="strong">${own(field(e, "name"))}</div>${
          field(e, "notes") ? `<div class="note">${own(field(e, "notes"))}</div>` : ""
        }${sourceMark(e, t)}</div>
      </div>`,
    )
    .join("");

  // ── Vet contact ──
  const contactItems = contacts
    .map((e) => {
      const lines: [string, string | null][] = [
        [r.vet, field(e, "vetName")],
        [r.phone, field(e, "phone") ? ltr(String(field(e, "phone"))) : null],
        [r.address, field(e, "address")],
      ];
      return `<div class="contact"><div class="strong">${own(field(e, "clinic"))}</div>${lines
        .filter(([, v]) => v)
        .map(([label, v]) => `<div class="contact-line"><span class="label">${esc(label)}</span> ${own(v)}</div>`)
        .join("")}</div>`;
    })
    .join("");

  const documents = input_.documents.length
    ? `<ul class="docs">${input_.documents.map((d) => `<li>${own(d)}</li>`).join("")}</ul>`
    : "";

  const issued = formatDay(today, t);

  return `<!doctype html>
<html lang="${language}" dir="${rtl ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=${REPORT_PAGE.width}" />
<title>${esc(r.shareTitle(pet.name))}</title>
<style>
  @page { size: A4; margin: ${REPORT_PAGE.margin}px; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: ${
      rtl
        ? `"Geeza Pro", "Noto Naskh Arabic", "Noto Sans Arabic", -apple-system, Roboto, sans-serif`
        : `-apple-system, "SF Pro Text", "Helvetica Neue", Roboto, Arial, sans-serif`
    };
    color: ${C.textPrimary};
    font-size: 10.5px;
    line-height: 1.45;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .muted { color: ${C.textMuted}; }
  .strong { font-weight: 600; }
  .nowrap { white-space: nowrap; }

  /* Letterhead */
  .head { display: flex; align-items: center; justify-content: space-between; padding-bottom: 14px; border-bottom: 2px solid ${C.primary}; }
  .brand { display: flex; align-items: center; gap: 10px; }
  .brand img { width: 38px; height: 38px; border-radius: 10px; }
  .brand .name { font-size: 18px; font-weight: 800; letter-spacing: 1.5px; color: ${C.primary}; }
  .doc { text-align: end; }
  .doc h1 { margin: 0; font-size: 20px; font-weight: 800; color: ${C.textPrimary}; }
  .doc .meta { margin-top: 2px; color: ${C.textSecondary}; font-size: 9.5px; }
  .doc .ref { font-family: "SF Mono", Menlo, "Roboto Mono", monospace; direction: ltr; unicode-bidi: isolate; }

  /* Identity */
  .identity { margin-top: 16px; display: flex; gap: 16px; align-items: stretch; padding: 14px; border: 1px solid ${C.cardLine}; border-radius: 16px; background: ${C.backgroundWarm}; break-inside: avoid; }
  .photo { width: 84px; height: 84px; border-radius: 42px; object-fit: cover; border: 3px solid ${C.primaryLight}; flex: none; }
  .photo-empty { display: flex; align-items: center; justify-content: center; background: ${C.tint}; color: ${C.primary}; font-size: 34px; font-weight: 800; }
  .identity-body { flex: 1; }
  .pet-name { font-size: 22px; font-weight: 800; margin: 0 0 8px; }
  .facts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px 14px; }
  .fact .label, .stat .label, th, .contact-line .label { color: ${C.textSecondary}; font-size: 8.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.4px; }
  .fact .value { font-size: 11px; font-weight: 600; margin-top: 1px; }
  .fact .value.muted { font-weight: 400; }

  /* At a glance */
  .glance { margin-top: 12px; display: flex; gap: 8px; break-inside: avoid; }
  .stat { flex: 1; padding: 10px 12px; border-radius: 12px; background: ${C.tint}; }
  .stat .num { font-size: 20px; font-weight: 800; color: ${C.primary}; line-height: 1.1; }
  .stat-next { flex: 2; background: ${C.card}; border: 1px solid ${C.cardLine}; }
  .next { font-size: 12px; font-weight: 700; margin-top: 2px; }
  .next-date { color: ${C.textSecondary}; }
  .tone-overdue { color: ${C.danger}; }
  .tone-dueSoon { color: ${C.accentText}; }
  .tone-upToDate { color: ${C.successText}; }

  /* Sections */
  section { margin-top: 18px; }
  h2 { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; font-size: 12.5px; font-weight: 800; color: ${C.primary}; text-transform: uppercase; letter-spacing: 0.8px; break-after: avoid; }
  h2::after { content: ""; flex: 1; height: 1px; background: ${C.cardLine}; }
  h2 .count { order: 1; min-width: 18px; padding: 1px 6px; border-radius: 9px; background: ${C.tint}; color: ${C.primary}; font-size: 9.5px; text-align: center; letter-spacing: 0; }
  h2::after { order: 2; }
  .empty { margin: 0; padding: 10px 12px; border: 1px dashed ${C.line}; border-radius: 10px; color: ${C.textMuted}; }

  table { width: 100%; border-collapse: separate; border-spacing: 0; border: 1px solid ${C.cardLine}; border-radius: 12px; overflow: hidden; }
  thead { display: table-header-group; }
  th { text-align: start; padding: 7px 10px; background: ${C.tint}; border-bottom: 1px solid ${C.cardLine}; }
  td { padding: 8px 10px; vertical-align: top; border-bottom: 1px solid ${C.cardLine}; }
  tr { break-inside: avoid; }
  tbody tr:last-child td { border-bottom: none; }
  tbody tr:nth-child(even) td { background: ${C.well}; }
  .note { color: ${C.textSecondary}; margin-top: 2px; }
  .source { margin-top: 3px; display: inline-block; font-size: 8.5px; color: ${C.primary}; background: ${C.tint}; border-radius: 6px; padding: 1px 6px; }

  .pill { display: inline-block; white-space: nowrap; padding: 2px 8px; border-radius: 10px; font-size: 9px; font-weight: 700; }
  .pill-upToDate { background: ${C.successLight}; color: ${C.successText}; }
  .pill-dueSoon { background: ${C.accentTint}; color: ${C.accentText}; }
  .pill-overdue { background: ${C.dangerTint}; color: ${C.danger}; }

  .items { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .item { display: flex; gap: 10px; padding: 9px 11px; border: 1px solid ${C.cardLine}; border-radius: 12px; break-inside: avoid; }
  .item-kind { flex: none; align-self: flex-start; font-size: 8.5px; font-weight: 700; padding: 2px 7px; border-radius: 8px; }
  .kind-allergy { background: ${C.dangerTint}; color: ${C.danger}; }
  .kind-condition { background: ${C.accentTint}; color: ${C.accentText}; }
  .item-body { flex: 1; }

  .contact { padding: 10px 12px; border: 1px solid ${C.cardLine}; border-radius: 12px; margin-bottom: 8px; break-inside: avoid; }
  .contact-line { margin-top: 2px; }
  .docs { margin: 0; padding-inline-start: 18px; color: ${C.textSecondary}; }

  /* Sign-off */
  .signoff { margin-top: 22px; display: flex; gap: 16px; align-items: flex-end; break-inside: avoid; }
  .disclaimer { flex: 1; color: ${C.textSecondary}; font-size: 9px; }
  .disclaimer .by { margin-top: 4px; color: ${C.primary}; font-weight: 700; }
  .stamp { width: 190px; height: 92px; border: 1.5px dashed ${C.primaryLight}; border-radius: 12px; padding: 8px 10px; color: ${C.textMuted}; font-size: 8.5px; }
</style>
</head>
<body>
  <header class="head">
    <div class="brand">
      ${input_.images.logo ? `<img src="${input_.images.logo}" alt="" />` : ""}
      <div class="name">PETTO</div>
    </div>
    <div class="doc">
      <h1>${esc(r.documentTitle)}</h1>
      <div class="meta">${esc(r.issuedOn(issued))}</div>
      <div class="meta">${esc(r.reference)}: <span class="ref">${esc(input_.reference)}</span></div>
    </div>
  </header>

  <div class="identity">
    ${photo}
    <div class="identity-body">
      <h3 class="pet-name">${own(pet.name)}</h3>
      <div class="facts">${factCells}</div>
    </div>
  </div>

  ${glance}

  ${section(t.healthRecords.screen.vaccinations, vaccineTable, vaccinations.length)}
  ${section(t.healthRecords.screen.vetVisits, visitTable, visits.length)}
  ${section(r.medicines, medicineTable, medicines.length)}
  ${section(r.allergiesConditions, allergies.length ? `<div class="items">${allergyItems}</div>` : emptyLine(t), allergies.length)}
  ${contacts.length ? section(r.vetContact, contactItems) : ""}
  ${documents ? section(t.healthRecords.screen.documents, documents, input_.documents.length) : ""}

  <div class="signoff">
    <div class="disclaimer">
      ${esc(r.disclaimer)}
      <div class="by">${esc(r.generatedBy)} · ${esc(issued)}</div>
    </div>
    <div class="stamp">${esc(r.vetStamp)}</div>
  </div>
</body>
</html>`;
}
