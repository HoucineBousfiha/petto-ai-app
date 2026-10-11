import { Ionicons } from "@expo/vector-icons";
import { View } from "react-native";
import { Text } from "@/components/Text";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";

/**
 * The small "Plus" mark on what Plus adds, or beside a Plus owner's plan.
 * A warm accent, never an error colour. `compact` is the corner dot on an
 * icon button. Decorative: the control it sits on says "part of Plus".
 */
export function PlusBadge({ compact = false }: { compact?: boolean }) {
  const { colors } = useTheme();
  const t = useT();
  if (compact) {
    return (
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        className="h-[18px] w-[18px] items-center justify-center rounded-full border border-card bg-accent"
      >
        <Ionicons name="sparkles" size={10} color={colors.onPrimary} />
      </View>
    );
  }
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      className="flex-row items-center gap-1 rounded-full bg-accent-tint px-2 py-0.5"
    >
      <Ionicons name="sparkles" size={10} color={colors.accentText} />
      <Text className="text-[11px] font-bold leading-[14px] text-accent-text">{t.plus.badge}</Text>
    </View>
  );
}
