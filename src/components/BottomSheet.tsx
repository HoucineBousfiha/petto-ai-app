/* eslint-disable react-hooks/immutability, react-hooks/refs */
"use no memo";

import { useCallback, useEffect, useRef, useState } from "react";
import { Dimensions, Modal, Pressable, View } from "react-native";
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

const SCREEN_HEIGHT = Dimensions.get("window").height;
const DISMISS_THRESHOLD = 120;
const VELOCITY_THRESHOLD = 500;

type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  fullScreen?: boolean;
};

export function BottomSheet({ visible, onClose, children, fullScreen }: BottomSheetProps) {
  const [showModal, setShowModal] = useState(false);
  const translateY = useSharedValue(SCREEN_HEIGHT);
  const backdropOpacity = useSharedValue(0);
  const isClosing = useRef(false);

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
      translateY.value = SCREEN_HEIGHT;
      backdropOpacity.value = 0;
      setShowModal(true);
    } else if (!visible && showModal && !isClosing.current) {
      animateClose();
    }
  }, [visible, showModal, translateY, backdropOpacity, animateClose]);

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

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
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
        <View className="flex-1 justify-end">
          <Animated.View
            className="absolute inset-0"
            style={[
              { backgroundColor: "rgba(0,0,0,0.4)" },
              backdropAnimStyle,
            ]}
          >
            <Pressable className="flex-1" onPress={animateClose} />
          </Animated.View>

          {fullScreen ? (
            <Animated.View
              className="overflow-hidden rounded-t-3xl bg-background"
              style={[sheetStyle, { height: SCREEN_HEIGHT * 0.92 }]}
            >
              <GestureDetector gesture={panGesture}>
                <Animated.View style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 10 }}>
                  <View className="items-center py-3">
                    <View
                      className="rounded-full"
                      style={{
                        width: 36,
                        height: 5,
                        backgroundColor: "rgba(255,255,255,0.6)",
                      }}
                    />
                  </View>
                </Animated.View>
              </GestureDetector>
              <View className="flex-1" style={{ paddingTop: 28 }}>{children}</View>
            </Animated.View>
          ) : (
            <GestureDetector gesture={panGesture}>
              <Animated.View
                className="rounded-t-3xl bg-white pb-8"
                style={sheetStyle}
              >
                <View className="items-center py-3">
                  <View
                    className="rounded-full"
                    style={{
                      width: 36,
                      height: 5,
                      backgroundColor: "#D1D5DB",
                    }}
                  />
                </View>
                {children}
              </Animated.View>
            </GestureDetector>
          )}
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}
