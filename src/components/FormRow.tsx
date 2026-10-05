import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value || placeholder || "Not set"}`}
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
          {value || placeholder || "Not set"}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.textFaint} />
    </Pressable>
  );
}
