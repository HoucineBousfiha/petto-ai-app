import { Ionicons } from "@expo/vector-icons";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { BackHandler, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { Text } from "@/components/Text";
import Animated, { Easing, FadeIn, FadeInDown, Keyframe } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { CareActivitySkeleton } from "@/components/CareActivitySkeleton";
import { CareTypeTile } from "@/components/CareTypeTile";
import { Confetti } from "@/components/Confetti";
import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { PetTypeAvatar } from "@/components/PetPhoto";
import { ScreenBackground } from "@/components/ScreenBackground";
import { useCarePlans, useOccurrences, type CarePlanData } from "@/hooks/use-care";
import { usePets } from "@/hooks/use-pets";
import { useReminderPrompt } from "@/hooks/use-push-notifications";
import { useT, type Messages } from "@/i18n";
import { useTheme, withAlpha } from "@/theme";
import { CONTENT_COLUMN } from "@/theme/layout";
import { usePetArt } from "@/theme/pet-art";
import { describeRepeat } from "@/utils/care-repeat";
import { formatDay } from "@/components/health/format";
import { getBlurPlaceholder, getPetImageUrl } from "@/utils/imagekit";
import { formatPetAge, formatPetDetails, translateValue } from "@/utils/pet-details";
import { clearRoutinePending } from "@/utils/routine-pending";
import { requestSwipeHint } from "@/utils/swipe-hint";

/** The portrait, and the two soft rings of the pet's colour around it. */
const PORTRAIT = 132;
const HALO = 208;
/** Space above the portrait's halo, inside the safe area. */
const TOP_GAP = 20;

/** The routine card lists this many activities; past that, its last row counts the rest. */
const MAX_ROWS = 5;

/** The care types the empty routine shows, as a hint of what to add. */
const EMPTY_HINT = ["feeding", "exercise", "grooming"] as const;

/** The portrait settles in once: a soft fade and a slight grow, no bounce. */
const portraitIn = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.92 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: Easing.out(Easing.cubic) },
}).duration(450);

function formatTime(time: string, t: Messages): string {
  const [h, m] = time.split(":").map(Number);
  return t.dates.time(h, m);
}

function firstTime(plan: CarePlanData): string {
  return [...plan.timesOfDay].sort()[0] ?? "24:00";
}

/**
 * Between polls for the routine: every second while it usually lands (5 to 10
 * seconds after the pet), so it shows within a second of being written, then
 * easing off. Gives up after about a minute, as before.
 */
function pollDelay(attempt: number): number {
  if (attempt < 12) return 1000;
  if (attempt < 18) return 2000;
  return 4000;
}
const MAX_POLLS = 26;

/** How long the portrait waits for the pet's profile before it shows what it has. */
const PORTRAIT_WAIT_MS = 1500;

/**
 * The pet's photo, else its type's avatar, in a halo of the pet's colour.
 * Until `ready` it only holds its space, so no stand-in shows and then swaps.
 */
