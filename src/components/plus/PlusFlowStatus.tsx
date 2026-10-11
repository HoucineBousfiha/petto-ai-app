import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, View } from "react-native";
import { Text } from "@/components/Text";
import { useTheme } from "@/theme";

/**
 * The middle of a sheet while a plan change is under way or just finished:
 * a spinner ("Activating Plus…") or an icon, a title and a line. Calm in
 * every case: a slow or failed change is never shown as an error.
 */
export function PlusFlowStatus({
  tone,
  title,
  body,
}: {
  tone: "working" | "success" | "waiting" | "retry";
  title: string;
  body?: string;
}) {
  const { colors } = useTheme();
  const icon =
    tone === "success" ? "checkmark" : tone === "waiting" ? "hourglass-outline" : "refresh";
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={body ? `${title}. ${body}` : title}
      className="items-center px-6 py-10"
    >
      {tone === "working" ? (
        <View className="h-16 w-16 items-center justify-center rounded-full bg-tint">
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <View
          className={`h-16 w-16 items-center justify-center rounded-full ${
            tone === "success" ? "bg-success-light" : "bg-tint"
          }`}
        >
          <Ionicons name={icon} size={32} color={tone === "success" ? colors.successText : colors.primary} />
        </View>
      )}
      <Text accessibilityRole="header" className="mt-4 text-center text-h2 font-bold text-text-primary">
        {title}
      </Text>
      {body ? <Text className="mt-2 text-center text-body text-text-secondary">{body}</Text> : null}
    </View>
  );
}
