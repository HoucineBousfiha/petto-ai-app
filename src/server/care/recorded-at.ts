/** A device clock running a little ahead isn't a time in the future. */
const CLOCK_SKEW_MS = 2 * 60 * 1000;

/**
 * Home lists a week ahead and an owner can tick an upcoming one early, so the
 * owner's tap can come up to a week before the occurrence's day (plus a day of
 * slack for time zones).
 */
const EARLIEST_BEFORE_DAY_MS = 8 * 24 * 60 * 60 * 1000;

/**
 * When the owner did it: the time they tapped on the device, which an action
 * queued offline sends hours later. A time that's missing, unreadable, in the
 * future or long before the occurrence's day is replaced by the server's now.
 */
export function resolveRecordedAt(
  clientTime: string | undefined,
  occurrenceDate: string,
  now: Date,
): Date {
  if (!clientTime) return now;
  const tapped = new Date(clientTime);
  const tappedMs = tapped.getTime();
  if (Number.isNaN(tappedMs)) return now;
  if (tappedMs > now.getTime() + CLOCK_SKEW_MS) return now;

  const [y, m, d] = occurrenceDate.split("-").map(Number);
  const dayStartMs = Date.UTC(y, m - 1, d);
  if (tappedMs < dayStartMs - EARLIEST_BEFORE_DAY_MS) return now;

  return tappedMs > now.getTime() ? now : tapped;
}
