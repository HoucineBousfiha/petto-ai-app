import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { router } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import type { SheetIconName } from "@/components/sheet";
import { getThemeColors, useTheme, type ColorSchemeName } from "@/theme";
import {
  setAppearancePreference,
  useAppearancePreference,
  type AppearancePreference,
} from "@/theme/appearance";

// From app.json, so it can't drift from the shipped version.
const APP_VERSION = Constants.expoConfig?.version ?? "1.0.0";

const APPEARANCE_OPTIONS: { value: AppearancePreference; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { colors, shadows, scheme } = useTheme();
  const preference = useAppearancePreference();

  const appearanceHint =
    preference === "system"
      ? `Matches your device, which is in ${scheme} mode right now.`
      : `PETTO stays ${preference}, whatever your device uses.`;

  return (
    <ScreenBackground>
      <SafeAreaView className="flex-1" edges={["top"]}>
        <View className="flex-row items-center justify-between px-5 pb-3 pt-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            className="h-10 w-10 items-center justify-center active:opacity-70"
          >
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </Pressable>
          <Text accessibilityRole="header" className="text-h1 font-bold text-text-primary">
            Settings
          </Text>
          <View className="h-10 w-10" />
        </View>

        <ScrollView
          className="flex-1"
          contentContainerClassName="px-5 pt-1"
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
          showsVerticalScrollIndicator={false}
        >
          <SectionLabel>Appearance</SectionLabel>
          <View
            className="rounded-[20px] border border-card-line bg-card p-3.5"
            style={shadows.card}
          >
            <View accessibilityRole="radiogroup" className="flex-row gap-2.5">
              {APPEARANCE_OPTIONS.map((option) => (
                <AppearanceTile
                  key={option.value}
                  value={option.value}
                  label={option.label}
                  selected={preference === option.value}
                  onPress={() => setAppearancePreference(option.value)}
                />
              ))}
            </View>
            <View className="mt-3.5 flex-row items-center gap-2 rounded-[14px] bg-tip px-3 py-2.5">
              <MaterialCommunityIcons
                name={preference === "system" ? "cellphone-cog" : "theme-light-dark"}
                size={18}
                color={colors.tipIcon}
              />
              <Text className="flex-1 text-caption text-text-secondary">{appearanceHint}</Text>
            </View>
          </View>

          <SectionLabel>Preferences</SectionLabel>
          <View
            className="rounded-[20px] border border-card-line bg-card px-3.5 py-1"
            style={shadows.card}
          >
            <SettingsRow icon="ruler" label="Units" comingSoon />
            <RowDivider />
            <SettingsRow icon="translate" label="Language" comingSoon />
          </View>

          <SectionLabel>About</SectionLabel>
          <View
            className="rounded-[20px] border border-card-line bg-card px-3.5 py-1"
            style={shadows.card}
          >
            <SettingsRow icon="information-outline" label="Version" value={APP_VERSION} />
          </View>
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function SectionLabel({ children }: { children: string }) {
  return (
    <Text
      accessibilityRole="header"
      className="mb-2 mt-6 px-1 text-caption font-semibold uppercase tracking-wide text-text-secondary"
    >
      {children}
    </Text>
  );
}

/** One appearance to pick, shown as a small picture of the app in it. */
function AppearanceTile({
  value,
  label,
  selected,
  onPress,
}: {
  value: AppearancePreference;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${label} appearance`}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      className="flex-1 items-center active:opacity-80"
    >
      <View
        className={`w-full overflow-hidden rounded-2xl border-2 p-1 ${
          selected ? "border-primary" : "border-transparent"
        }`}
      >
        {/* System shows both: light on the left, dark on the right. */}
        <View className="h-[104px] flex-row overflow-hidden rounded-xl border border-line">
          {value === "system" ? (
            <>
              <AppPreview scheme="light" />
              <AppPreview scheme="dark" />
            </>
          ) : (
            <AppPreview scheme={value} />
          )}
        </View>
      </View>
      <View className="mt-2 flex-row items-center gap-1.5">
        <Ionicons
          name={selected ? "checkmark-circle" : "ellipse-outline"}
          size={18}
          color={selected ? colors.primary : colors.textMuted}
        />
        <Text
          className={`text-caption font-semibold ${
            selected ? "text-text-primary" : "text-text-secondary"
          }`}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * A miniature screen: a title, a card with an activity, and the Add button.
 * Drawn from the scheme's own palette, so Light looks light even in dark mode.
 */
function AppPreview({ scheme }: { scheme: ColorSchemeName }) {
  const c = getThemeColors(scheme);
  return (
    <View className="flex-1 px-2 pt-2.5" style={{ backgroundColor: c.backgroundWarm }}>
      <View className="h-[5px] w-[28px] rounded-full" style={{ backgroundColor: c.textPrimary }} />
      <View
        className="mt-2 flex-row items-center rounded-[6px] border p-1.5"
        style={{ backgroundColor: c.card, borderColor: c.cardLine }}
      >
        <View className="h-[12px] w-[12px] rounded-full" style={{ backgroundColor: c.primaryLight }} />
        <View className="ml-1 flex-1 gap-[3px]">
          <View className="h-[3px] w-4/5 rounded-full" style={{ backgroundColor: c.textPrimary }} />
          <View className="h-[3px] w-1/2 rounded-full" style={{ backgroundColor: c.textMuted }} />
        </View>
      </View>
      <View
        className="mt-1.5 h-[16px] rounded-[6px] border"
        style={{ backgroundColor: c.card, borderColor: c.cardLine }}
      />
      <View
        className="mt-auto mb-2 h-[10px] w-3/5 self-center rounded-full"
        style={{ backgroundColor: c.primary }}
      />
    </View>
  );
}

/** A setting and its value; "Coming soon" ones are dimmed and can't be tapped. */
function SettingsRow({
  icon,
  label,
  value,
  comingSoon,
}: {
  icon: SheetIconName;
  label: string;
  value?: string;
  comingSoon?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={comingSoon ? `${label}, coming soon` : `${label}, ${value}`}
      className="flex-row items-center py-3"
    >
      <View
        className={`h-9 w-9 items-center justify-center rounded-full bg-tint ${
          comingSoon ? "opacity-50" : ""
        }`}
      >
        <MaterialCommunityIcons name={icon} size={18} color={colors.primary} />
      </View>
      <Text
        className={`ml-3 flex-1 text-body font-medium text-text-primary ${
          comingSoon ? "opacity-50" : ""
        }`}
      >
        {label}
      </Text>
      {comingSoon ? (
        <View className="rounded-full border border-tint-line bg-tint px-2.5 py-1">
          <Text className="text-[11px] font-semibold leading-[14px] text-primary">
            Coming soon
          </Text>
        </View>
      ) : (
        <Text className="text-body text-text-secondary">{value}</Text>
      )}
    </View>
  );
}

/** Lines up with the text, past the row's icon. */
function RowDivider() {
  return <View className="ml-12 h-px bg-card-line" />;
}
