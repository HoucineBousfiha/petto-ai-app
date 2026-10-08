import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";

const DOT = 8;
const BOUNCE_MS = 300;
// Each dot starts a little after the one before it, so the bounce ripples along.
const STAGGER_MS = 150;

function Dot({ index }: { index: number }) {
  const lift = useSharedValue(0);
  useEffect(() => {
    lift.value = withDelay(
      index * STAGGER_MS,
      withRepeat(
        withSequence(
          withTiming(1, { duration: BOUNCE_MS }),
          withTiming(0, { duration: BOUNCE_MS }),
          // A rest while the others bounce.
          withTiming(0, { duration: STAGGER_MS * 2 }),
        ),
        -1,
      ),
    );
  }, [index, lift]);

  const style = useAnimatedStyle(() => ({
    opacity: 0.4 + lift.value * 0.6,
    transform: [{ translateY: -lift.value * 4 }],
  }));

  return (
    <Animated.View
      className="rounded-full bg-text-muted"
      style={[{ width: DOT, height: DOT }, style]}
    />
  );
}

/** Three dots, bouncing in turn: the assistant is writing. */
export function TypingDots() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <Dot key={i} index={i} />
      ))}
    </>
  );
}

/** The assistant's bubble while its reply is on its way. */
export function TypingIndicator() {
  const { shadows } = useTheme();
  const t = useT();
  return (
    <View
      accessible
      accessibilityLabel={t.assistant.typing}
      accessibilityLiveRegion="polite"
      className="h-[47px] flex-row items-center gap-1.5 self-start rounded-[22px] rounded-es-[6px] border border-card-line bg-card px-[18px]"
      style={shadows.card}
    >
      <TypingDots />
    </View>
  );
}
