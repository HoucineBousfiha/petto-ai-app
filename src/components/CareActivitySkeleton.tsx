import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useTheme } from "@/theme";

// The shimmer runs between these two tones of the card behind it.
const SHIMMER = {
  light: ["#EDE5DC", "#F5EDE6"],
  dark: ["#2D2622", "#38302B"],
} as const;

function ShimmerBlock({
  width,
  height,
  borderRadius,
  progress,
}: {
  width: number | `${number}%`;
  height: number;
  borderRadius: number;
  progress: SharedValue<number>;
}) {
  const { scheme } = useTheme();
  const tones = SHIMMER[scheme];
  const style = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [tones[0], tones[1]]),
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
  progress: SharedValue<number>;
  variant: "done" | "home";
}) {
  const { colors } = useTheme();
  // Pet done's routine rows have no check circle; Home's activity cards do.
  const iconSize = variant === "done" ? 44 : 40;
  const checkSize = variant === "done" ? 0 : 28;
  const py = variant === "done" ? 10 : 14;
  const px = variant === "done" ? 0 : 16;

  return (
    <View
      className="flex-row items-center"
      style={{
        paddingVertical: py,
        paddingHorizontal: px,
        ...(variant === "home"
          ? {
              backgroundColor: colors.card,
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
      <View style={{ marginRight: 12 }}>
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
      {checkSize > 0 && (
        <ShimmerBlock
          width={checkSize}
          height={checkSize}
          borderRadius={checkSize / 2}
          progress={progress}
        />
      )}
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
          {variant === "done" && i > 0 && <View className="ml-[56px] h-px bg-card-line" />}
          <SkeletonRow progress={progress} variant={variant} />
        </View>
      ))}
    </View>
  );
}
