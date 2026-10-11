import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Text } from "@/components/Text";
import { SheetCard } from "@/components/sheet";
import { useT } from "@/i18n";
import { FORWARD_CHEVRON } from "@/i18n/direction";
import type { AssistantUsage } from "@/server/assistant/types";
import { useTheme } from "@/theme";
import { openPaywall } from "@/utils/paywall";

/**
 * Today's assistant messages against the owner's plan's daily allowance, on
 * the account screen and in the chat's menu. `usage` is null until it's
 * loaded. On Free it offers Plus; `showAskLink` adds a link to the chat (Plus).
 */
export function AssistantUsageCard({
  usage,
  showAskLink = false,
}: {
  usage: AssistantUsage | null;
  showAskLink?: boolean;
}) {
  const { colors } = useTheme();
  const t = useT();
  const percent = usage ? Math.min(100, (usage.used / Math.max(1, usage.limit)) * 100) : 0;
  return (
    <SheetCard
      icon="chat-processing-outline"
      title={t.profile.assistantMessages}
      subtitle={t.profile.allowanceResets}
      accessory={
        usage ? (
          // Numbers read left to right, in Arabic too.
          <Text className="text-caption text-text-secondary" style={{ direction: "ltr" }}>
            <Text className="text-h3 font-bold text-text-primary">{usage.used}</Text> /{" "}
            {usage.limit}
          </Text>
        ) : (
          <ActivityIndicator size="small" color={colors.primary} />
        )
      }
    >
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={t.profile.usedToday}
        accessibilityValue={usage ? { min: 0, max: usage.limit, now: usage.used } : undefined}
        className="h-2.5 overflow-hidden rounded-full bg-tint-line"
      >
        <View className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
      </View>
      {/* Wraps at large text sizes, so the link never runs into the count. */}
      <View className="mt-3 min-h-[18px] flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <Text className="shrink text-caption text-text-secondary">
          {usage ? t.profile.messagesLeft(usage.remaining) : ""}
        </Text>
        {/* Free: a calm way to more messages, not a warning. */}
        {usage?.plan === "free" && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.plus.upgrade}
            onPress={() => openPaywall("assistantMessagesPerDay")}
            hitSlop={8}
            className="flex-row items-center gap-1 active:opacity-70"
          >
            <Ionicons name="sparkles" size={13} color={colors.accentText} />
            <Text className="text-caption font-semibold text-accent-text">{t.plus.upgrade}</Text>
          </Pressable>
        )}
        {showAskLink && usage?.plan !== "free" && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.profile.openAssistant}
            onPress={() => router.push("/(tabs)/assistant" as never)}
            hitSlop={8}
            className="flex-row items-center gap-0.5 active:opacity-70"
          >
            <Text className="text-caption font-semibold text-primary">
              {t.profile.askAssistant}
            </Text>
            <Ionicons name={FORWARD_CHEVRON} size={14} color={colors.primary} />
          </Pressable>
        )}
      </View>
    </SheetCard>
  );
}
