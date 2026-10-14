import { View, type ViewProps } from "react-native";
import { AppImage } from "@/components/AppImage";
import type { AppImageName } from "@/utils/app-images";
import { useTheme } from "@/theme";
import { CONTENT_COLUMN } from "@/theme/layout";

// Pastel art glares on a dark screen, so each picture fades much further there;
// a trace of it keeps the warmth.
const PATTERNS = {
  /** Soft shapes, behind most screens. */
  shapes: {
    image: "screen-bg-shapes",
    opacity: { light: 0.2, dark: 0.07 },
    // On every screen and its blur is all but the same at this opacity, so no fade.
    transition: 0,
  },
  /** Line doodles of pets and their things, behind the assistant chat. */
  doodles: {
    image: "assistant-chat-bg",
    opacity: { light: 0.45, dark: 0.14 },
    transition: 200,
  },
} satisfies Record<
  string,
  { image: AppImageName; opacity: { light: number; dark: number }; transition: number }
>;

type ScreenBackgroundProps = ViewProps & {
  children: React.ReactNode;
  pattern?: keyof typeof PATTERNS;
  /**
   * The screen's content spans the whole window, and the screen keeps its own
   * parts to the content column (CONTENT_COLUMN), e.g. so its
   * ScrollView scrolls from the window's edges or a photo covers it. Otherwise
   * everything is kept to the column, centred on an iPad.
   */
  fullWidth?: boolean;
};

export function ScreenBackground({
  children,
  className,
  pattern = "shapes",
  fullWidth,
  ...props
}: ScreenBackgroundProps) {
  const { scheme } = useTheme();
  const { image, opacity, transition } = PATTERNS[pattern];
  return (
    <View className="flex-1 bg-background-warm" {...props}>
      <View className="absolute inset-0" pointerEvents="none">
        <AppImage
          name={image}
          className="h-full w-full"
          transition={transition}
          style={{ opacity: opacity[scheme] }}
        />
      </View>
      <View className={`flex-1 ${fullWidth ? "" : CONTENT_COLUMN} ${className ?? ""}`}>
        {children}
      </View>
    </View>
  );
}
