import manifest from "@/utils/app-images.json";
import { petAvatarFor } from "@/utils/pet-avatar";

/** Square, wide enough for Android's expanded picture; iOS shows it as a thumbnail and on long-press. */
const SIZE = 512;

/** Puts an ImageKit transform after the URL endpoint's ID, replacing any already there. */
function withTransform(url: string, transform: string): string {
  try {
    const u = new URL(url);
    const segments = u.pathname.split("/").filter((s) => s && !s.startsWith("tr:"));
    segments.splice(1, 0, transform);
    u.pathname = "/" + segments.join("/");
    u.search = "";
    return u.toString();
  } catch {
    return url;
  }
}

/**
 * The picture on a care reminder: the pet's photo, or its type's avatar when it
 * has none. JPEG or PNG, never WebP, which iOS won't attach to a notification.
 */
export function reminderPictureUrl(pet: {
  photoUrl: string | null;
  species: string | null;
}): string {
  if (pet.photoUrl) {
    return pet.photoUrl.includes("ik.imagekit.io")
      ? withTransform(pet.photoUrl, `tr:w-${SIZE},h-${SIZE},fo-auto,q-80,f-jpg`)
      : pet.photoUrl;
  }
  const avatar = manifest.petAvatars[petAvatarFor(pet.species)];
  const width = Math.min(avatar.width, SIZE);
  // Trimmed to the medallion like in the app; the version busts caches when it's replaced.
  return `${manifest.endpoint}/tr:t-90:w-${width},f-png${avatar.path}?updatedAt=${avatar.version}`;
}
