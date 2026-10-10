import type { ComponentPropsWithRef } from "react";
import { Text as RNText, TextInput as RNTextInput } from "react-native";

/**
 * How far text grows with the phone's text size setting (Dynamic Type on iOS,
 * Font size on Android). Text follows the setting up to one and a half times
 * its size; past that, PETTO's layouts would push their words off screen.
 */
export const MAX_FONT_SCALE = 1.5;

/** For words inside fixed-size pieces: tab labels, the date strip, small chips. */
export const TIGHT_FONT_SCALE = 1.2;

/**
 * React Native's Text, capped at MAX_FONT_SCALE. Use it instead of the one from
 * "react-native" (lint enforces this); pass maxFontSizeMultiplier to change the cap.
 */
export function Text({
  maxFontSizeMultiplier = MAX_FONT_SCALE,
  ...props
}: ComponentPropsWithRef<typeof RNText>) {
  return <RNText maxFontSizeMultiplier={maxFontSizeMultiplier} {...props} />;
}

/** React Native's TextInput, capped like Text. */
export function TextInput({
  maxFontSizeMultiplier = MAX_FONT_SCALE,
  ...props
}: ComponentPropsWithRef<typeof RNTextInput>) {
  return <RNTextInput maxFontSizeMultiplier={maxFontSizeMultiplier} {...props} />;
}
/** Which input has focus (`TextInput.State.currentlyFocusedInput()`). */
TextInput.State = RNTextInput.State;

/** The instances, for refs: `useRef<TextInput>(null)`. */
// eslint-disable-next-line @typescript-eslint/no-redeclare -- a value and its instance type, like a class
export type Text = RNText;
// eslint-disable-next-line @typescript-eslint/no-redeclare
export type TextInput = RNTextInput;
