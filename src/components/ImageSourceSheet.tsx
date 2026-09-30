import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { BottomSheet } from "./BottomSheet";

type ImageSourceSheetProps = {
  visible: boolean;
  onClose: () => void;
  onSelect: (source: "camera" | "gallery") => void;
};

export function ImageSourceSheet({
  visible,
  onClose,
  onSelect,
}: ImageSourceSheetProps) {
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View className="px-5 pb-4">
        {/* Header */}
        <View className="mb-4 flex-row items-center justify-between">
          <Text className="text-lg font-bold" style={{ color: "#1F2937" }}>
            Add Photo
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={onClose}
            className="items-center justify-center"
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: "#F3F4F6",
            }}
          >
            <Ionicons name="close" size={18} color="#6B7280" />
          </Pressable>
        </View>

        {/* Options */}
        <View className="gap-3">
          <Pressable
            accessibilityRole="button"
            onPress={() => onSelect("camera")}
            className="flex-row items-center rounded-2xl px-4 active:opacity-80"
            style={{
              height: 60,
              backgroundColor: "rgba(175,103,77,0.06)",
              borderWidth: 1,
              borderColor: "rgba(175,103,77,0.15)",
            }}
          >
            <View
              className="items-center justify-center rounded-full"
              style={{ width: 40, height: 40, backgroundColor: "#FFFFFF" }}
            >
              <Ionicons name="camera-outline" size={22} color="#af674d" />
            </View>
            <Text
              className="ml-3 font-semibold"
              style={{ fontSize: 15, color: "#1F2937" }}
            >
              Take Photo
            </Text>
            <View className="flex-1" />
            <Ionicons name="chevron-forward" size={18} color="#D1D5DB" />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => onSelect("gallery")}
            className="flex-row items-center rounded-2xl px-4 active:opacity-80"
            style={{
              height: 60,
              backgroundColor: "rgba(175,103,77,0.06)",
              borderWidth: 1,
              borderColor: "rgba(175,103,77,0.15)",
            }}
          >
            <View
              className="items-center justify-center rounded-full"
              style={{ width: 40, height: 40, backgroundColor: "#FFFFFF" }}
            >
              <Ionicons name="images-outline" size={22} color="#af674d" />
            </View>
            <Text
              className="ml-3 font-semibold"
              style={{ fontSize: 15, color: "#1F2937" }}
            >
              Choose from Gallery
            </Text>
            <View className="flex-1" />
            <Ionicons name="chevron-forward" size={18} color="#D1D5DB" />
          </Pressable>
        </View>
      </View>
    </BottomSheet>
  );
}
