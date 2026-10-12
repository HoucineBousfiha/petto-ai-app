// Activities the owner added away from Home (from the assistant's cards).
// Home tags them "New" the next time it's shown, as it does the ones added
// from its own sheet, so the owner can spot them in the day.

const waiting = new Set<string>();

/** Plans just created elsewhere, for Home to tag. */
export function markNewActivities(planIds: string[]) {
  for (const id of planIds) waiting.add(id);
}

/** The plans waiting to be tagged, handed over once: the next call returns none. */
export function takeNewActivities(): string[] {
  const ids = [...waiting];
  waiting.clear();
  return ids;
}
