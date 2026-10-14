import { Ionicons } from "@expo/vector-icons";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { Text } from "@/components/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { useOpenWebsitePage } from "@/hooks/use-open-website";
import { goBackOr } from "./finish-auth";
import { useT } from "@/i18n";
import { BACK_CHEVRON } from "@/i18n/direction";
import { useTheme } from "@/theme";
import { CONTENT_COLUMN } from "@/theme/layout";

/**
 * The frame of the email sign-in, sign-up and code screens: the warm
 * background, a back button, and a form that scrolls above the keyboard.
 */
export function AuthScreen({
  children,
  onBack = () => goBackOr("/"),
}: {
  children: React.ReactNode;
  onBack?: () => void;
}) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <ScreenBackground fullWidth>
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View className={`px-4 pt-2 ${CONTENT_COLUMN}`}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.common.goBack}
              onPress={onBack}
              hitSlop={8}
              className="h-10 w-10 items-center justify-center active:opacity-70"
            >
              <Ionicons name={BACK_CHEVRON} size={26} color={colors.textPrimary} />
            </Pressable>
          </View>
          <ScrollView
            className="flex-1"
            contentContainerClassName={`flex-grow px-6 pb-6 ${CONTENT_COLUMN}`}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

/** "By continuing you agree to our Terms of Service and Privacy Policy." */
export function TermsNote() {
  const t = useT();
  const openWebsitePage = useOpenWebsitePage();
  return (
    <Text className="px-2 text-center text-[12px] leading-5 text-text-secondary">
      {t.auth.termsPrefix}
      <Text
        accessibilityRole="link"
        onPress={() => openWebsitePage("terms")}
        className="font-semibold text-primary underline"
      >
        {t.auth.terms}
      </Text>
      {t.auth.and}
      <Text
        accessibilityRole="link"
        onPress={() => openWebsitePage("privacy")}
        className="font-semibold text-primary underline"
      >
        {t.auth.privacy}
      </Text>
      {t.auth.termsSuffix}
    </Text>
  );
}

/** A centred "or" between two lines. */
export function OrDivider() {
  const t = useT();
  return (
    <View className="flex-row items-center gap-3">
      <View className="h-px flex-1 bg-line" />
      <Text className="text-caption text-text-secondary">{t.emailAuth.or}</Text>
      <View className="h-px flex-1 bg-line" />
    </View>
  );
}

/** A heading, with a brand-coloured icon beside it if given, and a line under it. */
export function AuthHeading({
  title,
  subtitle,
  icon,
}: {
  title: string;
  subtitle: string;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const { colors } = useTheme();
  return (
    <View>
      <View className="flex-row items-center gap-2">
        <Text accessibilityRole="header" className="text-h1 font-bold text-text-primary">
          {title}
        </Text>
        {icon ? <Ionicons name={icon} size={26} color={colors.primary} /> : null}
      </View>
      <Text className="mt-1 text-body text-text-secondary">{subtitle}</Text>
    </View>
  );
}
