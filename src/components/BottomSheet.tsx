/* eslint-disable react-hooks/immutability, react-hooks/refs */
"use no memo";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Keyboard,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  View,
  type KeyboardEvent,
} from "react-native";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import { ToastViewport } from "@/components/Toast";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";

const SCREEN_HEIGHT = Dimensions.get("window").height;
const DISMISS_THRESHOLD = 120;
const VELOCITY_THRESHOLD = 500;
// An expandable sheet rests at this height and opens up to leave this gap at the top,
// the same gap a full-screen sheet leaves.
const EXPANDABLE_RESTING_HEIGHT = SCREEN_HEIGHT * 0.55;
const EXPANDED_TOP_GAP = SCREEN_HEIGHT * 0.08;
const SNAP_SPRING = { damping: 28, stiffness: 280, mass: 0.8 };
// What a short sheet keeps between its last button and the keyboard.
const KEYBOARD_GAP = 16;

/** Animates the next layout change along with the keyboard, as KeyboardAvoidingView does. */
function moveWithKeyboard({ duration, easing }: KeyboardEvent) {
  if (!duration || !easing) return;
  LayoutAnimation.configureNext({
    duration: Math.max(duration, 10),
    update: {
      duration: Math.max(duration, 10),
      type: LayoutAnimation.Types[easing] ?? LayoutAnimation.Types.keyboard,
    },
  });
}

type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  fullScreen?: boolean;
  /**
   * Short sheets only (full-screen ones are always cream). "cream" is the
   * design system's surface, under cards; the Add a pet flow keeps the card colour.
   */
  surface?: "white" | "cream";
  /**
   * For short sheets with a long list. Dragging the handle or `header` moves
   * the sheet between its resting height and full screen (and down to
   * dismiss), while `children` scroll freely and fill the rest. It also opens
   * up when the keyboard does, so the list stays above it.
   */
  expandable?: boolean;
  /** An expandable sheet's fixed top part, e.g. its title and search field. */
  header?: React.ReactNode;
};

/**
 * Makes room for the keyboard by itself: a short sheet rises above it and a
 * full-screen one ends at its top, so the buttons at the bottom stay in reach.
 * Don't wrap a sheet's content in a KeyboardAvoidingView; it measures from the
 * sheet's top rather than the screen's and leaves them under the keyboard.
 */
