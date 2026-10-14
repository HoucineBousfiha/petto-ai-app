import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, AppState, Pressable, ScrollView, View } from "react-native";
import { Text } from "@/components/Text";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { PlusBadge } from "@/components/plus/PlusBadge";
import { useEntitlement } from "@/hooks/use-entitlement";
import { openManageSubscription, openPaywall } from "@/utils/paywall";
import type { SheetIconName } from "@/components/sheet";
import {
  languageNeedsRestart,
  setLanguage,
  useLanguage,
  useT,
  type Language,
} from "@/i18n";
import { BACK_CHEVRON, FORWARD_CHEVRON } from "@/i18n/direction";
import { MESSAGES } from "@/i18n/messages";
import { LANGUAGES } from "@/server/language";
import { getThemeColors, useTheme, type ColorSchemeName } from "@/theme";
import { CONTENT_COLUMN } from "@/theme/layout";
import {
  setAppearancePreference,
  useAppearancePreference,
  type AppearancePreference,
} from "@/theme/appearance";
import { useTurnOnReminders } from "@/hooks/use-push-notifications";
import { openExactReminderSettings, remindersRingOnTime } from "@/utils/exact-reminders";
import {
  getReminderPermission,
  openNotificationSettings,
  type ReminderPermission,
} from "@/utils/push-notifications";

// From app.json, so it can't drift from the shipped version.
const APP_VERSION = Constants.expoConfig?.version ?? "1.0.0";

const APPEARANCES: AppearancePreference[] = ["system", "light", "dark"];

