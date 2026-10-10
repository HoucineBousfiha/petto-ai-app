// Where a pet's health record stands, the same on the Health Records screen
// and in its PDF. Pure: shared with the server.

/** A vaccine counts as due soon this many days before its date. */
export const DUE_SOON_DAYS = 30;
/** An overdue vaccine stays in Coming up for this long, then it's history. */
export const OVERDUE_SHOWN_DAYS = 180;

/** Whole days from `from` to `to`, both "YYYY-MM-DD": negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td || 1) - Date.UTC(fy, fm - 1, fd || 1)) / 86_400_000);
}

export type VaccineStatus = "upToDate" | "dueSoon" | "overdue";

/** Where a vaccine's latest dose stands, by its next due date. */
export function vaccineStatus(nextDue: string, today: string): VaccineStatus {
  const days = daysBetween(today, nextDue);
  return days < 0 ? "overdue" : days <= DUE_SOON_DAYS ? "dueSoon" : "upToDate";
}

type VaccineLike = { id: string; data: unknown };

/**
 * The ids of each vaccine's latest dose: only those say where it stands.
 * `vaccinations` must be newest first.
 */
export function latestDoseIds(vaccinations: VaccineLike[]): Set<string> {
  const latest = new Set<string>();
  const seen = new Set<string>();
  for (const e of vaccinations) {
    const name = String((e.data as { name?: string }).name ?? "").trim().toLowerCase();
    if (seen.has(name)) continue;
    seen.add(name);
    latest.add(e.id);
  }
  return latest;
}
