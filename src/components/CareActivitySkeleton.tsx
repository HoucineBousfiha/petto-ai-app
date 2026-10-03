import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

function ShimmerBlock({
  width,
  height,
  borderRadius,
  progress,
}: {
  width: number | `${number}%`;
  height: number;
  borderRadius: number;
  progress: Animated.SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      ["#EDE5DC", "#F5EDE6"],
    ),
  }));

  return (
    <Animated.View
      style={[{ width, height, borderRadius }, style]}
    />
  );
}

function SkeletonRow({
  progress,
  variant,
}: {
  progress: Animated.SharedValue<number>;
  variant: "done" | "home";
}) {
  const iconSize = variant === "done" ? 48 : 40;
  const checkSize = variant === "done" ? 32 : 28;
  const py = variant === "done" ? 8 : 14;
  const px = variant === "done" ? 0 : 16;

  return (
    <View
      className="flex-row items-center"
      style={{
        paddingVertical: py,
        paddingHorizontal: px,
        ...(variant === "home"
          ? {
              backgroundColor: "#FFFFFF",
              borderRadius: 16,
              marginBottom: 8,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 1 },
              shadowOpacity: 0.04,
              shadowRadius: 3,
              elevation: 1,
            }
          : {}),
      }}
    >
      <View style={{ marginRight: variant === "done" ? 16 : 12 }}>
        <ShimmerBlock
          width={iconSize}
          height={iconSize}
          borderRadius={iconSize / 2}
          progress={progress}
        />
      </View>
      <View className="flex-1" style={{ gap: 6 }}>
        <ShimmerBlock width={120} height={14} borderRadius={7} progress={progress} />
        <ShimmerBlock width={72} height={12} borderRadius={6} progress={progress} />
      </View>
      <ShimmerBlock
        width={checkSize}
        height={checkSize}
        borderRadius={checkSize / 2}
        progress={progress}
      />
    </View>
  );
}

export function CareActivitySkeleton({
  count = 3,
  variant = "done",
}: {
  count?: number;
  variant?: "done" | "home";
}) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [progress]);

  return (
    <View>
      {Array.from({ length: count }, (_, i) => (
        <View key={i}>
          {variant === "done" && i > 0 && (
            <View style={{ height: 1, backgroundColor: "#F0EDE8", marginVertical: 12 }} />
          )}
          <SkeletonRow progress={progress} variant={variant} />
        </View>
      ))}
    </View>
  );
}
