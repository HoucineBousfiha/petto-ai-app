import { Ionicons } from "@expo/vector-icons";
import type { TabTriggerSlotProps } from "expo-router/ui";
import { Pressable, Text, View, type ViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Android's native tab bar can't take rounded corners or a shadow, so Android
// draws this one instead (iOS keeps native tabs). It is placed after the tab
// screens with expo-router/ui's headless tabs.

/** The bar rises this far over the screen, so its rounded corners show the screen beneath. */
export const ANDROID_TAB_BAR_RADIUS = 24;

const ACTIVE = "#af674d";
const INACTIVE = "#9CA3AF";

export function AndroidTabBar({ children, style, ...props }: ViewProps) {
  const insets = useSafeAreaInsets();
  return (
    <View
      {...props}
      style={[
        style,
        {
          flexDirection: "row",
          backgroundColor: "#FFFFFF",
          marginTop: -ANDROID_TAB_BAR_RADIUS,
          paddingHorizontal: 12,
          paddingTop: 8,
          paddingBottom: insets.bottom + 6,
          borderTopLeftRadius: ANDROID_TAB_BAR_RADIUS,
          borderTopRightRadius: ANDROID_TAB_BAR_RADIUS,
          // Elevation shadows fall downward on Android, which a bottom bar can't
          // show; a box shadow can be cast upward onto the screen instead.
          boxShadow: "0px -3px 12px rgba(122, 74, 54, 0.16)",
        },
      ]}
    >
      {children}
    </View>
  );
}

type IconName = keyof typeof Ionicons.glyphMap;

type AndroidTabButtonProps = TabTriggerSlotProps & {
  label: string;
  icon: IconName;
  activeIcon: IconName;
};

export function AndroidTabButton({
  label,
  icon,
  activeIcon,
  isFocused,
  href: _href,
  // TabTrigger injects a row layout meant for its own default button; this one stacks icon over label.
  style: _style,
  ...props
}: AndroidTabButtonProps) {
  const color = isFocused ? ACTIVE : INACTIVE;
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      android_ripple={{ color: "rgba(175, 103, 77, 0.12)", borderless: true, radius: 40 }}
      style={{ flex: 1, alignItems: "center", paddingVertical: 6 }}
    >
      <View style={{ width: 64, height: 32, alignItems: "center", justifyContent: "center" }}>
        {/* Mounted only when selected: switching a rounded view's background from
            transparent to a colour can leave it square on Android. */}
        {isFocused && (
          <View
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              borderRadius: 16,
              backgroundColor: "#FDF0ED",
            }}
          />
        )}
        <Ionicons name={isFocused ? activeIcon : icon} size={22} color={color} />
      </View>
      <Text
        style={{
          marginTop: 4,
          fontSize: 12,
          lineHeight: 16,
          color,
          fontWeight: isFocused ? "600" : "500",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
