import { View } from "react-native";
import { BottomSheet } from "./BottomSheet";
import { ActionRow, SheetHeader } from "./sheet";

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
    <BottomSheet visible={visible} onClose={onClose} surface="cream">
      <SheetHeader title="Add Photo" subtitle="Help us recognize your pet" onClose={onClose} />
      <View className="gap-2.5 px-4 pt-1">
        <ActionRow
          icon="camera-outline"
          title="Take Photo"
          description="Use your camera"
          onPress={() => onSelect("camera")}
        />
        <ActionRow
          icon="image-multiple-outline"
          title="Choose from Gallery"
          description="Pick a photo you already have"
          onPress={() => onSelect("gallery")}
        />
      </View>
    </BottomSheet>
  );
}
