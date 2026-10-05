import { AddCareSheet } from "@/components/AddCareSheet";
import { AddPetSheet } from "@/components/AddPetSheet";
import { ANDROID_TAB_BAR_RADIUS } from "@/components/AndroidTabBar";
import { BottomSheet } from "@/components/BottomSheet";
import { CareActivityCard, type CareActivityStatus } from "@/components/CareActivityCard";
import { CareActivitySkeleton } from "@/components/CareActivitySkeleton";
import { DatePickerSheet } from "@/components/DatePickerSheet";
import { EditOccurrenceSheet } from "@/components/EditOccurrenceSheet";
import { ActionRow, SheetHeader } from "@/components/sheet";
import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { useMenu } from "@/components/MenuSheet";
import { ScreenBackground } from "@/components/ScreenBackground";
import { TabTransitionView } from "@/components/TabTransitionView";
import { useActivePet } from "@/hooks/use-active-pet";
import { useCareActions, useOccurrences } from "@/hooks/use-care";
import { clearCareFocus, useCareFocus } from "@/hooks/use-care-focus";
import { useNotifications } from "@/hooks/use-notifications";
import { useOnboarding } from "@/hooks/use-onboarding";
import { usePets } from "@/hooks/use-pets";
import type { CareType, ComputedOccurrence } from "@/server/care/types";
import { formatLeadTime } from "@/server/care/remind-before";
import { getPetImageUrl } from "@/utils/imagekit";
import { formatPetDetails, petTypeIcon } from "@/utils/pet-details";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { GlassView } from "expo-glass-effect";
import { Redirect, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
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
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

// The floating button sits just above the tab bar. On Android the screen runs
// under the custom bar's rounded top edge; on iOS it runs under the whole bar.
const ADD_BUTTON_BOTTOM = Platform.OS === "android" ? ANDROID_TAB_BAR_RADIUS + 16 : 90;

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

function formatDayHeading(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === tomorrow.toDateString()) {
    return "Tomorrow";
  }
  if (date.toDateString() === yesterday.toDateString()) {
    return "Yesterday";
  }

  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${days[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}`;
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

// Whole calendar days from dateStr back to todayStr (UTC math, so DST can't skew it).
function daysBefore(dateStr: string, todayStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [ty, tm, td] = todayStr.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(y, m - 1, d)) / 86_400_000);
}

function formatDaysAgo(days: number): string {
  if (days === 1) return "Yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  if (days < 365) return `${Math.floor(days / 30)} months ago`;
  const years = Math.floor(days / 365);
  return years === 1 ? "A year ago" : `${years} years ago`;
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
  const { openMenu } = useMenu();
  const [addPetSheetVisible, setAddPetSheetVisible] = useState(false);
  const [actionSheetOcc, setActionSheetOcc] = useState<ComputedOccurrence | null>(null);
  // Kept after the edit sheet closes, so it slides away with its content.
  const [editOcc, setEditOcc] = useState<ComputedOccurrence | null>(null);
  const [editVisible, setEditVisible] = useState(false);
  const openEdit = useCallback((occ: ComputedOccurrence) => {
    setEditOcc(occ);
    setEditVisible(true);
  }, []);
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

  const { completeOccurrence, skipOccurrence, deleteOccurrence } = useCareActions();
  const { unreadCount } = useNotifications();
  const hasUnreadNotifications = unreadCount > 0;
  const [optimisticStatuses, setOptimisticStatuses] = useState<
    Map<string, "completed" | "skipped">
  >(new Map());

  const occKey = (occ: ComputedOccurrence) =>
    `${occ.planId}-${occ.date}-${occ.time}`;

  const applyOptimistic = (occ: ComputedOccurrence): ComputedOccurrence => {
    const status = optimisticStatuses.get(occKey(occ));
    return status ? { ...occ, status } : occ;
  };

  // Deleted occurrences leave the list straight away, before the server confirms.
  const [deletedKeys, setDeletedKeys] = useState<Set<string>>(new Set());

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

  const handleDelete = useCallback(
    async (occ: ComputedOccurrence) => {
      const key = occKey(occ);
      const restore = () =>
        setDeletedKeys((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      setDeletedKeys((prev) => new Set(prev).add(key));
      try {
        await deleteOccurrence(occ.planId, occ.date, occ.time);
        void refetchCare().then(restore);
      } catch {
        restore();
        Alert.alert("Error", "Failed to delete. Please try again.");
      }
    },
    [deleteOccurrence, refetchCare],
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
      const occurrence = fresh
        ? [...fresh.overdue, ...fresh.today, ...fresh.upcoming].find(
            (o) =>
              o.planId === careFocus.planId &&
              o.date === careFocus.occurrenceDate &&
              o.time === careFocus.occurrenceTime,
          )
        : undefined;
      // The reminder names the occurrence's slot; an edit may have moved it to another day.
      setSelectedDate(occurrence?.dueDate ?? careFocus.occurrenceDate);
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
        <Ionicons name="hourglass-outline" size={48} color="#af674d" />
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

  const currentPetDetails = formatPetDetails(currentPet);
  const hasTypeFilter = typeFilters.size > 0;
  const allOccurrences = [...overdue, ...today, ...upcoming]
    .filter((o) => !deletedKeys.has(occKey(o)))
    .map(applyOptimistic)
    .filter((o) => !hasTypeFilter || typeFilters.has(o.type));
  const isRange = selectedRange.from !== selectedRange.to;
  const isToday =
    !isRange && selectedRange.from === todayStr;
  const isPastDay = !isRange && selectedDate < todayStr;
  const dateFiltered = allOccurrences.filter(
    (o) => o.dueDate >= selectedRange.from && o.dueDate <= selectedRange.to,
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
    groupedByPeriod[getTimePeriod(occ.dueTime)].push(occ);
  }
  const activePeriods = (["morning", "afternoon", "evening"] as const).filter(
    (p) => groupedByPeriod[p].length > 0,
  );

  const groupedByDay = isRange
    ? (() => {
        const map = new Map<string, typeof visibleToday>();
        for (const occ of visibleToday) {
          const list = map.get(occ.dueDate) ?? [];
          list.push(occ);
          map.set(occ.dueDate, list);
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
              periods[getTimePeriod(occ.dueTime)].push(occ);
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
      <SafeAreaView className="flex-1" edges={["top"]}>
        <Animated.ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: ADD_BUTTON_BOTTOM + 90 }}
          showsVerticalScrollIndicator={false}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
        >
          {/* Top Bar */}
          <View className="flex-row items-center justify-between px-5 pb-4 pt-3">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open menu"
              onPress={openMenu}
              hitSlop={10}
              className="active:opacity-70"
            >
              <Ionicons name="menu" size={28} color="#1F2937" />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Switch pet, current: ${[currentPet.name, currentPetDetails]
                .filter(Boolean)
                .join(", ")}`}
              onPress={handlePetSwitcherPress}
              className="mx-3 shrink active:opacity-80"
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
                    <Fragment key={pet.id}>
                    <View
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
                        <MaterialCommunityIcons
                          name={petTypeIcon(pet.species)}
                          size={Math.round(size * 0.5)}
                          color="#af674d"
                        />
                      )}
                    </View>
                    {isActive && (
                      <View className="ml-1 mr-1.5 max-w-[124px] shrink">
                        <Text
                          numberOfLines={1}
                          className="text-[14px] font-semibold leading-[18px] text-text-primary"
                        >
                          {pet.name}
                        </Text>
                        {!!currentPetDetails && (
                          <Text
                            numberOfLines={1}
                            className="text-[11px] leading-[14px] text-text-secondary"
                          >
                            {currentPetDetails}
                          </Text>
                        )}
                      </View>
                    )}
                    </Fragment>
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
              accessibilityLabel={
                hasUnreadNotifications ? "Notifications, unread" : "Notifications"
              }
              onPress={() => router.push("/notifications")}
              hitSlop={10}
              className="active:opacity-70"
            >
              <View>
                <Ionicons
                  name="notifications-outline"
                  size={26}
                  color="#1F2937"
                />
                {hasUnreadNotifications && (
                  <Animated.View
                    entering={FadeIn.duration(200)}
                    exiting={FadeOut.duration(150)}
                    className="absolute rounded-full"
                    style={{
                      top: 0,
                      right: 1,
                      width: 11,
                      height: 11,
                      backgroundColor: "#E36A5A",
                      borderWidth: 1.5,
                      borderColor: "#FFFFFF",
                    }}
                  />
                )}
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
              ) : isPastDay ? (
                /* A past day isn't in the strip, so say so instead of highlighting nothing. */
                <Animated.View
                  key="past-mode"
                  entering={FadeIn.duration(140)}
                  exiting={FadeOut.duration(90)}
                  className="absolute inset-x-4 inset-y-0 flex-row items-center gap-1.5"
                >
                  <PastDayBox
                    dateStr={selectedDate}
                    todayStr={todayStr}
                    onPress={() => setDatePickerVisible(true)}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Back to today"
                    onPress={() => setSelectedDate(todayStr)}
                    className="h-[60px] w-[76px] items-center justify-center rounded-[14px] bg-primary active:opacity-80"
                  >
                    <Ionicons name="today-outline" size={18} color="#FFFFFF" />
                    <Text className="mt-0.5 text-[11px] font-bold text-white">
                      Today
                    </Text>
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

          {/* Lists fade in when the pet or day changes. Android fades every layer of a
              card separately unless the list is composited first (only costs while fading). */}
          <Animated.View
            key={currentPet.id}
            entering={FadeIn.duration(200)}
            needsOffscreenAlphaCompositing
          >
          <Animated.View
            key={selectedDate}
            needsOffscreenAlphaCompositing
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
                      needsOffscreenAlphaCompositing
                    >
                      <OccurrenceRow
                        occurrence={occ}
                        variant="overdue"
                        onComplete={() => handleComplete(occ)}
                        onSkip={() => handleSkip(occ)}
                        onEdit={() => openEdit(occ)}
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
                        {isToday ? "Today" : formatDayHeading(selectedDate)}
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
                              : formatDayHeading(dayGroup.date)}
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
                                needsOffscreenAlphaCompositing
                              >
                                <OccurrenceRow
                                  occurrence={occ}
                                  variant="today"
                                  onComplete={() => handleComplete(occ)}
                                  onSkip={() => handleSkip(occ)}
                                  onEdit={() => openEdit(occ)}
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
                            needsOffscreenAlphaCompositing
                          >
                            <OccurrenceRow
                              occurrence={occ}
                              variant="today"
                              onComplete={() => handleComplete(occ)}
                              onSkip={() => handleSkip(occ)}
                              onEdit={() => openEdit(occ)}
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
              bottom: ADD_BUTTON_BOTTOM,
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
            {/* Explicit text style: with the Tailwind classes, Android measured this
                label at the default size, then drew it at 16 and clipped "activity". */}
            <Text
              numberOfLines={1}
              style={{ fontSize: 16, lineHeight: 20, fontWeight: "500", color: "#FFFFFF" }}
            >
              Add care activity
            </Text>
          </Pressable>
        </Animated.View>
      </SafeAreaView>

      {/* Pet Switcher Bottom Sheet */}
      <BottomSheet
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
        surface="cream"
      >
        <SheetHeader
          title="Your pets"
          subtitle="Choose who you're caring for"
          onClose={() => setSheetVisible(false)}
        />
        <View className="gap-2.5 px-4 pt-1">
          {pets.map((pet) => {
            const isActive = pet.id === currentPet.id;
            const subtitle = formatPetDetails(pet);
            return (
              <ActionRow
                key={pet.id}
                title={pet.name}
                description={subtitle || undefined}
                accessibilityLabel={`Select ${pet.name}`}
                selected={isActive}
                trailing="check"
                onPress={() => handleSelectPet(pet.id)}
                leading={
                  <View
                    className={`h-10 w-10 items-center justify-center overflow-hidden rounded-full ${
                      isActive ? "bg-primary-light" : "bg-surface"
                    }`}
                  >
                    {pet.photoUrl ? (
                      <ImageWithSkeleton
                        source={{ uri: getPetImageUrl(pet.photoUrl, "thumbnail")! }}
                        style={{ width: 40, height: 40, borderRadius: 20 }}
                        contentFit="cover"
                      />
                    ) : (
                      <MaterialCommunityIcons
                        name={petTypeIcon(pet.species)}
                        size={20}
                        color={isActive ? "#af674d" : "#9CA3AF"}
                      />
                    )}
                  </View>
                }
              />
            );
          })}
          <ActionRow
            dashed
            icon="plus"
            title="Add a new pet"
            onPress={() => {
              setSheetVisible(false);
              setTimeout(() => setAddPetSheetVisible(true), 400);
            }}
          />
        </View>
      </BottomSheet>

      {/* Action Sheet for occurrence */}
      <BottomSheet
        visible={!!actionSheetOcc}
        onClose={() => setActionSheetOcc(null)}
        surface="cream"
      >
        {actionSheetOcc && (
          <>
            <SheetHeader
              title={actionSheetOcc.title}
              subtitle={`${formatTime(actionSheetOcc.dueTime)}${
                !actionSheetOcc.remindersEnabled
                  ? " · No reminder"
                  : actionSheetOcc.remindBeforeMinutes && actionSheetOcc.status !== "snoozed"
                    ? ` · Heads-up ${formatLeadTime(actionSheetOcc.remindBeforeMinutes)} before`
                    : ""
              }`}
              onClose={() => setActionSheetOcc(null)}
            />
            <View className="gap-2.5 px-4 pt-1">
              <ActionRow
                icon="check"
                iconBg="#E6F4EA"
                iconColor="#6B8F71"
                title="Complete"
                description="Mark it as done"
                onPress={() => {
                  const occ = actionSheetOcc;
                  setActionSheetOcc(null);
                  void handleComplete(occ);
                }}
              />
              <ActionRow
                icon="close"
                iconBg="#F6F4EE"
                iconColor="#6B7280"
                title="Skip"
                description="Skip it this time"
                onPress={() => {
                  const occ = actionSheetOcc;
                  setActionSheetOcc(null);
                  void handleSkip(occ);
                }}
              />
              <ActionRow
                icon="pencil-outline"
                title="Edit"
                description="Change the time or reminder, or delete it"
                onPress={() => {
                  const occ = actionSheetOcc;
                  setActionSheetOcc(null);
                  // Opens once this sheet has slid away.
                  setTimeout(() => openEdit(occ), 400);
                }}
              />
            </View>
          </>
        )}
      </BottomSheet>

      <EditOccurrenceSheet
        visible={editVisible}
        occurrence={editOcc}
        petName={currentPet.name}
        onClose={() => setEditVisible(false)}
        onSaved={refetchCare}
        onDelete={handleDelete}
      />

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

