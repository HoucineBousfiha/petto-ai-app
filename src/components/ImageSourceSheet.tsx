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
  /** Replaces "Add a photo", e.g. for vet papers. */
  title?: string;
  /** Adds a third choice, a file from the phone (PDFs too). */
  onSelectFiles?: () => void;
  /** Wording for documents rather than a pet photo. */
  labels?: { camera: string; cameraHint: string; gallery: string; galleryHint: string; files: string; filesHint: string };
};

export function ImageSourceSheet({
  visible,
  onClose,
  onSelect,
  subtitle,
  title,
  onSelectFiles,
  labels,
}: ImageSourceSheetProps) {
  const t = useT();
  return (
    <BottomSheet visible={visible} onClose={onClose} surface="cream">
      <SheetHeader title={title ?? t.photo.addPhoto} subtitle={subtitle ?? t.photo.recognizeHint} onClose={onClose} />
      <View className="gap-2.5 px-4 pt-1">
        <ActionRow
          icon="camera-outline"
          title={labels?.camera ?? t.photo.takePhoto}
          description={labels?.cameraHint ?? t.photo.useCamera}
          onPress={() => onSelect("camera")}
        />
        <ActionRow
          icon="image-multiple-outline"
          title={labels?.gallery ?? t.photo.chooseFromGallery}
          description={labels?.galleryHint ?? t.photo.pickExisting}
          onPress={() => onSelect("gallery")}
        />
        {onSelectFiles && labels && (
          <ActionRow
            icon="file-document-outline"
            title={labels.files}
            description={labels.filesHint}
            onPress={onSelectFiles}
          />
        )}
      </View>
    </BottomSheet>
  );
}
