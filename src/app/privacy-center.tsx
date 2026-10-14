import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { router, type Href } from "expo-router";
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { Text } from "@/components/Text";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { SecondaryButton, type SheetIconName } from "@/components/sheet";
import { PettoLoader } from "@/components/PettoLoader";
import { useDeleteAccount } from "@/hooks/use-delete-account";
import { useEntitlement } from "@/hooks/use-entitlement";
import { useOpenWebsitePage } from "@/hooks/use-open-website";
import { getT, useT } from "@/i18n";
import { BACK_CHEVRON, FORWARD_CHEVRON } from "@/i18n/direction";
import { useTheme } from "@/theme";
import { CONTENT_COLUMN } from "@/theme/layout";
import { openManageSubscription, openPaywall } from "@/utils/paywall";

/** Where privacy requests go; the same address as the privacy policy's. */
const PRIVACY_EMAIL = "petto.ai.contact@gmail.com";

/** Opens the mail app with a privacy request ready to write, or says where to write if there's none. */
function sendPrivacyRequest() {
  const t = getT();
  const url = `mailto:${PRIVACY_EMAIL}?subject=${encodeURIComponent(t.privacyCenter.requestSubject)}`;
  Linking.openURL(url).catch(() => {
    Alert.alert(t.privacyCenter.noMailTitle, t.privacyCenter.noMailBody(PRIVACY_EMAIL));
  });
}

/**
 * The Privacy Center: what PETTO keeps, in plain words, and where to control
 * it. The privacy policy on the website stays the full, formal version.
 */
