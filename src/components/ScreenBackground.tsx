import { Image, View, type ViewProps } from "react-native";

const bgShapes = require("../../design/ui-bg-img.png");

type ScreenBackgroundProps = ViewProps & {
  children: React.ReactNode;
};

export function ScreenBackground({
  children,
  className,
  ...props
}: ScreenBackgroundProps) {
  return (
    <View className={`flex-1 bg-background-warm ${className ?? ""}`} {...props}>
      <View className="absolute inset-0" pointerEvents="none">
        <Image
          source={bgShapes}
          className="h-full w-full"
          resizeMode="cover"
          style={{ opacity: 0.25 }}
        />
      </View>
      {children}
    </View>
  );
}
