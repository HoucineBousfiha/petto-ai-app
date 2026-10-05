import { View, type ViewProps } from "react-native";
import { AppImage } from "@/components/AppImage";
import { useTheme } from "@/theme";

type ScreenBackgroundProps = ViewProps & {
  children: React.ReactNode;
};

export function ScreenBackground({
  children,
  className,
  ...props
}: ScreenBackgroundProps) {
  const { isDark } = useTheme();
  return (
    <View className={`flex-1 bg-background-warm ${className ?? ""}`} {...props}>
      <View className="absolute inset-0" pointerEvents="none">
        {/* The pastel shapes would glare on a dark screen; a trace of them keeps the warmth. */}
        {/* On every screen and its blur is all but the same at this opacity, so no fade. */}
        <AppImage
          name="screen-bg-shapes"
          className="h-full w-full"
          transition={0}
          style={{ opacity: isDark ? 0.07 : 0.2 }}
        />
      </View>
      {children}
    </View>
  );
}
