import { useEffect, useState } from "react";
import { Animated, Easing, View } from "react-native";
import { useTheme } from "@/theme";

const DOT_COUNT = 3;
const DOT_CYCLE_MS = 600;

/** Three dots lighting up in turn, under a waiting screen's illustration: the AI is still at work. */
export function LoadingDots({ className = "" }: { className?: string }) {
  const { colors } = useTheme();
  const [dotAnims] = useState(() =>
    Array.from({ length: DOT_COUNT }, () => new Animated.Value(0)),
  );

  useEffect(() => {
    let current = 0;
    const advance = () => {
      dotAnims.forEach((anim, i) => {
        Animated.timing(anim, {
          toValue: i === current ? 1 : 0,
          duration: 300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }).start();
      });
      current = (current + 1) % DOT_COUNT;
    };
    advance();
    const interval = setInterval(advance, DOT_CYCLE_MS);
    return () => clearInterval(interval);
  }, [dotAnims]);

  return (
    <View className={`flex-row items-center gap-3 ${className}`}>
      {dotAnims.map((anim, i) => {
        const scale = anim.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 1.4],
        });
        const bgColor = anim.interpolate({
          inputRange: [0, 1],
          outputRange: [colors.primaryLight, colors.primary],
        });
        return (
          <Animated.View
            key={i}
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: bgColor,
              transform: [{ scale }],
            }}
          />
        );
      })}
    </View>
  );
}
