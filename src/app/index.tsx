import { useAuth, useClerk, useSSO, useUser } from "@clerk/expo";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type SSOStrategy = "oauth_google" | "oauth_apple";

export default function Index() {
  const { isLoaded, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const { user } = useUser();
  const { startSSOFlow } = useSSO();
  const [loadingStrategy, setLoadingStrategy] = useState<SSOStrategy | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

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

  const handleStartEditing = useCallback(() => {
    setFirstName(user?.firstName ?? "");
    setLastName(user?.lastName ?? "");
    setIsEditing(true);
  }, [user]);

  const handleSaveProfile = useCallback(async () => {
    if (!user) return;
    setIsSaving(true);
    try {
      await user.update({ firstName, lastName });
      setIsEditing(false);
    } catch (err) {
      console.error("Failed to update profile:", err);
      Alert.alert("Error", "Could not update your profile. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }, [user, firstName, lastName]);

  const handleDeleteAccount = useCallback(() => {
    Alert.alert(
      "Delete Account",
      "This will permanently delete your account and all your data. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            if (!user) return;
            setIsDeleting(true);
            try {
              await user.delete();
            } catch (err) {
              console.error("Failed to delete account:", err);
              Alert.alert("Error", "Could not delete your account. Please try again.");
              setIsDeleting(false);
            }
          },
        },
      ],
    );
  }, [user]);

  if (isLoaded && isSignedIn) {
    const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || "User";

    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
        <StatusBar style="dark" />
        <View className="flex-1 px-7 pt-10">
          <View className="items-center">
            {user?.imageUrl ? (
              <Image
                source={{ uri: user.imageUrl }}
                className="h-24 w-24 rounded-full"
                accessibilityLabel="Profile photo"
              />
            ) : (
              <View className="h-24 w-24 items-center justify-center rounded-full bg-surface">
                <Ionicons name="person" size={40} color="#6B7280" />
              </View>
            )}
            {!isEditing && (
              <View className="mt-4 items-center">
                <Text className="text-2xl font-bold text-text-primary">{displayName}</Text>
                <Text className="mt-1 text-base text-text-secondary">
                  {user?.primaryEmailAddress?.emailAddress}
                </Text>
              </View>
            )}
          </View>

          {isEditing ? (
            <View className="mt-8 gap-4">
              <View>
                <Text className="mb-1.5 text-sm font-medium text-text-secondary">First name</Text>
                <TextInput
                  value={firstName}
                  onChangeText={setFirstName}
                  placeholder="First name"
                  autoFocus
                  className="h-12 rounded-xl border border-border bg-white px-4 text-base text-text-primary"
                />
              </View>
              <View>
                <Text className="mb-1.5 text-sm font-medium text-text-secondary">Last name</Text>
                <TextInput
                  value={lastName}
                  onChangeText={setLastName}
                  placeholder="Last name"
                  className="h-12 rounded-xl border border-border bg-white px-4 text-base text-text-primary"
                />
              </View>
              <View className="mt-2 flex-row gap-3">
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setIsEditing(false)}
                  disabled={isSaving}
                  className="h-12 flex-1 items-center justify-center rounded-full border border-border active:opacity-80"
                >
                  <Text className="text-base font-semibold text-text-primary">Cancel</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={handleSaveProfile}
                  disabled={isSaving}
                  className="h-12 flex-1 items-center justify-center rounded-full bg-primary active:opacity-80"
                >
                  {isSaving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text className="text-base font-semibold text-white">Save</Text>
                  )}
                </Pressable>
              </View>
            </View>
          ) : (
            <View className="mt-10 gap-3">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Edit profile"
                onPress={handleStartEditing}
                className="h-14 flex-row items-center justify-center gap-2 rounded-full border border-border bg-white active:opacity-80"
              >
                <Ionicons name="create-outline" size={20} color="#1F2937" />
                <Text className="text-base font-semibold text-text-primary">Edit Profile</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Sign out"
                onPress={() => signOut()}
                className="h-14 items-center justify-center rounded-full bg-black active:opacity-80"
              >
                <Text className="text-base font-semibold text-white">Sign Out</Text>
              </Pressable>
            </View>
          )}

          <View className="flex-1" />

          {!isEditing && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete account"
              onPress={handleDeleteAccount}
              disabled={isDeleting}
              className="mb-4 h-12 items-center justify-center rounded-full active:opacity-80"
            >
              {isDeleting ? (
                <ActivityIndicator size="small" color="#E36A5A" />
              ) : (
                <Text className="text-base font-semibold text-error">Delete Account</Text>
              )}
            </Pressable>
          )}
        </View>
      </SafeAreaView>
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
