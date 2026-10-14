import { useOnboarding } from "@/hooks/use-onboarding";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import { Text } from "@/components/Text";
import { AppImage } from "@/components/AppImage";
import { ScreenBackground } from "@/components/ScreenBackground";
import { useT, type Messages } from "@/i18n";
import { FORWARD_ARROW, offsetFromStart } from "@/i18n/direction";
import { useTheme, withAlpha } from "@/theme";
import { CONTENT_COLUMN } from "@/theme/layout";
import Animated, {
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import type { AppImageName } from "@/utils/app-images";

type Step = {
  id: keyof Messages["onboarding"]["steps"];
  showLogo: boolean;
  image: AppImageName;
  imageOffset?: number;
};

// The words for each step are in the messages, under onboarding.steps.
const STEPS: Step[] = [
  { id: "welcome", showLogo: true, image: "onboarding-welcome" },
  { id: "dailyCare", showLogo: false, image: "onboarding-daily-care" },
  { id: "reminders", showLogo: false, image: "onboarding-reminders", imageOffset: -40 },
  { id: "aiHistory", showLogo: false, image: "onboarding-ai-history" },
  { id: "ready", showLogo: false, image: "onboarding-ready" },
];

/**
 * Wider than this for its height (an iPad, most of all turned sideways), a
 * page crops its photo past the photo's own fade under the text, so it adds one.
 */
const WIDE_PAGE = 0.75;

function Dot({ active }: { active: boolean }) {
  const { colors } = useTheme();
  const animatedStyle = useAnimatedStyle(() => ({
    width: withTiming(active ? 24 : 8, { duration: 250 }),
    opacity: withTiming(active ? 1 : 0.3, { duration: 250 }),
  }));

  return (
    <Animated.View
      style={[
        {
          height: 8,
          borderRadius: 4,
          backgroundColor: colors.primary,
          marginHorizontal: 3,
        },
        animatedStyle,
      ]}
    />
  );
}


function OnboardingPage({
  step,
  pageWidth,
  pageHeight,
}: {
  step: Step;
  pageWidth: number;
  pageHeight: number;
}) {
  const { colors, isDark } = useTheme();
  const t = useT();
  const copy = t.onboarding.steps[step.id];
  return (
    <View style={{ width: pageWidth, height: pageHeight }}>
      <AppImage
        name={step.image}
        className="absolute h-full w-full"
        style={{ top: step.imageOffset ?? 0 }}
      />
      {/* The photos fade to white where the text sits. Dark mode dims them and
          fades them into the screen instead, so the light text stays readable. */}
      {isDark && (
        <View
          pointerEvents="none"
          className="absolute inset-0"
          style={{
            experimental_backgroundImage: `linear-gradient(to bottom, ${withAlpha(colors.backgroundWarm, 0.35)} 0%, ${withAlpha(colors.backgroundWarm, 0.2)} 40%, ${colors.backgroundWarm} 82%)`,
          }}
        />
      )}
      {!isDark && pageWidth / pageHeight > WIDE_PAGE && (
        <View
          pointerEvents="none"
          className="absolute inset-0"
          style={{
            experimental_backgroundImage: `linear-gradient(to bottom, ${withAlpha(colors.backgroundWarm, 0)} 45%, ${withAlpha(colors.backgroundWarm, 0.9)} 78%, ${colors.backgroundWarm} 92%)`,
          }}
        />
      )}

      {step.showLogo && (
        <View
          className="items-center pt-14"
          style={{
            position: "relative",
            zIndex: 15,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.25,
            shadowRadius: 1,
            elevation: 4,
          }}
        >
          <AppImage
            name="app-logo-text"
            accessible
            accessibilityLabel={t.auth.logo}
            className="h-[84px] w-[84px]"
            contentFit="contain"
          />
        </View>
      )}

      <View style={{ flex: 1 }} />

      <View
        className={CONTENT_COLUMN}
        style={{
          paddingHorizontal: 28,
          paddingTop: 24,
          paddingBottom: 16,
          zIndex: 15,
        }}
      >
        <Text accessibilityRole="header"
          className="font-bold text-text-primary"
          style={{ fontSize: 28, lineHeight: 36 }}
          maxFontSizeMultiplier={1.2}
        >
          {copy.title}
        </Text>
        <Text
          className="mt-3 text-body text-text-secondary"
          maxFontSizeMultiplier={1.2}
        >
          {copy.subtitle}
        </Text>
      </View>
    </View>
  );
}

export default function OnboardingScreen() {
  const scrollViewRef = useRef<ScrollView>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [pageHeight, setPageHeight] = useState(0);
  const [completing, setCompleting] = useState(false);
  const { complete } = useOnboarding();
  const { colors } = useTheme();
  const t = useT();
  // Each page fills the window, which an iPad can turn or resize.
  const { width: pageWidth } = useWindowDimensions();
  /** The pager's full width, for measuring its offset from the first page. */
  const pagesWidth = STEPS.length * pageWidth;

  const currentIndexRef = useRef(0);

  // When the pages change width, the pager stays on the page it was on.
  useEffect(() => {
    scrollViewRef.current?.scrollTo({
      x: offsetFromStart(currentIndexRef.current * pageWidth, pagesWidth, pageWidth),
      animated: false,
    });
  }, [pageWidth, pagesWidth, pageHeight]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const x = offsetFromStart(e.nativeEvent.contentOffset.x, pagesWidth, pageWidth);
      const index = Math.round(x / pageWidth);
      if (
        index !== currentIndexRef.current &&
        index >= 0 &&
        index < STEPS.length
      ) {
        currentIndexRef.current = index;
        setCurrentIndex(index);
      }
    },
    [pageWidth, pagesWidth],
  );

  const handleComplete = useCallback(async () => {
    if (completing) return;
    setCompleting(true);
    await complete();
    router.replace("/pet/new");
  }, [complete, completing]);

  const handleNext = useCallback(() => {
    if (currentIndex < STEPS.length - 1) {
      const nextIndex = currentIndex + 1;
      scrollViewRef.current?.scrollTo({
        x: offsetFromStart(nextIndex * pageWidth, pagesWidth, pageWidth),
        animated: true,
      });
    } else {
      handleComplete();
    }
  }, [currentIndex, handleComplete, pageWidth, pagesWidth]);

  const isLastStep = currentIndex === STEPS.length - 1;
  const buttonLabel = t.onboarding.steps[STEPS[currentIndex].id].button;

  return (
    // The photos fill the window; the words and buttons keep to the column.
    <ScreenBackground fullWidth>
      <SafeAreaView className="flex-1" edges={["bottom"]}>
        <View
          className="flex-1"
          onLayout={(e) => setPageHeight(e.nativeEvent.layout.height)}
        >
          {pageHeight > 0 && (
            <ScrollView
              ref={scrollViewRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={16}
              onScroll={handleScroll}
              bounces={false}
              decelerationRate="fast"
            >
              {STEPS.map((step) => (
                <OnboardingPage
                  key={step.id}
                  step={step}
                  pageWidth={pageWidth}
                  pageHeight={pageHeight}
                />
              ))}
            </ScrollView>
          )}
        </View>

        <View className={`px-7 pb-2 pt-2 ${CONTENT_COLUMN}`}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={buttonLabel}
            onPress={handleNext}
            disabled={completing}
            className="flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
            style={[
              { height: 56 },
              completing ? { opacity: 0.6 } : undefined,
            ]}
          >
            <Text className="text-button font-medium text-white">
              {buttonLabel}
            </Text>
            <Ionicons name={FORWARD_ARROW} size={20} color={colors.onPrimary} />
          </Pressable>

          {!isLastStep ? (
            <Pressable
              hitSlop={5}
              accessibilityRole="button"
              accessibilityLabel={t.onboarding.skipLabel}
              onPress={handleComplete}
              disabled={completing}
              className="mt-2 h-10 items-center justify-center active:opacity-70"
            >
              <Text className="text-button font-semibold text-primary">
                {t.onboarding.skip}
              </Text>
            </Pressable>
          ) : (
            <View style={{ height: 48 }} />
          )}

          <View
            style={{
              flexDirection: "row",
              justifyContent: "center",
              alignItems: "center",
              marginTop: 4,
              marginBottom: 4,
            }}
          >
            {STEPS.map((step, index) => (
              <Dot key={step.id} active={index === currentIndex} />
            ))}
          </View>
        </View>
      </SafeAreaView>
    </ScreenBackground>
  );
}
