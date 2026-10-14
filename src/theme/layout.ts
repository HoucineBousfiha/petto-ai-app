import { useWindowDimensions, type ModalProps } from "react-native";

// PETTO is laid out for a phone. On an iPad (or any wide window) its content
// keeps a phone-like width, centred, while backgrounds, photos and scrolling
// still reach the window's edges.

/** The widest the app's content gets, in points. */
export const CONTENT_MAX_WIDTH = 600;

/**
 * The classes that keep a view to the content column: a ScrollView's
 * `contentContainerClassName`, a header or a footer. Matches CONTENT_MAX_WIDTH.
 */
export const CONTENT_COLUMN = "w-full max-w-[600px] self-center";

/** CONTENT_COLUMN as a style, for an Animated.ScrollView's `contentContainerStyle`, where classes don't reach. */
export const CONTENT_COLUMN_STYLE = {
  width: "100%",
  maxWidth: CONTENT_MAX_WIDTH,
  alignSelf: "center",
} as const;

/** How wide the content column is in this window. Follows rotation and iPad multitasking. */
export function useContentWidth() {
  const { width } = useWindowDimensions();
  return Math.min(width, CONTENT_MAX_WIDTH);
}

/**
 * Every orientation, for a Modal's `supportedOrientations`: an iPad can turn
 * with one open (a Modal is otherwise portrait only). Phones stay upright
 * whatever this says, as app.json keeps them.
 */
export const ALL_ORIENTATIONS: ModalProps["supportedOrientations"] = [
  "portrait",
  "portrait-upside-down",
  "landscape-left",
  "landscape-right",
];
