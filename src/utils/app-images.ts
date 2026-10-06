import { Image } from "expo-image";
import { Dimensions, PixelRatio } from "react-native";
import type { CareType } from "@/server/care/types";
import manifest from "./app-images.json";

// The app's own pictures (backgrounds, illustrations, the logo) live on
// ImageKit, pushed from assets/app-images by `npm run images:upload`, which
// also writes app-images.json. Each is fetched as WebP at the size this device
// shows it and kept in expo-image's cache; a tiny blurred copy embedded in the
// manifest stands in on the first frame, and while offline.
//
// Pet avatars and care illustrations work the same way, but live in ImageKit's
// /pets-avatar and /care-activities-illustrations folders, one per pet type or
// care type, named after it; `npm run images:upload` lists them. A pet whose
// type has no avatar gets /pets-avatar's "unknown-pet".

export type AppImageName = keyof typeof manifest.images;
export type PetAvatarType = keyof typeof manifest.petAvatars;

/** How wide each picture is shown, in points; "screen" covers the whole screen. */
const SHOWN_WIDTH: Record<AppImageName, number | "screen"> = {
  "add-pet-bg": "screen",
  "ai-loading-illustration": 390,
  "app-logo": 32,
  "app-logo-text": 84,
  "assistant-chat-bg": "screen",
  "auth-screen-bg": "screen",
  "onboarding-ai-history": "screen",
  "onboarding-daily-care": "screen",
  "onboarding-ready": "screen",
  "onboarding-reminders": "screen",
  "onboarding-welcome": "screen",
  "pet-done-decoration": 300,
  "screen-bg-shapes": "screen",
};

/** Pet avatars are shown at most this wide, in points: on My Pets' cards. */
const AVATAR_SHOWN_WIDTH = 240;

/** The avatar of a pet whose type has none: one the owner typed in, or one the AI didn't place. */
const UNKNOWN_PET: PetAvatarType = "unknown-pet";

/** Care illustrations are shown at most this wide, in points: on Pet done's rows. */
const CARE_SHOWN_WIDTH = 44;

type ListedImage = { path: string; version: string; width: number; height: number; placeholder: string };

/** Every care type has its illustration; the typecheck fails until a new type's is on ImageKit. */
const CARE_ILLUSTRATIONS: Record<CareType, ListedImage> = manifest.careIllustrations;

/** On the first screen of any launch, so they're decoded before the splash lifts. */
const FIRST_SCREEN: AppImageName[] = ["screen-bg-shapes", "auth-screen-bg", "app-logo-text"];

const NAMES = Object.keys(manifest.images) as AppImageName[];
const AVATAR_TYPES = Object.keys(manifest.petAvatars) as PetAvatarType[];
const SCREEN = Dimensions.get("screen");
const SCALE = PixelRatio.get();

function requestWidth(image: { width: number; height: number }, shown: number | "screen"): number {
  // Covering a tall screen can take more than the screen's width.
  const points =
    shown === "screen" ? Math.max(SCREEN.width, SCREEN.height * (image.width / image.height)) : shown;
  // In steps of 100px so similar phones share one CDN copy, never past the original.
  return Math.min(image.width, Math.ceil((points * SCALE) / 100) * 100);
}

function webpUrl(path: string, width: number): string {
  return `${manifest.endpoint}/tr:w-${width},q-80,f-webp${path}`;
}

/** As webpUrl, trimmed first to the drawing, so every illustration fills its box the same. */
function trimmedWebpUrl(path: string, width: number): string {
  return `${manifest.endpoint}/tr:t-true:w-${width},q-80,f-webp${path}`;
}

/**
 * As webpUrl, trimmed first to the avatar's medallion, past any soft shadow, so
 * one drawn with a margin around it still fills its circle like the rest.
 */
function avatarWebpUrl(path: string, width: number): string {
  return `${manifest.endpoint}/tr:t-90:w-${width},q-80,f-webp${path}`;
}

const URLS = Object.fromEntries(
  NAMES.map((name) => {
    const image = manifest.images[name];
    return [name, webpUrl(image.path, requestWidth(image, SHOWN_WIDTH[name]))];
  }),
) as Record<AppImageName, string>;

const AVATAR_URLS = Object.fromEntries(
  AVATAR_TYPES.map((type) => {
    const avatar = manifest.petAvatars[type];
    const url = avatarWebpUrl(avatar.path, requestWidth(avatar, AVATAR_SHOWN_WIDTH));
    // Avatars keep their name when replaced on ImageKit, so the version busts old caches.
    return [type, `${url}?updatedAt=${avatar.version}`];
  }),
) as Record<PetAvatarType, string>;

const CARE_URLS = Object.fromEntries(
  Object.entries(CARE_ILLUSTRATIONS).map(([type, art]) => {
    const url = trimmedWebpUrl(art.path, requestWidth(art, CARE_SHOWN_WIDTH));
    return [type, `${url}?updatedAt=${art.version}`];
  }),
) as Record<CareType, string>;

export function appImageUrl(name: AppImageName): string {
  return URLS[name];
}

/** A blurred 32px copy, as a data URI. */
export function appImagePlaceholder(name: AppImageName): string {
  return manifest.images[name].placeholder;
}

/**
 * The avatar for a pet's type ("Guinea Pig" → "guinea-pig"); the unknown pet's
 * for a type without one, or no type at all.
 */
export function petAvatarFor(species: string | null | undefined): PetAvatarType {
  const type = species?.trim().toLowerCase().replace(/\s+/g, "-") ?? "";
  return AVATAR_TYPES.includes(type as PetAvatarType) ? (type as PetAvatarType) : UNKNOWN_PET;
}

export function petAvatarUrl(type: PetAvatarType): string {
  return AVATAR_URLS[type];
}

export function petAvatarPlaceholder(type: PetAvatarType): string {
  return manifest.petAvatars[type].placeholder;
}

/** A care type's illustration: feeding's bowl, medication's pills… */
export function careIllustrationUrl(type: CareType): string {
  return CARE_URLS[type];
}

export function careIllustrationPlaceholder(type: CareType): string {
  return CARE_ILLUSTRATIONS[type].placeholder;
}

/**
 * Downloads every picture into the disk cache, so no screen waits on the
 * network, and decodes the first screen's into memory. Resolves when those are
 * ready or after `timeoutMs`, whichever is sooner; never rejects.
 */
export function prefetchAppImages(timeoutMs: number): Promise<void> {
  const later = NAMES.filter((name) => !FIRST_SCREEN.includes(name)).map(appImageUrl);
  Image.prefetch([...later, ...AVATAR_TYPES.map(petAvatarUrl)], "disk").catch(() => {});
  // Small, and on Home's cards, which come in after the schedule loads.
  Image.prefetch(Object.values(CARE_URLS), "memory-disk").catch(() => {});

  const firstScreen = Image.prefetch(FIRST_SCREEN.map(appImageUrl), "memory-disk").catch(() => false);
  const timeout = new Promise((resolve) => setTimeout(resolve, timeoutMs));
  return Promise.race([firstScreen, timeout]).then(() => undefined);
}
