import { Ionicons } from "@expo/vector-icons";
import { useEffect, useId } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import Svg, { Circle, Defs, Line, LinearGradient, Stop } from "react-native-svg";
import { useTheme, withAlpha } from "@/theme";

// How far the spinning ring sits outside the photo.
const RING_GAP = 10;
const BEAM_HEIGHT = 46;
const GRID_STEP = 14;
// Where the sparkles twinkle around the ring, in degrees from the top, with their size.
const SPARKLES = [
  { angle: 38, size: 16, phase: 0 },
  { angle: 205, size: 12, phase: 0.35 },
  { angle: 300, size: 14, phase: 0.7 },
] as const;

/**
 * Over a round photo while the AI reads it: a scan beam sweeps across a faint
 * grid, an arc of light circles the photo, a halo pulses out and sparkles twinkle.
 * Lays itself out around a `size` circle; give it the photo's top-left corner.
 */
export function AiPhotoScan({ size }: { size: number }) {
  const { colors } = useTheme();
  // Gradient ids must be unique per drawing; useId's colons don't survive url(#…).
  const arcId = `arc${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const sweep = useSharedValue(0);
  const spin = useSharedValue(0);
  const pulse = useSharedValue(0);
  const twinkle = useSharedValue(0);

  useEffect(() => {
    sweep.value = withRepeat(
      withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
    spin.value = withRepeat(withTiming(1, { duration: 1700, easing: Easing.linear }), -1);
    pulse.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1);
    twinkle.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.linear }), -1);
    return () => {
      cancelAnimation(sweep);
      cancelAnimation(spin);
      cancelAnimation(pulse);
      cancelAnimation(twinkle);
    };
  }, [sweep, spin, pulse, twinkle]);

  const beamStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -BEAM_HEIGHT + sweep.value * (size + BEAM_HEIGHT) }],
  }));
  const spinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value * 360}deg` }],
  }));
  const haloStyle = useAnimatedStyle(() => ({
    opacity: 0.55 * (1 - pulse.value),
    transform: [{ scale: 1 + pulse.value * 0.22 }],
  }));

  const ring = size + RING_GAP * 2;
  const arcRadius = ring / 2 - 2;
  const arcLength = 2 * Math.PI * arcRadius;
  const glow = colors.accent;

  return (
    <Animated.View
      pointerEvents="none"
      entering={FadeIn.duration(250)}
      exiting={FadeOut.duration(300)}
      className="absolute"
      style={{ left: -RING_GAP, top: -RING_GAP, width: ring, height: ring }}
    >
      {/* Halo pulsing out from the photo */}
      <Animated.View
        className="absolute rounded-full"
        style={[
          {
            left: RING_GAP,
            top: RING_GAP,
            width: size,
            height: size,
            borderWidth: 2,
            borderColor: colors.primary,
          },
          haloStyle,
        ]}
      />

      {/* Inside the photo: a warm tint, a faint grid and the sweeping beam */}
      <View
        className="absolute overflow-hidden rounded-full"
        style={{
          left: RING_GAP,
          top: RING_GAP,
          width: size,
          height: size,
          backgroundColor: withAlpha(colors.primary, 0.16),
        }}
      >
        <Svg width={size} height={size} style={{ position: "absolute" }}>
          {Array.from({ length: Math.floor(size / GRID_STEP) }, (_, i) => (i + 1) * GRID_STEP).map(
            (at) => (
              <GridLines key={at} at={at} size={size} color={withAlpha(colors.onPrimary, 0.16)} />
            ),
          )}
        </Svg>
        <Animated.View
          className="absolute inset-x-0"
          style={[
            {
              height: BEAM_HEIGHT,
              experimental_backgroundImage: `linear-gradient(to bottom, ${withAlpha(glow, 0)}, ${withAlpha(glow, 0.5)} 85%, ${withAlpha(glow, 0)})`,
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
              boxShadow: `0px 0px 8px ${glow}`,
            }}
          />
        </Animated.View>
      </View>

      {/* Arc of light circling the photo, over a dotted track */}
      <Svg width={ring} height={ring} style={{ position: "absolute" }}>
        <Circle
          cx={ring / 2}
          cy={ring / 2}
          r={arcRadius}
          stroke={withAlpha(colors.primary, 0.35)}
          strokeWidth={1.5}
          strokeDasharray="2 6"
          fill="none"
        />
      </Svg>
      <Animated.View className="absolute inset-0" style={spinStyle}>
        <Svg width={ring} height={ring}>
          <Defs>
            <LinearGradient id={arcId} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={colors.primary} stopOpacity={1} />
              <Stop offset="1" stopColor={glow} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Circle
            cx={ring / 2}
            cy={ring / 2}
            r={arcRadius}
            stroke={`url(#${arcId})`}
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeDasharray={`${arcLength * 0.32} ${arcLength}`}
            fill="none"
          />
        </Svg>
      </Animated.View>

      {SPARKLES.map((sparkle) => (
        <Sparkle
          key={sparkle.angle}
          {...sparkle}
          radius={ring / 2}
          twinkle={twinkle}
          color={sparkle.phase === 0 ? colors.primary : glow}
        />
      ))}
    </Animated.View>
  );
}

function GridLines({ at, size, color }: { at: number; size: number; color: string }) {
  return (
    <>
      <Line x1={at} y1={0} x2={at} y2={size} stroke={color} strokeWidth={0.75} />
      <Line x1={0} y1={at} x2={size} y2={at} stroke={color} strokeWidth={0.75} />
    </>
  );
}

function Sparkle({
  angle,
  size,
  phase,
  radius,
  twinkle,
  color,
}: {
  angle: number;
  size: number;
  phase: number;
  radius: number;
  twinkle: SharedValue<number>;
  color: string;
}) {
  const style = useAnimatedStyle(() => {
    // Each sparkle peaks at its own moment in the shared cycle.
    const wave = 0.5 + 0.5 * Math.sin(2 * Math.PI * (twinkle.value + phase));
    return { opacity: 0.25 + 0.75 * wave, transform: [{ scale: 0.6 + 0.5 * wave }] };
  });
  const rad = (angle * Math.PI) / 180;
  // Just outside the ring, so it never covers the pet's face.
  const distance = radius + 4;
  return (
    <Animated.View
      className="absolute"
      style={[
        {
          left: radius + Math.sin(rad) * distance - size / 2,
          top: radius - Math.cos(rad) * distance - size / 2,
        },
        style,
      ]}
    >
      <Ionicons name="sparkles" size={size} color={color} />
    </Animated.View>
  );
}
