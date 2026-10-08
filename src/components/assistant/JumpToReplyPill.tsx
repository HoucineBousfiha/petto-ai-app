import { Ionicons } from "@expo/vector-icons";
import { Pressable, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { TypingDots } from "./TypingIndicator";

/**
 * While the assistant is replying and the owner has scrolled up, a pill with
 * the typing dots floats centred above the message field; tapping it goes to
 * the reply. `bottom` points above whatever sits below the messages.
 */
export function JumpToReplyPill({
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
    <View pointerEvents="box-none" className="absolute inset-x-0 items-center" style={{ bottom }}>
      <Animated.View entering={FadeInDown.duration(180)} exiting={FadeOutDown.duration(150)}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.assistant.jumpToReply}
          onPress={onPress}
          hitSlop={6}
          className="h-10 flex-row items-center gap-1.5 rounded-full border border-card-line bg-card pl-4 pr-3 active:opacity-80"
          style={shadows.raised}
        >
          <TypingDots />
          <Ionicons
            name="arrow-down"
            size={16}
            color={colors.textSecondary}
            style={{ marginStart: 4 }}
          />
        </Pressable>
      </Animated.View>
    </View>
  );
}
