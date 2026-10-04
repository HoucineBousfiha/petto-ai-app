import { useCallback } from "react";
import { Dimensions } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from "react-native-reanimated";
import { useFocusEffect } from "expo-router";

const TAB_ORDER = ["index", "history", "assistant", "profile"];
const SLIDE_DISTANCE = Dimensions.get("window").width * 0.25;

let lastTabIndex = 0;
let initialized = false;

type Props = {
  tabName: string;
  children: React.ReactNode;
};

export function TabTransitionView({ tabName, children }: Props) {
  const translateX = useSharedValue(0);
  const opacity = useSharedValue(1);
  const tabIndex = TAB_ORDER.indexOf(tabName);

  useFocusEffect(
    useCallback(() => {
      if (!initialized) {
        initialized = true;
        lastTabIndex = tabIndex;
        return;
      }

      const direction = tabIndex >= lastTabIndex ? 1 : -1;

      translateX.value = direction * SLIDE_DISTANCE;
      opacity.value = 0.6;

      translateX.value = withTiming(0, {
        duration: 280,
        easing: Easing.out(Easing.cubic),
      });
      opacity.value = withTiming(1, {
        duration: 200,
        easing: Easing.out(Easing.cubic),
      });

      lastTabIndex = tabIndex;
    }, [tabIndex]),
  );

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
    opacity: opacity.value,
    flex: 1,
  }));

  // Composite before fading: Android otherwise fades every layer of each card
  // separately and they show through each other mid-transition.
  return (
    <Animated.View style={animatedStyle} needsOffscreenAlphaCompositing>
      {children}
    </Animated.View>
  );
}
