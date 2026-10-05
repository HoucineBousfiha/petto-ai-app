import { Ionicons } from "@expo/vector-icons";
import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { BackHandler, Image, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { CareActivitySkeleton } from "@/components/CareActivitySkeleton";
import { getPetImageUrl, getBlurPlaceholder } from "@/utils/imagekit";
import { useOccurrences } from "@/hooks/use-care";
import { useReminderPrompt } from "@/hooks/use-push-notifications";
import type { CareIconConfig, CareType } from "@/server/care/types";
import { useTheme, withAlpha } from "@/theme";
import { useCareTypeIcons } from "@/theme/care-types";

const decorationImg = require("../../../design/pet-profile-empty-state-decoration.png");
const petPlaceholderImg = require("../../../design/pet-placehoder-test.png");

function formatTime(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const displayH = h % 12 || 12;
  return `${displayH}:${String(m).padStart(2, "0")} ${period}`;
}

function getOccurrenceIcon(type: CareType, careTypeIcons: Record<CareType, CareIconConfig>) {
  const config = careTypeIcons[type] ?? careTypeIcons.custom;
  const iconMap: Record<string, keyof typeof Ionicons.glyphMap> = {
    restaurant: "restaurant",
    medkit: "medkit",
    footsteps: "footsteps",
    brush: "brush",
    calendar: "calendar",
    "ellipsis-horizontal": "ellipsis-horizontal",
  };
  return {
    iconName: iconMap[config.icon] ?? "ellipsis-horizontal",
    iconColor: config.iconColor,
  };
}

export default function PetCreatedDoneScreen() {
  const { colors } = useTheme();
  const careTypeIcons = useCareTypeIcons();
  const { petId, name, photoUrl, fromAi } = useLocalSearchParams<{
    petId?: string;
    name: string;
    photoUrl?: string;
    fromAi?: string;
  }>();
  const petName = name || "your pet";
  const petImageUrl = getPetImageUrl(photoUrl, "avatar");
  const { overdue, today, upcoming, loading: careLoading, refetch } = useOccurrences(petId ?? null);
  const todayAll = [...overdue, ...today];
  const totalOccurrences = overdue.length + today.length + upcoming.length;

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, []);

  // The pet is set up, so this is the moment to offer reminders. The short
  // delay lets the screen settle before the question appears.
  const promptForReminders = useReminderPrompt();
  useEffect(() => {
    const timer = setTimeout(() => void promptForReminders(petName), 800);
    return () => clearTimeout(timer);
  }, [promptForReminders, petName]);

  const shouldPollRoutine = fromAi === "true" || fromAi === "form-routine";

  useEffect(() => {
    if (!petId || totalOccurrences > 0 || !shouldPollRoutine) return;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    const maxAttempts = 20;
    function getDelay(attempt: number): number {
      if (attempt < 3) return 800;
      if (attempt < 6) return 1500;
      if (attempt < 10) return 2500;
      return 4000;
    }
    function poll() {
      if (attempts >= maxAttempts) return;
      timer = setTimeout(() => {
        attempts++;
        void refetch().then(() => poll());
      }, getDelay(attempts));
    }
    poll();
    return () => clearTimeout(timer);
  }, [petId, totalOccurrences, shouldPollRoutine, refetch]);

  const isAi = fromAi === "true" || fromAi === "form-routine";
  const hasTasks = todayAll.length > 0;
  const [showAll, setShowAll] = useState(false);
  const visibleTasks = showAll ? todayAll : todayAll.slice(0, 2);

  return (
    <ScreenBackground>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
        >
          <Text
            className="mt-8 text-center font-semibold"
            style={{ fontSize: 28, lineHeight: 36, color: colors.inkNavy }}
          >
            You{"'"}re all set
          </Text>

          {/* Pet avatar with decoration */}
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
                  backgroundColor: colors.primaryLight,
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

          <Text
            className="mt-1 px-10 text-center font-medium"
            style={{ fontSize: 17, lineHeight: 24, color: colors.inkNavy }}
          >
            PETTO is ready to help you care{"\n"}for {petName} every day.
          </Text>

          {/* AI-generated banner */}
          {isAi && hasTasks && (
            <View className="mx-5 mt-5">
              <View
                className="flex-row items-center rounded-card px-4 py-3"
                style={{ backgroundColor: colors.primaryWash }}
              >
                <Ionicons name="sparkles" size={18} color={colors.primary} />
                <Text className="ml-2 flex-1 text-caption font-medium" style={{ color: colors.primary }}>
                  {fromAi === "form-routine"
                    ? `We built ${petName}'s routine from your preferences. Edit anytime.`
                    : `We set up ${petName}'s routine from what you told us. Edit anytime.`}
                </Text>
              </View>
            </View>
          )}

          {/* Today's care card */}
          <View className="mx-5 mt-5">
            <View
              className="rounded-card bg-card px-5 py-5"
              style={{
                borderWidth: 1,
                borderColor: colors.cardLine,
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.04,
                shadowRadius: 8,
                elevation: 2,
              }}
            >
              <View className="mb-4 flex-row items-center justify-between">
                <Text
                  className="font-bold"
                  style={{ fontSize: 20, color: colors.inkNavy }}
                >
                  Today{"'"}s care
                </Text>
                {hasTasks && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setShowAll((v) => !v)}
                    hitSlop={8}
                    className="flex-row items-center gap-1"
                  >
                    <Text className="text-caption font-semibold" style={{ color: colors.primary }}>
                      {showAll ? "Show less" : "View all"}
                    </Text>
                    <Ionicons
                      name={showAll ? "chevron-up" : "chevron-forward"}
                      size={14}
                      color={colors.primary}
                    />
                  </Pressable>
                )}
              </View>

              {careLoading && !hasTasks ? (
                <View>
                  <CareActivitySkeleton count={3} variant="done" />
                  {shouldPollRoutine && (
                    <Text className="mt-4 text-center text-caption text-text-secondary">
                      Setting up care activities...
                    </Text>
                  )}
                </View>
              ) : hasTasks ? (
                visibleTasks.map((occ, index) => {
                  const { iconName, iconColor } = getOccurrenceIcon(occ.type, careTypeIcons);
                  return (
                    <View key={`${occ.planId}-${occ.time}`}>
                      {index > 0 && (
                        <View
                          className="my-3"
                          style={{ height: 1, backgroundColor: colors.cardLine }}
                        />
                      )}
                      <View className="flex-row items-center py-1">
                        <View
                          className="mr-4 h-12 w-12 items-center justify-center rounded-full"
                          style={{ backgroundColor: colors.tint }}
                        >
                          <Ionicons name={iconName} size={22} color={iconColor} />
                        </View>
                        <View className="flex-1">
                          <Text
                            className="font-semibold"
                            style={{ fontSize: 16, color: colors.inkNavy }}
                          >
                            {occ.title}
                          </Text>
                          <Text
                            className="mt-0.5"
                            style={{ fontSize: 14, color: colors.textMuted }}
                          >
                            {formatTime(occ.time)}
                          </Text>
                        </View>
                        <View
                          className="h-8 w-8 rounded-full"
                          style={{ borderWidth: 2, borderColor: colors.outline }}
                        />
                      </View>
                    </View>
                  );
                })
              ) : (
                <View className="items-center py-4">
                  <Text className="text-body text-text-secondary">
                    No care activities yet. You can add them from Home.
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* PETTO AI banner */}
          <View className="mx-5 mt-4">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Ask PETTO AI about ${petName}'s routine`}
              className="flex-row items-center rounded-card px-5 py-4 active:opacity-90"
              style={{ backgroundColor: colors.primaryWash }}
            >
              <View
                className="mr-3 h-10 w-10 items-center justify-center rounded-full"
                style={{ backgroundColor: withAlpha(colors.primary, 0.15) }}
              >
                <Ionicons name="sparkles" size={22} color={colors.primary} />
              </View>
              <View className="flex-1">
                <Text
                  className="font-bold"
                  style={{ fontSize: 15, color: colors.primary }}
                >
                  PETTO AI
                </Text>
                <Text
                  className="mt-0.5"
                  style={{ fontSize: 13, lineHeight: 18, color: colors.primary }}
                >
                  Ask PETTO anything about {petName}{"'"}s routine.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.primary} />
            </Pressable>
          </View>
        </ScrollView>

        {/* Bottom CTA */}
        <View className="px-5 pb-6">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Go to ${petName}'s home`}
            onPress={() => {
              router.dismissAll();
              router.replace("/(tabs)");
            }}
            className="flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
            style={{ height: 56 }}
          >
            <Ionicons name="home-outline" size={20} color={colors.onPrimary} />
            <Text className="text-button font-medium text-white">
              Go to {petName}{"'"}s home
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </ScreenBackground>
  );
}
