/**
 * The name the app calls the owner by: the name they gave (Google and Apple
 * give one, and it can be edited on the profile), else the username chosen
 * when signing up with email. Null when there's neither.
 */
export function displayNameOf(
  user: { fullName: string | null; username: string | null } | null | undefined,
): string | null {
  return user?.fullName?.trim() || user?.username || null;
}
