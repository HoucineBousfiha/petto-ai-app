import { AddCareSheet } from "@/components/AddCareSheet";
import { AddPetSheet } from "@/components/AddPetSheet";
import { useCanAddPet } from "@/hooks/use-entitlement";
import { ANDROID_TAB_BAR_RADIUS } from "@/components/AndroidTabBar";
import { BottomSheet } from "@/components/BottomSheet";
import { CareActivityCard, type CareActivityStatus } from "@/components/CareActivityCard";
import { CareActivitySkeleton } from "@/components/CareActivitySkeleton";
import { CareTypeTile } from "@/components/CareTypeTile";
import { DatePickerSheet } from "@/components/DatePickerSheet";
import { EditOccurrenceSheet } from "@/components/EditOccurrenceSheet";
import { ActionRow, ChoicePill, SheetHeader } from "@/components/sheet";
import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { useMenu } from "@/components/MenuSheet";
import { PetTypeAvatar } from "@/components/PetPhoto";
import { ScreenBackground } from "@/components/ScreenBackground";
import { TabTransitionView } from "@/components/TabTransitionView";
import { PettoLoader } from "@/components/PettoLoader";
import { OfflineBanner } from "@/components/OfflineBanner";
import { requireOnline } from "@/offline/require-online";
import { pickActivePet, useActivePet, useSwitchPet } from "@/hooks/use-active-pet";
import { clearPetSwitcherRequest, usePetSwitcherRequest } from "@/hooks/use-pet-switcher-request";
import { getT, useT, type Messages } from "@/i18n";
import { FORWARD_ARROW, READING_DIRECTION } from "@/i18n/direction";
import { useTheme, withAlpha } from "@/theme";
import { CONTENT_COLUMN, CONTENT_COLUMN_STYLE } from "@/theme/layout";
import { queueCareAction, queueSnooze, useCareActions, useCarePlans, useOccurrences } from "@/hooks/use-care";
import { clearCareFocus, useCareFocus } from "@/hooks/use-care-focus";
import { useLaunchSplashGone } from "@/hooks/use-launch-splash";
import { useNotifications } from "@/hooks/use-notifications";
import { useOnboarding } from "@/hooks/use-onboarding";
import { usePets, type Pet } from "@/hooks/use-pets";
import { useScrollToTopOnTabPress } from "@/hooks/use-scroll-to-top-on-tab-press";
import { snoozeChoices } from "@/server/care/snooze";
import type { CareType, ClassifiedOccurrence, ComputedOccurrence } from "@/server/care/types";
import { getPetImageUrl } from "@/utils/imagekit";
import { formatPetDetails } from "@/utils/pet-details";
import { Ionicons } from "@expo/vector-icons";
import { GlassView } from "expo-glass-effect";
import { Redirect, router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { Text, TIGHT_FONT_SCALE } from "@/components/Text";
import {
  Gesture,
  GestureDetector,
} from "react-native-gesture-handler";
import Animated, {
  Easing,
  Extrapolation,
  FadeIn,
  FadeOut,
  interpolate,
  LinearTransition,
  runOnUI,
  scrollTo,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { takeNewActivities } from "@/utils/new-activities";
import { takeSwipeHint } from "@/utils/swipe-hint";
import { clearRoutinePending, useRoutinePending } from "@/utils/routine-pending";
import { toast } from "@/utils/toast";

// The floating button sits just above the tab bar. On Android the screen runs
// under the custom bar's rounded top edge; on iOS it runs under the whole bar.
const ADD_BUTTON_BOTTOM = Platform.OS === "android" ? ANDROID_TAB_BAR_RADIUS + 16 : 90;

// The pet switcher in the top bar: the pet on show, then the others, SWITCHER_GAP apart.
/** How often Home looks for a new pet's routine while it's being written. */
const ROUTINE_POLL_MS = 1500;
const SWITCHER_ACTIVE_SIZE = 38;
const SWITCHER_OTHER_SIZE = 30;
const SWITCHER_GAP = 4;

function formatTime(time: string, t: Messages): string {
  const [h, m] = time.split(":").map(Number);
  return t.dates.time(h, m);
}

/** Its time, with its day when that isn't today: "Yesterday, 9:00 AM". */
function formatDueTime(occ: ComputedOccurrence, todayStr: string, t: Messages): string {
  const time = formatTime(occ.dueTime, t);
  return occ.dueDate === todayStr ? time : t.dates.dayAndTime(formatDayHeading(occ.dueDate, t), time);
}

const TIME_PERIODS = {
  morning: { icon: "partly-sunny-outline" as const },
  afternoon: { icon: "sunny-outline" as const },
  evening: { icon: "moon-outline" as const },
} as const;

type TimePeriod = keyof typeof TIME_PERIODS;

function getTimePeriod(time: string): TimePeriod {
  const hour = parseInt(time.split(":")[0], 10);
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

function formatDayHeading(dateStr: string, t: Messages): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === tomorrow.toDateString()) {
    return t.dates.tomorrow;
  }
  if (date.toDateString() === yesterday.toDateString()) {
    return t.dates.yesterday;
  }

  return t.dates.weekdayDayMonth(date);
}

const QUICK_ADD_PRESETS: {
  type: CareType;
  label: keyof Messages["home"]["quickAdd"];
}[] = [
  { type: "feeding", label: "feeding" },
  { type: "exercise", label: "walk" },
  { type: "medication", label: "medication" },
  { type: "appointment", label: "vetVisit" },
];

const TYPE_FILTER_OPTIONS: CareType[] = [
  "feeding",
  "medication",
  "exercise",
  "grooming",
  "appointment",
  "custom",
];

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Whole calendar days from dateStr back to todayStr (UTC math, so DST can't skew it).
function daysBefore(dateStr: string, todayStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [ty, tm, td] = todayStr.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(y, m - 1, d)) / 86_400_000);
}

function getTimelineDays() {
  const now = new Date();
  return Array.from({ length: 4 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    return {
      date: d,
      dateStr: toDateStr(d),
      weekday: d.getDay(),
      dayNum: d.getDate(),
    };
  });
}

