import { View } from "react-native";
import { useT } from "@/i18n";
import { BottomSheet } from "./BottomSheet";
import { ActionRow, SheetHeader } from "./sheet";

type ImageSourceSheetProps = {
  visible: boolean;
  onClose: () => void;
  onSelect: (source: "camera" | "gallery") => void;
  /** Under the title; pet photos say what the photo is for by default. */
  subtitle?: string;
};

export function ImageSourceSheet({
  visible,
  onClose,
  onSelect,
  subtitle,
}: ImageSourceSheetProps) {
  const t = useT();
  return (
    <BottomSheet visible={visible} onClose={onClose} surface="cream">
      <SheetHeader title={t.photo.addPhoto} subtitle={subtitle ?? t.photo.recognizeHint} onClose={onClose} />
      <View className="gap-2.5 px-4 pt-1">
        <ActionRow
          icon="camera-outline"
          title={t.photo.takePhoto}
          description={t.photo.useCamera}
          onPress={() => onSelect("camera")}
        />
        <ActionRow
          icon="image-multiple-outline"
          title={t.photo.chooseFromGallery}
          description={t.photo.pickExisting}
          onPress={() => onSelect("gallery")}
        />
      </View>
    </BottomSheet>
  );
}
