import { View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";

/**
 * The pet's name, first on the review before a profile is created, and
 * always editable there: a description or a photo often doesn't give one.
 * Outlined in the brand colour until it's filled in, since it's required.
 */
export function PetNameField({
  value,
  onChangeText,
  compact = false,
}: {
  value: string;
  onChangeText: (name: string) => void;
  /** The Add a pet sheet's tighter review. */
  compact?: boolean;
}) {
  const { colors, shadows } = useTheme();
  const t = useT();
  const missing = !value.trim();

  return (
    <View
      className={`flex-row items-center rounded-card border bg-card ${compact ? "px-3 py-2.5" : "px-4 py-3"} ${missing ? "border-primary" : "border-card-line"}`}
      style={shadows.card}
    >
      <View className="flex-1">
        <Text className="text-caption font-medium text-text-secondary">{t.addPet.petName}</Text>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={t.addPet.petNamePlaceholder}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={t.addPet.petName}
          autoCapitalize="words"
          maxLength={50}
          returnKeyType="done"
          style={{
            fontSize: compact ? 16 : 17,
            fontWeight: "600",
            color: colors.textPrimary,
            paddingVertical: 2,
          }}
        />
      </View>
    </View>
  );
}
