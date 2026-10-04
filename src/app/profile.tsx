import { useAuth, useClerk, useUser } from "@clerk/expo";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { StatusBar } from "expo-status-bar";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { useApi } from "@/hooks/use-api";
import { usePets } from "@/hooks/use-pets";
import { unregisterDevice } from "@/hooks/use-push-notifications";
import { getUserImageUrl, getPetImageUrl } from "@/utils/imagekit";

export default function ProfileScreen() {
  const { user } = useUser();
  const { signOut } = useAuth();
  const { setActive } = useClerk();
  const { apiFetch } = useApi();
  const { pets, loading } = usePets();
  const [deletingAccount, setDeletingAccount] = useState(false);

  const handleEditProfile = useCallback(() => {
    Alert.prompt(
      "Update name",
      "Enter your full name",
      async (text: string) => {
        const trimmed = text.trim();
        if (!trimmed) return;
        try {
          const parts = trimmed.split(" ");
          const firstName = parts[0];
          const lastName =
            parts.length > 1 ? parts.slice(1).join(" ") : "";
          await user?.update({ firstName, lastName });
        } catch (err) {
          Alert.alert("Error", (err as Error).message);
        }
      },
      "plain-text",
      user?.fullName ?? "",
    );
  }, [user]);

  const handleSignOut = useCallback(() => {
    Alert.alert("Sign out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: () => void unregisterDevice(apiFetch).finally(() => signOut()),
      },
    ]);
  }, [signOut, apiFetch]);

  const handleDeleteAccount = useCallback(() => {
    Alert.alert(
      "Delete account?",
      "This will permanently delete your account, all your pets, and all associated data. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete my account",
          style: "destructive",
          onPress: () => {
            Alert.alert(
              "Are you absolutely sure?",
              "This action is permanent and cannot be reversed.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Yes, delete everything",
                  style: "destructive",
                  onPress: async () => {
                    setDeletingAccount(true);
                    try {
                      await user?.delete();
                    } catch (err) {
                      Alert.alert("Error", (err as Error).message);
                      setDeletingAccount(false);
                      return;
                    }
                    try {
                      await setActive({ session: null });
                    } catch {
                      // Session may already be invalid after user deletion
                    }
                  },
                },
              ],
            );
          },
        },
      ],
    );
  }, [user, setActive]);

  if (loading || deletingAccount) {
    return (
      <ScreenBackground className="items-center justify-center">
        <ActivityIndicator size="large" color="#af674d" />
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1" edges={["top"]}>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View className="flex-row items-center justify-between px-5 pb-5 pt-3">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => router.back()}
              className="h-10 w-10 items-center justify-center active:opacity-70"
            >
              <Ionicons name="chevron-back" size={24} color="#1F2937" />
            </Pressable>
            <Text className="text-h1 font-bold text-text-primary">
              Account
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Settings"
              onPress={handleEditProfile}
              className="h-10 w-10 items-center justify-center active:opacity-70"
            >
              <Ionicons name="settings-outline" size={24} color="#6B7280" />
            </Pressable>
          </View>

          {/* User card */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit profile"
            onPress={handleEditProfile}
            className="mx-5 flex-row items-center rounded-card bg-white px-4 py-4 active:opacity-90"
          >
            {user?.imageUrl ? (
              <ImageWithSkeleton
                source={{ uri: getUserImageUrl(user.imageUrl, "small") ?? user.imageUrl }}
                style={{ width: 52, height: 52, borderRadius: 26 }}
                contentFit="cover"
              />
            ) : (
              <View
                className="items-center justify-center rounded-full"
                style={{
                  width: 52,
                  height: 52,
                  backgroundColor: "#374151",
                }}
              >
                <Ionicons name="person" size={26} color="#FFFFFF" />
              </View>
            )}
            <View className="ml-3 flex-1">
              <Text className="text-h3 font-semibold text-text-primary">
                {user?.fullName ?? "Pet Parent"}
              </Text>
              <Text className="mt-0.5 text-body text-text-secondary">
                {user?.primaryEmailAddress?.emailAddress ?? ""}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#D1D5DB" />
          </Pressable>

          {/* Your pets */}
          {pets.length > 0 && (
            <>
              <Text className="mb-3 mt-7 px-5 text-h2 font-semibold text-text-primary">
                Your pets
              </Text>
              <View className="mx-5 overflow-hidden rounded-card bg-white">
                {pets.map((pet, index) => {
                  const subtitle = [pet.species, pet.breed]
                    .filter(Boolean)
                    .join(" ");
                  return (
                    <Pressable
                      key={pet.id}
                      accessibilityRole="button"
                      accessibilityLabel={`View ${pet.name}`}
                      onPress={() =>
                        router.push(`/pet/${pet.id}` as never)
                      }
                      className="flex-row items-center px-4 py-3.5 active:opacity-90"
                    >
                      <View
                        className="items-center justify-center overflow-hidden rounded-full"
                        style={{
                          width: 52,
                          height: 52,
                          backgroundColor: "#F0C9B8",
                        }}
                      >
                        {pet.photoUrl ? (
                          <ImageWithSkeleton
                            source={{ uri: getPetImageUrl(pet.photoUrl, "thumbnail")! }}
                            style={{ width: 52, height: 52, borderRadius: 26 }}
                            contentFit="cover"
                          />
                        ) : (
                          <Ionicons name="paw" size={24} color="#af674d" />
                        )}
                      </View>
                      <View className="ml-3 flex-1">
                        <Text className="text-h3 font-semibold text-text-primary">
                          {pet.name}
                        </Text>
                        {subtitle ? (
                          <Text className="mt-0.5 text-body text-text-secondary">
                            {subtitle}
                          </Text>
                        ) : null}
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={20}
                        color="#D1D5DB"
                      />
                      {index < pets.length - 1 && (
                        <View
                          className="absolute bottom-0 right-4"
                          style={{
                            left: 72,
                            height: 1,
                            backgroundColor: "#F3F2EF",
                          }}
                        />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          {/* Assistant usage */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Assistant messages"
            onPress={() => router.push("/(tabs)/assistant" as never)}
            className="mx-5 mt-5 flex-row items-center rounded-card bg-white px-4 py-3.5 active:opacity-90"
          >
            <View
              className="items-center justify-center rounded-full"
              style={{
                width: 40,
                height: 40,
                backgroundColor: "#F6F4EE",
              }}
            >
              <Ionicons
                name="chatbubble-ellipses-outline"
                size={20}
                color="#6B7280"
              />
            </View>
            <View className="ml-3 flex-1 flex-row items-baseline gap-1">
              <Text className="text-h3 font-semibold text-text-primary">
                0
              </Text>
              <Text className="text-body text-text-secondary">
                of 25 assistant messages today
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#D1D5DB" />
          </Pressable>

          {/* Settings */}
          <View className="mx-5 mt-5 overflow-hidden rounded-card bg-white">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="App language"
              className="flex-row items-center px-4 py-3.5 active:opacity-90"
            >
              <Ionicons name="globe-outline" size={22} color="#1F2937" />
              <Text className="ml-3 flex-1 text-body font-medium text-text-primary">
                App language
              </Text>
              <Text className="mr-1 text-body text-text-secondary">
                English
              </Text>
              <Ionicons name="chevron-forward" size={20} color="#D1D5DB" />
              <View
                className="absolute bottom-0 right-4"
                style={{
                  left: 48,
                  height: 1,
                  backgroundColor: "#F3F2EF",
                }}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Help and Support"
              className="flex-row items-center px-4 py-3.5 active:opacity-90"
            >
              <Ionicons
                name="help-circle-outline"
                size={22}
                color="#1F2937"
              />
              <Text className="ml-3 flex-1 text-body font-medium text-text-primary">
                Help and Support
              </Text>
              <Ionicons name="chevron-forward" size={20} color="#D1D5DB" />
            </Pressable>
          </View>

          {/* Sign out & Delete account */}
          <View className="mx-5 mt-8 gap-3">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sign out"
              onPress={handleSignOut}
              className="h-14 flex-row items-center justify-center gap-2 rounded-full active:opacity-80"
              style={{ borderWidth: 1.5, borderColor: "#E5E7EB" }}
            >
              <Ionicons name="log-out-outline" size={20} color="#1F2937" />
              <Text className="text-button font-semibold text-text-primary">
                Sign out
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete account"
              onPress={handleDeleteAccount}
              className="h-14 flex-row items-center justify-center gap-2 rounded-full active:opacity-80"
              style={{ borderWidth: 1.5, borderColor: "#FCDCD7" }}
            >
              <Ionicons name="trash-outline" size={20} color="#E36A5A" />
              <Text
                className="text-button font-semibold"
                style={{ color: "#E36A5A" }}
              >
                Delete account
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}
