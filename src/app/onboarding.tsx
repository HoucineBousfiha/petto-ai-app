import { useOnboarding } from "@/hooks/use-onboarding";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  Dimensions,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { ScreenBackground } from "@/components/ScreenBackground";
import { useTheme, withAlpha } from "@/theme";
import Animated, {
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const appLogo = require("../../design/app-logo-text.png");
const welcomeBg = require("../../design/onboarding/onboarding-screen1-ui.png");
const dailyCareBg = require("../../design/onboarding/onboarding-image-step2.png");
const remindersBg = require("../../design/onboarding/onboarding-image-step4.png");
const aiHistoryBg = require("../../design/onboarding/onboarding-image-step5.png");
const readyBg = require("../../design/onboarding/onboarding-image-step6.png");


type Step = {
  id: string;
  title: string;
  subtitle: string;
  buttonLabel: string;
  showLogo: boolean;
  disclaimer?: string;
  image?: ReturnType<typeof require>;
  imageOffset?: number;
};

const STEPS: Step[] = [
  {
    id: "welcome",
    title: "Meet your pet's everyday care companion",
    subtitle:
      "Keep care, reminders, history, and helpful AI in one simple place.",
    buttonLabel: "See how PETTO helps",
    showLogo: true,
  },
  {
    id: "daily-care",
    title: "Know what your pet needs today",
    subtitle:
      "See today's care at a glance and stay on top of the moments that matter.",
    buttonLabel: "Next",
    showLogo: false,
    image: dailyCareBg,
  },
  {
    id: "reminders",
    title: "Never miss the important moments",
    subtitle:
      "Set one-time or recurring reminders that fit your routine.",
    buttonLabel: "Next",
    showLogo: false,
    image: remindersBg,
    imageOffset: -40,
  },
  {
    id: "ai-history",
    title: "Understand your pet, with PETTO AI",
    subtitle:
      "Ask about routines, today's care, and recent activity with your pet's context built in.",
    buttonLabel: "Next",
    showLogo: false,
    image: aiHistoryBg,
  },
  {
    id: "ready",
    title: "Care. Share. Connect.",
    subtitle:
      "You're ready to make PETTO part of your pet's everyday routine.",
    buttonLabel: "Let's get started",
    showLogo: false,
    image: readyBg,
  },
];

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
  pageHeight,
}: {
  step: Step;
  pageHeight: number;
}) {
  const { colors, isDark } = useTheme();
  return (
    <View style={{ width: SCREEN_WIDTH, height: pageHeight }}>
      <Image
        source={step.image ?? welcomeBg}
        style={{
          position: "absolute",
          width: "100%",
          height: "100%",
          top: step.imageOffset ?? 0,
        }}
        resizeMode="cover"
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
          <Image
            source={appLogo}
            accessibilityLabel="Petto logo"
            className="h-32 w-32"
            resizeMode="contain"
          />
        </View>
      )}

      <View style={{ flex: 1 }} />

      <View
        style={{
          paddingHorizontal: 28,
          paddingTop: 24,
          paddingBottom: 16,
          zIndex: 15,
        }}
      >
        <Text
          className="font-bold text-text-primary"
          style={{ fontSize: 28, lineHeight: 36 }}
          maxFontSizeMultiplier={1.2}
        >
          {step.title}
        </Text>
        <Text
          className="mt-3 text-body text-text-secondary"
          maxFontSizeMultiplier={1.2}
        >
          {step.subtitle}
        </Text>
        {step.disclaimer && (
          <Text
            className="mt-2 text-caption italic text-text-muted"
          >
            {step.disclaimer}
          </Text>
        )}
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

  const currentIndexRef = useRef(0);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const index = Math.round(
        e.nativeEvent.contentOffset.x / SCREEN_WIDTH,
      );
      if (
        index !== currentIndexRef.current &&
        index >= 0 &&
        index < STEPS.length
      ) {
        currentIndexRef.current = index;
        setCurrentIndex(index);
      }
    },
    [],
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
        x: nextIndex * SCREEN_WIDTH,
        animated: true,
      });
    } else {
      handleComplete();
    }
  }, [currentIndex, handleComplete]);

  const isLastStep = currentIndex === STEPS.length - 1;

  return (
    <ScreenBackground>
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
                  pageHeight={pageHeight}
                />
              ))}
            </ScrollView>
          )}
        </View>

        <View className="px-7 pb-2 pt-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={STEPS[currentIndex].buttonLabel}
            onPress={handleNext}
            disabled={completing}
            className="flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
            style={[
              { height: 56 },
              completing ? { opacity: 0.6 } : undefined,
            ]}
          >
            <Text className="text-button font-medium text-white">
              {STEPS[currentIndex].buttonLabel}
            </Text>
            <Ionicons name="arrow-forward" size={20} color={colors.onPrimary} />
          </Pressable>

          {!isLastStep ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Skip onboarding"
              onPress={handleComplete}
              disabled={completing}
              className="mt-2 h-10 items-center justify-center active:opacity-70"
            >
              <Text className="text-button font-semibold text-primary">
                Skip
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
