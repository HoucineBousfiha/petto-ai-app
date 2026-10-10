import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { LayoutChangeEvent, Pressable, View } from "react-native";
import { Text } from "@/components/Text";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { READING_DIRECTION } from "@/i18n/direction";
import { useTheme } from "@/theme";

type Tab = { key: string; label: string; icon: keyof typeof Ionicons.glyphMap };

type Props = {
  tabs: Tab[];
  activeTab: string;
  onTabChange: (key: string) => void;
};

export function TabSwitcher({ tabs, activeTab, onTabChange }: Props) {
  const { colors } = useTheme();
  const activeIndex = tabs.findIndex((t) => t.key === activeTab);
  const [containerWidth, setContainerWidth] = useState(0);
  const indicatorX = useSharedValue(0);

  const tabWidth = containerWidth / tabs.length;

  useEffect(() => {
    if (containerWidth > 0) {
      // The tabs run from the start edge, so in Arabic the indicator moves left.
      indicatorX.value = withTiming(activeIndex * tabWidth * READING_DIRECTION, { duration: 200 });
    }
  }, [activeIndex, tabWidth, containerWidth, indicatorX]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.value }],
  }));

  const handleLayout = (e: LayoutChangeEvent) => {
    setContainerWidth(e.nativeEvent.layout.width);
  };

  return (
    <View
      className="flex-row rounded-full border border-border bg-surface"
      onLayout={handleLayout}
    >
      {containerWidth > 0 && (
        <Animated.View
          className="absolute rounded-full bg-primary"
          style={[
            {
              top: 0,
              bottom: 0,
              left: 0,
              width: tabWidth,
            },
            indicatorStyle,
          ]}
        />
      )}
      {tabs.map((tab) => {
        const active = tab.key === activeTab;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
            onPress={() => onTabChange(tab.key)}
            className="flex-1 flex-row items-center justify-center gap-2 rounded-full py-4"
          >
            <Ionicons
              name={tab.icon}
              size={active ? 20 : 18}
              color={active ? colors.onPrimary : colors.textWarm}
            />
            <Text
              className={`text-button ${
                active ? "font-semibold text-on-primary" : "font-normal text-text-warm"
              }`}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
