import { useEffect, useMemo } from "react";
import {
  Animated,
  Dimensions,
  Modal,
  Pressable,
  View,
} from "react-native";

const SCREEN_HEIGHT = Dimensions.get("window").height;

type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
};

export function BottomSheet({ visible, onClose, children }: BottomSheetProps) {
  const translateY = useMemo(() => new Animated.Value(SCREEN_HEIGHT), []);
  const backdropOpacity = useMemo(() => new Animated.Value(0), []);

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          damping: 20,
          stiffness: 200,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: SCREEN_HEIGHT,
          duration: 250,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, translateY, backdropOpacity]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View className="flex-1 justify-end">
        <Animated.View
          className="absolute inset-0"
          style={{ backgroundColor: "rgba(0,0,0,0.4)", opacity: backdropOpacity }}
        >
          <Pressable className="flex-1" onPress={onClose} />
        </Animated.View>

        <Animated.View
          className="rounded-t-3xl bg-white pb-8"
          style={{ transform: [{ translateY }] }}
        >
          <View className="items-center py-3">
            <View
              className="rounded-full"
              style={{ width: 36, height: 5, backgroundColor: "#D1D5DB" }}
            />
          </View>
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}
