import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Pressable, View, type LayoutChangeEvent } from "react-native";
import { Text, TextInput } from "@/components/Text";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  cancelAnimation,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import type { PetPhotoDescription } from "@/hooks/use-pet-photo-description";
import { useT } from "@/i18n";
import { READING_DIRECTION } from "@/i18n/direction";
import { useTheme, withAlpha } from "@/theme";

export const DESCRIPTION_MAX = 500;
const SWEEP_WIDTH = 150;
// The text gets smaller as it fills the box, a step at a time, never below 15:
// past that it scrolls, and the expand button gives it room.
const FONT_STEPS = [19, 18, 17, 16, 15] as const;
// The input's own padding, set so the measuring text below matches it.
const INPUT_PADDING_Y = 6;
// Slack for the small differences between how a TextInput and a Text lay out.
const FIT_MARGIN = 4;

function typeStyle(size: number) {
  return { fontSize: size, lineHeight: Math.round(size * 1.58), letterSpacing: size >= 18 ? 0.3 : 0.15 };
}

/**
 * The Describe tab's text box. It keeps one height however much is written, so
 * what's below never moves; the expand button opens it full screen. While
 * the AI reads the photo and types its text in, the box glows and a light sweeps
 * across it.
 */
export function DescriptionBox({
  description,
  onDescriptionChange,
  placeholder,
  photoAi,
  height,
  onExpand,
  onVoice,
  working = false,
  compact = false,
  embedded = false,
}: {
  description: string;
  onDescriptionChange: (text: string) => void;
  placeholder: string;
  photoAi: PetPhotoDescription;
  height: number;
  onExpand: () => void;
  /** Opens describing by voice; the mic shows when it's given. */
  onVoice?: () => void;
  /** Other AI text (from voice) typing itself in: the box glows and waits as for the photo's. */
  working?: boolean;
  /** The sheet's smaller box. */
  compact?: boolean;
  /** Sits inside a card: no margin of its own, and no shadow at rest. */
  embedded?: boolean;
}) {
  const { colors, shadows } = useTheme();
  const t = useT();
  const busy = photoAi.busy || working;
  const glow = useSharedValue(0);
  const fontSize = useFittingFontSize(description);

  useEffect(() => {
    if (busy) {
      glow.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.sin) }), -1, true);
    } else {
      cancelAnimation(glow);
      glow.value = withTiming(0, { duration: 300 });
    }
  }, [busy, glow]);

  const glowStyle = useAnimatedStyle(() => ({
    borderColor: interpolateColor(glow.value, [0, 1], [colors.border, colors.primary]),
  }));

  return (
    <Animated.View
      className={`${compact ? "mx-4 rounded-2xl px-4 pb-2.5 pt-1.5" : embedded ? "rounded-[20px] px-4 pb-3 pt-1" : "mx-5 rounded-3xl px-4 pb-3 pt-1"}`}
      style={[
        {
          height,
          backgroundColor: colors.field,
          borderWidth: 1.5,
          ...(busy ? { boxShadow: `0px 0px 18px ${withAlpha(colors.primary, 0.35)}` } : embedded ? undefined : shadows.card),
        },
        glowStyle,
      ]}
    >
      {busy && <LightSweep rounded={compact ? 16 : embedded ? 20 : 24} />}

      <View className="flex-1" onLayout={fontSize.onBoxLayout}>
        <TextInput
          multiline
          maxLength={DESCRIPTION_MAX}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          value={description}
          onChangeText={onDescriptionChange}
          accessibilityLabel={t.addPet.describeLabel}
          // The AI's text is typing itself in.
          editable={!busy}
          scrollEnabled
          className="flex-1"
          style={{
            ...typeStyle(fontSize.size),
            textAlignVertical: "top",
            paddingHorizontal: 0,
            paddingVertical: INPUT_PADDING_Y,
            color: colors.textSoft,
            fontWeight: "500",
          }}
        />
        {fontSize.measure}
      </View>
      <View className={`${compact ? "mt-2" : "mt-3"} flex-row items-center gap-3`}>
        {onVoice && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.addPet.voice.title}
            onPress={onVoice}
            disabled={busy}
            hitSlop={8}
            className={`${compact ? "h-[32px] w-[32px]" : "h-[36px] w-[36px]"} items-center justify-center rounded-full bg-primary/10 active:opacity-60`}
            style={busy ? { opacity: 0.4 } : undefined}
          >
            <Ionicons name="mic-outline" size={compact ? 17 : 20} color={colors.primary} />
          </Pressable>
        )}
        <View className="flex-1" />
        <Text className="text-caption font-medium" style={{ color: colors.textMuted, direction: "ltr" }}>
          {description.length}/{DESCRIPTION_MAX}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.addPet.expandEditor}
          onPress={onExpand}
          disabled={busy}
          hitSlop={8}
          className={`${compact ? "h-[32px] w-[32px]" : "h-[36px] w-[36px]"} items-center justify-center rounded-full bg-primary/10 active:opacity-60`}
          style={busy ? { opacity: 0.4 } : undefined}
        >
          <Ionicons name="expand-outline" size={compact ? 16 : 18} color={colors.primary} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

/** A soft band of light crossing the box along the reading direction, again and again. */
function LightSweep({ rounded }: { rounded: number }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.quad) }), -1);
    return () => cancelAnimation(progress);
  }, [progress]);

  const bandStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: READING_DIRECTION * (-SWEEP_WIDTH + progress.value * (width + SWEEP_WIDTH)) },
      { skewX: "-18deg" },
    ],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(250)}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      className="absolute inset-0 overflow-hidden"
      style={{ borderRadius: rounded }}
    >
      <Animated.View
        className="absolute bottom-0 top-0"
        style={[
          {
            left: 0,
            width: SWEEP_WIDTH,
            experimental_backgroundImage: `linear-gradient(to right, ${withAlpha(colors.primary, 0)}, ${withAlpha(colors.primary, 0.14)}, ${withAlpha(colors.primary, 0)})`,
          },
          bandStyle,
        ]}
      />
    </Animated.View>
  );
}

/**
 * The largest of FONT_STEPS at which `text` fits the box without scrolling.
 * The text is laid out out of sight at every step, so it's right for any
 * language, word length or box width rather than guessed from its length.
 */
function useFittingFontSize(text: string) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [heights, setHeights] = useState<Record<number, number>>({});

  const onBoxLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox((current) => (current.width === width && current.height === height ? current : { width, height }));
  };
  const onMeasured = (step: number) => (e: LayoutChangeEvent) => {
    const height = e.nativeEvent.layout.height;
    setHeights((current) => (current[step] === height ? current : { ...current, [step]: height }));
  };

  const room = box.height - INPUT_PADDING_Y * 2 - FIT_MARGIN;
  const size =
    !text || !box.width
      ? FONT_STEPS[0]
      : (FONT_STEPS.find((step) => heights[step] !== undefined && heights[step] <= room) ??
        FONT_STEPS[FONT_STEPS.length - 1]);

  // A trailing line break only counts in a Text once something follows it.
  const measured = text.endsWith("\n") ? `${text}\u200B` : text;
  const measure =
    text && box.width ? (
      <View pointerEvents="none" className="absolute left-0 top-0 opacity-0" importantForAccessibility="no-hide-descendants">
        {FONT_STEPS.map((step) => (
          <Text
            key={step}
            onLayout={onMeasured(step)}
            className="absolute left-0 top-0"
            style={{ ...typeStyle(step), width: box.width - FIT_MARGIN, fontWeight: "500" }}
          >
            {measured}
          </Text>
        ))}
      </View>
    ) : null;

  return { size, onBoxLayout, measure };
}
