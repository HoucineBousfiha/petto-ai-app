import { Ionicons } from "@expo/vector-icons";
import { useSyncExternalStore } from "react";
import { ActivityIndicator, View } from "react-native";
import { Text } from "@/components/Text";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useT } from "@/i18n";
import { careQueue } from "@/offline/care-queue";
import { useIsOnline } from "@/offline/network";
import { useTheme } from "@/theme";

/** Taps still waiting to reach the server. */
export function useQueuedCareCount(): number {
  return useSyncExternalStore(careQueue.subscribe, careQueue.getState).items.length;
}

/**
 * A small, calm note while the device is offline (it isn't an error: the app
 * still shows the last saved day, and Done/Skip still work), then "Back online,
 * syncing" while the queued taps are sent. Nothing when all is in sync.
 */
export function OfflineBanner({ className }: { className?: string }) {
  const t = useT();
  const { colors } = useTheme();
  const online = useIsOnline();
  const queued = useQueuedCareCount();

  const state = !online ? "offline" : queued > 0 ? "syncing" : null;
  if (!state) return null;

  return (
    <Animated.View
      key={state}
      entering={FadeIn.duration(180)}
      exiting={FadeOut.duration(140)}
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      className={`flex-row items-center self-center rounded-full bg-tip px-3 py-1.5 ${className ?? ""}`}
    >
      <View className="mr-1.5">
        {state === "offline" ? (
          <Ionicons name="cloud-offline-outline" size={14} color={colors.tipIcon} />
        ) : (
          <ActivityIndicator size="small" color={colors.tipIcon} style={{ transform: [{ scale: 0.7 }] }} />
        )}
      </View>
      <Text className="shrink text-[12px] leading-[16px] text-text-secondary" numberOfLines={2}>
        {state === "offline" ? t.offline.banner : t.offline.syncing}
      </Text>
    </Animated.View>
  );
}
