import { Image, type ImageProps } from "expo-image";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  FadeOut,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useTheme } from "@/theme";

// Pulses between two tones while the image loads.
const SHIMMER = {
  light: ["#E8DDD4", "#F5EDE6"],
  dark: ["#2D2622", "#38302B"],
} as const;

function Shimmer() {
  const progress = useSharedValue(0);
  const { scheme } = useTheme();
  const tones = SHIMMER[scheme];

  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [tones[0], tones[1]]),
  }));

  return (
    <Animated.View
      exiting={FadeOut.duration(300)}
      style={[StyleSheet.absoluteFill, animatedStyle]}
    />
  );
}

function SkeletonImageInner(props: ImageProps) {
  const { style, onLoad, source, ...rest } = props;
  const [loaded, setLoaded] = useState(false);

  const flat = (StyleSheet.flatten(style as any) ?? {}) as {
    width?: number;
    height?: number;
    borderRadius?: number;
  };

  return (
    <View
      style={{
        width: flat.width,
        height: flat.height,
        borderRadius: flat.borderRadius,
        overflow: "hidden",
      }}
    >
      {!loaded && <Shimmer />}
      <Image
        source={source}
        {...rest}
        style={style}
        onLoad={(e) => {
          setLoaded(true);
          onLoad?.(e);
        }}
        transition={300}
        cachePolicy="memory-disk"
      />
    </View>
  );
}

export function ImageWithSkeleton(props: ImageProps) {
  const { source } = props;
  const uri =
    source &&
    typeof source === "object" &&
    !Array.isArray(source) &&
    "uri" in source
      ? (source as { uri: string }).uri
      : undefined;

  return <SkeletonImageInner key={uri} {...props} />;
}
