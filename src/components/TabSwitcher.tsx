import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { LayoutChangeEvent, Pressable, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

type Tab = { key: string; label: string; icon: keyof typeof Ionicons.glyphMap };

type Props = {
  tabs: Tab[];
  activeTab: string;
  onTabChange: (key: string) => void;
};

export function TabSwitcher({ tabs, activeTab, onTabChange }: Props) {
  const activeIndex = tabs.findIndex((t) => t.key === activeTab);
  const [containerWidth, setContainerWidth] = useState(0);
  const indicatorX = useSharedValue(0);

  const tabWidth = containerWidth / tabs.length;

  useEffect(() => {
    if (containerWidth > 0) {
      indicatorX.value = withTiming(activeIndex * tabWidth, { duration: 200 });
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
      className="flex-row rounded-full bg-surface"
      style={{ borderWidth: 1, borderColor: "#E5E7EB" }}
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
              color={active ? "#FFFFFF" : "#B0ADA7"}
            />
            <Text
              className={`text-button ${active ? "font-semibold text-white" : "font-normal"}`}
              style={!active ? { color: "#B0ADA7" } : undefined}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
