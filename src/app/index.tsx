import { useAuth, useSSO } from "@clerk/expo";
import { useSignInWithApple } from "@clerk/expo/apple";
import { Ionicons } from "@expo/vector-icons";
import { Redirect, router } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  View,
} from "react-native";
import { Text } from "@/components/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppImage } from "@/components/AppImage";
import { ScreenBackground } from "@/components/ScreenBackground";
import { PettoLoader } from "@/components/PettoLoader";
import { useOpenWebsitePage } from "@/hooks/use-open-website";
import { useT } from "@/i18n";
import { useTheme, withAlpha } from "@/theme";
import { CONTENT_COLUMN } from "@/theme/layout";

type SSOStrategy = "oauth_google" | "oauth_apple";

export default function Index() {
  const { isLoaded, isSignedIn } = useAuth();
  const { startSSOFlow } = useSSO();
  const { startAppleAuthenticationFlow } = useSignInWithApple();
  const { colors, isDark } = useTheme();
  const t = useT();
  const openWebsitePage = useOpenWebsitePage();
  const [loadingStrategy, setLoadingStrategy] = useState<SSOStrategy | null>(
    null,
  );

  const handleSSOSignIn = useCallback(
    async (strategy: SSOStrategy) => {
      setLoadingStrategy(strategy);
      try {
        // On iPhone, Apple's own sheet (Face ID) instead of Apple's web page,
        // which needs the web Services ID and failed with "Sign Up Not Completed".
        const { createdSessionId, setActive, signUp } =
          strategy === "oauth_apple" && Platform.OS === "ios"
            ? await startAppleAuthenticationFlow()
            : await startSSOFlow({ strategy });
        if (createdSessionId && setActive) {
          await setActive({ session: createdSessionId });
        } else if (signUp?.status === "missing_requirements") {
          console.warn(
            `${strategy} sign-up is missing required fields:`,
            signUp.missingFields,
          );
        }
      } catch (err) {
        console.error(
          `${strategy} sign-in error:`,
          JSON.stringify(err, null, 2),
        );
      } finally {
        setLoadingStrategy(null);
      }
    },
    [startSSOFlow, startAppleAuthenticationFlow],
  );

  if (!isLoaded) {
    return <PettoLoader />;
  }

  if (isSignedIn) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    // The photo covers the whole window; the logo and buttons keep to the column.
    <ScreenBackground fullWidth>
      <AppImage name="auth-screen-bg" className="absolute inset-0 h-full w-full" />
      {/* Dark mode dims the bright photo: most at the top, under the light
          status bar, and at the bottom, under the buttons. */}
      {isDark && (
        <View
          pointerEvents="none"
          className="absolute inset-0"
          style={{
            experimental_backgroundImage: `linear-gradient(to bottom, ${withAlpha(colors.backgroundWarm, 0.6)} 0%, ${withAlpha(colors.backgroundWarm, 0.2)} 35%, ${withAlpha(colors.backgroundWarm, 0.25)} 65%, ${withAlpha(colors.backgroundWarm, 0.6)} 100%)`,
          }}
        />
      )}

      <SafeAreaView className={`flex-1 ${CONTENT_COLUMN}`} edges={["top", "bottom"]}>
        <View
          className="items-center -mt-2"
          style={{
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.25,
            shadowRadius: 1,
            elevation: 4,
          }}
        >
          <AppImage
            name="app-logo-text"
            accessible
            accessibilityLabel={t.auth.logo}
            className="h-[84px] w-[84px]"
            contentFit="contain"
          />
        </View>

        <View className="flex-1" />

        <View className="gap-3 px-7 pb-0 pt-4">
          <Text
            maxFontSizeMultiplier={1.2}
            accessibilityRole="header"
            className="px-2 text-center text-3xl font-semibold uppercase leading-[40px] text-white"
          >
            {t.auth.tagline}
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.auth.continueWithEmail}
            disabled={loadingStrategy !== null}
            onPress={() => router.push("/auth/sign-in")}
            className="relative h-16 flex-row items-center justify-center rounded-full bg-primary px-6 active:opacity-80"
          >
            <View className="absolute left-6">
              <Ionicons name="mail-outline" size={22} color={colors.onPrimary} />
            </View>
            <Text className="text-lg font-semibold text-white">
              {t.auth.continueWithEmail}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.auth.continueWithGoogle}
            disabled={loadingStrategy !== null}
            onPress={() => handleSSOSignIn("oauth_google")}
            className="relative h-16 flex-row items-center justify-center rounded-full bg-card px-6 active:opacity-80"
          >
            <View className="absolute left-6">
              <Image
                source={require("@/assets/images/google-logo.png")}
                style={{ width: 22, height: 22 }}
              />
            </View>
            <Text className="text-lg font-semibold text-text-primary">
              {t.auth.continueWithGoogle}
            </Text>
            {loadingStrategy === "oauth_google" && (
              <View className="absolute right-6">
                <ActivityIndicator size="small" color={colors.textPrimary} />
              </View>
            )}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.auth.continueWithApple}
            disabled={loadingStrategy !== null}
            onPress={() => handleSSOSignIn("oauth_apple")}
            className="relative h-16 flex-row items-center justify-center rounded-full bg-card px-6 active:opacity-80"
          >
            <View className="absolute left-6">
              <Ionicons name="logo-apple" size={24} color={colors.textPrimary} />
            </View>
            <Text className="text-lg font-semibold text-text-primary">
              {t.auth.continueWithApple}
            </Text>
            {loadingStrategy === "oauth_apple" && (
              <View className="absolute right-6">
                <ActivityIndicator size="small" color={colors.textPrimary} />
              </View>
            )}
          </Pressable>

          <Text className="px-4 pt-3 text-center text-xs leading-5 text-white">
            {t.auth.termsPrefix}
            <Text
              accessibilityRole="link"
              onPress={() => openWebsitePage("terms")}
              className="font-semibold text-white underline"
            >
              {t.auth.terms}
            </Text>
            {t.auth.and}
            <Text
              accessibilityRole="link"
              onPress={() => openWebsitePage("privacy")}
              className="font-semibold text-white underline"
            >
              {t.auth.privacy}
            </Text>
            {t.auth.termsSuffix}
          </Text>
        </View>
      </SafeAreaView>
    </ScreenBackground>
  );
}
