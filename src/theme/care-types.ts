import type { CareType } from "@/server/care/types";
import { useTheme } from "./index";

// Each care type's illustration (ImageKit's /care-activities-illustrations, see
// `@/utils/app-images`) sits on a pastel wash of its own. Show them with
// <CareTypeTile />, or <CareIllustration /> where there's no tile.

/**
 * Each type's wash. Light is the owner's palette for the illustrations; dark
 * keeps each hue, deep but light enough that dark parts of a drawing
 * (grooming's scissors) show.
 */
const WASH: Record<CareType, { light: string; dark: string }> = {
  feeding: { light: "#F8DBD2", dark: "#513126" },
  medication: { light: "#CAE2FA", dark: "#263C51" },
  exercise: { light: "#D8ECCE", dark: "#355126" },
  grooming: { light: "#DDD0FA", dark: "#342651" },
  appointment: { light: "#FAE8B0", dark: "#514726" },
  custom: { light: "#F8D7CA", dark: "#513326" },
};

/** A stored or received type, or "custom" for one the app doesn't know. */
export function toCareType(type: string | null | undefined): CareType {
  return type && Object.hasOwn(WASH, type) ? (type as CareType) : "custom";
}

const WASHES = {
  light: Object.fromEntries(Object.entries(WASH).map(([type, wash]) => [type, wash.light])),
  dark: Object.fromEntries(Object.entries(WASH).map(([type, wash]) => [type, wash.dark])),
} as Record<"light" | "dark", Record<CareType, string>>;

/** A care type's wash in both schemes, for code outside React (the home screen widgets). */
export function careTypeWashes(type: CareType): { light: string; dark: string } {
  return WASH[type];
}

/** Every care type's wash, e.g. for the New Activity type grid's tiles. */
export function useCareTypeWashes(): Record<CareType, string> {
  const { isDark } = useTheme();
  return isDark ? WASHES.dark : WASHES.light;
}

/** The wash a care type's illustration sits on. */
export function useCareTypeWash(type: CareType): string {
  return useCareTypeWashes()[type];
}
