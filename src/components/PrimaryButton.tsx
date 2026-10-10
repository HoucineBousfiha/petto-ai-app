import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable } from "react-native";
import { Text } from "@/components/Text";
import { useTheme } from "@/theme";

type Props = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Extra classes, e.g. flex-1 to share a row with another button. */
  className?: string;
};

export function PrimaryButton({ label, onPress, loading, disabled, icon, className = "" }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled || loading}
      className={`h-14 flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80 ${className}`}
      style={disabled || loading ? { opacity: 0.6 } : undefined}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.onPrimary} />
      ) : (
        <>
          <Text className="text-button font-semibold text-on-primary">{label}</Text>
          {icon && <Ionicons name={icon} size={20} color={colors.onPrimary} />}
        </>
      )}
    </Pressable>
  );
}
