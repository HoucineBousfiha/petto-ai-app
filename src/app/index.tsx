import { useAuth, useSSO } from "@clerk/expo";
import { Ionicons } from "@expo/vector-icons";
import { Redirect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const appLogo = require("../../design/app-logo-text.png");

type SSOStrategy = "oauth_google" | "oauth_apple";

export default function Index() {
  const { isLoaded, isSignedIn } = useAuth();
  const { startSSOFlow } = useSSO();
  const [loadingStrategy, setLoadingStrategy] = useState<SSOStrategy | null>(
    null,
  );

  const handleSSOSignIn = useCallback(
    async (strategy: SSOStrategy) => {
      setLoadingStrategy(strategy);
      try {
        const { createdSessionId, setActive, signUp } = await startSSOFlow({
          strategy,
        });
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
    [startSSOFlow],
  );

  if (!isLoaded) {
    return (
      <View className="flex-1 items-center justify-center bg-background-warm">
        <ActivityIndicator size="large" color="#af674d" />
      </View>
    );
  }

  if (isSignedIn) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <View className="flex-1 bg-background-warm">
      <StatusBar style="dark" />
      <Image
        source={require("../../design/auth-screen-bg.png")}
        resizeMode="cover"
        accessible={false}
        className="absolute inset-0 h-full w-full"
      />

      <View
        className="absolute bottom-0 left-0 right-0"
        style={{ height: "50%" }}
        pointerEvents="none"
      >
        {[
          0.01, 0.03, 0.06, 0.09, 0.12, 0.16, 0.20, 0.24, 0.28, 0.32, 0.36,
          0.40, 0.44, 0.48, 0.52, 0.55, 0.58, 0.60,
        ].map((opacity) => (
          <View
            key={opacity}
            className="flex-1"
            style={{ backgroundColor: `rgba(0,0,0,${opacity})` }}
          />
        ))}
      </View>

      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <View className="items-center pt-2">
          <Image
            source={appLogo}
            accessibilityLabel="Petto logo"
            className="h-32 w-32"
            resizeMode="contain"
          />
        </View>

        <View className="flex-1" />

        <View className="gap-3 px-7 pb-0 pt-4">
          <Text
            maxFontSizeMultiplier={1.2}
            accessibilityRole="header"
            className="px-2 text-center text-3xl font-semibold uppercase leading-[40px] text-white"
          >
            Your next{"\n"}smart pet care partner
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue with Email"
            className="relative h-16 flex-row items-center justify-center rounded-full bg-primary px-6 shadow-lg active:opacity-80"
          >
            <View className="absolute left-6">
              <Ionicons name="mail-outline" size={22} color="#FFFFFF" />
            </View>
            <Text className="text-lg font-semibold text-white">
              Continue with Email
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue with Google"
            disabled={loadingStrategy !== null}
            onPress={() => handleSSOSignIn("oauth_google")}
            className="relative h-16 flex-row items-center justify-center rounded-full bg-white px-6 shadow-lg active:opacity-80"
          >
            <View className="absolute left-6">
              <Image
                source={require("@/assets/images/google-logo.png")}
                style={{ width: 22, height: 22 }}
              />
            </View>
            <Text className="text-lg font-semibold text-text-primary">
              Continue with Google
            </Text>
            {loadingStrategy === "oauth_google" && (
              <View className="absolute right-6">
                <ActivityIndicator size="small" color="#1F2937" />
              </View>
            )}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue with Apple"
            disabled={loadingStrategy !== null}
            onPress={() => handleSSOSignIn("oauth_apple")}
            className="relative h-16 flex-row items-center justify-center rounded-full bg-white px-6 shadow-lg active:opacity-80"
          >
            <View className="absolute left-6">
              <Ionicons name="logo-apple" size={24} color="#1F2937" />
            </View>
            <Text className="text-lg font-semibold text-text-primary">
              Continue with Apple
            </Text>
            {loadingStrategy === "oauth_apple" && (
              <View className="absolute right-6">
                <ActivityIndicator size="small" color="#1F2937" />
              </View>
            )}
          </Pressable>

          <Text className="px-4 pt-3 text-center text-xs leading-5 text-white">
            By continuing, you agree to our{"\n"}
            <Text
              accessibilityRole="link"
              onPress={() => {}}
              className="font-semibold text-white underline"
            >
              Terms of Service
            </Text>{" "}
            and{" "}
            <Text
              accessibilityRole="link"
              onPress={() => {}}
              className="font-semibold text-white underline"
            >
              Privacy Policy
            </Text>
            .
          </Text>
        </View>
      </SafeAreaView>
    </View>
  );
}
