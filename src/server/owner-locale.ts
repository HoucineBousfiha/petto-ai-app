// The owner's time zone and language, as the server keeps them on the user
// row: dates (health reminders, document caps, the assistant's daily cap,
// reports) are worked out in the zone, reminders worded in the language.
// Pure, so it can be tested.

import { isValidTimeZone } from "./care/timezone";
import { isLanguage, type Language } from "./language";

/**
 * What to write on the user row: only a valid zone or a known language that
 * differs from what's saved. Empty when nothing changed, so nothing is written.
 */
export function localeChanges(
  saved: { timezone: string | null; language: string | null },
  device: { timezone?: string | null; language?: string | null },
): { timezone?: string; language?: Language } {
  const changes: { timezone?: string; language?: Language } = {};
  if (isValidTimeZone(device.timezone) && device.timezone !== saved.timezone) changes.timezone = device.timezone;
  if (isLanguage(device.language) && device.language !== saved.language) changes.language = device.language;
  return changes;
}
