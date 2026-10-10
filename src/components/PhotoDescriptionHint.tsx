import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { MAX_FONT_SCALE } from "@/components/Text";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutUp,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import type { PetPhotoDescription } from "@/hooks/use-pet-photo-description";

// How long each "what the AI is doing" line stays before the next.
const STEP_MS = 1400;

/**
 * What the AI is doing with the photo, then what to add next and why: the
 * more the owner writes, the better the care plan. Under the photo on the
 * Describe tab, inside the box in the full-screen editor.
 */
export function PhotoDescriptionHint({
  photoAi,
  placement = "inline",
}: {
  photoAi: PetPhotoDescription;
  placement?: "inline" | "below-photo";
}) {
  const { colors } = useTheme();
  const t = useT();
  const steps = t.addPet.readingSteps;
  if (!photoAi.busy && !photoAi.hint) return null;
  const belowPhoto = placement === "below-photo";

  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(150)}
      accessibilityLiveRegion="polite"
      className={
        belowPhoto
          ? "mx-5 mt-3 items-center overflow-hidden rounded-2xl bg-primary/10 px-4 py-2"
          : "mt-2 overflow-hidden rounded-xl bg-primary/10 px-3 py-2"
      }
    >
      <View className={`flex-row items-center gap-2 ${belowPhoto ? "justify-center" : ""}`}>
        {photoAi.busy ? (
          <WorkingSparkle />
        ) : (
          <Ionicons name="sparkles" size={14} color={colors.primary} />
        )}
        <View className={belowPhoto ? "shrink" : "flex-1"}>
          {photoAi.reading ? (
            <ReadingSteps steps={steps} centered={belowPhoto} />
          ) : (
            // Writing is always the last step, whatever the reading got to.
            <HintLine
              text={photoAi.writing ? steps[steps.length - 1] : (photoAi.hint ?? "")}
              working={photoAi.writing}
              centered={belowPhoto}
            />
          )}
        </View>
      </View>
      {!photoAi.busy && (
        <Animated.Text
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          entering={FadeIn.delay(150).duration(250)}
          className={`mt-1 text-[12px] leading-[17px] text-text-secondary ${belowPhoto ? "text-center" : ""}`}
        >
          {t.addPet.planHint}
        </Animated.Text>
      )}
    </Animated.View>
  );
}

/** Walks through what the AI is doing, holding before the last step (writing). */
function ReadingSteps({ steps, centered }: { steps: readonly string[]; centered: boolean }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = setInterval(
      () => setStep((current) => Math.min(current + 1, steps.length - 2)),
      STEP_MS,
    );
    return () => clearInterval(timer);
  }, [steps.length]);
  return <HintLine text={steps[step]} working centered={centered} />;
}

function HintLine({ text, working, centered }: { text: string; working: boolean; centered: boolean }) {
  return (
    <Animated.Text
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      key={text}
      entering={working ? FadeInDown.duration(250) : FadeIn.duration(200)}
      exiting={working ? FadeOutUp.duration(200) : undefined}
      className={`text-caption font-medium text-primary ${centered ? "text-center" : ""}`}
    >
      {text}
    </Animated.Text>
  );
}

/** A sparkle that turns and breathes while the AI works. */
function WorkingSparkle() {
  const { colors } = useTheme();
  const beat = useSharedValue(0);
  useEffect(() => {
    beat.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(beat);
  }, [beat]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.6 + 0.4 * beat.value,
    transform: [{ scale: 0.85 + 0.3 * beat.value }, { rotate: `${beat.value * 25 - 12}deg` }],
  }));
  return (
    <Animated.View style={style}>
      <Ionicons name="sparkles" size={15} color={colors.primary} />
    </Animated.View>
  );
}
