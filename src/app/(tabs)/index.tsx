import { Ionicons } from "@expo/vector-icons";
import { useUser } from "@clerk/expo";
import { Redirect, router } from "expo-router";
import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { GlassView } from "expo-glass-effect";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import {
  Gesture,
  GestureDetector,
} from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";
import { AddCareSheet } from "@/components/AddCareSheet";
import { AddPetSheet } from "@/components/AddPetSheet";
import { BottomSheet } from "@/components/BottomSheet";
import { ScreenBackground } from "@/components/ScreenBackground";
import { TabTransitionView } from "@/components/TabTransitionView";
import { useOnboarding } from "@/hooks/use-onboarding";
import { usePets } from "@/hooks/use-pets";
import { useActivePet } from "@/hooks/use-active-pet";
import { useOccurrences, useCareActions } from "@/hooks/use-care";
import { getPetImageUrl, getUserImageUrl } from "@/utils/imagekit";
import { CARE_TYPE_ICONS } from "@/server/care/types";
import type { CareType, ComputedOccurrence } from "@/server/care/types";

function formatTime(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const displayH = h % 12 || 12;
  return `${displayH}:${String(m).padStart(2, "0")} ${period}`;
}

function formatUpcomingDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (date.toDateString() === tomorrow.toDateString()) {
    return "Tomorrow";
  }

  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${days[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}`;
}

function getIconConfig(type: CareType) {
  return CARE_TYPE_ICONS[type] ?? CARE_TYPE_ICONS.custom;
}

const QUICK_ADD_PRESETS = [
  { type: "feeding" as CareType, label: "Feeding", icon: "restaurant" as const },
  { type: "exercise" as CareType, label: "Walk", icon: "footsteps" as const },
  { type: "medication" as CareType, label: "Medication", icon: "medkit" as const },
  { type: "appointment" as CareType, label: "Vet visit", icon: "calendar" as const },
];

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getTimelineDays() {
  const now = new Date();
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (i - 4));
    return {
      date: d,
      dateStr: toDateStr(d),
      day: DAY_LABELS[d.getDay()],
      dayNum: d.getDate(),
    };
  });
}

export default function HomeScreen() {
  const { user } = useUser();
  const { pets, loading, error, refetch, hasPets } = usePets();
  const { isCompleted: onboardingCompleted } = useOnboarding();
  const { activePetId, setActivePetId } = useActivePet();
  const [sheetVisible, setSheetVisible] = useState(false);
  const [addPetSheetVisible, setAddPetSheetVisible] = useState(false);
  const [actionSheetOcc, setActionSheetOcc] = useState<ComputedOccurrence | null>(null);
  const [selectedDate, setSelectedDateRaw] = useState(() => toDateStr(new Date()));
  const slideDirection = useRef<"left" | "right">("right");
  const setSelectedDate = useCallback((date: string) => {
    setSelectedDateRaw((prev) => {
      slideDirection.current = date > prev ? "right" : "left";
      return date;
    });
  }, []);
  const timelineDays = useMemo(() => getTimelineDays(), []);
  const todayStr = useMemo(() => toDateStr(new Date()), []);
  const [addCareVisible, setAddCareVisible] = useState(false);
  const [addCareType, setAddCareType] = useState<CareType>("feeding");

  const currentPet =
    pets.find((p) => p.id === activePetId) ?? pets[pets.length - 1] ?? null;

  const {
    overdue,
    today,
    upcoming,
    loading: careLoading,
    refetch: refetchCare,
  } = useOccurrences(currentPet?.id ?? null);

  const { completeOccurrence, skipOccurrence } = useCareActions();
  const [optimisticStatuses, setOptimisticStatuses] = useState<
    Map<string, "completed" | "skipped">
  >(new Map());

  const occKey = (occ: ComputedOccurrence) =>
    `${occ.planId}-${occ.date}-${occ.time}`;

  const applyOptimistic = (occ: ComputedOccurrence): ComputedOccurrence => {
    const status = optimisticStatuses.get(occKey(occ));
    return status ? { ...occ, status } : occ;
  };

  const handlePetSwitcherPress = useCallback(() => {
    setSheetVisible(true);
  }, []);

  const handleSelectPet = useCallback((petId: string) => {
    setActivePetId(petId);
    setOptimisticStatuses(new Map());
    setSelectedDate(toDateStr(new Date()));
    setSheetVisible(false);
  }, [setActivePetId]);

  const handleComplete = useCallback(
    async (occ: ComputedOccurrence) => {
      const key = occKey(occ);
      setOptimisticStatuses((prev) => new Map(prev).set(key, "completed"));
      try {
        await completeOccurrence(occ.planId, occ.date, occ.time);
        void refetchCare().then(() => {
          setOptimisticStatuses((prev) => {
            const next = new Map(prev);
            next.delete(key);
            return next;
          });
        });
      } catch {
        setOptimisticStatuses((prev) => {
          const next = new Map(prev);
          next.delete(key);
          return next;
        });
        Alert.alert("Error", "Failed to complete. Please try again.");
      }
    },
    [completeOccurrence, refetchCare],
  );

  const handleSkip = useCallback(
    async (occ: ComputedOccurrence) => {
      const key = occKey(occ);
      setOptimisticStatuses((prev) => new Map(prev).set(key, "skipped"));
      try {
        await skipOccurrence(occ.planId, occ.date, occ.time);
        void refetchCare().then(() => {
          setOptimisticStatuses((prev) => {
            const next = new Map(prev);
            next.delete(key);
            return next;
          });
        });
      } catch {
        setOptimisticStatuses((prev) => {
          const next = new Map(prev);
          next.delete(key);
          return next;
        });
        Alert.alert("Error", "Failed to skip. Please try again.");
      }
    },
    [skipOccurrence, refetchCare],
  );

  const handleQuickAdd = useCallback(
    (type: CareType) => {
      if (!currentPet) return;
      setAddCareType(type);
      setAddCareVisible(true);
    },
    [currentPet],
  );

  if (onboardingCompleted === null) {
    return (
      <ScreenBackground className="items-center justify-center">
        <ActivityIndicator size="large" color="#af674d" />
      </ScreenBackground>
    );
  }

  if (!onboardingCompleted) {
    return <Redirect href="/onboarding" />;
  }

  if (loading) {
    return (
      <ScreenBackground className="items-center justify-center">
        <ActivityIndicator size="large" color="#af674d" />
      </ScreenBackground>
    );
  }

  if (error === "provisioning") {
    return (
      <ScreenBackground className="items-center justify-center px-8">
        <Ionicons name="paw" size={48} color="#af674d" />
        <Text className="mt-4 text-h2 font-semibold text-text-primary">
          Setting up your account
        </Text>
        <Text className="mt-2 text-center text-body text-text-secondary">
          {"This usually takes just a moment."}
        </Text>
        <ActivityIndicator
          size="small"
          color="#af674d"
          style={{ marginTop: 24 }}
        />
        <Pressable
          accessibilityRole="button"
          onPress={refetch}
          className="mt-6 rounded-full bg-primary px-8 py-3 active:opacity-80"
        >
          <Text className="text-button font-semibold text-white">
            Try again
          </Text>
        </Pressable>
      </ScreenBackground>
    );
  }

  if (error) {
    return (
      <ScreenBackground className="items-center justify-center px-8">
        <Ionicons name="alert-circle-outline" size={48} color="#E36A5A" />
        <Text className="mt-4 text-h2 font-semibold text-text-primary">
          Something went wrong
        </Text>
        <Text className="mt-2 text-center text-body text-text-secondary">
          {error}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={refetch}
          className="mt-6 rounded-full bg-primary px-8 py-3 active:opacity-80"
        >
          <Text className="text-button font-semibold text-white">
            Try again
          </Text>
        </Pressable>
      </ScreenBackground>
    );
  }

  if (!hasPets) {
    return <Redirect href="/pet/new" />;
  }

  const allOccurrences = [...overdue, ...today, ...upcoming].map(applyOptimistic);
  const isToday = selectedDate === todayStr;
  const dateFiltered = allOccurrences.filter((o) => o.date === selectedDate);
  const visibleOverdue = isToday
    ? dateFiltered.filter((o) => o.status !== "completed" && o.status !== "skipped" && overdue.some((ov) => ov.planId === o.planId && ov.date === o.date && ov.time === o.time))
    : [];
  const visibleToday = isToday
    ? dateFiltered.filter((o) => !visibleOverdue.some((ov) => ov.planId === o.planId && ov.date === o.date && ov.time === o.time))
    : dateFiltered;
  const completedToday = visibleToday.filter((t) => t.status === "completed").length;
  const totalToday = visibleToday.length;
  const hasNoCarePlans = today.length === 0 && overdue.length === 0 && upcoming.length === 0 && !careLoading;

  return (
    <ScreenBackground>
      <TabTransitionView tabName="index">
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1" edges={["top"]}>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Pet Switcher Header */}
          <View className="flex-row items-center justify-between px-5 pb-4 pt-3">
            <View className="flex-1 flex-row items-center gap-3">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`View ${currentPet.name}'s profile`}
                onPress={() => router.push(`/pet/${currentPet.id}` as never)}
                className="active:opacity-70"
              >
                <View
                  className="h-12 w-12 items-center justify-center overflow-hidden rounded-full"
                  style={{ backgroundColor: "#F0C9B8" }}
                >
                  {currentPet.photoUrl ? (
                    <ImageWithSkeleton
                      source={{ uri: getPetImageUrl(currentPet.photoUrl, "thumbnail")! }}
                      style={{ width: 48, height: 48, borderRadius: 24 }}
                      contentFit="cover"
                    />
                  ) : (
                    <Ionicons name="paw" size={24} color="#af674d" />
                  )}
                </View>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Switch pet, current: ${currentPet.name}`}
                onPress={handlePetSwitcherPress}
                className="active:opacity-70"
              >
                <View className="flex-row items-center gap-1">
                  <Text className="text-h1 font-bold text-text-primary">
                    {currentPet.name}
                  </Text>
                  <Ionicons
                    name="chevron-down"
                    size={20}
                    color="#1F2937"
                  />
                </View>
                {[currentPet.species, currentPet.breed].filter(Boolean)
                  .length > 0 && (
                  <Text className="text-caption text-text-secondary">
                    {[currentPet.species, currentPet.breed]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                )}
              </Pressable>
            </View>
            <View className="flex-row items-center gap-2">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Notifications"
                className="active:opacity-70"
              >
                <GlassView
                  glassEffectStyle="regular"
                  style={{
                    height: 40,
                    width: 40,
                    borderRadius: 20,
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                  }}
                >
                  <Ionicons
                    name="notifications-outline"
                    size={22}
                    color="#6B7280"
                  />
                </GlassView>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Profile"
                onPress={() => router.push("/profile")}
                className="active:opacity-70"
              >
                <View
                  className="h-10 w-10 items-center justify-center overflow-hidden rounded-full"
                  style={{ backgroundColor: "#F0C9B8" }}
                >
                  {user?.imageUrl ? (
                    <Image
                      source={{ uri: getUserImageUrl(user.imageUrl, "small") ?? user.imageUrl }}
                      style={{ width: 40, height: 40, borderRadius: 20 }}
                    />
                  ) : (
                    <Ionicons name="person" size={20} color="#af674d" />
                  )}
                </View>
              </Pressable>
            </View>
          </View>

          {/* Date Timeline */}
          {!careLoading && !hasNoCarePlans && (
            <View className="mb-3 mt-1">
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}
              >
                {timelineDays.map((wd) => {
                  const isSelected = wd.dateStr === selectedDate;
                  const isTodayCell = wd.dateStr === todayStr;
                  const showTodayLabel = isTodayCell && !isToday;
                  return (
                    <Pressable
                      key={wd.dateStr}
                      accessibilityRole="button"
                      accessibilityLabel={`${showTodayLabel ? "Today" : wd.day} ${wd.dayNum}`}
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => setSelectedDate(wd.dateStr)}
                      className="items-center"
                    >
                      <View
                        className="items-center justify-center"
                        style={{
                          width: 44,
                          height: 56,
                          borderRadius: 14,
                          backgroundColor: isSelected ? "#af674d" : "#F6F4EE",
                        }}
                      >
                        <Text
                          style={{
                            fontSize: showTodayLabel ? 10 : 12,
                            fontWeight: showTodayLabel ? "700" : "500",
                            color: isSelected ? "rgba(255,255,255,0.85)" : showTodayLabel ? "#af674d" : "#9CA3AF",
                          }}
                        >
                          {showTodayLabel ? "Today" : wd.day}
                        </Text>
                        <Text
                          style={{
                            fontSize: 16,
                            fontWeight: "700",
                            color: isSelected ? "#FFFFFF" : isTodayCell ? "#1F2937" : "#6B7280",
                            marginTop: 2,
                          }}
                        >
                          {wd.dayNum}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          <Animated.View key={currentPet.id} entering={FadeIn.duration(200)}>
          <Animated.View
            key={selectedDate}
            entering={() => {
              "worklet";
              const offset = slideDirection.current === "right" ? 50 : -50;
              return {
                initialValues: { transform: [{ translateX: offset }], opacity: 0 },
                animations: {
                  transform: [{ translateX: withTiming(0, { duration: 180, easing: Easing.out(Easing.cubic) }) }],
                  opacity: withTiming(1, { duration: 120 }),
                },
              };
            }}
          >
          {careLoading ? (
            <View className="items-center py-16">
              <ActivityIndicator size="large" color="#af674d" />
            </View>
          ) : hasNoCarePlans ? (
            /* Empty state */
            <View className="items-center px-8 py-12">
              <View
                className="h-20 w-20 items-center justify-center rounded-full"
                style={{ backgroundColor: "#F0C9B8" }}
              >
                <Ionicons name="calendar-outline" size={40} color="#af674d" />
              </View>
              <Text className="mt-5 text-h2 font-semibold text-text-primary">
                Nothing planned yet
              </Text>
              <Text className="mt-2 text-center text-body text-text-secondary">
                Add your first care activity for {currentPet.name}.
              </Text>
              <View className="mt-6 flex-row flex-wrap justify-center gap-2">
                {QUICK_ADD_PRESETS.map((preset) => (
                  <Pressable
                    key={preset.type}
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${preset.label}`}
                    onPress={() => handleQuickAdd(preset.type)}
                    className="flex-row items-center gap-1.5 rounded-full px-4 py-2.5 active:opacity-80"
                    style={{
                      backgroundColor: "#FFFFFF",
                      borderWidth: 1,
                      borderColor: "#F0C9B8",
                    }}
                  >
                    <Ionicons name={preset.icon} size={16} color="#af674d" />
                    <Text className="text-caption font-semibold" style={{ color: "#af674d" }}>
                      {preset.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : (
            <>
              {/* Overdue Section */}
              {visibleOverdue.length > 0 && (
                <Animated.View layout={LinearTransition.duration(250)} className="px-5 pt-2">
                  <View className="mb-3 flex-row items-center justify-between">
                    <Text
                      className="text-h3 font-semibold"
                      style={{ color: "#C0392B" }}
                    >
                      Overdue
                    </Text>
                    <Text className="text-body text-text-secondary">
                      {visibleOverdue.length}
                    </Text>
                  </View>
                  {visibleOverdue.map((occ) => (
                    <Animated.View
                      key={`${occ.planId}-${occ.date}-${occ.time}`}
                      exiting={FadeOut.duration(200)}
                      layout={LinearTransition.duration(250)}
                    >
                      <OccurrenceRow
                        occurrence={occ}
                        variant="overdue"
                        onComplete={() => handleComplete(occ)}
                        onSkip={() => handleSkip(occ)}
                        onRowPress={() => setActionSheetOcc(occ)}
                      />
                    </Animated.View>
                  ))}
                </Animated.View>
              )}

              {/* Activities Section */}
              <Animated.View layout={LinearTransition.duration(250)} className="px-5 pt-5">
                <View className="mb-3">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-h3 font-semibold text-text-primary">
                      {isToday ? "Today" : formatUpcomingDate(selectedDate)}
                    </Text>
                    <Text className="text-body text-text-secondary">
                      {completedToday} of {totalToday} done
                    </Text>
                  </View>
                  {totalToday > 0 && (
                    <View
                      className="mt-2 overflow-hidden rounded-full"
                      style={{ height: 6, backgroundColor: "#E8E4DF" }}
                    >
                      <View
                        className="h-full rounded-full"
                        style={{
                          width: `${(completedToday / totalToday) * 100}%`,
                          backgroundColor: "#6B8F71",
                        }}
                      />
                    </View>
                  )}
                </View>
                {totalToday === 0 ? (
                  <Animated.View
                    entering={FadeIn.duration(300)}
                    className="items-center rounded-card bg-white px-4 py-6"
                    style={{
                      shadowColor: "#000",
                      shadowOffset: { width: 0, height: 1 },
                      shadowOpacity: 0.04,
                      shadowRadius: 3,
                      elevation: 1,
                    }}
                  >
                    <Ionicons name={isToday ? "checkmark-circle" : "calendar-outline"} size={32} color={isToday ? "#6B8F71" : "#D1D5DB"} />
                    <Text className="mt-2 text-body font-medium text-text-secondary">
                      {isToday ? "All done for today!" : "No activities for this day"}
                    </Text>
                  </Animated.View>
                ) : (
                  visibleToday.map((occ) => (
                    <Animated.View
                      key={`${occ.planId}-${occ.date}-${occ.time}`}
                      exiting={FadeOut.duration(200)}
                      layout={LinearTransition.duration(250)}
                    >
                      <OccurrenceRow
                        occurrence={occ}
                        variant="today"
                        onComplete={() => handleComplete(occ)}
                        onSkip={() => handleSkip(occ)}
                        onRowPress={() =>
                          occ.status !== "completed" ? setActionSheetOcc(occ) : undefined
                        }
                      />
                    </Animated.View>
                  ))
                )}
              </Animated.View>

            </>
          )}
          </Animated.View>
          </Animated.View>
        </ScrollView>
      </SafeAreaView>

      {/* Pet Switcher Bottom Sheet */}
      <BottomSheet visible={sheetVisible} onClose={() => setSheetVisible(false)}>
        <View className="px-5 pb-2">
          <Text className="mb-4 text-h2 font-bold text-text-primary">
            Your pets
          </Text>
          {pets.map((pet) => {
            const isActive = pet.id === currentPet.id;
            const subtitle = [pet.species, pet.breed]
              .filter(Boolean)
              .join(" · ");

            return (
              <Pressable
                key={pet.id}
                accessibilityRole="button"
                accessibilityLabel={`Select ${pet.name}`}
                accessibilityState={{ selected: isActive }}
                onPress={() => handleSelectPet(pet.id)}
                className="mb-2 flex-row items-center rounded-card px-4 py-3.5 active:opacity-90"
                style={{
                  backgroundColor: isActive ? "#FDF0ED" : "#FFFFFF",
                  borderWidth: isActive ? 1.5 : 1,
                  borderColor: isActive ? "#af674d" : "#F3F2EF",
                }}
              >
                <View
                  className="items-center justify-center overflow-hidden rounded-full"
                  style={{
                    width: 44,
                    height: 44,
                    backgroundColor: isActive ? "#F0C9B8" : "#F6F4EE",
                  }}
                >
                  {pet.photoUrl ? (
                    <ImageWithSkeleton
                      source={{ uri: getPetImageUrl(pet.photoUrl, "thumbnail")! }}
                      style={{ width: 44, height: 44, borderRadius: 22 }}
                      contentFit="cover"
                    />
                  ) : (
                    <Ionicons
                      name="paw"
                      size={22}
                      color={isActive ? "#af674d" : "#9CA3AF"}
                    />
                  )}
                </View>
                <View className="ml-3 flex-1">
                  <Text className="text-h3 font-semibold text-text-primary">
                    {pet.name}
                  </Text>
                  {subtitle ? (
                    <Text className="mt-0.5 text-caption text-text-secondary">
                      {subtitle}
                    </Text>
                  ) : null}
                </View>
                {isActive && (
                  <Ionicons name="checkmark-circle" size={24} color="#af674d" />
                )}
              </Pressable>
            );
          })}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add a new pet"
            onPress={() => {
              setSheetVisible(false);
              setTimeout(() => setAddPetSheetVisible(true), 400);
            }}
            className="mt-1 flex-row items-center rounded-card px-4 py-3.5 active:opacity-90"
            style={{
              borderWidth: 1.5,
              borderColor: "#F0C9B8",
              borderStyle: "dashed",
              backgroundColor: "#FFFCFA",
            }}
          >
            <View
              className="items-center justify-center rounded-full"
              style={{
                width: 44,
                height: 44,
                backgroundColor: "#FDF0ED",
              }}
            >
              <Ionicons name="add" size={24} color="#af674d" />
            </View>
            <View className="ml-3 flex-1">
              <Text className="text-h3 font-semibold text-primary">
                Add a new pet
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#af674d" />
          </Pressable>
        </View>
      </BottomSheet>

      {/* Action Sheet for occurrence */}
      <BottomSheet
        visible={!!actionSheetOcc}
        onClose={() => setActionSheetOcc(null)}
      >
        {actionSheetOcc && (
          <View className="px-5 pb-4">
            <Text className="mb-1 text-h2 font-bold text-text-primary">
              {actionSheetOcc.title}
            </Text>
            <Text className="mb-5 text-body text-text-secondary">
              {formatTime(actionSheetOcc.time)}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const occ = actionSheetOcc;
                setActionSheetOcc(null);
                void handleComplete(occ);
              }}
              className="mb-2 flex-row items-center rounded-card bg-white px-4 py-3.5"
              style={{ borderWidth: 1, borderColor: "#E5E7EB" }}
            >
              <View
                className="mr-3 h-8 w-8 items-center justify-center rounded-full"
                style={{ backgroundColor: "#E6F4EA" }}
              >
                <Ionicons name="checkmark" size={18} color="#6B8F71" />
              </View>
              <Text className="text-body font-medium text-text-primary">
                Complete
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const occ = actionSheetOcc;
                setActionSheetOcc(null);
                void handleSkip(occ);
              }}
              className="mb-2 flex-row items-center rounded-card bg-white px-4 py-3.5"
              style={{ borderWidth: 1, borderColor: "#E5E7EB" }}
            >
              <View
                className="mr-3 h-8 w-8 items-center justify-center rounded-full"
                style={{ backgroundColor: "#F6F4EE" }}
              >
                <Ionicons name="close" size={18} color="#6B7280" />
              </View>
              <Text className="text-body font-medium text-text-primary">
                Skip
              </Text>
            </Pressable>
          </View>
        )}
      </BottomSheet>

      {currentPet && (
        <AddCareSheet
          visible={addCareVisible}
          onClose={() => setAddCareVisible(false)}
          petId={currentPet.id}
          preselectedType={addCareType}
          onCreated={refetchCare}
        />
      )}

      <AddPetSheet
        visible={addPetSheetVisible}
        onClose={() => setAddPetSheetVisible(false)}
        onPetCreated={refetch}
      />
      </TabTransitionView>
    </ScreenBackground>
  );
}

