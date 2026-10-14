import * as Notifications from "expo-notifications";
import * as SplashScreen from "expo-splash-screen";
import { useEventListener } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, StyleSheet } from "react-native";
import Animated, { FadeOut, useReducedMotion } from "react-native-reanimated";
import { useCareFocus } from "@/hooks/use-care-focus";
import { markLaunchSplashGone } from "@/hooks/use-launch-splash";
import { parseCareReminderPayload } from "@/server/notifications/care-reminder-payload";
import { getThemeColors } from "@/theme";
import { cacheSplashVideos, LAUNCH_SCHEME, splashVideoUri } from "@/utils/splash-video";

/** A slow decoder or network never holds the launch: past this, a plain fade. */
const FIRST_FRAME_TIMEOUT_MS = 1200;
/** The video runs 2.4 s; if it stalls part-way, the app shows anyway. */
const PLAYBACK_TIMEOUT_MS = 4000;
const FADE_MS = 250;

const BACKGROUND = getThemeColors(LAUNCH_SCHEME).splash;
const SOURCE = splashVideoUri(LAUNCH_SCHEME);

/** Whether a tapped care reminder launched the app; it's read before the tap is handled. */
function launchedFromReminder(): boolean {
  const response = Notifications.getLastNotificationResponse();
  return (
    response?.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER &&
    parseCareReminderPayload(response.notification.request.content.data) !== null
  );
}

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
 * Motion on, or if the video can't play, the splash simply fades. So does a
 * launch from a tapped reminder or widget activity: the owner came for that
 * activity, not the animation. A widget's link can arrive after the video has
 * started; it's cut short then.
 */
export function AnimatedSplash({ canStart, appReady }: Props) {
  const [fromReminder] = useState(launchedFromReminder);
  const careFocus = useCareFocus();
  const skipAnimation = useReducedMotion() || fromReminder;
  const [firstFrame, setFirstFrame] = useState(false);
  const [played, setPlayed] = useState(skipAnimation);
  const nativeHidden = useRef(false);

  const player = useVideoPlayer(skipAnimation ? null : SOURCE, (p) => {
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
    if (!canStart || skipAnimation) return;
    player.play();
  }, [canStart, skipAnimation, player]);

  // A widget's activity link, or a reminder tapped while the video plays,
  // cuts it short. Latched: Home clears the request once it has opened it.
  const [cutShort, setCutShort] = useState(false);
  if (careFocus && !cutShort) setCutShort(true);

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
  const done = canStart && (played || cutShort) && appReady;

  useEffect(() => {
    if (!done) return;
    hideNative();
    markLaunchSplashGone();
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
      {!skipAnimation && (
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
