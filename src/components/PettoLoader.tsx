import { useEffect } from "react";
import { View } from "react-native";
import { Text } from "@/components/Text";
import Animated, {
  Easing,
  FadeIn,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { ScreenBackground } from "@/components/ScreenBackground";
import { useT } from "@/i18n";
import { useTheme, withAlpha } from "@/theme";

const SIZE = 40;
const STROKE = 3.5;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
/** Quick loads finish before this, so they never flash a spinner. */
const SHOW_AFTER_MS = 200;

/**
 * PETTO's loading screen: a ring turning on the warm background, with an
 * optional line saying what's happening. Use it wherever the app waits
 * before it can show a screen; `inline` drops the background, for a wait
 * inside a screen that already has one.
 */
export function PettoLoader({ message, inline }: { message?: string; inline?: boolean }) {
  const t = useT();
  const content = (
    <Animated.View
      entering={FadeIn.delay(SHOW_AFTER_MS).duration(250)}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={message ?? t.common.loading}
      className="items-center"
    >
      <Spinner />
      {message ? (
        <Text className="mt-4 max-w-[260px] text-center text-body text-text-secondary">
          {message}
        </Text>
      ) : null}
    </Animated.View>
  );

  if (inline) return <View className="flex-1 items-center justify-center">{content}</View>;
  return <ScreenBackground className="items-center justify-center">{content}</ScreenBackground>;
}

/** A faint track with a quarter-and-a-bit arc of the brand colour going round it. */
function Spinner() {
  const { colors } = useTheme();
  const turn = useSharedValue(0);

  useEffect(() => {
    turn.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.linear }), -1);
    return () => cancelAnimation(turn);
  }, [turn]);

  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value * 360}deg` }],
  }));

  return (
    <Animated.View style={[{ width: SIZE, height: SIZE }, style]}>
      <Svg width={SIZE} height={SIZE}>
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          stroke={withAlpha(colors.primary, 0.15)}
          strokeWidth={STROKE}
          fill="none"
        />
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          stroke={colors.primary}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={`${CIRCUMFERENCE * 0.28} ${CIRCUMFERENCE}`}
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
}