const SWIPE_BUTTON_WIDTH = 72;
const SWIPE_THRESHOLD = SWIPE_BUTTON_WIDTH * 3;

function OccurrenceRow({
  occurrence,
  variant,
  onComplete,
  onSkip,
  onRowPress,
}: {
  occurrence: ComputedOccurrence;
  variant: "overdue" | "today";
  onComplete: () => void;
  onSkip: () => void;
  onRowPress: () => void;
}) {
  "use no memo";
  const iconConfig = getIconConfig(occurrence.type);
  const isDone = occurrence.status === "completed";
  const isSkipped = occurrence.status === "skipped";
  const acted = isDone || isSkipped;

  const rowOpacity = useSharedValue(acted ? 0.5 : 1);
  const checkProgress = useSharedValue(isDone ? 1 : 0);
  const checkScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const startX = useSharedValue(0);

  useEffect(() => {
    if (isDone && checkProgress.value === 0) {
      checkProgress.value = withTiming(1, { duration: 150 });
      checkScale.value = withSequence(
        withSpring(1.25, { damping: 8, stiffness: 400 }),
        withSpring(1, { damping: 12, stiffness: 300 }),
      );
      rowOpacity.value = withTiming(0.5, { duration: 200 });
    }
    if (isSkipped) {
      rowOpacity.value = withTiming(0.5, { duration: 200 });
    }
  }, [isDone, isSkipped, checkProgress, checkScale, rowOpacity]);

  const handleCirclePress = useCallback(() => {
    if (acted) return;
    checkProgress.value = withTiming(1, { duration: 150 });
    checkScale.value = withSequence(
      withSpring(1.25, { damping: 8, stiffness: 400 }),
      withSpring(1, { damping: 12, stiffness: 300 }),
    );
    rowOpacity.value = withTiming(0.5, { duration: 200 });
    onComplete();
  }, [acted, onComplete, checkProgress, checkScale, rowOpacity]);

  const closeSwipe = useCallback(() => {
    translateX.value = withTiming(0, { duration: 250 });
  }, [translateX]);

  const handleSwipeComplete = useCallback(() => {
    closeSwipe();
    setTimeout(onComplete, 200);
  }, [closeSwipe, onComplete]);

  const handleSwipeSkip = useCallback(() => {
    closeSwipe();
    setTimeout(onSkip, 200);
  }, [closeSwipe, onSkip]);

  const handleSwipeModify = useCallback(() => {
    closeSwipe();
    setTimeout(onRowPress, 200);
  }, [closeSwipe, onRowPress]);

  const panGesture = Gesture.Pan()
    .activeOffsetX([-15, 15])
    .failOffsetY([-10, 10])
    .enabled(!acted)
    .onStart(() => {
      startX.value = translateX.value;
    })
    .onUpdate((e) => {
      const next = startX.value + e.translationX;
      translateX.value = Math.max(-SWIPE_THRESHOLD, Math.min(0, next));
    })
    .onEnd(() => {
      if (translateX.value < -SWIPE_THRESHOLD * 0.4) {
        translateX.value = withTiming(-SWIPE_THRESHOLD, { duration: 200 });
      } else {
        translateX.value = withTiming(0, { duration: 200 });
      }
    });

  const rowAnimStyle = useAnimatedStyle(() => ({
    opacity: rowOpacity.value,
  }));

  const slideStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const actionsOpacity = useAnimatedStyle(() => ({
    opacity: translateX.value < -10 ? 1 : 0,
  }));

  const checkAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkScale.value }],
  }));

  const checkBgStyle = useAnimatedStyle(() => ({
    backgroundColor: `rgba(107, 143, 113, ${checkProgress.value})`,
    borderWidth: 2 * (1 - checkProgress.value),
    borderColor: "#D1D5DB",
  }));

  const checkIconStyle = useAnimatedStyle(() => ({
    opacity: checkProgress.value,
  }));

  const cardBg =
    variant === "overdue"
      ? { backgroundColor: "#FDF0ED" }
      : {
          backgroundColor: "#FFFFFF",
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.04,
          shadowRadius: 3,
          elevation: 1,
        };

  return (
    <Animated.View style={rowAnimStyle} className="mb-2">
      <View style={{ position: "relative", overflow: "hidden", borderRadius: 16, backgroundColor: "#6B8F71" }}>
        {/* Action buttons behind the card — fixed width, revealed by the sliding card */}
        <Animated.View
          style={[
            actionsOpacity,
            {
              position: "absolute",
              right: 0,
              top: 0,
              bottom: 0,
              width: SWIPE_THRESHOLD,
              flexDirection: "row",
              borderTopRightRadius: 16,
              borderBottomRightRadius: 16,
              overflow: "hidden",
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Complete"
            onPress={handleSwipeComplete}
            style={{
              width: SWIPE_BUTTON_WIDTH,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#6B8F71",
            }}
          >
            <Ionicons name="checkmark-circle" size={22} color="#FFFFFF" />
            <Text style={{ color: "#FFFFFF", fontSize: 10, fontWeight: "600", marginTop: 2 }}>
              Done
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Skip"
            onPress={handleSwipeSkip}
            style={{
              width: SWIPE_BUTTON_WIDTH,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#9CA3AF",
            }}
          >
            <Ionicons name="close-circle" size={22} color="#FFFFFF" />
            <Text style={{ color: "#FFFFFF", fontSize: 10, fontWeight: "600", marginTop: 2 }}>
              Skip
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Modify"
            onPress={handleSwipeModify}
            style={{
              width: SWIPE_BUTTON_WIDTH,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#E8965A",
            }}
          >
            <Ionicons name="create" size={22} color="#FFFFFF" />
            <Text style={{ color: "#FFFFFF", fontSize: 10, fontWeight: "600", marginTop: 2 }}>
              Edit
            </Text>
          </Pressable>
        </Animated.View>

        {/* Swipeable card content */}
        <GestureDetector gesture={panGesture}>
          <Animated.View
            style={[slideStyle, cardBg, { borderRadius: 16 }]}
            className="flex-row items-center px-4 py-3.5"
          >
            <Pressable
              accessibilityRole="button"
              onPress={acted ? undefined : onRowPress}
              className="flex-1 flex-row items-center"
            >
              <View
                className="mr-3 h-10 w-10 items-center justify-center rounded-full"
                style={{ backgroundColor: iconConfig.iconBg }}
              >
                <Ionicons
                  name={iconConfig.icon as keyof typeof Ionicons.glyphMap}
                  size={20}
                  color={iconConfig.iconColor}
                />
              </View>
              <View className="flex-1">
                <Text
                  className="text-body font-medium text-text-primary"
                  style={isDone ? { textDecorationLine: "line-through" } : undefined}
                >
                  {occurrence.title}
                </Text>
                <Text className="text-caption text-text-secondary">
                  {formatTime(occurrence.time)}
                  {isSkipped ? " · Skipped" : ""}
                </Text>
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isDone ? "Completed" : "Mark as complete"}
              onPress={handleCirclePress}
              hitSlop={8}
            >
              <Animated.View
                className="h-7 w-7 items-center justify-center rounded-full"
                style={[checkAnimStyle, checkBgStyle]}
              >
                <Animated.View style={checkIconStyle}>
                  <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                </Animated.View>
              </Animated.View>
            </Pressable>
          </Animated.View>
        </GestureDetector>
      </View>
    </Animated.View>
  );
}
