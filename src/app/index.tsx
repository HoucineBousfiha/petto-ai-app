import { useAuth, useClerk, useSSO } from "@clerk/expo";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { useCallback, useState } from "react";
import { ActivityIndicator, Image, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type SSOStrategy = "oauth_google" | "oauth_apple";

export default function Index() {
  const { isLoaded, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const { startSSOFlow } = useSSO();
  const [loadingStrategy, setLoadingStrategy] = useState<SSOStrategy | null>(null);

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
        console.error(`${strategy} sign-in error:`, JSON.stringify(err, null, 2));
      } finally {
        setLoadingStrategy(null);
      }
    },
    [startSSOFlow],
  );

  if (isLoaded && isSignedIn) {
    return (
      <View className="flex-1 items-center justify-center gap-6 bg-background px-7">
        <StatusBar style="dark" />
        <Text className="text-xl font-medium text-text-primary">
          You&apos;re signed in thanks to Clerk! You can now sign out using the button below.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sign out"
          onPress={() => signOut()}
          className="h-14 items-center justify-center rounded-full bg-black px-8 active:opacity-80"
        >
          <Text className="text-base font-semibold text-white">Sign out</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <StatusBar style="dark" />
      <Image
        source={require("@/assets/images/auth-bg.png")}
        resizeMode="cover"
        accessible={false}
        className="absolute inset-0 h-full w-full"
      />

      <View
        className="absolute bottom-0 left-0 right-0"
        style={{ height: "45%" }}
        pointerEvents="none"
      >
        <View className="flex-1" style={{ backgroundColor: "rgba(0,0,0,0.01)" }} />
        <View className="flex-1" style={{ backgroundColor: "rgba(0,0,0,0.03)" }} />
        <View className="flex-1" style={{ backgroundColor: "rgba(0,0,0,0.06)" }} />
        <View className="flex-1" style={{ backgroundColor: "rgba(0,0,0,0.09)" }} />
        <View className="flex-1" style={{ backgroundColor: "rgba(0,0,0,0.12)" }} />
        <View className="flex-1" style={{ backgroundColor: "rgba(0,0,0,0.15)" }} />
        <View className="flex-1" style={{ backgroundColor: "rgba(0,0,0,0.18)" }} />
        <View className="flex-1" style={{ backgroundColor: "rgba(0,0,0,0.21)" }} />
        <View className="flex-1" style={{ backgroundColor: "rgba(0,0,0,0.24)" }} />
        <View className="flex-1" style={{ backgroundColor: "rgba(0,0,0,0.27)" }} />
      </View>

      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <View className="items-center pt-7">
          <Text
            maxFontSizeMultiplier={1.2}
            accessibilityRole="header"
            className="text-6xl font-extrabold uppercase tracking-widest text-primary"
          >
            Petto
          </Text>
          <Ionicons
            name="paw"
            size={44}
            color="#D97757"
            style={{ marginTop: 12 }}
          />
          <Text className="mt-4 text-xl font-medium text-text-primary">
            Know what your pet needs today
          </Text>
        </View>

        <View className="flex-1" />

          <View className="gap-5 px-7 pb-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue with Apple"
            disabled={loadingStrategy !== null}
            onPress={() => handleSSOSignIn("oauth_apple")}
            className="relative h-16 flex-row items-center justify-center gap-2 rounded-full bg-black px-6 shadow-lg active:opacity-80"
          >
            <Ionicons name="logo-apple" size={24} color="#FFFFFF" />
            <Text className="text-lg font-semibold text-white">
              Continue with Apple
            </Text>
            {loadingStrategy === "oauth_apple" && (
              <View className="absolute right-6">
                <ActivityIndicator size="small" color="#FFFFFF" />
              </View>
            )}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue with Google"
            disabled={loadingStrategy !== null}
            onPress={() => handleSSOSignIn("oauth_google")}
            className="relative h-16 flex-row items-center justify-center gap-2 rounded-full border border-border bg-white px-6 shadow-lg active:opacity-80"
          >
            <Image
              source={require("@/assets/images/google-logo.png")}
              style={{ width: 22, height: 22 }}
            />
            <Text className="text-lg font-semibold text-text-primary">
              Continue with Google
            </Text>
            {loadingStrategy === "oauth_google" && (
              <View className="absolute right-6">
                <ActivityIndicator size="small" color="#1F2937" />
              </View>
            )}
          </Pressable>

          <Text className="mt-6 px-4 text-center text-xs leading-5 text-white">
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
