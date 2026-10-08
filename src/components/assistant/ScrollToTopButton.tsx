import { Ionicons } from "@expo/vector-icons";
import { Pressable } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";

const SIZE = 44;

/**
 * A round button that takes the chat back to its first message. It fades in
 * at the end edge of the messages, `bottom` points above whatever sits below them.
 */
export function ScrollToTopButton({
  visible,
  bottom,
  onPress,
}: {
  visible: boolean;
  bottom: number;
  onPress: () => void;
}) {
  const { colors, shadows } = useTheme();
  const t = useT();
  if (!visible) return null;
  return (
    <Animated.View
      entering={FadeIn.duration(150)}
      exiting={FadeOut.duration(150)}
      // right flips to the left in Arabic, the end edge either way.
      className="absolute right-5"
      style={{ bottom }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.assistant.scrollToTop}
        onPress={onPress}
        hitSlop={6}
        className="items-center justify-center rounded-full border border-card-line bg-card active:opacity-70"
        style={[{ width: SIZE, height: SIZE }, shadows.raised]}
      >
        <Ionicons name="arrow-up" size={22} color={colors.textPrimary} />
      </Pressable>
    </Animated.View>
  );
}
