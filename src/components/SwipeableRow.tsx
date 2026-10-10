import { Ionicons } from "@expo/vector-icons";
import { useCallback } from "react";
import { Pressable, View, type ViewStyle } from "react-native";
import { Text } from "@/components/Text";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { READING_DIRECTION } from "@/i18n/direction";
import { useTheme } from "@/theme";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

export type SwipeAction = {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  onPress: () => void;
};

const SWIPE_BUTTON_WIDTH = 72;

/**
 * A card that slides left (right in Arabic) to reveal action buttons behind
 * it, the same interaction as the care activity rows on Home. An action slides
 * the card back before it runs; tapping an open card just closes it.
 */
export function SwipeableRow({
  actions,
  onPress,
  accessibilityLabel,
  cardStyle,
  children,
}: {
  actions: SwipeAction[];
  onPress?: () => void;
  accessibilityLabel?: string;
  cardStyle?: ViewStyle;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const openWidth = SWIPE_BUTTON_WIDTH * actions.length;
  // How far the card has slid back from the end edge, where the actions are:
  // 0 at rest, -openWidth open. On screen it moves by this times READING_DIRECTION.
  const translateX = useSharedValue(0);
  const startX = useSharedValue(0);

  const close = useCallback(() => {
    translateX.set(withTiming(0, { duration: 250 }));
  }, [translateX]);

  const runAction = useCallback(
    (action: SwipeAction) => {
      close();
      setTimeout(action.onPress, 200);
    },
    [close],
  );

  const handlePress = useCallback(() => {
    if (translateX.get() < 0) close();
    else onPress?.();
  }, [translateX, close, onPress]);

  const panGesture = Gesture.Pan()
    .activeOffsetX([-15, 15])
    .failOffsetY([-10, 10])
    .onStart(() => {
      startX.set(translateX.get());
    })
    .onUpdate((e) => {
      const next = startX.get() + e.translationX * READING_DIRECTION;
      translateX.set(Math.max(-openWidth, Math.min(0, next)));
    })
    .onEnd(() => {
      if (translateX.get() < -openWidth * 0.4) {
        translateX.set(withTiming(-openWidth, { duration: 200 }));
      } else {
        translateX.set(withTiming(0, { duration: 200 }));
      }
    });

  // The fill sits behind the gap the card's rounded corners leave while it's
  // open; at rest it's left off so it can't fringe the card's edges.
  const fillColor = actions[0]?.color ?? "transparent";
  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: translateX.get() < 0 ? fillColor : "transparent",
  }));

  const slideStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() * READING_DIRECTION }],
  }));

  const actionsOpacity = useAnimatedStyle(() => ({
    opacity: translateX.get() < -10 ? 1 : 0,
  }));

  return (
    <View className="mb-2">
      <Animated.View
        style={[trackStyle, { position: "relative", overflow: "hidden", borderRadius: 16 }]}
      >
        {/* Action buttons behind the card — fixed width, revealed by the sliding card */}
        <Animated.View
          style={[
            actionsOpacity,
            {
              position: "absolute",
              right: 0,
              top: 0,
              bottom: 0,
              width: openWidth,
              flexDirection: "row",
              borderTopEndRadius: 16,
              borderBottomEndRadius: 16,
              overflow: "hidden",
            },
          ]}
        >
          {actions.map((action) => (
            <Pressable
              key={action.key}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              onPress={() => runAction(action)}
              style={{
                width: SWIPE_BUTTON_WIDTH,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: action.color,
              }}
            >
              <Ionicons name={action.icon} size={22} color={colors.onPrimary} />
              <Text style={{ color: colors.onPrimary, fontSize: 10, fontWeight: "600", marginTop: 2 }}>
                {action.label}
              </Text>
            </Pressable>
          ))}
        </Animated.View>

        {/* Swipeable card content */}
        <GestureDetector gesture={panGesture}>
          <Animated.View style={[slideStyle, cardStyle, { borderRadius: 16 }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={accessibilityLabel}
              // Screen readers can't swipe, so the actions are offered here too.
              accessibilityActions={actions.map((a) => ({ name: a.key, label: a.label }))}
              onAccessibilityAction={(e) =>
                actions.find((a) => a.key === e.nativeEvent.actionName)?.onPress()
              }
              onPress={handlePress}
              className="active:opacity-90"
            >
              {children}
            </Pressable>
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    </View>
  );
}
