import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useEffect } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Text } from "@/components/Text";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  useReducedMotion,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { AppImage } from "@/components/AppImage";
import type { useImagePicker } from "@/hooks/use-image-picker";
import type { PetPhotoDescription } from "@/hooks/use-pet-photo-description";
import { useT } from "@/i18n";
import { useTheme, withAlpha } from "@/theme";

const THUMB = 64;
const THUMB_RADIUS = 18;
const BEAM_HEIGHT = 26;

// How far each upload stage fills the bar, as on the old round photo's ring.
const STAGE_PROGRESS = { idle: 0, reading: 0.2, uploading: 0.65, finalizing: 0.9, done: 1 } as const;

/**
 * The Describe tab's pet photo: a row at the top of its card, with a thumbnail
 * of the photo, its upload and what the AI is doing. Before there's a photo
 * it's a dashed upload zone; after, tapping it changes the photo and the bin
 * removes it.
 */
export function PetPhotoCard({
  imagePicker,
  photoAi,
  onPick,
  busy,
}: {
  imagePicker: ReturnType<typeof useImagePicker>;
  photoAi: PetPhotoDescription;
  onPick: () => void;
  /** Anything on the tab is working: the photo can't change meanwhile. */
  busy: boolean;
}) {
  const { colors } = useTheme();
  const t = useT();
  const copy = t.addPet.photoCard;
  const uri = imagePicker.uri;
  const uploading = imagePicker.uploading;
  const stage = imagePicker.uploadStage;

  const subtitle = uploading
    ? t.photo.stages[stage === "idle" ? "reading" : stage]
    : photoAi.busy
      ? copy.analyzing
      : copy.changeHint;

  // Nothing picked yet: the whole row is a dashed drop zone with an upload button.
  if (!uri) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.addPet.addPhoto}
        accessibilityHint={copy.addHint}
        accessibilityState={{ disabled: busy }}
        onPress={onPick}
        disabled={busy}
        // A fill and overflow-hidden keep the dashed corners round on Android.
        className="flex-row items-center overflow-hidden rounded-[20px] border-[1.5px] border-dashed border-primary-light bg-tint px-2.5 py-2 active:opacity-70"
      >
        <View className="h-[48px] w-[48px] items-center justify-center rounded-[14px] bg-primary-light/50">
          <AppImage name="upload-pet-photo" contentFit="contain" style={{ width: 40, height: 40 }} />
        </View>
        <View className="ml-3 flex-1">
          <Text numberOfLines={1} className="text-[16px] font-bold leading-[21px] text-text-primary">
            {copy.title}
          </Text>
          <Text numberOfLines={2} className="mt-0.5 text-[13px] leading-[18px] text-text-secondary">
            {copy.addHint}
          </Text>
        </View>
        <UploadButton />
      </Pressable>
    );
  }

  return (
    <View className="flex-row items-center">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.addPet.changePhoto}
        accessibilityState={{ disabled: busy, busy: uploading || photoAi.busy }}
        onPress={onPick}
        disabled={busy}
        className="flex-1 flex-row items-center active:opacity-70"
      >
        <Thumbnail uri={uri} scanning={photoAi.reading} uploading={uploading} />
        <View className="ml-3.5 flex-1">
          <Text numberOfLines={1} className="text-[16px] font-bold leading-[21px] text-text-primary">
            {copy.addedTitle}
          </Text>
          <View className="mt-0.5 flex-row items-center gap-1">
            {photoAi.busy && !uploading && (
              <Ionicons name="sparkles" size={12} color={colors.primary} />
            )}
            <Text
              numberOfLines={2}
              className={`shrink text-[13px] leading-[18px] ${
                uploading || photoAi.busy ? "font-medium text-primary" : "text-text-secondary"
              }`}
            >
              {subtitle}
            </Text>
          </View>
          {uploading && <UploadBar progress={STAGE_PROGRESS[stage]} />}
        </View>
      </Pressable>

      {busy ? null : (
        <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.addPet.removePhoto}
            onPress={() => imagePicker.reset()}
            hitSlop={4}
            className="ms-2 h-10 w-10 items-center justify-center rounded-full bg-danger-tint active:opacity-60"
          >
            <Ionicons name="trash-outline" size={18} color={colors.error} />
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

/** A round upload button whose arrow nudges upward now and then, inviting a tap. */
function UploadButton() {
  const { colors, shadows } = useTheme();
  const reduceMotion = useReducedMotion();
  const lift = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    lift.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 450, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 450, easing: Easing.in(Easing.quad) }),
        withDelay(1400, withTiming(0, { duration: 0 })),
      ),
      -1,
    );
    return () => cancelAnimation(lift);
  }, [lift, reduceMotion]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -3 * lift.value }] }));
  return (
    <View
      className="ms-2 h-[36px] w-[36px] items-center justify-center rounded-full bg-primary"
      style={shadows.raised}
    >
      <Animated.View style={iconStyle}>
        <Ionicons name="cloud-upload-outline" size={18} color={colors.onPrimary} />
      </Animated.View>
    </View>
  );
}