export default function PrivacyCenterScreen() {
  const insets = useSafeAreaInsets();
  const { colors, shadows } = useTheme();
  const t = useT();
  const openWebsitePage = useOpenWebsitePage();
  const { deleteAccount, deleting } = useDeleteAccount();
  const p = t.privacyCenter;
  const { plan } = useEntitlement();

  if (deleting) {
    return <PettoLoader />;
  }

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
            {p.title}
          </Text>
          <View className="h-10 w-10" />
        </View>

        <ScrollView
          className="flex-1"
          contentContainerClassName={`px-5 pt-1 ${CONTENT_COLUMN}`}
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
          showsVerticalScrollIndicator={false}
        >
          {/* The short version */}
          <View
            className="items-center rounded-[24px] border border-card-line bg-card px-5 pb-5 pt-6"
            style={shadows.card}
          >
            <View className="h-14 w-14 items-center justify-center rounded-full bg-tint">
              <MaterialCommunityIcons name="shield-check-outline" size={28} color={colors.primary} />
            </View>
            <Text className="mt-3 text-center text-h2 font-bold text-text-primary">
              {p.introTitle}
            </Text>
            <Text className="mt-1.5 text-center text-body text-text-secondary">{p.introBody}</Text>
          </View>

          <SectionLabel>{p.whatWeKeep}</SectionLabel>
          <Card>
            <InfoRow icon="account-outline" title={p.keepAccount} body={p.keepAccountBody} />
            <RowDivider />
            <InfoRow icon="paw" title={p.keepPets} body={p.keepPetsBody} />
            <RowDivider />
            <InfoRow icon="calendar-check-outline" title={p.keepCare} body={p.keepCareBody} />
            <RowDivider />
            <InfoRow icon="clipboard-pulse-outline" title={p.keepHealth} body={p.keepHealthBody} />
            <RowDivider />
            <InfoRow icon="chat-processing-outline" title={p.keepChats} body={p.keepChatsBody} />
            <RowDivider />
            <InfoRow icon="star-four-points-outline" title={p.keepPlus} body={p.keepPlusBody} />
            <RowDivider />
            <InfoRow icon="cellphone" title={p.keepDevice} body={p.keepDeviceBody} />
            <RowDivider />
            <InfoRow icon="bug-outline" title={p.keepDiagnostics} body={p.keepDiagnosticsBody} />
          </Card>

          <SectionLabel>{p.aiSection}</SectionLabel>
          <Card>
            <InfoRow icon="robot-outline" title={p.aiTitle} body={p.aiBody} />
            <RowDivider />
            <InfoRow icon="microphone-outline" title={p.aiVoice} body={p.aiVoiceBody} />
            <View className="mb-3 mt-1 flex-row items-center gap-2 rounded-[14px] bg-tip px-3 py-2.5">
              <MaterialCommunityIcons name="lightbulb-outline" size={18} color={colors.tipIcon} />
              <Text className="flex-1 text-caption text-text-secondary">{p.aiTip}</Text>
            </View>
          </Card>

          <SectionLabel>{p.controls}</SectionLabel>
          <Card>
            <ControlRow
              icon="account-edit-outline"
              title={p.controlName}
              hint={p.controlNameHint}
              href="/profile"
            />
            <RowDivider />
            <ControlRow
              icon="paw"
              title={p.controlPets}
              hint={p.controlPetsHint}
              href="/pets"
            />
            <RowDivider />
            <ControlRow
              icon="clipboard-pulse-outline"
              title={p.controlHealth}
              hint={p.controlHealthHint}
              href="/health-records"
            />
            <RowDivider />
            <ControlRow
              icon="chat-remove-outline"
              title={p.controlChats}
              hint={p.controlChatsHint}
              onPress={() => router.push("/(tabs)/assistant" as never)}
            />
            <RowDivider />
            <ControlRow
              icon="bell-outline"
              title={p.controlNotifications}
              hint={p.controlNotificationsHint}
              href="/notifications"
            />
            <RowDivider />
            <ControlRow
              icon="cellphone-cog"
              title={p.controlPermissions}
              hint={p.controlPermissionsHint}
              onPress={() => void Linking.openSettings()}
            />
            <RowDivider />
            <ControlRow
              icon="star-four-points-outline"
              title={p.controlPlus}
              hint={p.controlPlusHint}
              onPress={() => (plan === "plus" ? openManageSubscription() : openPaywall())}
            />
            <RowDivider />
            <ControlRow
              icon="trash-can-outline"
              title={p.controlDelete}
              hint={`${p.controlDeleteHint}. ${t.plus.deleteNoteShort}`}
              onPress={deleteAccount}
              danger
            />
          </Card>

          <SectionLabel>{p.requests}</SectionLabel>
          <Card className="px-3.5 py-3.5">
            <Text className="text-body text-text-secondary">{p.requestsBody}</Text>
            <SecondaryButton
              label={p.sendRequest}
              icon="mail-outline"
              onPress={sendPrivacyRequest}
              className="mt-3.5"
            />
          </Card>

          <SectionLabel>{p.readMore}</SectionLabel>
          <Card>
            <ControlRow
              icon="lock-outline"
              title={t.about.privacyPolicy}
              onPress={() => openWebsitePage("privacy")}
              link
            />
            <RowDivider />
            <ControlRow
              icon="file-document-outline"
              title={t.about.termsOfUse}
              onPress={() => openWebsitePage("terms")}
              link
            />
            <RowDivider />
            <ControlRow
              icon="email-outline"
              title={t.menu.contactUs}
              onPress={() => openWebsitePage("contact")}
              link
            />
          </Card>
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

function Card({ children, className = "px-3.5 py-1" }: { children: React.ReactNode; className?: string }) {
  const { shadows } = useTheme();
  return (
    <View className={`rounded-[20px] border border-card-line bg-card ${className}`} style={shadows.card}>
      {children}
    </View>
  );
}

/** Lines up with the text, past the row's icon. */
function RowDivider() {
  return <View className="ml-12 h-px bg-card-line" />;
}

/** Something PETTO keeps, and what it's for. */
function InfoRow({ icon, title, body }: { icon: SheetIconName; title: string; body: string }) {
  const { colors } = useTheme();
  return (
    <View accessible className="flex-row items-start py-3">
      <View className="h-9 w-9 items-center justify-center rounded-full bg-tint">
        <MaterialCommunityIcons name={icon} size={18} color={colors.primary} />
      </View>
      <View className="ml-3 flex-1">
        <Text className="text-body font-medium text-text-primary">{title}</Text>
        <Text className="mt-0.5 text-caption text-text-secondary">{body}</Text>
      </View>
    </View>
  );
}

/** A place to act: another screen (`href`), the phone's settings, or a page of the website (`link`). */
function ControlRow({
  icon,
  title,
  hint,
  href,
  onPress,
  danger = false,
  link = false,
}: {
  icon: SheetIconName;
  title: string;
  hint?: string;
  href?: Href;
  onPress?: () => void;
  danger?: boolean;
  link?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole={link ? "link" : "button"}
      accessibilityLabel={title}
      accessibilityHint={hint}
      onPress={href ? () => router.push(href) : onPress}
      className="flex-row items-center py-3 active:opacity-70"
    >
      <View
        className={`h-9 w-9 items-center justify-center rounded-full ${
          danger ? "bg-danger-tint" : "bg-tint"
        }`}
      >
        <MaterialCommunityIcons name={icon} size={18} color={danger ? colors.danger : colors.primary} />
      </View>
      <View className="ml-3 flex-1">
        <Text className={`text-body font-medium ${danger ? "text-danger" : "text-text-primary"}`}>
          {title}
        </Text>
        {hint ? <Text className="mt-0.5 text-caption text-text-secondary">{hint}</Text> : null}
      </View>
      <Ionicons name={FORWARD_CHEVRON} size={18} color={colors.textMuted} />
    </Pressable>
  );
}
