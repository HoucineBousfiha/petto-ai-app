import { Ionicons } from "@expo/vector-icons";
import { useEffect } from "react";
import { Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";

type UploadStage = "idle" | "reading" | "uploading" | "finalizing" | "done";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const STAGE_TARGETS: Record<UploadStage, number> = {
  idle: 0,
  reading: 0.2,
  uploading: 0.65,
  finalizing: 0.9,
  done: 1,
};

const STAGE_LABELS: Record<UploadStage, string> = {
  idle: "",
  reading: "Preparing…",
  uploading: "Uploading…",
  finalizing: "Finishing…",
  done: "Done!",
};

export function UploadProgressOverlay({
  stage,
  size,
}: {
  stage: UploadStage;
  size: number;
}) {
  const strokeWidth = 4;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const progress = useSharedValue(0);

  useEffect(() => {
    const target = STAGE_TARGETS[stage];
    const duration =
      stage === "reading"
        ? 600
        : stage === "uploading"
          ? 2000
          : stage === "finalizing"
            ? 800
            : stage === "done"
              ? 300
              : 0;

    progress.value = withTiming(target, {
      duration,
      easing: Easing.out(Easing.cubic),
    });
  }, [stage, progress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  if (stage === "idle") return null;

  const isDone = stage === "done";
  const label = STAGE_LABELS[stage];
  const percent = Math.round(STAGE_TARGETS[stage] * 100);

  return (
    <View
      className="absolute items-center justify-center"
      style={{ width: size, height: size, borderRadius: size / 2 }}
    >
      {/* Dim overlay */}
      <View
        className="absolute"
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: isDone ? "rgba(107,143,113,0.45)" : "rgba(0,0,0,0.45)",
        }}
      />

      {/* Progress ring */}
      <Svg
        width={size}
        height={size}
        style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}
      >
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="rgba(255,255,255,0.2)"
          strokeWidth={strokeWidth}
          fill="none"
        />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={isDone ? "#FFFFFF" : "#F0C9B8"}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={circumference}
          animatedProps={animatedProps}
          strokeLinecap="round"
        />
      </Svg>

      {/* Center content */}
      {isDone ? (
        <View className="items-center">
          <Ionicons name="checkmark-circle" size={size * 0.22} color="#FFFFFF" />
        </View>
      ) : (
        <View className="items-center">
          <Text
            style={{
              fontSize: size * 0.14,
              fontWeight: "700",
              color: "#FFFFFF",
            }}
          >
            {percent}%
          </Text>
          <Text
            style={{
              fontSize: size * 0.065,
              fontWeight: "500",
              color: "rgba(255,255,255,0.85)",
              marginTop: 2,
            }}
          >
            {label}
          </Text>
        </View>
      )}
    </View>
  );
}