function Thumbnail({ uri, scanning, uploading }: { uri: string | null; scanning: boolean; uploading: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: THUMB, height: THUMB }}>
      <View
        className="h-full w-full items-center justify-center overflow-hidden bg-card"
        style={{ borderRadius: THUMB_RADIUS }}
      >
        {uri ? (
          <Animated.View key={uri} entering={FadeIn.duration(250)} className="h-full w-full">
            <Image source={{ uri }} style={{ width: THUMB, height: THUMB }} contentFit="cover" />
            {uploading && (
              <View
                className="absolute inset-0 items-center justify-center"
                style={{ backgroundColor: withAlpha(colors.photoBackdrop, 0.35) }}
              >
                <ActivityIndicator size="small" color={colors.onPhotoBackdrop} />
              </View>
            )}
          </Animated.View>
        ) : (
          <AppImage name="upload-pet-photo" contentFit="contain" style={{ width: 54, height: 54 }} />
        )}
      </View>
      {scanning && <ThumbScan />}
      {uri && !scanning && !uploading && (
        // Says the photo can be changed by tapping it.
        <View
          className="absolute h-[24px] w-[24px] items-center justify-center rounded-full border-2 border-card bg-primary"
          style={{ bottom: -4, end: -4 }}
        >
          <Ionicons name="camera" size={12} color={colors.onPrimary} />
        </View>
      )}
    </View>
  );
}

/** Over the thumbnail while the AI reads it: a warm tint, a sweeping beam and a breathing glow. */
function ThumbScan() {
  const { colors } = useTheme();
  const sweep = useSharedValue(0);
  const pulse = useSharedValue(0);

  useEffect(() => {
    sweep.value = withRepeat(withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.quad) }), -1, true);
    pulse.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => {
      cancelAnimation(sweep);
      cancelAnimation(pulse);
    };
  }, [sweep, pulse]);

  const beamStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -BEAM_HEIGHT + sweep.value * (THUMB + BEAM_HEIGHT) }],
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: 0.45 + 0.55 * pulse.value,
    transform: [{ scale: 1 + 0.04 * pulse.value }],
  }));
  const glow = colors.accent;

  return (
    <Animated.View
      pointerEvents="none"
      entering={FadeIn.duration(250)}
      exiting={FadeOut.duration(300)}
      className="absolute inset-0"
    >
      <View
        className="absolute inset-0 overflow-hidden"
        style={{ borderRadius: THUMB_RADIUS, backgroundColor: withAlpha(colors.primary, 0.18) }}
      >
        <Animated.View
          className="absolute inset-x-0"
          style={[
            {
              height: BEAM_HEIGHT,
              experimental_backgroundImage: `linear-gradient(to bottom, ${withAlpha(glow, 0)}, ${withAlpha(glow, 0.55)} 85%, ${withAlpha(glow, 0)})`,
            },
            beamStyle,
          ]}
        >
          <View
            className="absolute inset-x-0"
            style={{
              top: BEAM_HEIGHT * 0.85 - 1,
              height: 2,
              backgroundColor: withAlpha(colors.onPrimary, 0.9),
              boxShadow: `0px 0px 6px ${glow}`,
            }}
          />
        </Animated.View>
      </View>
      <Animated.View
        className="absolute"
        style={[
          {
            top: -3,
            bottom: -3,
            start: -3,
            end: -3,
            borderRadius: THUMB_RADIUS + 3,
            borderWidth: 2,
            borderColor: colors.primary,
            boxShadow: `0px 0px 10px ${withAlpha(colors.primary, 0.45)}`,
          },
          ringStyle,
        ]}
      />
      <View className="absolute" style={{ top: -7, end: -7 }}>
        <Ionicons name="sparkles" size={15} color={glow} />
      </View>
    </Animated.View>
  );
}

function UploadBar({ progress }: { progress: number }) {
  const width = useSharedValue(progress);
  useEffect(() => {
    width.value = withTiming(progress, { duration: 600, easing: Easing.out(Easing.cubic) });
  }, [progress, width]);
  const style = useAnimatedStyle(() => ({ width: `${Math.max(4, width.value * 100)}%` }));
  return (
    <View className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-track">
      <Animated.View className="h-full rounded-full bg-primary" style={style} />
    </View>
  );
}
