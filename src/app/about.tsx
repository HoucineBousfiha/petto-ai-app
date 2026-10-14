import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Application from "expo-application";
import Constants from "expo-constants";
import { router } from "expo-router";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { Text } from "@/components/Text";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { AppImage } from "@/components/AppImage";
import { ScreenBackground } from "@/components/ScreenBackground";
import type { SheetIconName } from "@/components/sheet";
import { useOpenWebsitePage } from "@/hooks/use-open-website";
import { useT } from "@/i18n";
import { BACK_CHEVRON, FORWARD_CHEVRON } from "@/i18n/direction";
import { useTheme } from "@/theme";
import { CONTENT_COLUMN } from "@/theme/layout";

// Read from the installed app, so they're the name, version and build the
// stores know this binary by. app.json's version stands in only on web.
const APP_NAME = Application.applicationName ?? "PETTO";
const APP_VERSION =
  Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? "1.0.0";
const APP_BUILD = Application.nativeBuildVersion;
const PLATFORM_NAME = Platform.OS === "ios" ? "iOS" : "Android";

export default function AboutScreen() {
  const insets = useSafeAreaInsets();
  const { colors, shadows } = useTheme();
  const t = useT();
  const openWebsitePage = useOpenWebsitePage();

  return (
    <ScreenBackground fullWidth>
      <SafeAreaView className="flex-1" edges={["top"]}>
        <View className={`flex-row items-center justify-between px-5 pb-3 pt-3 ${CONTENT_COLUMN}`}>
          <Pressable
            hitSlop={5}
            accessibilityRole="button"
            accessibilityLabel={t.common.goBack}
            onPress={() => router.back()}
            className="h-10 w-10 items-center justify-center active:opacity-70"
          >
            <Ionicons name={BACK_CHEVRON} size={24} color={colors.textPrimary} />
          </Pressable>
          <Text accessibilityRole="header" className="text-h1 font-bold text-text-primary">
            {t.about.title}
          </Text>
          <View className="h-10 w-10" />
        </View>

        <ScrollView
          className="flex-1"
          contentContainerClassName={`px-5 pt-4 ${CONTENT_COLUMN}`}
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
          showsVerticalScrollIndicator={false}
        >
          <View
            className="rounded-[20px] border border-card-line bg-card px-3.5 py-1"
            style={shadows.card}
          >
            <LinkRow
              icon="information-outline"
              label={t.about.aboutPetto}
              onPress={() => openWebsitePage("about")}
            />
            <Divider />
            <LinkRow
              icon="file-document-outline"
              label={t.about.termsOfUse}
              onPress={() => openWebsitePage("terms")}
            />
            <Divider />
            <LinkRow
              icon="lock-outline"
              label={t.about.privacyPolicy}
              onPress={() => openWebsitePage("privacy")}
            />
            <Divider />
            <AppVersionRow />
          </View>
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

/** Lines up with the rows' labels, past their icons. */
function Divider() {
  return <View className="ml-12 h-px bg-card-line" />;
}

/** One of PETTO's documents, opened from the website. */
function LinkRow({
  icon,
  label,
  onPress,
}: {
  icon: SheetIconName;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={onPress}
      className="flex-row items-center py-3 active:opacity-70"
    >
      <View className="h-9 w-9 items-center justify-center rounded-full bg-tint">
        <MaterialCommunityIcons name={icon} size={18} color={colors.primary} />
      </View>
      <Text className="ml-3 flex-1 text-body font-medium text-text-primary">{label}</Text>
      <Ionicons name={FORWARD_CHEVRON} size={18} color={colors.textMuted} />
    </Pressable>
  );
}

/** The installed app: which platform's PETTO it is, and its version and build. */
function AppVersionRow() {
  const t = useT();
  const app = t.about.appFor(APP_NAME, PLATFORM_NAME);
  return (
    <View
      accessible
      accessibilityLabel={t.common.labelValue(app, t.about.versionLabel(APP_VERSION, APP_BUILD))}
      className="flex-row items-center py-3"
    >
      <AppImage name="app-logo" className="h-9 w-9 rounded-[8px]" />
      <View className="ml-3 flex-1">
        <Text className="text-body font-medium text-text-primary">{app}</Text>
        {/* Selectable, so it can be copied into a bug report. */}
        <Text selectable className="mt-0.5 text-caption text-text-secondary">
          {t.about.version(APP_VERSION, APP_BUILD)}
        </Text>
      </View>
    </View>
  );
}
