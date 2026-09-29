import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

type Tab = { key: string; label: string; icon: keyof typeof Ionicons.glyphMap };

type Props = {
  tabs: Tab[];
  activeTab: string;
  onTabChange: (key: string) => void;
};

export function TabSwitcher({ tabs, activeTab, onTabChange }: Props) {
  return (
    <View
      className="flex-row rounded-full bg-surface"
      style={{ borderWidth: 1, borderColor: "#E5E7EB" }}
    >
      {tabs.map((tab) => {
        const active = tab.key === activeTab;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
            onPress={() => onTabChange(tab.key)}
            className={`flex-1 flex-row items-center justify-center gap-2 rounded-full py-4 ${active ? "bg-primary" : ""}`}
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
