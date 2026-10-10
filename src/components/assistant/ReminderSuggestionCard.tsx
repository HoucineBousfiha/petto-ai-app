import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { View } from "react-native";
import { Text } from "@/components/Text";
import { CareTypeTile } from "@/components/CareTypeTile";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SecondaryButton } from "@/components/sheet";
import { useT } from "@/i18n";
import type { CareType } from "@/server/care/types";
import { useTheme } from "@/theme";

/**
 * A care activity the assistant offers to add to the pet's routine, in the
 * chat. Once added, the buttons give way to a note saying so.
 */
export function ReminderSuggestionCard({
  type,
  detail,
  added = false,
  confirmLabel,
  addedLabel,
  footnote,
  onConfirm,
  onDismiss,
}: {
  type: CareType;
  /** What and when: "Heartworm pill · Every day at 9:00 PM". */
  detail: string;
  added?: boolean;
  confirmLabel: string;
  addedLabel: string;
  /** A line under the activity, e.g. that it goes in the health record too. */
  footnote?: string;
  onConfirm: () => Promise<void>;
  onDismiss: () => void;
}) {
  const { colors, shadows } = useTheme();
  const t = useT();
  const [adding, setAdding] = useState(false);

  const confirm = async () => {
    setAdding(true);
    try {
      await onConfirm();
    } finally {
      setAdding(false);
    }
  };

  return (
    <View className="rounded-[20px] border border-card-line bg-card p-4" style={shadows.card}>
      <View className="flex-row items-center">
        <CareTypeTile type={type} size={58} />
        {/* text-left reads from the tile's side: React Native swaps it to the right in Arabic. */}
        <View className="ml-3.5 flex-1">
          <Text
            accessibilityRole="header"
            className="text-left text-[18px] font-bold leading-6 text-text-primary"
          >
            {t.assistant.addReminder}
          </Text>
          <Text className="mt-0.5 text-left text-[14px] leading-5 text-text-secondary">{detail}</Text>
        </View>
      </View>
      {footnote ? (
        <View className="mt-3 flex-row items-center gap-1.5 rounded-xl bg-tint px-3 py-2">
          <MaterialCommunityIcons name="clipboard-pulse-outline" size={15} color={colors.primary} />
          <Text className="flex-1 text-left text-[13px] font-medium text-primary">{footnote}</Text>
        </View>
      ) : null}
      {added ? (
        <View
          accessibilityLiveRegion="polite"
          className="mt-4 h-12 flex-row items-center justify-center gap-2 rounded-full bg-success-light"
        >
          <Ionicons name="checkmark-circle" size={20} color={colors.successText} />
          <Text className="text-[15px] font-semibold text-success-text">{addedLabel}</Text>
        </View>
      ) : (
        <View className="mt-4 gap-2.5">
          <PrimaryButton label={confirmLabel} onPress={confirm} loading={adding} />
          <SecondaryButton label={t.assistant.dismiss} onPress={adding ? () => {} : onDismiss} />
        </View>
      )}
    </View>
  );
}
