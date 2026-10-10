/**
 * Phones schedule care reminders on themselves, so they fire with no network
 * (`src/utils/local-reminders.ts`), and tell the server what they scheduled:
 * every reminder due after `from` up to `until`, worked out from care data as
 * of `asOf` (the server's time when that data was read). The server then
 * doesn't push the same reminder to that phone, which would ring twice.
 *
 * A reminder is the phone's to give only if the phone could have known it:
 * its plan and its occurrence haven't changed since `asOf`. Anything changed
 * later (an edit on another phone, a reminder added from the assistant before
 * the app refreshed) is still pushed.
 */

export type LocalCoverage = {
  from: Date | null;
  until: Date | null;
  asOf: Date | null;
};

export function coveredLocally(
  device: LocalCoverage,
  reminder: { remindAt: string },
  changed: { planUpdatedAt: Date; overrideUpdatedAt?: Date | null },
): boolean {
  const { from, until, asOf } = device;
  if (!from || !until || !asOf) return false;
  const remindMs = Date.parse(reminder.remindAt);
  if (!(remindMs > from.getTime() && remindMs <= until.getTime())) return false;
  if (changed.planUpdatedAt.getTime() > asOf.getTime()) return false;
  if (changed.overrideUpdatedAt && changed.overrideUpdatedAt.getTime() > asOf.getTime()) {
    return false;
  }
  return true;
}

/** How far ahead a phone may say it has scheduled; anything further is clipped. */
export const MAX_LOCAL_COVERAGE_MS = 7 * 24 * 60 * 60 * 1000;
