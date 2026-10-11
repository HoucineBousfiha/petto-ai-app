/**
 * What the app keeps on the device for a signed-in owner (cached pets and
 * activities, the offline queue, the selected pet) lives under keys named after
 * them, so one account never starts from another's data, and signing out
 * clears it all.
 */

const PREFIX = "petto:user:";

export type UserDataName = "query-cache" | "queue" | "active-pet" | "saved-locale" | "plus-menu-seen";

export function userKey(userId: string, name: UserDataName): string {
  return `${PREFIX}${userId}:${name}`;
}

/** The keys to remove: every owner's but the one signed in (all of them when nobody is). */
export function keysToClear(keys: readonly string[], currentUserId: string | null): string[] {
  const keep = currentUserId ? `${PREFIX}${currentUserId}:` : null;
  return keys.filter((k) => k.startsWith(PREFIX) && (keep === null || !k.startsWith(keep)));
}

export type KeyValueStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

export type ListableStorage = {
  getAllKeys(): Promise<readonly string[]>;
  multiRemove(keys: readonly string[]): Promise<void>;
};

/** Removes what other owners left on this device. Run on every sign-in and sign-out. */
export async function clearOtherUsersData(
  storage: ListableStorage,
  currentUserId: string | null,
): Promise<void> {
  const stale = keysToClear(await storage.getAllKeys(), currentUserId);
  if (stale.length > 0) await storage.multiRemove(stale);
}
