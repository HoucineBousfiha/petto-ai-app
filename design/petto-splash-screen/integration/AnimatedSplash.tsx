// src/components/AnimatedSplash.tsx
//
// Plays the PETTO splash video once over the app, then fades out.
// Native splash (plain background colour) → first video frame (same colour) → animation →
// last frame held until the app is ready → 250 ms fade into the first screen.
//
// Requires: expo-video, expo-splash-screen (both need a development build — PETTO already uses one).
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, StyleSheet, useColorScheme } from "react-native";
import Animated, { FadeOut } from "react-native-reanimated";
import { useVideoPlayer, VideoView } from "expo-video";
import * as SplashScreen from "expo-splash-screen";

// The colours the videos decode to on device (BT.709, limited range). Use the same values for the
// native splash background in app.json so native splash → video is pixel-identical.
export const SPLASH_BG = { light: "#FCF2EC", dark: "#110F0B" } as const;

const SOURCES = {
  light: require("@/assets/splash/petto-splash-light-1080x1920-60fps.mp4"),
  dark: require("@/assets/splash/petto-splash-dark-1080x1920-60fps.mp4"),
};

const MAX_WAIT_FOR_FIRST_FRAME_MS = 1200; // never let a slow decoder hold the app hostage

type Props = {
  /** true once fonts, Clerk, the restored query cache and the selected pet are ready */
  appReady: boolean;
  /** called after the overlay has faded away */
  onFinished?: () => void;
};

SplashScreen.preventAutoHideAsync().catch(() => {});

export function AnimatedSplash({ appReady, onFinished }: Props) {
  // The native splash can only follow the *system* appearance, so the video does too
  // (the in-app Light/Dark/System choice applies from the first real screen).
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const [played, setPlayed] = useState(false);
  const [visible, setVisible] = useState(true);
  const nativeHidden = useRef(false);

  const player = useVideoPlayer(SOURCES[scheme], (p) => {
    p.muted = true;
    p.loop = false;
    p.audioMixingMode = "mixWithOthers"; // never pause the owner's music or podcast
  });

  const hideNative = () => {
    if (nativeHidden.current) return;
    nativeHidden.current = true;
    SplashScreen.hideAsync().catch(() => {});
  };

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => setReduceMotion(false));
  }, []);

  // Reduce Motion: skip the animation entirely, go straight from the native splash to the app.
  useEffect(() => {
    if (reduceMotion) {
      setPlayed(true);
    } else if (reduceMotion === false) {
      player.play();
    }
  }, [reduceMotion, player]);

  useEffect(() => {
    const end = player.addListener("playToEnd", () => setPlayed(true));
    const status = player.addListener("statusChange", ({ status }) => {
      if (status === "error") {
        hideNative();
        setPlayed(true); // fall back to a plain fade
      }
    });
    const timer = setTimeout(() => {
      if (!nativeHidden.current) { hideNative(); setPlayed(true); }
    }, MAX_WAIT_FOR_FIRST_FRAME_MS);
    return () => { end.remove(); status.remove(); clearTimeout(timer); };
  }, [player]);

  // Leave only when both the animation has finished and the app can show real content.
  useEffect(() => {
    if (played && appReady) {
      hideNative();
      setVisible(false);
      const t = setTimeout(() => onFinished?.(), 260); // after the 250 ms fade
      return () => clearTimeout(t);
    }
  }, [played, appReady, onFinished]);

  if (!visible) return null;

  return (
    <Animated.View
      pointerEvents="none"
      exiting={FadeOut.duration(250)}
      style={[StyleSheet.absoluteFill, { backgroundColor: SPLASH_BG[scheme], zIndex: 999 }]}
      accessible
      accessibilityLabel="PETTO"
    >
      {!reduceMotion && (
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          nativeControls={false}
          allowsPictureInPicture={false}
          onFirstFrameRender={hideNative}
        />
      )}
    </Animated.View>
  );
}

/*
Usage in src/app/_layout.tsx (inside the providers, after the navigator):

  const appReady = fontsLoaded && clerkLoaded && cacheRestored && activePetResolved;
  return (
    <>
      <Stack ... />
      <AnimatedSplash appReady={appReady} />
    </>
  );

Remove any other SplashScreen.hideAsync() call in the root layout — this component owns it.
*/
