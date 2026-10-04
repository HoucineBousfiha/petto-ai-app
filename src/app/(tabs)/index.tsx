import { AddCareSheet } from "@/components/AddCareSheet";
import { AddPetSheet } from "@/components/AddPetSheet";
import { BottomSheet } from "@/components/BottomSheet";
import { CareActivitySkeleton } from "@/components/CareActivitySkeleton";
import { DatePickerSheet } from "@/components/DatePickerSheet";
import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { MenuSheet } from "@/components/MenuSheet";
import { ScreenBackground } from "@/components/ScreenBackground";
import { TabTransitionView } from "@/components/TabTransitionView";
import { useActivePet } from "@/hooks/use-active-pet";
import { useCareActions, useOccurrences } from "@/hooks/use-care";
import { clearCareFocus, useCareFocus } from "@/hooks/use-care-focus";
import { useOnboarding } from "@/hooks/use-onboarding";
import { usePets } from "@/hooks/use-pets";
import type { CareType, ComputedOccurrence } from "@/server/care/types";
import { CARE_TYPE_ICONS } from "@/server/care/types";
import { getPetImageUrl } from "@/utils/imagekit";
import { Ionicons } from "@expo/vector-icons";
import { GlassView } from "expo-glass-effect";
import { Redirect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import {
  Gesture,
  GestureDetector,
} from "react-native-gesture-handler";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

function formatTime(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const displayH = h % 12 || 12;
  return `${displayH}:${String(m).padStart(2, "0")} ${period}`;
}

const TIME_PERIODS = {
  morning: { label: "Morning", icon: "partly-sunny-outline" as const, color: "#b0a79f" },
  afternoon: { label: "Afternoon", icon: "sunny-outline" as const, color: "#b0a79f" },
  evening: { label: "Evening", icon: "moon-outline" as const, color: "#b0a79f" },
} as const;

type TimePeriod = keyof typeof TIME_PERIODS;

function getTimePeriod(time: string): TimePeriod {
  const hour = parseInt(time.split(":")[0], 10);
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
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

const TYPE_FILTER_OPTIONS: {
  type: CareType;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { type: "feeding", label: "Feeding", icon: "restaurant-outline" },
  { type: "medication", label: "Medication", icon: "medkit-outline" },
  { type: "exercise", label: "Exercise", icon: "footsteps-outline" },
  { type: "grooming", label: "Grooming", icon: "brush-outline" },
  { type: "appointment", label: "Appointment", icon: "calendar-outline" },
  { type: "custom", label: "Custom", icon: "ellipsis-horizontal" },
];

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getTimelineDays() {
  const now = new Date();
  return Array.from({ length: 4 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    return {
      date: d,
      dateStr: toDateStr(d),
      day: DAY_LABELS[d.getDay()],
      dayNum: d.getDate(),
    };
  });
}

export default function HomeScreen() {
  const { pets, loading, error, refetch, hasPets } = usePets();
  const { isCompleted: onboardingCompleted } = useOnboarding();
  const { activePetId, setActivePetId } = useActivePet();
  const [sheetVisible, setSheetVisible] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [addPetSheetVisible, setAddPetSheetVisible] = useState(false);
  const [actionSheetOcc, setActionSheetOcc] = useState<ComputedOccurrence | null>(null);
  const [selectedRange, setSelectedRangeRaw] = useState(() => {
    const t = toDateStr(new Date());
    return { from: t, to: t };
  });
  const selectedDate = selectedRange.from;
  const slideDirection = useRef<"left" | "right">("right");
  const setSelectedDate = useCallback((date: string) => {
    setSelectedRangeRaw((prev) => {
      slideDirection.current = date > prev.from ? "right" : "left";
      return { from: date, to: date };
    });
  }, []);
  const setSelectedRange = useCallback(
    (next: { from: string; to: string }) => {
      setSelectedRangeRaw((prev) => {
        slideDirection.current = next.from > prev.from ? "right" : "left";
        return next;
      });
    },
    [],
  );
  const timelineDays = useMemo(() => getTimelineDays(), []);
  const todayStr = useMemo(() => toDateStr(new Date()), []);
  const [addCareVisible, setAddCareVisible] = useState(false);
  const [addCareType, setAddCareType] = useState<CareType>("feeding");
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [typeFilters, setTypeFilters] = useState<Set<CareType>>(new Set());
  const toggleTypeFilter = useCallback((type: CareType) => {
    setTypeFilters((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  }, []);
  const clearTypeFilters = useCallback(() => {
    setTypeFilters(new Set());
  }, []);

  const addButtonVisible = useSharedValue(1);
  const lastScrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler((e) => {
    const { contentOffset, contentSize, layoutMeasurement } = e;
    const y = contentOffset.y;
    const maxScroll = Math.max(0, contentSize.height - layoutMeasurement.height);
    const canScroll = maxScroll > 20;
    const atBottom = canScroll && y >= maxScroll - 20;
    const scrollingDown = y - lastScrollY.value > 2;
    const scrollingUp = lastScrollY.value - y > 2;
    lastScrollY.value = y;

    let target = addButtonVisible.value;
    if (!canScroll || y <= 10) {
      target = 1;
    } else if (atBottom || scrollingDown) {
      target = 0;
    } else if (scrollingUp) {
      target = 1;
    }
    if (addButtonVisible.value !== target) {
      addButtonVisible.value = withTiming(target, {
        duration: 110,
        easing: Easing.out(Easing.cubic),
      });
    }
  });
  const addButtonStyle = useAnimatedStyle(() => ({
    opacity: addButtonVisible.value,
    transform: [
      {
        translateY: (1 - addButtonVisible.value) * 140,
      },
    ],
  }));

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

  // A tapped reminder lands here: switch to its pet and day, then open its sheet.
  const careFocus = useCareFocus();
  useEffect(() => {
    if (!careFocus || loading) return;
    if (!pets.some((p) => p.id === careFocus.petId)) {
      clearCareFocus();
      return;
    }
    if (currentPet?.id !== careFocus.petId) {
      setActivePetId(careFocus.petId);
      return;
    }

    let cancelled = false;
    void refetchCare().then((fresh) => {
      if (cancelled) return;
      setTypeFilters(new Set());
      setSelectedDate(careFocus.occurrenceDate);
      const occurrence = fresh
        ? [...fresh.overdue, ...fresh.today, ...fresh.upcoming].find(
            (o) =>
              o.planId === careFocus.planId &&
              o.date === careFocus.occurrenceDate &&
              o.time === careFocus.occurrenceTime,
          )
        : undefined;
      if (occurrence && occurrence.status !== "completed" && occurrence.status !== "skipped") {
        setActionSheetOcc(occurrence);
      }
      clearCareFocus();
    });
    return () => {
      cancelled = true;
    };
  }, [careFocus, loading, pets, currentPet?.id, setActivePetId, refetchCare, setSelectedDate]);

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

  const hasTypeFilter = typeFilters.size > 0;
  const allOccurrences = [...overdue, ...today, ...upcoming]
    .map(applyOptimistic)
    .filter((o) => !hasTypeFilter || typeFilters.has(o.type));
  const isRange = selectedRange.from !== selectedRange.to;
  const isToday =
    !isRange && selectedRange.from === todayStr;
  const dateFiltered = allOccurrences.filter(
    (o) => o.date >= selectedRange.from && o.date <= selectedRange.to,
  );
  const visibleOverdue = isToday
    ? dateFiltered.filter((o) => o.status !== "completed" && o.status !== "skipped" && overdue.some((ov) => ov.planId === o.planId && ov.date === o.date && ov.time === o.time))
    : [];
  const visibleToday = isToday
    ? dateFiltered.filter((o) => !visibleOverdue.some((ov) => ov.planId === o.planId && ov.date === o.date && ov.time === o.time))
    : dateFiltered;
  const completedToday = visibleToday.filter((t) => t.status === "completed").length;
  const totalToday = visibleToday.length;
  const hasNoCarePlans = today.length === 0 && overdue.length === 0 && upcoming.length === 0 && !careLoading;

  const groupedByPeriod: Record<TimePeriod, typeof visibleToday> = {
    morning: [],
    afternoon: [],
    evening: [],
  };
  for (const occ of visibleToday) {
    groupedByPeriod[getTimePeriod(occ.time)].push(occ);
  }
  const activePeriods = (["morning", "afternoon", "evening"] as const).filter(
    (p) => groupedByPeriod[p].length > 0,
  );

  const groupedByDay = isRange
    ? (() => {
        const map = new Map<string, typeof visibleToday>();
        for (const occ of visibleToday) {
          const list = map.get(occ.date) ?? [];
          list.push(occ);
          map.set(occ.date, list);
        }
        return Array.from(map.entries())
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([date, occs]) => {
            const periods: Record<TimePeriod, typeof visibleToday> = {
              morning: [],
              afternoon: [],
              evening: [],
            };
            for (const occ of occs) {
              periods[getTimePeriod(occ.time)].push(occ);
            }
            const active = (["morning", "afternoon", "evening"] as const).filter(
              (p) => periods[p].length > 0,
            );
            return { date, occs, periods, active };
          });
      })()
    : [];

  return (
    <ScreenBackground>
      <TabTransitionView tabName="index">
      <StatusBar style="dark" />
      <MenuSheet
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        activePet={currentPet}
      >
      <SafeAreaView className="flex-1" edges={["top"]}>
        <Animated.ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: 180 }}
          showsVerticalScrollIndicator={false}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
        >
          {/* Top Bar */}
          <View className="flex-row items-center justify-between px-5 pb-4 pt-3">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open menu"
              onPress={() => setMenuVisible(true)}
              hitSlop={10}
              className="active:opacity-70"
            >
              <Ionicons name="menu" size={28} color="#1F2937" />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Switch pet, current: ${currentPet.name}`}
              onPress={handlePetSwitcherPress}
              className="active:opacity-80"
            >
              <GlassView
                glassEffectStyle="regular"
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingLeft: 6,
                  paddingRight: 10,
                  paddingVertical: 5,
                  borderRadius: 999,
                  gap: 4,
                  overflow: "hidden",
                }}
              >
                {[
                  currentPet,
                  ...pets.filter((p) => p.id !== currentPet.id),
                ].map((pet) => {
                  const isActive = pet.id === currentPet.id;
                  const size = isActive ? 38 : 30;
                  return (
                    <View
                      key={pet.id}
                      className="items-center justify-center overflow-hidden rounded-full"
                      style={{
                        width: size,
                        height: size,
                        backgroundColor: "#F0C9B8",
                        borderWidth: isActive ? 2 : 0,
                        borderColor: isActive ? "#af674d" : undefined,
                        opacity: isActive ? 1 : 0.75,
                      }}
                    >
                      {pet.photoUrl ? (
                        <ImageWithSkeleton
                          source={{
                            uri: getPetImageUrl(pet.photoUrl, "thumbnail")!,
                          }}
                          style={{
                            width: size,
                            height: size,
                            borderRadius: size / 2,
                          }}
                          contentFit="cover"
                        />
                      ) : (
                        <Ionicons
                          name="paw"
                          size={Math.round(size * 0.5)}
                          color="#af674d"
                        />
                      )}
                    </View>
                  );
                })}
                <Ionicons
                  name="chevron-down"
                  size={16}
                  color="#6B7280"
                  style={{ marginLeft: 2 }}
                />
              </GlassView>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Notifications"
              hitSlop={10}
              className="active:opacity-70"
            >
              <View>
                <Ionicons
                  name="notifications-outline"
                  size={26}
                  color="#1F2937"
                />
                <View
                  className="absolute items-center justify-center rounded-full"
                  style={{
                    top: -4,
                    right: -4,
                    minWidth: 16,
                    height: 16,
                    paddingHorizontal: 4,
                    backgroundColor: "#E36A5A",
                    borderWidth: 1.5,
                    borderColor: "#FFFFFF",
                  }}
                >
                  <Text
                    style={{
                      color: "#FFFFFF",
                      fontSize: 10,
                      fontWeight: "700",
                      lineHeight: 12,
                    }}
                  >
                    2
                  </Text>
                </View>
              </View>
            </Pressable>
          </View>

          {/* Date Timeline */}
          {!careLoading && !hasNoCarePlans && (
            <View className="mb-3 mt-1 px-4" style={{ height: 60, position: "relative" }}>
              {isRange ? (
                <Animated.View
                  key="range-mode"
                  entering={FadeIn.duration(140)}
                  exiting={FadeOut.duration(90)}
                  className="flex-row items-center"
                  style={{ gap: 6, position: "absolute", left: 16, right: 16, top: 0, bottom: 0 }}
                >
                  <RangeEndpointBox
                    label="From"
                    dateStr={selectedRange.from}
                    onPress={() => setDatePickerVisible(true)}
                  />
                  <View className="items-center justify-center" style={{ width: 24 }}>
                    <Ionicons name="arrow-forward" size={16} color="#af674d" />
                  </View>
                  <RangeEndpointBox
                    label="To"
                    dateStr={selectedRange.to}
                    onPress={() => setDatePickerVisible(true)}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear range"
                    onPress={() => setSelectedDate(todayStr)}
                    hitSlop={8}
                    className="items-center justify-center active:opacity-70"
                    style={{
                      width: 40,
                      height: 60,
                      borderRadius: 14,
                      backgroundColor: "#fefaf5",
                      borderWidth: 1.5,
                      borderColor: "#b58371",
                    }}
                  >
                    <Ionicons name="close" size={18} color="#b58371" />
                  </Pressable>
                </Animated.View>
              ) : (
                <Animated.View
                  key="days-mode"
                  entering={FadeIn.duration(140)}
                  exiting={FadeOut.duration(90)}
                  className="flex-row items-center"
                  style={{ gap: 6, position: "absolute", left: 16, right: 16, top: 0, bottom: 0 }}
                >
                  {timelineDays.map((wd) => {
                    const isSelected = wd.dateStr === selectedDate;
                    const isTodayCell = wd.dateStr === todayStr;
                    return (
                      <Pressable
                        key={wd.dateStr}
                        accessibilityRole="button"
                        accessibilityLabel={`${isTodayCell ? "Today" : wd.day} ${wd.dayNum}`}
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => setSelectedDate(wd.dateStr)}
                        className="flex-1 items-center"
                      >
                        <View
                          className="w-full items-center justify-center"
                          style={{
                            height: 60,
                            borderRadius: 14,
                            backgroundColor: isSelected ? "#af674d" : "#fefaf5",
                          }}
                        >
                          <Text
                            style={{
                              fontSize: isTodayCell ? 11 : 12,
                              fontWeight: isTodayCell ? "700" : "500",
                              color: isSelected
                                ? "#FFFFFF"
                                : isTodayCell
                                  ? "#af674d"
                                  : "#9CA3AF",
                            }}
                          >
                            {isTodayCell ? "Today" : wd.day}
                          </Text>
                          <Text
                            style={{
                              fontSize: isTodayCell ? 12 : 15,
                              fontWeight: "700",
                              color: isSelected
                                ? "#FFFFFF"
                                : isTodayCell
                                  ? "#1F2937"
                                  : "#6B7280",
                              marginTop: 2,
                            }}
                          >
                            {isTodayCell ? `${wd.day}, ${wd.dayNum}` : wd.dayNum}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Open calendar"
                    onPress={() => setDatePickerVisible(true)}
                    className="items-center"
                    style={{ width: 68 }}
                  >
                    <View
                      className="w-full items-center justify-center"
                      style={{
                        height: 60,
                        borderRadius: 14,
                        backgroundColor: "#fefaf5",
                        borderWidth: 1.5,
                        borderColor: "#b58371",
                      }}
                    >
                      <Ionicons
                        name="calendar-outline"
                        size={18}
                        color="#b58371"
                      />
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: "700",
                          color: "#b58371",
                          marginTop: 2,
                        }}
                      >
                        Calendar
                      </Text>
                    </View>
                  </Pressable>
                </Animated.View>
              )}
            </View>
          )}

          {/* Care Type Filters */}
          {!careLoading && !hasNoCarePlans && (
            <View className="mb-1 mt-1">
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
              >
                {TYPE_FILTER_OPTIONS.map((opt) => {
                  const selected = typeFilters.has(opt.type);
                  return (
                    <Pressable
                      key={opt.type}
                      accessibilityRole="button"
                      accessibilityLabel={`Filter by ${opt.label}`}
                      accessibilityState={{ selected }}
                      onPress={() => toggleTypeFilter(opt.type)}
                      className="flex-row items-center gap-1.5 rounded-full active:opacity-80"
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        backgroundColor: selected ? "#af674d" : "#fefaf5",
                        borderWidth: 1,
                        borderColor: selected ? "#af674d" : "#E8E4DF",
                      }}
                    >
                      <Ionicons
                        name={opt.icon}
                        size={14}
                        color={selected ? "#FFFFFF" : "#af674d"}
                      />
                      <Text
                        className="text-caption"
                        style={{
                          color: selected ? "#FFFFFF" : "#6B7280",
                          fontWeight: "500",
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
                {hasTypeFilter && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear all filters"
                    onPress={clearTypeFilters}
                    className="flex-row items-center gap-1 rounded-full active:opacity-80"
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      backgroundColor: "#FFFFFF",
                      borderWidth: 1,
                      borderColor: "#E36A5A",
                    }}
                  >
                    <Ionicons name="close-circle" size={14} color="#E36A5A" />
                    <Text
                      className="text-caption font-semibold"
                      style={{ color: "#E36A5A" }}
                    >
                      Clear
                    </Text>
                  </Pressable>
                )}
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
            <View className="px-5 pt-5">
              <CareActivitySkeleton count={4} variant="home" />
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
                {!isRange && (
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
                )}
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
                ) : isRange ? (
                  groupedByDay.map((dayGroup, dayIdx) => {
                    const dayCompleted = dayGroup.occs.filter(
                      (t) => t.status === "completed",
                    ).length;
                    const dayTotal = dayGroup.occs.length;
                    return (
                    <View
                      key={dayGroup.date}
                      style={dayIdx > 0 ? { marginTop: 24 } : undefined}
                    >
                      <View className="mb-3">
                        <View className="flex-row items-center justify-between">
                          <Text className="text-h3 font-semibold text-text-primary">
                            {dayGroup.date === todayStr
                              ? "Today"
                              : formatUpcomingDate(dayGroup.date)}
                          </Text>
                          <Text className="text-body text-text-secondary">
                            {dayCompleted} of {dayTotal} done
                          </Text>
                        </View>
                        {dayTotal > 0 && (
                          <View
                            className="mt-2 overflow-hidden rounded-full"
                            style={{ height: 6, backgroundColor: "#E8E4DF" }}
                          >
                            <View
                              className="h-full rounded-full"
                              style={{
                                width: `${(dayCompleted / dayTotal) * 100}%`,
                                backgroundColor: "#6B8F71",
                              }}
                            />
                          </View>
                        )}
                      </View>
                      {dayGroup.active.map((period, idx) => {
                        const config = TIME_PERIODS[period];
                        const occs = dayGroup.periods[period];
                        return (
                          <View
                            key={period}
                            style={idx > 0 ? { marginTop: 14 } : undefined}
                          >
                            <View className="mb-2 flex-row items-center gap-1.5">
                              <Ionicons
                                name={config.icon}
                                size={15}
                                color={config.color}
                              />
                              <Text
                                className="text-caption font-medium"
                                style={{ color: config.color }}
                              >
                                {config.label}
                              </Text>
                            </View>
                            {occs.map((occ) => (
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
                                    occ.status !== "completed"
                                      ? setActionSheetOcc(occ)
                                      : undefined
                                  }
                                />
                              </Animated.View>
                            ))}
                          </View>
                        );
                      })}
                    </View>
                    );
                  })
                ) : (
                  activePeriods.map((period, idx) => {
                    const config = TIME_PERIODS[period];
                    const occs = groupedByPeriod[period];
                    return (
                      <View key={period} style={idx > 0 ? { marginTop: 14 } : undefined}>
                        <View className="mb-2 flex-row items-center gap-1.5">
                          <Ionicons
                            name={config.icon}
                            size={15}
                            color={config.color}
                          />
                          <Text
                            className="text-caption font-medium"
                            style={{ color: config.color }}
                          >
                            {config.label}
                          </Text>
                        </View>
                        {occs.map((occ) => (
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
                        ))}
                      </View>
                    );
                  })
                )}
              </Animated.View>

            </>
          )}
          </Animated.View>
          </Animated.View>
        </Animated.ScrollView>

        <Animated.View
          pointerEvents="box-none"
          style={[
            addButtonStyle,
            {
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 90,
              alignItems: "center",
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add care activity"
            onPress={() => {
              setAddCareType("feeding");
              setAddCareVisible(true);
            }}
            className="flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
            style={{
              height: 48,
              paddingHorizontal: 24,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.15,
              shadowRadius: 12,
              elevation: 6,
            }}
          >
            <Ionicons name="add" size={20} color="#FFFFFF" />
            <Text className="text-button font-medium text-white">
              Add care activity
            </Text>
          </Pressable>
        </Animated.View>
      </SafeAreaView>
      </MenuSheet>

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

      <DatePickerSheet
        visible={datePickerVisible}
        onClose={() => setDatePickerVisible(false)}
        range={selectedRange}
        onSelect={setSelectedRange}
      />
      </TabTransitionView>
    </ScreenBackground>
  );
}

const RANGE_BOX_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function RangeEndpointBox({
  label,
  dateStr,
  onPress,
}: {
  label: string;
  dateStr: string;
  onPress: () => void;
}) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const dayName = DAY_LABELS[date.getDay()];
  const monthLabel = RANGE_BOX_MONTHS[m - 1];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} ${dateStr}`}
      onPress={onPress}
      className="flex-1 items-center active:opacity-80"
    >
      <View
        className="w-full items-center justify-center"
        style={{
          height: 60,
          borderRadius: 14,
          backgroundColor: "#af674d",
        }}
      >
        <Text style={{ fontSize: 10, fontWeight: "700", color: "rgba(255,255,255,0.85)" }}>
          {label}
        </Text>
        <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF", marginTop: 2 }}>
          {dayName}, {monthLabel} {d}
        </Text>
      </View>
    </Pressable>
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