function PastDayBox({
  dateStr,
  todayStr,
  onPress,
}: {
  dateStr: string;
  todayStr: string;
  onPress: () => void;
}) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const sameYear = dateStr.slice(0, 4) === todayStr.slice(0, 4);
  const dateLabel = `${DAY_LABELS[date.getDay()]}, ${RANGE_BOX_MONTHS[m - 1]} ${d}${sameYear ? "" : `, ${y}`}`;
  const ago = formatDaysAgo(daysBefore(dateStr, todayStr));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Viewing a past day, ${dateLabel}, ${ago}`}
      accessibilityHint="Opens the calendar to pick another day"
      onPress={onPress}
      className="h-[60px] flex-1 flex-row items-center rounded-[14px] border-[1.5px] border-dashed border-[#b58371] bg-tip px-3 active:opacity-80"
    >
      <View className="h-9 w-9 items-center justify-center rounded-full bg-white">
        <Ionicons name="time-outline" size={18} color="#b58371" />
      </View>
      <View className="ml-2.5 flex-1">
        <Text numberOfLines={1} className="text-[11px] font-bold text-[#b58371]">
          Past day · {ago}
        </Text>
        <Text numberOfLines={1} className="mt-0.5 text-[15px] font-bold text-text-primary">
          {dateLabel}
        </Text>
      </View>
      <Ionicons name="calendar-outline" size={16} color="#b58371" />
    </Pressable>
  );
}

const SWIPE_ACTION_WIDTH = 64;
const SWIPE_ACTION_GAP = 8;
// Three actions, with a gap before each, so the first sits clear of the card.
const SWIPE_OPEN = 3 * (SWIPE_ACTION_WIDTH + SWIPE_ACTION_GAP);

function toCardStatus(
  occurrence: ComputedOccurrence,
  variant: "overdue" | "today",
): CareActivityStatus {
  // A moved occurrence whose new time has passed is overdue like any other.
  if (occurrence.status === "rescheduled" && variant === "overdue") return "overdue";
  if (occurrence.status !== "pending") return occurrence.status;
  return variant === "overdue" ? "overdue" : "upcoming";
}

// "35m late", "2h late"; null from a day on, where the plain "Overdue" reads better.
function formatLateBy(date: string, time: string, now: number): string | null {
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  const minutes = Math.floor((now - new Date(y, m - 1, d, h, min).getTime()) / 60_000);
  if (minutes < 1) return null;
  if (minutes < 60) return `${minutes}m late`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h late` : null;
}