export function BottomSheet({
  visible,
  onClose,
  children,
  fullScreen,
  surface = "white",
  expandable,
  header,
}: BottomSheetProps) {
  const { backdrop } = useTheme();
  const t = useT();
  const [showModal, setShowModal] = useState(false);
  const translateY = useSharedValue(SCREEN_HEIGHT);
  const backdropOpacity = useSharedValue(0);
  const isClosing = useRef(false);

  // Expandable sheets only.
  const sheetHeight = useSharedValue(EXPANDABLE_RESTING_HEIGHT);
  const dragStartHeight = useSharedValue(0);
  // The window's height shrinks if Android resizes it for the keyboard;
  // whatever the keyboard still covers is padded away.
  const windowHeight = useSharedValue(SCREEN_HEIGHT);
  const [layoutHeight, setLayoutHeight] = useState(SCREEN_HEIGHT);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const keyboardOverlap = Math.max(0, keyboardHeight - (SCREEN_HEIGHT - layoutHeight));
  // A full-screen sheet keeps its top where it was when Android shrinks the window.
  const fullScreenHeight = SCREEN_HEIGHT * 0.92 - (keyboardHeight - keyboardOverlap);

  const onClosed = useCallback(() => {
    setShowModal(false);
    isClosing.current = false;
    onClose();
  }, [onClose]);

  const markClosing = useCallback(() => {
    isClosing.current = true;
  }, []);

  const animateOpen = useCallback(() => {
    translateY.value = withSpring(0, {
      damping: 28,
      stiffness: 280,
      mass: 0.8,
    });
    backdropOpacity.value = withTiming(1, { duration: 250 });
  }, [translateY, backdropOpacity]);

  const animateClose = useCallback(() => {
    if (isClosing.current) return;
    isClosing.current = true;
    backdropOpacity.value = withTiming(0, { duration: 200 });
    translateY.value = withTiming(
      SCREEN_HEIGHT,
      { duration: 300 },
      (finished) => {
        "worklet";
        if (finished) {
          runOnJS(onClosed)();
        }
      },
    );
  }, [translateY, backdropOpacity, onClosed]);

  useEffect(() => {
    if (visible && !showModal && !isClosing.current) {
      // A keyboard left up for the screen behind would cover the new sheet.
      // Dismissed before the sheet's content mounts, so an autoFocus field in it still works.
      Keyboard.dismiss();
      translateY.value = SCREEN_HEIGHT;
      backdropOpacity.value = 0;
      sheetHeight.value = EXPANDABLE_RESTING_HEIGHT;
      setShowModal(true);
    } else if (!visible && showModal && !isClosing.current) {
      animateClose();
    }
  }, [visible, showModal, translateY, backdropOpacity, sheetHeight, animateClose]);

  useEffect(() => {
    if (showModal && !isClosing.current) {
      const frame = requestAnimationFrame(() => animateOpen());
      return () => cancelAnimationFrame(frame);
    }
  }, [showModal, animateOpen]);

  const panGesture = Gesture.Pan()
    .onUpdate((event) => {
      "worklet";
      const ty = Math.max(0, event.translationY);
      translateY.value = ty;
      backdropOpacity.value = 1 - ty / SCREEN_HEIGHT;
    })
    .onEnd((event) => {
      "worklet";
      if (
        event.translationY > DISMISS_THRESHOLD ||
        event.velocityY > VELOCITY_THRESHOLD
      ) {
        runOnJS(markClosing)();
        backdropOpacity.value = withTiming(0, { duration: 200 });
        translateY.value = withTiming(
          SCREEN_HEIGHT,
          { duration: 300 },
          (finished) => {
            "worklet";
            if (finished) {
              runOnJS(onClosed)();
            }
          },
        );
      } else {
        translateY.value = withSpring(0, {
          damping: 28,
          stiffness: 280,
          mass: 0.8,
        });
        backdropOpacity.value = withTiming(1, { duration: 200 });
      }
    });

  useEffect(() => {
    if (!showModal) return;
    // On iOS a sheet makes room as the keyboard starts to rise, moving with it.
    // An expandable one waits until the keyboard is up, then opens to full height.
    const early = Platform.OS === "ios" && !expandable;
    const shown = Keyboard.addListener(early ? "keyboardWillShow" : "keyboardDidShow", (e) => {
      if (early) moveWithKeyboard(e);
      setKeyboardHeight(e.endCoordinates.height);
      if (expandable) {
        sheetHeight.value = withSpring(windowHeight.value - EXPANDED_TOP_GAP, SNAP_SPRING);
      }
    });
    const hidden = Keyboard.addListener(early ? "keyboardWillHide" : "keyboardDidHide", (e) => {
      if (early) moveWithKeyboard(e);
      setKeyboardHeight(0);
    });
    return () => {
      shown.remove();
      hidden.remove();
      setKeyboardHeight(0);
    };
  }, [expandable, showModal, sheetHeight, windowHeight]);

  // Above its resting height a drag resizes the sheet; below it, the sheet
  // slides down as a short sheet does, and far enough dismisses it.
  const expandPan = Gesture.Pan()
    .onStart(() => {
      "worklet";
      dragStartHeight.value = Math.min(sheetHeight.value, windowHeight.value - EXPANDED_TOP_GAP);
    })
    .onUpdate((event) => {
      "worklet";
      const expanded = windowHeight.value - EXPANDED_TOP_GAP;
      const resting = Math.min(EXPANDABLE_RESTING_HEIGHT, expanded);
      const next = dragStartHeight.value - event.translationY;
      if (next >= resting) {
        sheetHeight.value = Math.min(next, expanded);
        translateY.value = 0;
      } else {
        sheetHeight.value = resting;
        translateY.value = resting - next;
        backdropOpacity.value = 1 - translateY.value / SCREEN_HEIGHT;
      }
    })
    .onEnd((event) => {
      "worklet";
      if (
        translateY.value > DISMISS_THRESHOLD ||
        (translateY.value > 0 && event.velocityY > VELOCITY_THRESHOLD)
      ) {
        runOnJS(markClosing)();
        backdropOpacity.value = withTiming(0, { duration: 200 });
        translateY.value = withTiming(SCREEN_HEIGHT, { duration: 300 }, (finished) => {
          "worklet";
          if (finished) runOnJS(onClosed)();
        });
        return;
      }
      translateY.value = withSpring(0, SNAP_SPRING);
      backdropOpacity.value = withTiming(1, { duration: 200 });
      const expanded = windowHeight.value - EXPANDED_TOP_GAP;
      const resting = Math.min(EXPANDABLE_RESTING_HEIGHT, expanded);
      let target: number;
      if (event.velocityY < -VELOCITY_THRESHOLD) target = expanded;
      else if (event.velocityY > VELOCITY_THRESHOLD) target = resting;
      else target = sheetHeight.value > (resting + expanded) / 2 ? expanded : resting;
      sheetHeight.value = withSpring(target, SNAP_SPRING);
    });

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const expandableHeightStyle = useAnimatedStyle(() => ({
    height: Math.min(sheetHeight.value, windowHeight.value - EXPANDED_TOP_GAP),
  }));

  const backdropAnimStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  if (!showModal) return null;

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={animateClose}
      onShow={animateOpen}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <View
          className="flex-1 justify-end"
          // VoiceOver's two-finger scrub closes the sheet, like Android's back.
          onAccessibilityEscape={animateClose}
          onLayout={(e) => {
            const height = e.nativeEvent.layout.height;
            windowHeight.value = height;
            setLayoutHeight(height);
          }}
        >
          <Animated.View
            className="absolute inset-0"
            style={[{ backgroundColor: backdrop }, backdropAnimStyle]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.common.close}
              className="flex-1"
              onPress={animateClose}
            />
          </Animated.View>

          {expandable && !fullScreen ? (
            <Animated.View
              className={`overflow-hidden rounded-t-3xl ${surface === "cream" ? "bg-background" : "bg-card"}`}
              style={[sheetStyle, expandableHeightStyle]}
            >
              <GestureDetector gesture={expandPan}>
                <Animated.View>
                  <View className="items-center py-3">
                    <View className="h-[5px] w-[36px] rounded-full bg-outline" />
                  </View>
                  {header}
                </Animated.View>
              </GestureDetector>
              {/* Outside the drag gesture, so a list in here scrolls. */}
              <View className="flex-1" style={{ paddingBottom: keyboardOverlap || 32 }}>
                {children}
              </View>
            </Animated.View>
          ) : fullScreen ? (
            <Animated.View
              className="overflow-hidden rounded-t-3xl bg-background"
              style={[sheetStyle, { height: fullScreenHeight }]}
            >
              <GestureDetector gesture={panGesture}>
                <Animated.View style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 10 }}>
                  <View className="items-center py-3">
                    <View className="h-[5px] w-[36px] rounded-full bg-outline" />
                  </View>
                </Animated.View>
              </GestureDetector>
              <View className="flex-1" style={{ paddingTop: 28, paddingBottom: keyboardOverlap }}>
                {children}
              </View>
            </Animated.View>
          ) : (
            <GestureDetector gesture={panGesture}>
              <Animated.View
                className={`rounded-t-3xl ${surface === "cream" ? "bg-background" : "bg-card"}`}
                style={[
                  sheetStyle,
                  { paddingBottom: keyboardOverlap ? keyboardOverlap + KEYBOARD_GAP : 32 },
                ]}
              >
                <View className="items-center py-3">
                  <View className="h-[5px] w-[36px] rounded-full bg-outline" />
                </View>
                {children}
              </Animated.View>
            </GestureDetector>
          )}
        </View>
        {/* The modal covers the app's own toasts, so the sheet shows them while it's open. */}
        <ToastViewport active={visible} />
      </GestureHandlerRootView>
    </Modal>
  );
}
