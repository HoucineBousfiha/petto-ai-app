import { Image, View, type ViewProps } from "react-native";
import { useTheme } from "@/theme";

const bgShapes = require("../../design/ui-bg-img.png");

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
        <Image
          source={bgShapes}
          className="h-full w-full"
          resizeMode="cover"
          style={{ opacity: isDark ? 0.07 : 0.2 }}
        />
      </View>
      {children}
    </View>
  );
}
