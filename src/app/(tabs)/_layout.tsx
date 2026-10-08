import { useAuth } from "@clerk/expo";
import { Redirect } from "expo-router";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { TabList, TabSlot, TabTrigger, Tabs } from "expo-router/ui";
import { Platform } from "react-native";
import { AndroidTabBar, AndroidTabButton } from "@/components/AndroidTabBar";
import { MenuSheet } from "@/components/MenuSheet";
import { PettoLoader } from "@/components/PettoLoader";
import { useOnboarding } from "@/hooks/use-onboarding";
import { usePetsReady } from "@/hooks/use-pets";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";

// Android's native tab bar can't have rounded corners or a shadow, so Android
// renders its own bar with expo-router/ui's headless tabs. iOS keeps native tabs.
function AndroidTabs() {
  const t = useT();
  return (
    <Tabs>
      <TabSlot />
      <TabList asChild>
        <AndroidTabBar>
          <TabTrigger name="index" href="/(tabs)" asChild>
            <AndroidTabButton label={t.tabs.home} icon="home-outline" activeIcon="home" />
          </TabTrigger>
          <TabTrigger name="assistant" href="/(tabs)/assistant" asChild>
            <AndroidTabButton label={t.tabs.assistant} icon="sparkles-outline" activeIcon="sparkles" />
          </TabTrigger>
          <TabTrigger name="history" href="/(tabs)/history" asChild>
            <AndroidTabButton label={t.tabs.history} icon="time-outline" activeIcon="time" />
          </TabTrigger>
        </AndroidTabBar>
      </TabList>
    </Tabs>
  );
}

function IOSTabs() {
  const { colors } = useTheme();
  const t = useT();
  return (
    <NativeTabs
      iconColor={{ default: colors.textMuted, selected: colors.primary }}
      labelStyle={{
        default: { color: colors.textMuted },
        selected: { color: colors.primary },
      }}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon
          sf={{ default: "house", selected: "house.fill" }}
          md="home"
        />
        <NativeTabs.Trigger.Label>{t.tabs.home}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="assistant">
        <NativeTabs.Trigger.Icon
          sf={{ default: "sparkles", selected: "sparkles" }}
          md="auto_awesome"
        />
        <NativeTabs.Trigger.Label>{t.tabs.assistant}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="history">
        <NativeTabs.Trigger.Icon
          sf={{ default: "clock", selected: "clock.fill" }}
          md="history"
        />
        <NativeTabs.Trigger.Label>{t.tabs.history}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

export default function TabLayout() {
  const { isLoaded } = useAuth();
  const { isCompleted: onboardingCompleted } = useOnboarding();
  const pets = usePetsReady();

  // The whole screen waits, tab bar included, until it's known whether this
  // is a new owner (onboarding) and Home has its pets to open on.
  if (!isLoaded || onboardingCompleted === null || !pets.ready) {
    return <PettoLoader />;
  }

  if (!onboardingCompleted && !pets.hasPets && !pets.failed) {
    return <Redirect href="/onboarding" />;
  }

  // The menu wraps the tabs, bar included: opening it pushes the whole app aside.
  return (
    <MenuSheet>
      {Platform.OS === "android" ? <AndroidTabs /> : <IOSTabs />}
    </MenuSheet>
  );
}
