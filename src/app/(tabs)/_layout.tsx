import { useAuth } from "@clerk/expo";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { TabList, TabSlot, TabTrigger, Tabs } from "expo-router/ui";
import { ActivityIndicator, Platform } from "react-native";
import { AndroidTabBar, AndroidTabButton } from "@/components/AndroidTabBar";
import { MenuSheet } from "@/components/MenuSheet";
import { ScreenBackground } from "@/components/ScreenBackground";

// Android's native tab bar can't have rounded corners or a shadow, so Android
// renders its own bar with expo-router/ui's headless tabs. iOS keeps native tabs.
function AndroidTabs() {
  return (
    <Tabs>
      <TabSlot />
      <TabList asChild>
        <AndroidTabBar>
          <TabTrigger name="index" href="/(tabs)" asChild>
            <AndroidTabButton label="Home" icon="home-outline" activeIcon="home" />
          </TabTrigger>
          <TabTrigger name="assistant" href="/(tabs)/assistant" asChild>
            <AndroidTabButton label="Assistant" icon="sparkles-outline" activeIcon="sparkles" />
          </TabTrigger>
          <TabTrigger name="history" href="/(tabs)/history" asChild>
            <AndroidTabButton label="History" icon="time-outline" activeIcon="time" />
          </TabTrigger>
        </AndroidTabBar>
      </TabList>
    </Tabs>
  );
}

function IOSTabs() {
  return (
    <NativeTabs
      iconColor={{ default: "#9CA3AF", selected: "#af674d" }}
      labelStyle={{
        default: { color: "#9CA3AF" },
        selected: { color: "#af674d" },
      }}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon
          sf={{ default: "house", selected: "house.fill" }}
          md="home"
        />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="assistant">
        <NativeTabs.Trigger.Icon
          sf={{ default: "sparkles", selected: "sparkles" }}
          md="auto_awesome"
        />
        <NativeTabs.Trigger.Label>Assistant</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="history">
        <NativeTabs.Trigger.Icon
          sf={{ default: "clock", selected: "clock.fill" }}
          md="history"
        />
        <NativeTabs.Trigger.Label>History</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

export default function TabLayout() {
  const { isLoaded } = useAuth();

  if (!isLoaded) {
    return (
      <ScreenBackground className="items-center justify-center">
        <ActivityIndicator size="large" color="#af674d" />
      </ScreenBackground>
    );
  }

  // The menu wraps the tabs, bar included: opening it pushes the whole app aside.
  return (
    <MenuSheet>
      {Platform.OS === "android" ? <AndroidTabs /> : <IOSTabs />}
    </MenuSheet>
  );
}
