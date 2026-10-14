import { Ionicons } from "@expo/vector-icons";
import { useEffect } from "react";
import { BackHandler, Pressable, View } from "react-native";
import { Text } from "@/components/Text";
import Animated, { FadeIn, FadeInUp, FadeOut, FadeOutUp } from "react-native-reanimated";
import { useT } from "@/i18n";
import type { AssistantUsage } from "@/server/assistant/types";
import { useTheme } from "@/theme";
import { CONTENT_COLUMN } from "@/theme/layout";
import { AssistantUsageCard } from "./AssistantUsageCard";

/**
 * The chat's ⋯ menu: the conversation dims, and at its top today's message
 * allowance and the way to clear the chat drop in. Tapping the dimmed area
 * (or Android's back button) closes it.
 */
export function AssistantMenu({
  visible,
  usage,
  canClear,
  onClear,
  onClose,
}: {
  visible: boolean;
  usage: AssistantUsage | null;
  canClear: boolean;
  onClear: () => void;
  onClose: () => void;
}) {
  const { colors, shadows, backdrop } = useTheme();
  const t = useT();

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  if (!visible) return null;
  return (
    <Animated.View
      entering={FadeIn.duration(160)}
      exiting={FadeOut.duration(160)}
      className="absolute inset-0"
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.common.close}
        onPress={onClose}
        className="absolute inset-0"
        style={{ backgroundColor: backdrop }}
      />
      <Animated.View
        entering={FadeInUp.duration(200)}
        exiting={FadeOutUp.duration(160)}
        className={`gap-3 px-5 pt-2 ${CONTENT_COLUMN}`}
      >
        <AssistantUsageCard usage={usage} />
        {canClear && (
          <Pressable
            accessibilityRole="button"
            onPress={onClear}
            className="h-14 flex-row items-center gap-3 rounded-[20px] border border-card-line bg-card px-4 active:opacity-80"
            style={shadows.card}
          >
            <Ionicons name="trash-outline" size={20} color={colors.danger} />
            {/* text-left is the reading edge: React Native swaps it to the right in Arabic. */}
            <View className="flex-1">
              <Text className="text-left text-[16px] font-semibold text-danger">
                {t.assistant.clearChat}
              </Text>
            </View>
          </Pressable>
        )}
      </Animated.View>
    </Animated.View>
  );
}
