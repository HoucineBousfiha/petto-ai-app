import { I18nManager, Platform } from "react-native";

// Right-to-left layout, for Arabic. React Native fixes the direction when the
// app starts, so these hold for the whole run: switching to or from Arabic
// restarts the app (see setLanguage).
//
// Flexbox, margins, padding and `left`/`right` flip by themselves. What doesn't:
// arrow icons, `translateX` animations and gestures, and the offsets Android
// reports for horizontal ScrollViews.

export const IS_RTL = I18nManager.isRTL;

/** Multiplies a horizontal offset so it moves the same way along the reading direction. */
export const READING_DIRECTION = IS_RTL ? -1 : 1;

/** Points back along the reading direction: left, or right in Arabic. */
export const BACK_CHEVRON = IS_RTL ? "chevron-forward" : "chevron-back";
/** Points forward along the reading direction: right, or left in Arabic. */
export const FORWARD_CHEVRON = IS_RTL ? "chevron-back" : "chevron-forward";
export const FORWARD_ARROW = IS_RTL ? "arrow-back" : "arrow-forward";
/** MaterialCommunityIcons' forward chevron. */
export const FORWARD_CHEVRON_MCI = IS_RTL ? "chevron-left" : "chevron-right";

// iOS reports and takes a right-to-left ScrollView's horizontal offset from its
// start edge, the right. Android keeps measuring from the left, where the end is.
const FLIPPED_SCROLL_OFFSET = IS_RTL && Platform.OS === "android";

/**
 * A horizontal ScrollView's offset measured from where its content starts, from
 * the offset it reports; and back again, to pass to `scrollTo`.
 */
export function offsetFromStart(x: number, contentWidth: number, viewportWidth: number): number {
  "worklet";
  return FLIPPED_SCROLL_OFFSET ? contentWidth - viewportWidth - x : x;
}
