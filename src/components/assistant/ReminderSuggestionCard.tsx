import { Text, View } from "react-native";
import { CareTypeTile } from "@/components/CareTypeTile";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SecondaryButton } from "@/components/sheet";
import { useT } from "@/i18n";
import type { CareType } from "@/server/care/types";
import { useTheme } from "@/theme";

/** A care activity the assistant offers to add to the pet's routine, in the chat. */
export function ReminderSuggestionCard({
  type,
  detail,
  confirmLabel,
  onConfirm,
  onDismiss,
}: {
  type: CareType;
  /** What and when: "Medication · Every day at 9:00 PM". */
  detail: string;
  confirmLabel: string;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  const { shadows } = useTheme();
  const t = useT();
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
      <View className="mt-4 gap-2.5">
        <PrimaryButton label={confirmLabel} onPress={onConfirm} />
        <SecondaryButton label={t.assistant.dismiss} onPress={onDismiss} />
      </View>
    </View>
  );
}
