import { Ionicons } from "@expo/vector-icons";
import { Pressable, View } from "react-native";
import { Text } from "@/components/Text";
import { useT } from "@/i18n";
import { FORWARD_CHEVRON } from "@/i18n/direction";
import { useTheme } from "@/theme";

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  placeholder?: string;
  onPress: () => void;
};

export function FormRow({ icon, label, value, placeholder, onPress }: Props) {
  const { colors } = useTheme();
  const t = useT();
  const shown = value || placeholder || t.common.notSet;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.common.labelValue(label, shown)}
      onPress={onPress}
      className="flex-row items-center rounded-card bg-card px-4 py-3.5"
    >
      <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-surface">
        <Ionicons name={icon} size={20} color={colors.textSecondary} />
      </View>
      <View className="flex-1">
        <Text className="text-caption text-text-secondary">{label}</Text>
        <Text
          className={`text-body ${value ? "text-text-primary" : "text-text-secondary"}`}
          numberOfLines={1}
        >
          {shown}
        </Text>
      </View>
      <Ionicons name={FORWARD_CHEVRON} size={20} color={colors.textFaint} />
    </Pressable>
  );
}