/** Date.now(), refreshed every minute while `live` is true. */
function useMinuteClock(live: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, [live]);
  return now;
}

function OccurrenceRow({
  occurrence,
  variant,
  onComplete,
  onSkip,
  onEdit,
  onRowPress,
}: {
  occurrence: ComputedOccurrence;
  variant: "overdue" | "today";
  onComplete: () => void;
  onSkip: () => void;
  onEdit: () => void;
  onRowPress: () => void;
}) {
  "use no memo";
  const status = toCardStatus(occurrence, variant);
  const acted = status === "completed" || status === "skipped";
  const now = useMinuteClock(status === "overdue");
  // Past due, a heads-up has nothing left to say; a snoozed activity doesn't get one.
  const headsUpMinutes =
    status === "upcoming" && occurrence.remindersEnabled ? occurrence.remindBeforeMinutes : null;

  const translateX = useSharedValue(0);
  const startX = useSharedValue(0);

  const runAfterClosing = useCallback(
    (action: () => void) => {
      translateX.set(withTiming(0, { duration: 220 }));
      setTimeout(action, 200);
    },
    [translateX],
  );

  const panGesture = Gesture.Pan()
    .activeOffsetX([-15, 15])
    .failOffsetY([-10, 10])
    .enabled(!acted)
    .onStart(() => {
      startX.set(translateX.get());
    })
    .onUpdate((e) => {
      translateX.set(Math.max(-SWIPE_OPEN, Math.min(0, startX.get() + e.translationX)));
    })
    .onEnd(() => {
      const open = translateX.get() < -SWIPE_OPEN * 0.4;
      translateX.set(withTiming(open ? -SWIPE_OPEN : 0, { duration: 200 }));
    });

  const slideStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
  }));
  // The actions fade in as the card uncovers them.
  const actionsStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, -translateX.get() / 60)),
  }));

  return (
    <View className="mb-2.5">
      {!acted && (
        <Animated.View
          style={actionsStyle}
          className="absolute inset-y-0 right-0 flex-row"
        >
          <SwipeAction
            icon="checkmark"
            label="Done"
            className="bg-success"
            onPress={() => runAfterClosing(onComplete)}
          />
          <SwipeAction
            icon="close"
            label="Skip"
            className="bg-[#A8A29E]"
            onPress={() => runAfterClosing(onSkip)}
          />
          <SwipeAction
            icon="create-outline"
            label="Edit"
            className="bg-[#E8965A]"
            onPress={() => runAfterClosing(onEdit)}
          />
        </Animated.View>
      )}

      <GestureDetector gesture={panGesture}>
        <Animated.View style={slideStyle}>
          <CareActivityCard
            type={occurrence.type}
            title={occurrence.title}
            time={formatTime(occurrence.dueTime)}
            status={status}
            lateLabel={
              status === "overdue" ? formatLateBy(occurrence.dueDate, occurrence.dueTime, now) : null
            }
            headsUp={headsUpMinutes ? formatLeadTime(headsUpMinutes) : null}
            remindersOff={!occurrence.remindersEnabled}
            note={occurrence.notes}
            onComplete={acted ? undefined : onComplete}
            onPress={acted ? undefined : onRowPress}
          />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

function SwipeAction({
  icon,
  label,
  className,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  className: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ width: SWIPE_ACTION_WIDTH, marginLeft: SWIPE_ACTION_GAP }}
      className={`items-center justify-center rounded-[16px] active:opacity-80 ${className}`}
    >
      <Ionicons name={icon} size={20} color="#FFFFFF" />
      <Text className="mt-0.5 text-[11px] font-semibold text-white">{label}</Text>
    </Pressable>
  );
}
