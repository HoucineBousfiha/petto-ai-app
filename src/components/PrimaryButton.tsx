import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, Text } from "react-native";

type Props = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
};

export function PrimaryButton({ label, onPress, loading, disabled, icon }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled || loading}
      className="h-14 flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
      style={disabled || loading ? { opacity: 0.6 } : undefined}
    >
      {loading ? (
        <ActivityIndicator size="small" color="#FFFFFF" />
      ) : (
        <>
          <Text className="text-button font-semibold text-white">{label}</Text>
          {icon && <Ionicons name={icon} size={20} color="#FFFFFF" />}
        </>
      )}
    </Pressable>
  );
}
