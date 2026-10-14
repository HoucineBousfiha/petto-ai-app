import * as SplashScreen from "expo-splash-screen";
import { useEventListener } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, StyleSheet } from "react-native";
import Animated, { FadeOut, useReducedMotion } from "react-native-reanimated";
import { getThemeColors } from "@/theme";
import { cacheSplashVideos, LAUNCH_SCHEME, splashVideoUri } from "@/utils/splash-video";

/** A slow decoder or network never holds the launch: past this, a plain fade. */
const FIRST_FRAME_TIMEOUT_MS = 1200;
/** The video runs 2.4 s; if it stalls part-way, the app shows anyway. */
const PLAYBACK_TIMEOUT_MS = 4000;
const FADE_MS = 250;

const BACKGROUND = getThemeColors(LAUNCH_SCHEME).splash;
const SOURCE = splashVideoUri(LAUNCH_SCHEME);

type Props = {
  /** The saved appearance and language are applied, and no restart is coming. */
  canStart: boolean;
  /** The first screen can show: signed-in state known, its pictures loaded. */
  appReady: boolean;
};

/**
 * PETTO's launch animation, over the whole app. The native splash (a plain
 * background in the same colour) hands over on the video's first frame; the
 * last frame holds until the app is ready, then fades into the first screen.
 * It follows the device's appearance, as the native splash does. With Reduce
 * Motion on, or if the video can't play, the splash simply fades.
 */
export function AnimatedSplash({ canStart, appReady }: Props) {
  const reduceMotion = useReducedMotion();
  const [firstFrame, setFirstFrame] = useState(false);
  const [played, setPlayed] = useState(reduceMotion);
  const nativeHidden = useRef(false);

  const player = useVideoPlayer(reduceMotion ? null : SOURCE, (p) => {
    p.muted = true;
    p.loop = false;
    // Never pauses the owner's music or podcast.
    p.audioMixingMode = "mixWithOthers";
  });

  const hideNative = useCallback(() => {
    if (nativeHidden.current) return;
    nativeHidden.current = true;
    SplashScreen.hide();
  }, []);

  useEventListener(player, "playToEnd", () => setPlayed(true));
  useEventListener(player, "statusChange", ({ status }) => {
    if (status === "error") setPlayed(true);
  });

  // Plays as soon as the launch can go ahead. Its opening frames are the plain
  // background, so starting under the native splash loses nothing.
  useEffect(() => {
    if (!canStart || reduceMotion) return;
    player.play();
  }, [canStart, reduceMotion, player]);

  // The native splash gives way on the first frame, to an identical picture.
  useEffect(() => {
    if (!canStart || played) return;
    if (firstFrame) {
      hideNative();
      const stalled = setTimeout(() => setPlayed(true), PLAYBACK_TIMEOUT_MS);
      return () => clearTimeout(stalled);
    }
    const tooSlow = setTimeout(() => setPlayed(true), FIRST_FRAME_TIMEOUT_MS);
    return () => clearTimeout(tooSlow);
  }, [canStart, firstFrame, played, hideNative]);

  // Leaves once the animation is over and the app can show its first screen.
  const done = canStart && played && appReady;

  useEffect(() => {
    if (!done) return;
    hideNative();
    // Afterwards, so it never competes with the launch for the network.
    void cacheSplashVideos();
  }, [done, hideNative]);

  if (done) return null;

  return (
    <Animated.View
      pointerEvents="none"
      exiting={FadeOut.duration(FADE_MS)}
      style={[StyleSheet.absoluteFill, { backgroundColor: BACKGROUND, zIndex: 1000, elevation: 1000 }]}
    >
      {!reduceMotion && (
        <VideoView
          player={player}
          style={[StyleSheet.absoluteFill, { backgroundColor: BACKGROUND }]}
          contentFit="cover"
          nativeControls={false}
          allowsPictureInPicture={false}
          // A SurfaceView ignores its parent's opacity, so it wouldn't fade out.
          surfaceType={Platform.OS === "android" ? "textureView" : undefined}
          onFirstFrameRender={() => setFirstFrame(true)}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
        />
      )}
    </Animated.View>
  );
}
