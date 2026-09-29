import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  placeholder?: string;
  onPress: () => void;
};

export function FormRow({ icon, label, value, placeholder, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value || placeholder || "Not set"}`}
      onPress={onPress}
      className="flex-row items-center rounded-card bg-white px-4 py-3.5"
    >
      <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-surface">
        <Ionicons name={icon} size={20} color="#6B7280" />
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
      <Ionicons name="chevron-forward" size={20} color="#D1D5DB" />
    </Pressable>
  );
}
