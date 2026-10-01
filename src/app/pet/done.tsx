import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { BackHandler, Image, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { getPetImageUrl, getBlurPlaceholder } from "@/utils/imagekit";

const decorationImg = require("../../../design/pet-profile-empty-state-decoration.png");
const petPlaceholderImg = require("../../../design/pet-placehoder-test.png");

type CareTask = {
  id: string;
  icon: React.ReactNode;
  title: string;
  time: string;
  done: boolean;
};

const DUMMY_CARE_TASKS: CareTask[] = [
  {
    id: "1",
    icon: (
      <MaterialCommunityIcons name="food-drumstick" size={22} color="#6B8F71" />
    ),
    title: "Breakfast",
    time: "8:00 AM",
    done: true,
  },
  {
    id: "2",
    icon: <Ionicons name="paw" size={22} color="#af674d" />,
    title: "Morning walk",
    time: "10:30 AM",
    done: false,
  },
];

export default function PetCreatedDoneScreen() {
  const { name, photoUrl } = useLocalSearchParams<{ name: string; photoUrl?: string }>();
  const petName = name || "your pet";
  const petImageUrl = getPetImageUrl(photoUrl, "avatar");

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, []);

  return (
    <ScreenBackground>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Title */}
          <Text
            className="mt-8 text-center font-semibold"
            style={{ fontSize: 28, lineHeight: 36, color: "#1B3A4B" }}
          >
            You{"'"}re all set
          </Text>

          {/* Pet avatar with decoration image */}
          <View className="mt-1 items-center">
            <View
              className="items-center justify-center"
              style={{ width: 300, height: 230 }}
            >
              <View
                className="items-center justify-center overflow-hidden rounded-full"
                style={{
                  width: 160,
                  height: 160,
                  backgroundColor: "#F0C9B8",
                  marginBottom: 32,
                  marginRight: 6,
                }}
              >
                {petImageUrl ? (
                  <ImageWithSkeleton
                    source={{ uri: petImageUrl }}
                    placeholder={getBlurPlaceholder(photoUrl)}
                    contentFit="cover"
                    style={{ width: 156, height: 156, borderRadius: 78 }}
                  />
                ) : (
                  <Image
                    source={petPlaceholderImg}
                    resizeMode="cover"
                    style={{ width: 170, height: 170 }}
                  />
                )}
              </View>
              <View
                pointerEvents="none"
                style={{
                  width: 300,
                  height: 225,
                  position: "absolute",
                  top: -10,
                  zIndex: 1,
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.25,
                  shadowRadius: 3,
                  elevation: 6,
                }}
              >
                <Image
                  source={decorationImg}
                  resizeMode="contain"
                  style={{ width: 300, height: 225 }}
                />
              </View>
            </View>
          </View>

          {/* Subtitle */}
          <Text
            className="mt-1 px-10 text-center font-medium"
            style={{ fontSize: 17, lineHeight: 24, color: "#1B3A4B" }}
          >
            PETTO is ready to help you care{"\n"}for {petName} every day.
          </Text>

          {/* Today's care card */}
          <View className="mx-5 mt-8">
            <View
              className="rounded-card bg-white px-5 py-5"
              style={{
                borderWidth: 1,
                borderColor: "#F0EDE8",
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.04,
                shadowRadius: 8,
                elevation: 2,
              }}
            >
              {/* Section header */}
              <View className="mb-4 flex-row items-center justify-between">
                <Text
                  className="font-bold"
                  style={{ fontSize: 20, color: "#1B3A4B" }}
                >
                  Today{"'"}s care
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="View all care tasks"
                  className="flex-row items-center gap-0.5 py-1 pl-2 active:opacity-70"
                  hitSlop={8}
                >
                  <Text
                    className="font-medium"
                    style={{ fontSize: 14, color: "#1B3A4B" }}
                  >
                    View all
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color="#1B3A4B" />
                </Pressable>
              </View>

              {/* Care tasks */}
              {DUMMY_CARE_TASKS.map((task, index) => (
                <View key={task.id}>
                  {index > 0 && (
                    <View
                      className="my-3"
                      style={{ height: 1, backgroundColor: "#F0EDE8" }}
                    />
                  )}
                  <View className="flex-row items-center py-1">
                    <View
                      className="mr-4 h-12 w-12 items-center justify-center rounded-full"
                      style={{ backgroundColor: "#FAF0E6" }}
                    >
                      {task.icon}
                    </View>
                    <View className="flex-1">
                      <Text
                        className="font-semibold"
                        style={{ fontSize: 16, color: "#1B3A4B" }}
                      >
                        {task.title}
                      </Text>
                      <Text
                        className="mt-0.5"
                        style={{ fontSize: 14, color: "#9CA3AF" }}
                      >
                        {task.time}
                      </Text>
                    </View>
                    {task.done ? (
                      <View
                        className="h-8 w-8 items-center justify-center rounded-full"
                        style={{ backgroundColor: "#6B8F71" }}
                      >
                        <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                      </View>
                    ) : (
                      <View
                        className="h-8 w-8 rounded-full"
                        style={{ borderWidth: 2, borderColor: "#D1D5DB" }}
                      />
                    )}
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* PETTO AI banner */}
          <View className="mx-5 mt-4">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Ask PETTO AI about ${petName}'s routine`}
              className="flex-row items-center rounded-card px-5 py-4 active:opacity-90"
              style={{ backgroundColor: "#FDE8E0" }}
            >
              <View
                className="mr-3 h-10 w-10 items-center justify-center rounded-full"
                style={{ backgroundColor: "rgba(175,103,77,0.15)" }}
              >
                <Ionicons name="sparkles" size={22} color="#af674d" />
              </View>
              <View className="flex-1">
                <Text
                  className="font-bold"
                  style={{ fontSize: 15, color: "#af674d" }}
                >
                  PETTO AI
                </Text>
                <Text
                  className="mt-0.5"
                  style={{ fontSize: 13, lineHeight: 18, color: "#af674d" }}
                >
                  Ask PETTO anything about {petName}{"'"}s routine.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#af674d" />
            </Pressable>
          </View>
        </ScrollView>

        {/* Bottom CTA */}
        <View className="px-5 pb-6">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Go to ${petName}'s home`}
            onPress={() => router.replace("/(tabs)")}
            className="flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
            style={{ height: 56 }}
          >
            <Ionicons name="home-outline" size={20} color="#FFFFFF" />
            <Text className="text-button font-medium text-white">
              Go to {petName}{"'"}s home
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </ScreenBackground>
  );
}