function PetPortrait({
  photoUrl,
  species,
  ready,
}: {
  photoUrl?: string | null;
  species?: string | null;
  ready: boolean;
}) {
  const { shadows } = useTheme();
  const { wash } = usePetArt(species);
  const uri = getPetImageUrl(photoUrl, "avatar");
  const inner = PORTRAIT - 12;

  if (!ready) return <View style={{ width: HALO, height: HALO }} />;

  return (
    <Animated.View
      entering={FadeIn.duration(300)}
      className="items-center justify-center"
      style={{ width: HALO, height: HALO }}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <View
        className="absolute rounded-full"
        style={{ width: HALO, height: HALO, backgroundColor: withAlpha(wash, 0.3) }}
      />
      <View
        className="absolute rounded-full"
        style={{ width: HALO - 40, height: HALO - 40, backgroundColor: withAlpha(wash, 0.6) }}
      />
      <Animated.View
        entering={portraitIn}
        className="items-center justify-center rounded-full bg-card"
        style={[{ width: PORTRAIT, height: PORTRAIT }, shadows.raised]}
      >
        <View
          className="items-center justify-center overflow-hidden rounded-full"
          style={{ width: inner, height: inner, backgroundColor: wash }}
        >
          {uri ? (
            <ImageWithSkeleton
              source={{ uri }}
              placeholder={getBlurPlaceholder(photoUrl)}
              contentFit="cover"
              style={{ width: inner, height: inner, borderRadius: inner / 2 }}
            />
          ) : (
            <PetTypeAvatar species={species} size={inner} />
          )}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

export default function PetCreatedDoneScreen() {
  const { colors, shadows } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { petId, name, species, photoUrl, fromAi } = useLocalSearchParams<{
    petId?: string;
    name: string;
    species?: string;
    photoUrl?: string;
    fromAi?: string;
  }>();
  const petName = name || t.common.yourPet;

  // The params carry the name, and the species and photo when the flow knew
  // them; the rest of the profile arrives with the pets list.
  const { pets } = usePets();
  const pet = pets.find((p) => p.id === petId);
  // With neither in the params, the portrait waits for the profile, or a moment at most.
  const [waitedForPet, setWaitedForPet] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaitedForPet(true), PORTRAIT_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  const portraitReady = !!photoUrl || !!species || !!pet || waitedForPet;
  const facts = [
    pet ? formatPetDetails(pet, t) : translateValue(t.petFacts.species, species),
    pet ? formatPetAge(pet, t) : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const { plans, loading: plansLoading, refetch: refetchPlans } = useCarePlans(petId ?? null);
  const routine = useMemo(
    () => plans.filter((p) => p.isActive).sort((a, b) => firstTime(a).localeCompare(firstTime(b))),
    [plans],
  );
  const hasRoutine = routine.length > 0;
  // Reminders from documents are accepted before this screen; the routine
  // written from the description or answers still has to land.
  const hasGeneratedRoutine = routine.some((p) => p.source !== "suggestion");

  // A routine made from the owner's description or answers is written in the
  // background a few seconds after the pet, so keep looking until it lands.
  const routineIsGenerated = fromAi === "true" || fromAi === "form-routine";
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    if (!petId || hasGeneratedRoutine || !routineIsGenerated) return;
    let attempts = 0;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    function poll() {
      if (cancelled) return;
      if (attempts >= MAX_POLLS) {
        setGaveUp(true);
        return;
      }
      timer = setTimeout(() => {
        attempts++;
        void refetchPlans().then(poll);
      }, pollDelay(attempts));
    }
    poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [petId, hasGeneratedRoutine, routineIsGenerated, refetchPlans]);
  // Landed (or given up on): Home has nothing more to wait for.
  useEffect(() => {
    if (petId && (hasGeneratedRoutine || gaveUp)) clearRoutinePending(petId);
  }, [petId, hasGeneratedRoutine, gaveUp]);

  // The activity that comes round first gets an "Up next" tag. Occurrences
  // fetched before a generated routine landed are empty: fetch them again.
  const { today, upcoming, refetch: refetchOccurrences } = useOccurrences(petId ?? null);
  useEffect(() => {
    if (hasRoutine) void refetchOccurrences();
  }, [hasRoutine, hasGeneratedRoutine, refetchOccurrences]);
  const upNextPlanId = useMemo(() => {
    const open = [...today, ...upcoming].filter(
      (o) => o.status === "pending" || o.status === "rescheduled" || o.status === "snoozed",
    );
    open.sort((a, b) => `${a.dueDate} ${a.dueTime}`.localeCompare(`${b.dueDate} ${b.dueTime}`));
    return open[0]?.planId ?? null;
  }, [today, upcoming]);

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

  const settingUp =
    !!petId && (routineIsGenerated ? !hasGeneratedRoutine && !gaveUp : !hasRoutine && plansLoading);
  const shown = routine.length > MAX_ROWS ? routine.slice(0, MAX_ROWS - 1) : routine;
  const hiddenCount = routine.length - shown.length;
  const note =
    fromAi === "true"
      ? t.petDone.fromDescription
      : fromAi === "form-routine"
        ? t.petDone.fromPreferences
        : null;

  return (
    // The confetti and the list's fade span the window; the content keeps to the column.
    <ScreenBackground fullWidth>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <ScrollView
          className="flex-1"
          contentContainerClassName={CONTENT_COLUMN}
          contentContainerStyle={{ paddingTop: TOP_GAP, paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
        >
          <View className="items-center">
            <PetPortrait
              photoUrl={pet?.photoUrl ?? photoUrl}
              species={pet?.species ?? species}
              ready={portraitReady}
            />
          </View>

          <Animated.View
            entering={FadeInDown.delay(120).duration(450)}
            className="mt-2 items-center px-6"
          >
            <View className="flex-row items-center gap-[6px] rounded-full bg-success-light px-[12px] py-[6px]">
              <Ionicons name="checkmark-circle" size={16} color={colors.successText} />
              <Text className="text-caption font-semibold text-success-text">
                {t.petDone.allSet}
              </Text>
            </View>
            <Text
              accessibilityRole="header"
              // Keeps the name from dropping to a line of its own.
              lineBreakStrategyIOS="push-out"
              textBreakStrategy="balanced"
              className="mt-[12px] text-center text-h1 text-ink-navy"
            >
              {t.petDone.welcome(petName)}
            </Text>
            {/* Holds its line while the profile loads, so the card below doesn't jump. */}
            {facts || !portraitReady ? (
              <Text className="mt-[6px] text-center text-body text-text-secondary">
                {facts || "\u00A0"}
              </Text>
            ) : null}
          </Animated.View>

          <Animated.View
            entering={FadeInDown.delay(220).duration(450)}
            className="mx-5 mt-[28px] rounded-[20px] border border-card-line bg-card px-[16px] pt-[16px]"
            style={shadows.card}
          >
            <View className="flex-row items-center gap-[12px]">
              <Text accessibilityRole="header" className="flex-1 text-h3 text-text-primary">
                {t.petDone.routineTitle(petName)}
              </Text>
              {hasRoutine && (
                <View className="rounded-full bg-tint px-[10px] py-[4px]">
                  <Text className="text-caption font-semibold text-primary">
                    {t.petDone.activityCount(routine.length)}
                  </Text>
                </View>
              )}
            </View>
            {note && hasRoutine && (
              <View className="mt-[6px] flex-row items-center gap-[6px]">
                <Ionicons name="sparkles" size={13} color={colors.primary} />
                <Text className="flex-1 text-caption text-primary">{note}</Text>
              </View>
            )}

            {settingUp ? (
              <View className="mt-[8px] pb-[12px]">
                <CareActivitySkeleton count={3} variant="done" />
                {routineIsGenerated && (
                  <Text className="mt-[8px] text-center text-caption text-text-secondary">
                    {t.petDone.settingUp(petName)}
                  </Text>
                )}
              </View>
            ) : hasRoutine ? (
              <Animated.View entering={FadeIn.duration(300)} className="mt-[6px] pb-[4px]">
                {shown.map((plan, index) => {
                  // A one-time activity (a vaccine due next spring) says its day.
                  const when = t.petDone.routineWhen(
                    [...plan.timesOfDay].sort().map((time) => formatTime(time, t)),
                    plan.repeatRule.type === "once" ? formatDay(plan.startDate, t) : describeRepeat(plan.repeatRule, t),
                  );
                  const isNext = plan.id === upNextPlanId;
                  const label = t.common.labelValue(plan.title, when);
                  return (
                    <View key={plan.id}>
                      {index > 0 && <View className="ml-[56px] h-px bg-card-line" />}
                      <View
                        accessible
                        accessibilityLabel={isNext ? t.common.labelValue(label, t.petDone.upNext) : label}
                        className="flex-row items-center py-[12px]"
                      >
                        <CareTypeTile type={plan.type} size={44} shape="circle" />
                        <View className="ml-[12px] flex-1">
                          <Text
                            numberOfLines={1}
                            className="text-body font-semibold text-text-primary"
                          >
                            {plan.title}
                          </Text>
                          <Text
                            numberOfLines={2}
                            className="mt-[2px] text-caption text-text-secondary"
                          >
                            {when}
                          </Text>
                        </View>
                        {isNext && (
                          <View className="ml-[8px] rounded-full bg-primary-soft px-[10px] py-[4px]">
                            <Text className="text-[12px] font-semibold text-primary">
                              {t.petDone.upNext}
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                  );
                })}
                {hiddenCount > 0 && (
                  <>
                    <View className="ml-[56px] h-px bg-card-line" />
                    <Text className="py-[12px] pl-[56px] text-caption font-medium text-text-secondary">
                      {t.petDone.moreActivities(hiddenCount)}
                    </Text>
                  </>
                )}
              </Animated.View>
            ) : (
              <Animated.View entering={FadeIn.duration(300)} className="items-center pb-[20px] pt-[14px]">
                <View className="flex-row">
                  {EMPTY_HINT.map((type, index) => (
                    <CareTypeTile
                      key={type}
                      type={type}
                      size={44}
                      shape="circle"
                      className={`border-[3px] border-card ${index > 0 ? "-ml-[10px]" : ""}`}
                    />
                  ))}
                </View>
                <Text className="mt-[12px] text-center text-body font-semibold text-text-primary">
                  {t.petDone.noRoutineTitle}
                </Text>
                <Text className="mt-[4px] px-[8px] text-center text-caption text-text-secondary">
                  {t.petDone.noRoutineBody(petName)}
                </Text>
              </Animated.View>
            )}
          </Animated.View>
        </ScrollView>

        {/* Pulled up over the list's end, so the routine fades out under the button. */}
        <Animated.View
          entering={FadeIn.delay(320).duration(400)}
          className="-mt-[24px] px-5 pb-[16px] pt-[24px]"
          style={{
            experimental_backgroundImage: `linear-gradient(to bottom, ${withAlpha(colors.backgroundWarm, 0)} 0%, ${colors.backgroundWarm} 45%)`,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.petDone.goHome(petName)}
            onPress={() => {
              // The Done screen can be the only one in its stack, with nothing to dismiss.
              if (router.canDismiss()) router.dismissAll();
              requestSwipeHint();
              router.replace("/(tabs)");
            }}
            className={`h-[56px] flex-row items-center justify-center gap-[8px] rounded-full bg-primary active:opacity-80 ${CONTENT_COLUMN}`}
          >
            <Ionicons name="home-outline" size={20} color={colors.onPrimary} />
            <Text className="text-button text-on-primary">{t.petDone.goHome(petName)}</Text>
          </Pressable>
        </Animated.View>
      </SafeAreaView>

      {/* Bursts from behind the portrait as it appears. */}
      {portraitReady && (
        <Confetti
          originX={screenWidth / 2}
          originY={insets.top + TOP_GAP + HALO / 2}
          radius={PORTRAIT / 2}
          delay={150}
        />
      )}
    </ScreenBackground>
  );
}