/** Switches the language, first asking, in that language, to restart when its direction differs. */
function pickLanguage(language: Language) {
  if (!languageNeedsRestart(language)) {
    void setLanguage(language);
    return;
  }
  const t = MESSAGES[language];
  Alert.alert(t.settings.restartTitle, t.settings.restartBody, [
    { text: t.common.cancel, style: "cancel" },
    { text: t.settings.restart, onPress: () => void setLanguage(language) },
  ]);
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { colors, shadows, scheme } = useTheme();
  const t = useT();
  const preference = useAppearancePreference();
  const language = useLanguage();

  const appearanceHint =
    preference === "system"
      ? t.settings.followsDevice(scheme === "dark")
      : t.settings.staysFixed(preference === "dark");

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
            {t.settings.title}
          </Text>
          <View className="h-10 w-10" />
        </View>

        <ScrollView
          className="flex-1"
          contentContainerClassName={`px-5 pt-1 ${CONTENT_COLUMN}`}
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
          showsVerticalScrollIndicator={false}
        >
          <SectionLabel>{t.settings.appearance}</SectionLabel>
          <View
            className="rounded-[20px] border border-card-line bg-card p-3.5"
            style={shadows.card}
          >
            <View accessibilityRole="radiogroup" className="flex-row gap-2.5">
              {APPEARANCES.map((value) => (
                <AppearanceTile
                  key={value}
                  value={value}
                  label={t.settings[value]}
                  selected={preference === value}
                  onPress={() => setAppearancePreference(value)}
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

          <SectionLabel>{t.settings.language}</SectionLabel>
          <View
            className="rounded-[20px] border border-card-line bg-card p-3.5"
            style={shadows.card}
          >
            <View accessibilityRole="radiogroup" className="gap-2">
              {LANGUAGES.map((value) => (
                <LanguageRow
                  key={value}
                  value={value}
                  selected={language === value}
                  onPress={() => pickLanguage(value)}
                />
              ))}
            </View>
            <View className="mt-3.5 flex-row items-center gap-2 rounded-[14px] bg-tip px-3 py-2.5">
              <MaterialCommunityIcons name="translate" size={18} color={colors.tipIcon} />
              <Text className="flex-1 text-caption text-text-secondary">
                {t.settings.languageHint}
              </Text>
            </View>
          </View>

          <SectionLabel>{t.plus.settingsRow}</SectionLabel>
          <View
            className="rounded-[20px] border border-card-line bg-card px-3.5 py-1"
            style={shadows.card}
          >
            <PlusRow />
          </View>

          <NotificationsSection />

          <SectionLabel>{t.settings.about}</SectionLabel>
          <View
            className="rounded-[20px] border border-card-line bg-card px-3.5 py-1"
            style={shadows.card}
          >
            <SettingsRow icon="information-outline" label={t.settings.version} value={APP_VERSION} />
          </View>
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

/**
 * Push notifications, on or off. PETTO can't switch them itself, so the row
 * opens the phone's notification settings for PETTO; before the system has
 * ever asked, it shows the permission dialog instead (iOS Settings has no
 * Notifications switch for an app that hasn't asked yet). Read again when the
 * owner comes back from the system settings.
 */
function NotificationsSection() {
  const { colors, shadows } = useTheme();
  const t = useT();
  const turnOnReminders = useTurnOnReminders();
  const [permission, setPermission] = useState<ReminderPermission | null>(null);
  const [onTime, setOnTime] = useState(remindersRingOnTime);

  useEffect(() => {
    const refresh = () => {
      getReminderPermission()
        .then(setPermission)
        .catch(() => setPermission(null));
      setOnTime(remindersRingOnTime());
    };
    refresh();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => sub.remove();
  }, []);

  const on = permission === "granted";
  const canAsk = permission === "can-ask";
  const value = on ? t.settings.pushOn : canAsk ? t.settings.pushTurnOn : t.settings.pushOff;
  const hint = on ? t.settings.pushHintOn : canAsk ? t.settings.pushHintAsk : t.settings.pushHintOff;

  const onPress = () => {
    if (!canAsk) {
      void openNotificationSettings();
      return;
    }
    void turnOnReminders().then(() => getReminderPermission().then(setPermission));
  };

  return (
    <>
      <SectionLabel>{t.settings.notifications}</SectionLabel>
      <View
        className="rounded-[20px] border border-card-line bg-card px-3.5 py-1"
        style={shadows.card}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            permission ? t.common.labelValue(t.settings.pushLabel, value) : t.settings.pushLabel
          }
          accessibilityHint={canAsk ? undefined : t.settings.pushOpensSettings}
          onPress={onPress}
          className="min-h-[48px] flex-row items-center py-3 active:opacity-70"
        >
          <View className="h-9 w-9 items-center justify-center rounded-full bg-tint">
            <MaterialCommunityIcons
              name={on || permission === null ? "bell-outline" : "bell-off-outline"}
              size={18}
              color={colors.primary}
            />
          </View>
          <Text className="ml-3 flex-1 text-body font-medium text-text-primary">
            {t.settings.pushLabel}
          </Text>
          {permission ? (
            <Text
              className={`text-body ${canAsk ? "font-semibold text-primary" : "text-text-secondary"}`}
            >
              {value}
            </Text>
          ) : null}
          <Ionicons
            name={FORWARD_CHEVRON}
            size={18}
            color={colors.textMuted}
            style={{ marginLeft: 4 }}
          />
        </Pressable>

        {/* Android, while "Alarms & reminders" is off: reminders may ring a few minutes late. */}
        {on && !onTime ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.common.labelValue(t.reminders.onTimeLabel, t.reminders.onTimeAllow)}
            accessibilityHint={t.reminders.exactBody}
            onPress={openExactReminderSettings}
            className="flex-row items-center border-t border-line py-3 active:opacity-70"
          >
            <View className="h-9 w-9 items-center justify-center rounded-full bg-tint">
              <MaterialCommunityIcons name="alarm" size={18} color={colors.primary} />
            </View>
            <Text className="ml-3 flex-1 text-body font-medium text-text-primary">
              {t.reminders.onTimeLabel}
            </Text>
            <Text className="text-body font-semibold text-primary">{t.reminders.onTimeAllow}</Text>
          </Pressable>
        ) : null}

        {permission ? (
          <View className="mb-2.5 mt-1 flex-row items-center gap-2 rounded-[14px] bg-tip px-3 py-2.5">
            <MaterialCommunityIcons name="cellphone-cog" size={18} color={colors.tipIcon} />
            <Text className="flex-1 text-caption text-text-secondary">{hint}</Text>
          </View>
        ) : null}
      </View>
    </>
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
  const t = useT();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={t.settings.appearanceLabel(label)}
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
 * One language to pick, named in itself ("Français", "العربية") so whoever
 * reads it can find their own, whatever the app is showing now.
 */
function LanguageRow({
  value,
  selected,
  onPress,
}: {
  value: Language;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const name = MESSAGES[value].languageName;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={name}
      accessibilityLanguage={value}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      className={`h-[52px] flex-row items-center rounded-2xl border px-3.5 active:opacity-80 ${
        selected ? "border-primary bg-tint" : "border-line bg-field"
      }`}
    >
      <View
        className={`h-8 w-8 items-center justify-center rounded-full ${
          selected ? "bg-primary" : "bg-tint"
        }`}
      >
        <Text
          className={`text-[12px] font-bold uppercase ${
            selected ? "text-on-primary" : "text-primary"
          }`}
        >
          {value}
        </Text>
      </View>
      <Text
        className={`ml-3 flex-1 text-body ${
          selected ? "font-semibold text-text-primary" : "font-medium text-text-primary"
        }`}
      >
        {name}
      </Text>
      <Ionicons
        name={selected ? "checkmark-circle" : "ellipse-outline"}
        size={22}
        color={selected ? colors.primary : colors.textMuted}
      />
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

/** The owner's plan: Free opens what Plus adds, Plus opens Manage subscription. */
function PlusRow() {
  const { colors } = useTheme();
  const t = useT();
  const { plan } = useEntitlement();
  const plus = plan === "plus";
  const value = plus ? t.plus.active : t.plus.free;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.common.labelValue(t.plus.settingsRow, value)}
      onPress={() => (plus ? openManageSubscription() : openPaywall())}
      className="min-h-[48px] flex-row items-center py-3 active:opacity-70"
    >
      <View className={`h-9 w-9 items-center justify-center rounded-full ${plus ? "bg-accent-tint" : "bg-tint"}`}>
        <MaterialCommunityIcons
          name={plus ? "star-four-points" : "star-four-points-outline"}
          size={18}
          color={plus ? colors.accentText : colors.primary}
        />
      </View>
      <Text className="ml-3 flex-1 text-body font-medium text-text-primary">{t.plus.name}</Text>
      {plus ? <PlusBadge /> : <Text className="text-body text-text-secondary">{value}</Text>}
      <Ionicons name={FORWARD_CHEVRON} size={18} color={colors.textMuted} style={{ marginLeft: 4 }} />
    </Pressable>
  );
}

/** A setting and its value. */
function SettingsRow({ icon, label, value }: { icon: SheetIconName; label: string; value: string }) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <View
      accessible
      accessibilityLabel={t.common.labelValue(label, value)}
      className="flex-row items-center py-3"
    >
      <View className="h-9 w-9 items-center justify-center rounded-full bg-tint">
        <MaterialCommunityIcons name={icon} size={18} color={colors.primary} />
      </View>
      <Text className="ml-3 flex-1 text-body font-medium text-text-primary">{label}</Text>
      <Text className="text-body text-text-secondary">{value}</Text>
    </View>
  );
}