export default function HomeScreen() {
  const { pets, loading, error, refetch, hasPets } = usePets();
  const canAddPet = useCanAddPet();
  const { isCompleted: onboardingCompleted, complete: completeOnboarding } = useOnboarding();
  const { activePetId, setActivePetId } = useActivePet();
  const switchPet = useSwitchPet(pets);
  const [switcherTapped, setSwitcherTapped] = useState(false);
  // A widget's Switch pet button opens the same switcher as the top bar's.
  const petSwitcherRequest = usePetSwitcherRequest();
  const sheetVisible = switcherTapped || (petSwitcherRequest !== null && !loading && pets.length > 0);
  const closeSwitcher = useCallback(() => {
    setSwitcherTapped(false);
    clearPetSwitcherRequest();
  }, []);
  const { openMenu } = useMenu();
  const { colors, scheme } = useTheme();
  const t = useT();
  const [addPetSheetVisible, setAddPetSheetVisible] = useState(false);
  const [actionSheetOcc, setActionSheetOcc] = useState<ComputedOccurrence | null>(null);
  // The activity whose snooze choices are open in the action sheet.
  const [snoozeOpenFor, setSnoozeOpenFor] = useState<string | null>(null);
  // Kept after the edit sheet closes, so it slides away with its content.
  const [editOcc, setEditOcc] = useState<ComputedOccurrence | null>(null);
  const [editVisible, setEditVisible] = useState(false);
  const openEdit = useCallback((occ: ComputedOccurrence) => {
    // Editing or deleting one occurrence needs the server; Done and Skip work offline.
    if (!requireOnline()) return;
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
  // 1 once the list has left the top: the pet switcher keeps only the pet on show.
  const headerCompact = useSharedValue(0);
  const headerCompactTarget = useSharedValue(0);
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

    // Folds past 24, unfolds back under 8, so it can't flicker at one threshold.
    const compact = y > 24 ? 1 : y < 8 ? 0 : headerCompactTarget.get();
    if (compact !== headerCompactTarget.get()) {
      headerCompactTarget.set(compact);
      headerCompact.set(
        withTiming(compact, { duration: 220, easing: Easing.out(Easing.cubic) }),
      );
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

  const currentPet = pickActivePet(pets, activePetId);
  const otherPets = pets.filter((p) => p.id !== currentPet?.id);

  // The other pets fold out of the switcher: their row narrows to nothing as it fades.
  const otherPetsWidth = otherPets.length * (SWITCHER_OTHER_SIZE + SWITCHER_GAP);
  const otherPetsStyle = useAnimatedStyle(() => ({
    width: otherPetsWidth * (1 - headerCompact.get()),
    opacity: interpolate(headerCompact.get(), [0, 0.6], [1, 0], Extrapolation.CLAMP),
  }));
  // Activities slide under the pinned top bar through a short fade, not a hard edge.
  const topFadeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(lastScrollY.get(), [0, 16], [0, 1], Extrapolation.CLAMP),
  }));

  // Scrolls just enough to bring a card out from under the top bar or the Add button.
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  // Tapping Home again while it's open glides the list back to the top.
  useScrollToTopOnTabPress(scrollRef);
  const listViewportRef = useRef<View>(null);
  const scrollIntoView = useCallback(
    (row: View) => {
      listViewportRef.current?.measureInWindow((_x, top, _width, height) => {
        row.measureInWindow((_rowX, rowTop, _rowWidth, rowHeight) => {
          const bottom = top + height - ADD_BUTTON_BOTTOM - 60;
          if (rowTop >= top + 16 && rowTop + rowHeight <= bottom) return;
          const y = Math.max(0, lastScrollY.get() + rowTop - top - (height - rowHeight) / 3);
          runOnUI(() => {
            "worklet";
            scrollTo(scrollRef, 0, y, true);
          })();
        });
      });
    },
    [lastScrollY, scrollRef],
  );

  const {
    overdue,
    today,
    upcoming,
    loading: careLoading,
    unavailable: careUnavailable,
    refetch: refetchCare,
  } = useOccurrences(currentPet?.id ?? null);

  // A pet just created whose routine is still being written: keep looking for
  // it, then load its day. Its plans are only fetched while waiting.
  const routinePending = useRoutinePending(currentPet?.id ?? null);
  const { plans: watchedPlans, refetch: refetchWatchedPlans } = useCarePlans(
    routinePending ? (currentPet?.id ?? null) : null,
  );
  const routineLanded = watchedPlans.some((p) => p.isActive && p.source !== "suggestion");
  useEffect(() => {
    const petId = currentPet?.id;
    if (!routinePending || !petId) return;
    if (routineLanded) {
      clearRoutinePending(petId);
      void refetchCare();
      return;
    }
    const timer = setInterval(() => void refetchWatchedPlans(), ROUTINE_POLL_MS);
    return () => clearInterval(timer);
  }, [routinePending, routineLanded, currentPet?.id, refetchWatchedPlans, refetchCare]);

  const { deleteOccurrence } = useCareActions();
  const { unreadCount } = useNotifications();
  const hasUnreadNotifications = unreadCount > 0;

  const occKey = (occ: ComputedOccurrence) =>
    `${occ.planId}-${occ.date}-${occ.time}`;

  // The activity just added. Its cards wait for the sheet to finish sliding
  // away, then rise in with a short glow, scrolled into sight.
  const [newPlan, setNewPlan] = useState<{ id: string; shown: boolean; focusKey: string | null } | null>(null);
  const handleCreated = useCallback(
    (planId: string) => {
      const createdAt = Date.now();
      setNewPlan({ id: planId, shown: false, focusKey: null });
      setTimeout(() => setNewPlan((cur) => (cur?.id === planId ? { ...cur, shown: true } : cur)), SHEET_CLOSE_MS);
      const forget = () => {
        const revealIn = Math.max(0, createdAt + SHEET_CLOSE_MS - Date.now());
        setTimeout(() => setNewPlan((cur) => (cur?.id === planId ? null : cur)), revealIn + NEW_ACTIVITY_MS);
      };
      void refetchCare()
        .then((fresh) => {
          const first = fresh
            ? [...fresh.overdue, ...fresh.today, ...fresh.upcoming]
                .filter((o) => o.planId === planId)
                .sort((a, b) => `${a.dueDate} ${a.dueTime}`.localeCompare(`${b.dueDate} ${b.dueTime}`))[0]
            : undefined;
          if (!first) return;
          // Nothing hides it: a type filter that leaves it out is lifted, and
          // a day that doesn't show it gives way to its first day.
          setTypeFilters((prev) => (prev.size > 0 && !prev.has(first.type) ? new Set() : prev));
          setSelectedRangeRaw((prev) => {
            if (first.dueDate >= prev.from && first.dueDate <= prev.to) return prev;
            slideDirection.current = first.dueDate > prev.from ? "right" : "left";
            return { from: first.dueDate, to: first.dueDate };
          });
          const focusKey = `${first.planId}-${first.date}-${first.time}`;
          setNewPlan((cur) => (cur?.id === planId ? { ...cur, focusKey } : cur));
        })
        .finally(forget);
    },
    [refetchCare],
  );

  // Activities just added from the assistant: tagged "New" once Home is back
  // in view, then left alone after the same few seconds.
  const [addedElsewhere, setAddedElsewhere] = useState<ReadonlySet<string>>(new Set());
  useFocusEffect(
    useCallback(() => {
      const ids = takeNewActivities();
      if (ids.length === 0) return;
      setAddedElsewhere(new Set(ids));
      const timer = setTimeout(() => setAddedElsewhere(new Set()), NEW_ACTIVITY_MS);
      // Leaving Home sooner ends it too.
      return () => {
        clearTimeout(timer);
        setAddedElsewhere(new Set());
      };
    }, []),
  );
  const isNewPlan = (planId: string) => newPlan?.id === planId || addedElsewhere.has(planId);

  // Just back from creating a pet: the first activity card peeks open once, to
  // show it slides. Each request is a new token; the first row to see it claims it.
  const hintClaimed = useRef(0);
  const claimSwipeHint = useCallback((token: number) => {
    if (hintClaimed.current === token) return false;
    hintClaimed.current = token;
    return true;
  }, []);
  const [hintToken, setHintToken] = useState(0);
  const swipeHint = useMemo<SwipeHint>(() => ({ token: hintToken, claim: claimSwipeHint }), [hintToken, claimSwipeHint]);
  useFocusEffect(
    useCallback(() => {
      if (takeSwipeHint()) setHintToken((n) => n + 1);
    }, []),
  );

  // Deleted occurrences leave the list straight away, before the server confirms.
  const [deletedKeys, setDeletedKeys] = useState<Set<string>>(new Set());

  const handlePetSwitcherPress = useCallback(() => {
    setSwitcherTapped(true);
  }, []);

  const handleSelectPet = useCallback((petId: string) => {
    switchPet(petId);
    setSelectedDate(toDateStr(new Date()));
    closeSwitcher();
  }, [switchPet, setSelectedDate, closeSwitcher]);

  // Done and Skip show at once and go through the device's queue, so they work
  // offline and reach the server once, whenever there's a connection.
  const handleComplete = useCallback(async (occ: ComputedOccurrence) => {
    await queueCareAction(occ, "completed");
  }, []);

  const handleSkip = useCallback(async (occ: ComputedOccurrence) => {
    await queueCareAction(occ, "skipped");
  }, []);

  // Snooze goes through the same queue: the activity moves at once, offline too.
  const handleSnooze = useCallback(async (occ: ComputedOccurrence, minutes: number) => {
    await queueSnooze(occ, minutes);
  }, []);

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
        toast.success(getT().toast.activityDeleted);
        void refetchCare().then(restore);
      } catch {
        restore();
        toast.error(getT().toast.activityDeleteFailed);
      }
    },
    [deleteOccurrence, refetchCare],
  );

  const handleQuickAdd = useCallback(
    (type: CareType) => {
      if (!currentPet || !requireOnline()) return;
      setAddCareType(type);
      setAddCareVisible(true);
    },
    [currentPet],
  );

  // A tapped reminder or widget activity lands here: switch to its pet and day,
  // then open its sheet. It opens from the day already on screen or in the
  // device's cache, without waiting for the network; the refresh follows, and
  // closes the sheet if the activity turns out to be done already.
  const careFocus = useCareFocus();
  // The sheet is a native modal and would show over the launch animation.
  const splashGone = useLaunchSplashGone();
  useEffect(() => {
    if (!careFocus || loading || !splashGone) return;
    if (!pets.some((p) => p.id === careFocus.petId)) {
      clearCareFocus();
      return;
    }
    if (currentPet?.id !== careFocus.petId) {
      setActivePetId(careFocus.petId);
      return;
    }

    const focus = careFocus;
    const isFocused = (o: ComputedOccurrence) =>
      o.planId === focus.planId && o.date === focus.occurrenceDate && o.time === focus.occurrenceTime;
    const findIn = (groups: { overdue: ComputedOccurrence[]; today: ComputedOccurrence[]; upcoming: ComputedOccurrence[] }) =>
      [...groups.overdue, ...groups.today, ...groups.upcoming].find(isFocused);
    const isClosed = (o: ComputedOccurrence) => o.status === "completed" || o.status === "skipped";
    const show = (occurrence: ComputedOccurrence | undefined) => {
      setTypeFilters(new Set());
      // The reminder names the occurrence's slot; an edit may have moved it to another day.
      setSelectedDate(occurrence?.dueDate ?? focus.occurrenceDate);
      if (occurrence && !isClosed(occurrence)) setActionSheetOcc(occurrence);
      clearCareFocus();
    };

    const known = findIn({ overdue, today, upcoming });
    if (known) {
      show(known);
      void refetchCare().then((fresh) => {
        const latest = fresh ? findIn(fresh) : undefined;
        if (!latest) return;
        // Done on another device, or on the widget, since the cache was saved.
        setActionSheetOcc((cur) =>
          cur && isFocused(cur) ? (isClosed(latest) ? null : latest) : cur,
        );
      });
      return;
    }
    // This pet's day is still loading for the first time; this runs again once it's in.
    if (careLoading) return;

    // Not in the day we have (added on another device, or moved): ask the server.
    let cancelled = false;
    void refetchCare().then((fresh) => {
      if (!cancelled) show(fresh ? findIn(fresh) : undefined);
    });
    return () => {
      cancelled = true;
    };
  }, [
    careFocus,
    loading,
    splashGone,
    pets,
    currentPet?.id,
    setActivePetId,
    overdue,
    today,
    upcoming,
    careLoading,
    refetchCare,
    setSelectedDate,
  ]);

  // The onboarding flag is kept on the device, so an owner signing in on a new
  // phone with pets already on their account skips it, here and from now on.
  useEffect(() => {
    if (onboardingCompleted === false && hasPets) void completeOnboarding();
  }, [onboardingCompleted, hasPets, completeOnboarding]);

  // Until the pets arrive we can't tell a new owner from one on a new device.
  if (onboardingCompleted === null || (!onboardingCompleted && loading)) {
    return <PettoLoader />;
  }

  if (!onboardingCompleted && !hasPets && !error) {
    return <Redirect href="/onboarding" />;
  }

  if (loading) {
    return <PettoLoader />;
  }

  if (error === "offline") {
    return (
      <ScreenBackground className="items-center justify-center px-8">
        <Ionicons name="cloud-offline-outline" size={48} color={colors.tipIcon} />
        <Text className="mt-4 text-h2 font-semibold text-text-primary">
          {t.offline.noPetsTitle}
        </Text>
        <Text className="mt-2 text-center text-body text-text-secondary">
          {t.offline.noPetsBody}
        </Text>
      </ScreenBackground>
    );
  }

  if (error === "provisioning") {
    return (
      <ScreenBackground className="items-center justify-center px-8">
        <Ionicons name="hourglass-outline" size={48} color={colors.primary} />
        <Text className="mt-4 text-h2 font-semibold text-text-primary">
          {t.home.settingUpAccount}
        </Text>
        <Text className="mt-2 text-center text-body text-text-secondary">
          {t.home.settingUpBody}
        </Text>
        <ActivityIndicator
          size="small"
          color={colors.primary}
          style={{ marginTop: 24 }}
        />
        <Pressable
          accessibilityRole="button"
          onPress={refetch}
          className="mt-6 rounded-full bg-primary px-8 py-3 active:opacity-80"
        >
          <Text className="text-button font-semibold text-white">
            {t.common.tryAgain}
          </Text>
        </Pressable>
      </ScreenBackground>
    );
  }

  if (error) {
    return (
      <ScreenBackground className="items-center justify-center px-8">
        <Ionicons name="alert-circle-outline" size={48} color={colors.error} />
        <Text className="mt-4 text-h2 font-semibold text-text-primary">
          {t.common.somethingWentWrong}
        </Text>
        <Text className="mt-2 text-center text-body text-text-secondary">
          {t.common.checkConnection}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={refetch}
          className="mt-6 rounded-full bg-primary px-8 py-3 active:opacity-80"
        >
          <Text className="text-button font-semibold text-white">
            {t.common.tryAgain}
          </Text>
        </Pressable>
      </ScreenBackground>
    );
  }

  if (!hasPets) {
    return <Redirect href="/pet/new" />;
  }

  const currentPetDetails = formatPetDetails(currentPet, t);
  const hasTypeFilter = typeFilters.size > 0;
  const allOccurrences = [...overdue, ...today, ...upcoming]
    .filter((o) => !deletedKeys.has(occKey(o)))
    .filter((o) => !(newPlan && !newPlan.shown && o.planId === newPlan.id))
    .filter((o) => !hasTypeFilter || typeFilters.has(o.type));
  const isRange = selectedRange.from !== selectedRange.to;
  const isToday =
    !isRange && selectedRange.from === todayStr;
  const isPastDay = !isRange && selectedDate < todayStr;
  // Earlier days' activities only ever show under Overdue (carried over).
  const dateFiltered = allOccurrences.filter(
    (o) => o.dueDate >= todayStr && o.dueDate >= selectedRange.from && o.dueDate <= selectedRange.to,
  );
  // Today's overdue, plus medication and appointments carried over from the last two days.
  const visibleOverdue = isToday
    ? allOccurrences.filter((o) => o.status !== "completed" && o.status !== "skipped" && overdue.some((ov) => ov.planId === o.planId && ov.date === o.date && ov.time === o.time))
    : [];
  const visibleToday = isToday
    ? dateFiltered.filter((o) => !visibleOverdue.some((ov) => ov.planId === o.planId && ov.date === o.date && ov.time === o.time))
    : dateFiltered;
  const completedToday = visibleToday.filter((t) => t.status === "completed").length;
  const totalToday = visibleToday.length;
  const hasNoCarePlans =
    today.length === 0 && overdue.length === 0 && upcoming.length === 0 && !careLoading && !careUnavailable;
  // Not empty, just not here yet: the skeleton stays until the routine lands.
  const waitingForRoutine = routinePending && hasNoCarePlans;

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
    <ScreenBackground fullWidth>
      <TabTransitionView tabName="index">
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Top Bar: pinned, the list scrolls beneath it */}
        <View className={`flex-row items-center justify-between px-5 pb-[6px] pt-3 ${CONTENT_COLUMN}`}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.home.openMenu}
            onPress={openMenu}
            hitSlop={10}
            className="active:opacity-70"
          >
            <Ionicons name="menu" size={28} color={colors.textPrimary} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.home.switchPet(
              [currentPet.name, currentPetDetails].filter(Boolean).join(", "),
            )}
            onPress={handlePetSwitcherPress}
            className="mx-3 shrink active:opacity-80"
          >
            <GlassView
              glassEffectStyle="regular"
              colorScheme={scheme}
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingLeft: 6,
                paddingRight: 10,
                paddingVertical: 5,
                borderRadius: 999,
                gap: SWITCHER_GAP,
                overflow: "hidden",
              }}
            >
              <SwitcherAvatar pet={currentPet} size={SWITCHER_ACTIVE_SIZE} active />
              <View className="ml-1 mr-1.5 max-w-[124px] shrink">
                <Text
                  numberOfLines={1}
                  className="text-[14px] font-semibold leading-[18px] text-text-primary"
                >
                  {currentPet.name}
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
              {otherPets.length > 0 && (
                // Folds away once the list scrolls. The negative margin cancels the
                // pill's gap before it, so folded it takes no room at all.
                <Animated.View
                  className="flex-row items-center overflow-hidden"
                  style={[{ marginStart: -SWITCHER_GAP }, otherPetsStyle]}
                >
                  {otherPets.map((pet) => (
                    <View key={pet.id} style={{ marginStart: SWITCHER_GAP }}>
                      <SwitcherAvatar pet={pet} size={SWITCHER_OTHER_SIZE} />
                    </View>
                  ))}
                </Animated.View>
              )}
              <Ionicons
                name="chevron-down"
                size={16}
                color={colors.textSecondary}
                style={{ marginLeft: 2 }}
              />
            </GlassView>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              hasUnreadNotifications ? t.home.notificationsUnread : t.home.notifications
            }
            onPress={() => router.push("/notifications")}
            hitSlop={10}
            className="active:opacity-70"
          >
            <View>
              <Ionicons
                name="notifications-outline"
                size={26}
                color={colors.textPrimary}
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
                    backgroundColor: colors.error,
                    borderWidth: 1.5,
                    borderColor: colors.card,
                  }}
                />
              )}
            </View>
          </Pressable>
        </View>

        <OfflineBanner className="mb-1 mt-0.5" />

        <View ref={listViewportRef} className="flex-1">
        <Animated.ScrollView
          ref={scrollRef}
          className="flex-1"
          contentContainerStyle={[CONTENT_COLUMN_STYLE, { paddingTop: 8, paddingBottom: ADD_BUTTON_BOTTOM + 90 }]}
          showsVerticalScrollIndicator={false}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
        >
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
                    label={t.home.from}
                    dateStr={selectedRange.from}
                    onPress={() => setDatePickerVisible(true)}
                  />
                  <View className="items-center justify-center" style={{ width: 24 }}>
                    <Ionicons name={FORWARD_ARROW} size={16} color={colors.primary} />
                  </View>
                  <RangeEndpointBox
                    label={t.home.to}
                    dateStr={selectedRange.to}
                    onPress={() => setDatePickerVisible(true)}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.home.clearRange}
                    onPress={() => setSelectedDate(todayStr)}
                    hitSlop={8}
                    className="items-center justify-center active:opacity-70"
                    style={{
                      width: 40,
                      height: 60,
                      borderRadius: 14,
                      backgroundColor: colors.background,
                      borderWidth: 1.5,
                      borderColor: colors.clay,
                    }}
                  >
                    <Ionicons name="close" size={18} color={colors.clay} />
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
                    accessibilityLabel={t.home.backToToday}
                    onPress={() => setSelectedDate(todayStr)}
                    className="h-[60px] w-[76px] items-center justify-center rounded-[14px] bg-primary active:opacity-80"
                  >
                    <Ionicons name="today-outline" size={18} color={colors.onPrimary} />
                    <Text className="mt-0.5 text-[11px] font-bold text-white">
                      {t.dates.today}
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
                    const weekday = t.dates.weekdaysShort[wd.weekday];
                    return (
                      <Pressable
                        key={wd.dateStr}
                        accessibilityRole="button"
                        accessibilityLabel={`${isTodayCell ? t.dates.today : weekday} ${wd.dayNum}`}
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => setSelectedDate(wd.dateStr)}
                        className="flex-1 items-center"
                      >
                        <View
                          className="w-full items-center justify-center"
                          style={{
                            height: 60,
                            borderRadius: 14,
                            backgroundColor: isSelected ? colors.primary : colors.background,
                          }}
                        >
                          <Text
                            maxFontSizeMultiplier={TIGHT_FONT_SCALE}
                            style={{
                              fontSize: isTodayCell ? 11 : 12,
                              fontWeight: isTodayCell ? "700" : "500",
                              color: isSelected
                                ? colors.onPrimary
                                : isTodayCell
                                  ? colors.primary
                                  : colors.textMuted,
                            }}
                          >
                            {isTodayCell ? t.dates.today : weekday}
                          </Text>
                          <Text
                            maxFontSizeMultiplier={TIGHT_FONT_SCALE}
                            style={{
                              fontSize: isTodayCell ? 12 : 15,
                              fontWeight: "700",
                              color: isSelected
                                ? colors.onPrimary
                                : isTodayCell
                                  ? colors.textPrimary
                                  : colors.textSecondary,
                              marginTop: 2,
                            }}
                          >
                            {isTodayCell ? t.dates.weekdayDay(weekday, wd.dayNum) : wd.dayNum}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.home.openCalendar}
                    onPress={() => setDatePickerVisible(true)}
                    className="items-center"
                    style={{ width: 68 }}
                  >
                    <View
                      className="w-full items-center justify-center"
                      style={{
                        height: 60,
                        borderRadius: 14,
                        backgroundColor: colors.background,
                        borderWidth: 1.5,
                        borderColor: colors.clay,
                      }}
                    >
                      <Ionicons
                        name="calendar-outline"
                        size={18}
                        color={colors.clay}
                      />
                      <Text
                        maxFontSizeMultiplier={TIGHT_FONT_SCALE}
                        style={{
                          fontSize: 11,
                          fontWeight: "700",
                          color: colors.clay,
                          marginTop: 2,
                        }}
                      >
                        {t.home.calendar}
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
                {TYPE_FILTER_OPTIONS.map((type) => {
                  const selected = typeFilters.has(type);
                  const label = t.care.types[type];
                  return (
                    <Pressable
                      key={type}
                      accessibilityRole="button"
                      accessibilityLabel={t.home.filterBy(label)}
                      accessibilityState={{ selected }}
                      onPress={() => toggleTypeFilter(type)}
                      className="flex-row items-center gap-1.5 rounded-full active:opacity-80"
                      style={{
                        paddingStart: 4,
                        paddingEnd: 14,
                        paddingVertical: 4,
                        backgroundColor: selected ? colors.primary : colors.background,
                        borderWidth: 1,
                        borderColor: selected ? colors.primary : colors.track,
                      }}
                    >
                      <CareTypeTile type={type} size={26} shape="circle" />
                      <Text
                        className="text-caption"
                        style={{
                          color: selected ? colors.onPrimary : colors.textSecondary,
                          fontWeight: "500",
                        }}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
                {hasTypeFilter && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.home.clearFilters}
                    onPress={clearTypeFilters}
                    className="flex-row items-center gap-1 rounded-full active:opacity-80"
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: colors.error,
                    }}
                  >
                    <Ionicons name="close-circle" size={14} color={colors.error} />
                    <Text className="text-caption font-semibold text-error">
                      {t.home.clear}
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
              // The next day comes in from the end of the line: the right, or the left in Arabic.
              const offset = (slideDirection.current === "right" ? 50 : -50) * READING_DIRECTION;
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
          ) : waitingForRoutine ? (
            <View className="px-5 pt-5" accessible accessibilityLabel={t.petDone.settingUp(currentPet.name)}>
              <CareActivitySkeleton count={4} variant="home" />
              <Text className="mt-2 text-center text-caption text-text-secondary">
                {t.petDone.settingUp(currentPet.name)}
              </Text>
            </View>
          ) : careUnavailable ? (
            /* Offline, and this pet's day was never loaded on this device */
            <View className="items-center px-8 py-12">
              <Ionicons name="cloud-offline-outline" size={40} color={colors.tipIcon} />
              <Text className="mt-4 text-center text-body text-text-secondary">
                {t.offline.noDayBody}
              </Text>
            </View>
          ) : hasNoCarePlans ? (
            /* Empty state */
            <View className="items-center px-8 py-12">
              <View className="h-20 w-20 items-center justify-center rounded-full bg-primary-light">
                <Ionicons name="calendar-outline" size={40} color={colors.primary} />
              </View>
              <Text className="mt-5 text-h2 font-semibold text-text-primary">
                {t.home.nothingPlanned}
              </Text>
              <Text className="mt-2 text-center text-body text-text-secondary">
                {t.home.addFirstActivity(currentPet.name)}
              </Text>
              <View className="mt-6 flex-row flex-wrap justify-center gap-2">
                {QUICK_ADD_PRESETS.map((preset) => (
                  <Pressable
                    key={preset.type}
                    accessibilityRole="button"
                    accessibilityLabel={t.home.addPreset(t.home.quickAdd[preset.label])}
                    onPress={() => handleQuickAdd(preset.type)}
                    className="flex-row items-center gap-1.5 rounded-full border border-primary-light bg-card py-1 pe-4 ps-1.5 active:opacity-80"
                  >
                    <CareTypeTile type={preset.type} size={26} shape="circle" />
                    <Text className="text-caption font-semibold text-primary">
                      {t.home.quickAdd[preset.label]}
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
                    <Text accessibilityRole="header" className="text-h3 font-semibold text-danger">
                      {t.home.overdue}
                    </Text>
                    <Text className="text-body text-text-secondary">
                      {visibleOverdue.length}
                    </Text>
                  </View>
                  {visibleOverdue.map((occ) => (
                    <ActivityItem
                      key={occKey(occ)}
                      isNew={isNewPlan(occ.planId)}
                      scrollIntoView={newPlan?.focusKey === occKey(occ) ? scrollIntoView : undefined}
                    >
                      <OccurrenceRow
                        occurrence={occ}
                        swipeHint={swipeHint}
                        isNew={isNewPlan(occ.planId)}
                        todayStr={todayStr}
                        variant="overdue"
                        onComplete={() => handleComplete(occ)}
                        onSkip={() => handleSkip(occ)}
                        onEdit={() => openEdit(occ)}
                        onRowPress={() => setActionSheetOcc(occ)}
                      />
                    </ActivityItem>
                  ))}
                </Animated.View>
              )}

              {/* Activities Section */}
              <Animated.View layout={LinearTransition.duration(250)} className="px-5 pt-5">
                {!isRange && (
                  <View className="mb-3">
                    <View className="flex-row items-center justify-between">
                      <Text accessibilityRole="header" className="text-h3 font-semibold text-text-primary">
                        {isToday ? t.dates.today : formatDayHeading(selectedDate, t)}
                      </Text>
                      <Text className="text-body text-text-secondary">
                        {t.home.doneCount(completedToday, totalToday)}
                      </Text>
                    </View>
                    {totalToday > 0 && (
                      <View className="mt-2 h-[6px] overflow-hidden rounded-full bg-track">
                        <View
                          className="h-full rounded-full bg-success"
                          style={{ width: `${(completedToday / totalToday) * 100}%` }}
                        />
                      </View>
                    )}
                  </View>
                )}
                {totalToday === 0 ? (
                  <Animated.View
                    entering={FadeIn.duration(300)}
                    className="items-center rounded-card bg-card px-4 py-6"
                    style={{
                      shadowColor: "#000",
                      shadowOffset: { width: 0, height: 1 },
                      shadowOpacity: 0.04,
                      shadowRadius: 3,
                      elevation: 1,
                    }}
                  >
                    <Ionicons name={isToday ? "checkmark-circle" : "calendar-outline"} size={32} color={isToday ? colors.success : colors.textFaint} />
                    <Text className="mt-2 text-body font-medium text-text-secondary">
                      {isToday ? t.home.allDoneToday : t.home.noActivitiesThisDay}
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
                          <Text accessibilityRole="header" className="text-h3 font-semibold text-text-primary">
                            {dayGroup.date === todayStr
                              ? t.dates.today
                              : formatDayHeading(dayGroup.date, t)}
                          </Text>
                          <Text className="text-body text-text-secondary">
                            {t.home.doneCount(dayCompleted, dayTotal)}
                          </Text>
                        </View>
                        {dayTotal > 0 && (
                          <View className="mt-2 h-[6px] overflow-hidden rounded-full bg-track">
                            <View
                              className="h-full rounded-full bg-success"
                              style={{ width: `${(dayCompleted / dayTotal) * 100}%` }}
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
                                color={colors.textWarm}
                              />
                              <Text className="text-caption font-medium text-text-warm">
                                {t.home.periods[period]}
                              </Text>
                            </View>
                            {occs.map((occ) => (
                              <ActivityItem
                                key={occKey(occ)}
                                isNew={isNewPlan(occ.planId)}
                                scrollIntoView={newPlan?.focusKey === occKey(occ) ? scrollIntoView : undefined}
                              >
                                <OccurrenceRow
                                  occurrence={occ}
                                  swipeHint={swipeHint}
                                  isNew={isNewPlan(occ.planId)}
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
                              </ActivityItem>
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
                            color={colors.textWarm}
                          />
                          <Text className="text-caption font-medium text-text-warm">
                            {t.home.periods[period]}
                          </Text>
                        </View>
                        {occs.map((occ) => (
                          <ActivityItem
                            key={occKey(occ)}
                            isNew={isNewPlan(occ.planId)}
                            scrollIntoView={newPlan?.focusKey === occKey(occ) ? scrollIntoView : undefined}
                          >
                            <OccurrenceRow
                              occurrence={occ}
                              swipeHint={swipeHint}
                              isNew={isNewPlan(occ.planId)}
                              variant="today"
                              onComplete={() => handleComplete(occ)}
                              onSkip={() => handleSkip(occ)}
                              onEdit={() => openEdit(occ)}
                              onRowPress={() =>
                                occ.status !== "completed" ? setActionSheetOcc(occ) : undefined
                              }
                            />
                          </ActivityItem>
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
          pointerEvents="none"
          className="absolute inset-x-0 top-0 h-[16px]"
          style={[
            topFadeStyle,
            {
              experimental_backgroundImage: `linear-gradient(to bottom, ${colors.backgroundWarm}, ${withAlpha(colors.backgroundWarm, 0)})`,
            },
          ]}
        />
        </View>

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
            accessibilityLabel={t.home.addCareActivity}
            onPress={() => {
              if (!requireOnline()) return;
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
            <Ionicons name="add" size={20} color={colors.onPrimary} />
            {/* Explicit text style: with the Tailwind classes, Android measured this
                label at the default size, then drew it at 16 and clipped "activity". */}
            <Text
              numberOfLines={1}
              style={{ fontSize: 16, lineHeight: 20, fontWeight: "500", color: colors.onPrimary }}
            >
              {t.home.addCareActivity}
            </Text>
          </Pressable>
        </Animated.View>
      </SafeAreaView>

      {/* Pet Switcher Bottom Sheet */}
      <BottomSheet
        visible={sheetVisible}
        onClose={closeSwitcher}
        surface="cream"
      >
        <SheetHeader
          title={t.home.yourPets}
          subtitle={t.home.chooseWho}
          onClose={closeSwitcher}
        />
        <View className="gap-2.5 px-4 pt-1">
          {pets.map((pet) => {
            const isActive = pet.id === currentPet.id;
            const subtitle = formatPetDetails(pet, t);
            return (
              <ActionRow
                key={pet.id}
                title={pet.name}
                description={subtitle || undefined}
                accessibilityLabel={t.home.selectPet(pet.name)}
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
                      <PetTypeAvatar species={pet.species} size={40} />
                    )}
                  </View>
                }
              />
            );
          })}
          <ActionRow
            dashed
            icon="plus"
            title={t.home.addNewPet}
            onPress={() => {
              if (!requireOnline()) return;
              closeSwitcher();
              const closedAt = Date.now();
              // Checked against the owner's plan before Add a pet opens: past it, Free sees Plus.
              void canAddPet(pets.length, { afterSheet: true }).then((fits) => {
                if (fits) setTimeout(() => setAddPetSheetVisible(true), Math.max(0, 400 - (Date.now() - closedAt)));
              });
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
              subtitle={[
                actionSheetOcc.status === "snoozed"
                  ? t.home.snoozedUntil(formatDueTime(actionSheetOcc, todayStr, t))
                  : formatDueTime(actionSheetOcc, todayStr, t),
                !actionSheetOcc.remindersEnabled
                  ? t.home.noReminder
                  : actionSheetOcc.remindBeforeMinutes && actionSheetOcc.status !== "snoozed"
                    ? t.home.headsUpBefore(
                        t.dates.leadTimeBefore(actionSheetOcc.remindBeforeMinutes),
                      )
                    : null,
              ]
                .filter(Boolean)
                .join(" · ")}
              onClose={() => setActionSheetOcc(null)}
            />
            <View className="gap-2.5 px-4 pt-1">
              <ActionRow
                icon="check"
                iconBg={colors.successLight}
                iconColor={colors.success}
                title={t.home.complete}
                description={t.home.completeHint}
                onPress={() => {
                  const occ = actionSheetOcc;
                  setActionSheetOcc(null);
                  void handleComplete(occ);
                }}
              />
              <ActionRow
                icon="close"
                iconBg={colors.surface}
                iconColor={colors.textSecondary}
                title={t.home.skip}
                description={t.home.skipHint}
                onPress={() => {
                  const occ = actionSheetOcc;
                  setActionSheetOcc(null);
                  void handleSkip(occ);
                }}
              />
              <SnoozeRow
                key={occKey(actionSheetOcc)}
                occurrence={actionSheetOcc}
                open={snoozeOpenFor === occKey(actionSheetOcc)}
                onToggle={() =>
                  setSnoozeOpenFor((current) =>
                    current === occKey(actionSheetOcc) ? null : occKey(actionSheetOcc),
                  )
                }
                onPick={(minutes) => {
                  const occ = actionSheetOcc;
                  setActionSheetOcc(null);
                  setSnoozeOpenFor(null);
                  void handleSnooze(occ, minutes);
                }}
              />
              <ActionRow
                icon="pencil-outline"
                title={t.home.edit}
                description={t.home.editHint}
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
          onCreated={handleCreated}
        />
      )}

      <AddPetSheet
        visible={addPetSheetVisible}
        onClose={() => setAddPetSheetVisible(false)}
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

/** A pet's photo or avatar in the top bar's switcher; `active` rings the pet on show. */
function SwitcherAvatar({ pet, size, active }: { pet: Pet; size: number; active?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      className="items-center justify-center overflow-hidden rounded-full"
      style={{
        width: size,
        height: size,
        backgroundColor: colors.primaryLight,
        borderWidth: active ? 2 : 0,
        borderColor: active ? colors.primary : undefined,
        opacity: active ? 1 : 0.75,
      }}
    >
      {pet.photoUrl ? (
        <ImageWithSkeleton
          source={{ uri: getPetImageUrl(pet.photoUrl, "thumbnail")! }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          contentFit="cover"
        />
      ) : (
        <PetTypeAvatar species={pet.species} size={size} />
      )}
    </View>
  );
}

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
  const dateLabel = useT().dates.weekdayDayMonth(new Date(y, m - 1, d));
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} ${dateLabel}`}
      onPress={onPress}
      className="flex-1 items-center active:opacity-80"
    >
      <View
        className="w-full items-center justify-center"
        style={{
          height: 60,
          borderRadius: 14,
          backgroundColor: colors.primary,
        }}
      >
        <Text style={{ fontSize: 10, fontWeight: "700", color: "rgba(255,255,255,0.85)" }}>
          {label}
        </Text>
        <Text style={{ fontSize: 13, fontWeight: "700", color: colors.onPrimary, marginTop: 2 }}>
          {dateLabel}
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
  const t = useT();
  const dateLabel = t.dates.weekdayDayMonth(date, !sameYear);
  const ago = t.dates.daysAgo(daysBefore(dateStr, todayStr));
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.home.pastDayLabel(dateLabel, ago)}
      accessibilityHint={t.home.pastDayHint}
      onPress={onPress}
      className="h-[60px] flex-1 flex-row items-center rounded-[14px] border-[1.5px] border-dashed border-clay bg-tip px-3 active:opacity-80"
    >
      <View className="h-9 w-9 items-center justify-center rounded-full bg-card">
        <Ionicons name="time-outline" size={18} color={colors.clay} />
      </View>
      <View className="ml-2.5 flex-1">
        <Text numberOfLines={1} className="text-[11px] font-bold text-clay">
          {t.home.pastDay(ago)}
        </Text>
        <Text numberOfLines={1} className="mt-0.5 text-[15px] font-bold text-text-primary">
          {dateLabel}
        </Text>
      </View>
      <Ionicons name="calendar-outline" size={16} color={colors.clay} />
    </Pressable>
  );
}

const SWIPE_ACTION_WIDTH = 64;
const SWIPE_ACTION_GAP = 8;
// Three actions, with a gap before each, so the first sits clear of the card.
const SWIPE_OPEN = 3 * (SWIPE_ACTION_WIDTH + SWIPE_ACTION_GAP);

/** Home's one-time swipe hint after a pet is created (see OccurrenceRow). */
type SwipeHint = { token: number; claim: (token: number) => boolean };
// Far enough to uncover the first action and a bit of the next, not all three.
const HINT_PEEK = SWIPE_ACTION_WIDTH * 1.5 + SWIPE_ACTION_GAP * 2;
// Lets Home settle (and a "New" glow finish) before the card moves.
const HINT_DELAY_MS = 700;
const HINT_EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const HINT_EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);

/**
 * Snooze in an activity's sheet: "Remind me again a little later", then 15 min,
 * 30 min, 1 hour or 3 hours. Only for an activity due within the hour or
 * overdue, and only the choices that move it later (snooze.ts).
 */
function SnoozeRow({
  occurrence,
  open,
  onToggle,
  onPick,
}: {
  occurrence: ComputedOccurrence;
  open: boolean;
  onToggle: () => void;
  onPick: (minutes: number) => void;
}) {
  const t = useT();
  const { colors } = useTheme();
  // When the sheet opened: the choices are worked out from then.
  const [openedAt] = useState(() => Date.now());
  const choices =
    "dueAt" in occurrence ? snoozeChoices(occurrence as ClassifiedOccurrence, openedAt) : [];
  if (choices.length === 0) return null;

  return (
    <>
      <ActionRow
        icon="alarm-snooze"
        iconBg={colors.accentTint}
        iconColor={colors.accentText}
        title={t.home.snooze}
        description={t.home.snoozeHint}
        trailing="none"
        selected={open}
        onPress={onToggle}
      />
      {open && (
        <View className="flex-row gap-2">
          {choices.map((minutes) => (
            <ChoicePill
              key={minutes}
              label={t.dates.leadTime(minutes)}
              accessibilityLabel={t.home.snoozeFor(minutes)}
              selected={false}
              onPress={() => onPick(minutes)}
            />
          ))}
        </View>
      )}
    </>
  );
}

function toCardStatus(
  occurrence: ComputedOccurrence,
  variant: "overdue" | "today",
): CareActivityStatus {
  // A moved or snoozed occurrence whose new time has passed is overdue like any other.
  if ((occurrence.status === "rescheduled" || occurrence.status === "snoozed") && variant === "overdue") {
    return "overdue";
  }
  if (occurrence.status !== "pending") return occurrence.status;
  return variant === "overdue" ? "overdue" : "upcoming";
}

// "35m late", "2h late"; null from a day on, where the plain "Overdue" reads better.
function formatLateBy(date: string, time: string, now: number, t: Messages): string | null {
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  const minutes = Math.floor((now - new Date(y, m - 1, d, h, min).getTime()) / 60_000);
  if (minutes < 1) return null;
  if (minutes < 60) return t.home.minutesLate(minutes);
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? t.home.hoursLate(hours) : null;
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
  todayStr,
  variant,
  onComplete,
  onSkip,
  onEdit,
  onRowPress,
  isNew = false,
  swipeHint,
}: {
  occurrence: ComputedOccurrence;
  /** Shows the day too when the occurrence is from another day. */
  todayStr?: string;
  variant: "overdue" | "today";
  onComplete: () => void;
  onSkip: () => void;
  onEdit: () => void;
  onRowPress: () => void;
  /** Just added: its card is tagged "New". */
  isNew?: boolean;
  /** After a pet is created, the first card shows once that it slides. */
  swipeHint?: SwipeHint;
}) {
  "use no memo";
  const t = useT();
  const status = toCardStatus(occurrence, variant);
  const acted = status === "completed" || status === "skipped";
  const now = useMinuteClock(status === "overdue");
  // Past due, a heads-up has nothing left to say; a snoozed activity doesn't get one.
  const headsUpMinutes =
    status === "upcoming" && occurrence.remindersEnabled ? occurrence.remindBeforeMinutes : null;

  // How far the card has slid back from the end edge, where the actions are:
  // 0 at rest, -SWIPE_OPEN open. The actions sit at the right, or the left in
  // Arabic, so on screen the card slides by this times READING_DIRECTION.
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
      const next = startX.get() + e.translationX * READING_DIRECTION;
      translateX.set(Math.max(-SWIPE_OPEN, Math.min(0, next)));
    })
    .onEnd(() => {
      const open = translateX.get() < -SWIPE_OPEN * 0.4;
      translateX.set(withTiming(open ? -SWIPE_OPEN : 0, { duration: 200 }));
    });

  const slideStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() * READING_DIRECTION }],
  }));
  // The actions fade in as the card uncovers them.
  const actionsStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, -translateX.get() / 60)),
  }));

  // The swipe hint: the first card that isn't done slides part way open, holds,
  // and settles back. A swipe during it takes over (set() cancels the animation).
  // With Reduce Motion it's skipped: the movement is all it has to say.
  const reduceMotion = useReducedMotion();
  const hintToken = swipeHint?.token ?? 0;
  useEffect(() => {
    if (!swipeHint || hintToken === 0 || acted || !swipeHint.claim(hintToken)) return;
    if (reduceMotion) return;
    translateX.set(
      withDelay(
        HINT_DELAY_MS,
        withSequence(
          withTiming(-HINT_PEEK, { duration: 320, easing: HINT_EASE_OUT }),
          withDelay(450, withTiming(0, { duration: 360, easing: HINT_EASE_IN_OUT })),
        ),
      ),
    );
  }, [swipeHint, hintToken, acted, reduceMotion, translateX]);

  return (
    <View className="mb-2.5">
      {!acted && (
        <Animated.View
          style={actionsStyle}
          className="absolute inset-y-0 right-0 flex-row"
        >
          <SwipeAction
            icon="checkmark"
            label={t.home.swipeDone}
            className="bg-swipe-done"
            onPress={() => runAfterClosing(onComplete)}
          />
          <SwipeAction
            icon="close"
            label={t.home.swipeSkip}
            className="bg-swipe-skip"
            onPress={() => runAfterClosing(onSkip)}
          />
          <SwipeAction
            icon="create-outline"
            label={t.home.swipeEdit}
            className="bg-accent"
            onPress={() => runAfterClosing(onEdit)}
          />
        </Animated.View>
      )}

      <GestureDetector gesture={panGesture}>
        <Animated.View style={slideStyle}>
          <CareActivityCard
            type={occurrence.type}
            title={occurrence.title}
            time={
              todayStr ? formatDueTime(occurrence, todayStr, t) : formatTime(occurrence.dueTime, t)
            }
            status={status}
            lateLabel={
              status === "overdue"
                ? formatLateBy(occurrence.dueDate, occurrence.dueTime, now, t)
                : null
            }
            headsUpMinutes={headsUpMinutes}
            remindersOff={!occurrence.remindersEnabled}
            note={occurrence.notes}
            onComplete={acted ? undefined : onComplete}
            onPress={acted ? undefined : onRowPress}
            isNew={isNew}
          />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

// How long the activity just added keeps its "New" tag; its rise and glow are over long before.
const NEW_ACTIVITY_MS = 8000;
// The Add sheet's slide down, which the new activity's cards wait for.
const SHEET_CLOSE_MS = 300;

/** The new card comes up into its place, a touch small, and settles: quick, with no bounce. */
const riseIn = () => {
  "worklet";
  return {
    initialValues: { opacity: 0, transform: [{ translateY: 14 }, { scale: 0.97 }] },
    animations: {
      opacity: withTiming(1, { duration: 180 }),
      transform: [
        { translateY: withTiming(0, { duration: 240, easing: Easing.out(Easing.cubic) }) },
        { scale: withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) }) },
      ],
    },
  };
};

/**
 * A card in Home's list. Others slide aside as it comes and goes; the activity
 * just added rises in, lit up for a moment so the eye lands on it.
 */
function ActivityItem({
  isNew,
  scrollIntoView,
  children,
}: {
  isNew: boolean;
  /** Set on the new activity's first card: brings it into sight. */
  scrollIntoView?: (view: View) => void;
  children: ReactNode;
}) {
  const ref = useRef<View>(null);
  const glow = useSharedValue(isNew ? 1 : 0);
  useEffect(() => {
    if (isNew) glow.set(withDelay(450, withTiming(0, { duration: 650 })));
  }, [isNew, glow]);
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.get() }));

  useEffect(() => {
    if (!scrollIntoView) return;
    const timer = setTimeout(() => {
      if (ref.current) scrollIntoView(ref.current);
    }, 50);
    return () => clearTimeout(timer);
  }, [scrollIntoView]);

  return (
    <Animated.View
      ref={ref}
      entering={isNew ? riseIn : undefined}
      exiting={FadeOut.duration(200)}
      layout={LinearTransition.duration(250)}
      needsOffscreenAlphaCompositing
    >
      {children}
      {isNew ? (
        <Animated.View
          pointerEvents="none"
          className="absolute inset-x-0 bottom-2.5 top-0 overflow-hidden rounded-[18px] border-2 border-primary bg-primary/10"
          style={glowStyle}
        />
      ) : null}
    </Animated.View>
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
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ width: SWIPE_ACTION_WIDTH, marginLeft: SWIPE_ACTION_GAP }}
      className={`items-center justify-center rounded-[16px] active:opacity-80 ${className}`}
    >
      <Ionicons name={icon} size={20} color={colors.onPrimary} />
      <Text className="mt-0.5 text-[11px] font-semibold text-on-primary">{label}</Text>
    </Pressable>
  );
}
