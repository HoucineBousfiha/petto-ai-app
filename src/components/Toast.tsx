import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  FadeInUp,
  FadeOutUp,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/Text";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import {
  ENTER_MS,
  EXIT_MS,
  getToastState,
  newToastViewportId,
  openToastViewport,
  subscribeToToasts,
  toast as toasts,
  type Toast,
  type ToastType,
} from "@/utils/toast";

// Each kind reads at a glance from its badge: green for done, red for failed,
// amber for "not now", the brand's colour for news like another pet picked.
const LOOK: Record<ToastType, { icon: keyof typeof Ionicons.glyphMap; halo: string; dot: string }> = {
  success: { icon: "checkmark", halo: "bg-success-light", dot: "bg-success" },
  error: { icon: "close", halo: "bg-danger-tint", dot: "bg-error" },
  warning: { icon: "alert", halo: "bg-accent-tint", dot: "bg-accent" },
  info: { icon: "paw", halo: "bg-primary-soft", dot: "bg-primary" },
};

// A quick, eased slide and fade, in and out: no spring, so nothing bounces.
const ENTERING = FadeInUp.duration(ENTER_MS).easing(Easing.out(Easing.cubic));
const EXITING = FadeOutUp.duration(EXIT_MS).easing(Easing.in(Easing.cubic));

/** How far up a swipe has to go to send the toast away. */
const SWIPE_AWAY = 24;

// Screen readers hear each toast once, even if it moves to another viewport,
// and again when it's refreshed with new words (another pet picked).
let lastAnnounced = "";

/**
 * Where toasts show. The root layout has one; each open sheet adds its own
 * (sheets are native modals, drawn over the root), and the last one opened
 * shows the toast. A sheet passes `active={false}` as it starts closing, so a
 * toast raised on close shows over the screen it reveals.
 */
export function ToastViewport({ active = true }: { active?: boolean }) {
  const [id] = useState(newToastViewportId);
  const { toast, viewport } = useSyncExternalStore(subscribeToToasts, getToastState);

  useEffect(() => {
    if (active) return openToastViewport(id);
  }, [active, id]);

  // Not while closing: the toast waits for the screen behind instead of
  // flashing in the sheet on its way out.
  const shown = active && viewport === id ? toast : null;
  return (
    <View pointerEvents="box-none" className="absolute inset-x-0 top-0">
      {shown ? <ToastCard key={shown.key} toast={shown} /> : null}
    </View>
  );
}

function ToastCard({ toast }: { toast: Toast }) {
  const t = useT();
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const offsetY = useSharedValue(0);

  const look = LOOK[toast.type];

  useEffect(() => {
    const announcement = `${toast.key}:${toast.title}`;
    if (lastAnnounced === announcement) return;
    lastAnnounced = announcement;
    AccessibilityInfo.announceForAccessibility(toast.title);
  }, [toast.key, toast.title]);

  // Swiped up, it leaves; let go early, it slides back.
  const swipe = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .onUpdate((e) => {
      "worklet";
      offsetY.value = Math.min(0, e.translationY);
    })
    .onEnd((e) => {
      "worklet";
      if (e.translationY < -SWIPE_AWAY || e.velocityY < -500) {
        offsetY.value = withTiming(-200, { duration: EXIT_MS }, () => runOnJS(toasts.dismiss)());
      } else {
        offsetY.value = withTiming(0, { duration: 150, easing: Easing.out(Easing.cubic) });
      }
    });

  const dragged = useAnimatedStyle(() => ({ transform: [{ translateY: offsetY.value }] }));

  return (
    <Animated.View
      entering={ENTERING}
      exiting={EXITING}
      pointerEvents="box-none"
      className="items-center px-4"
      style={{ paddingTop: insets.top + 8 }}
    >
      <GestureDetector gesture={swipe}>
        <Animated.View style={dragged} className="max-w-[420px]">
          <Pressable
            onPress={toasts.dismiss}
            accessibilityRole="alert"
            accessibilityLiveRegion={toast.type === "error" ? "assertive" : "polite"}
            accessibilityHint={t.toast.dismissHint}
            className="min-w-[200px] flex-row items-center gap-3.5 rounded-3xl border border-card-line bg-card py-3 pe-6 ps-3"
            style={shadows.floating}
          >
            {/* The badge: a solid dot inside a soft ring of the same colour. */}
            <View className={`h-10 w-10 items-center justify-center rounded-full ${look.halo}`}>
              <View className={`h-7 w-7 items-center justify-center rounded-full ${look.dot}`}>
                <Ionicons name={look.icon} size={16} color={colors.onPrimary} />
              </View>
            </View>
            <Text className="shrink text-[15px] font-semibold text-text-primary" numberOfLines={1}>
              {toast.title}
            </Text>
          </Pressable>
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}
