import { View } from "react-native";
import { DescriptionBox } from "@/components/DescriptionBox";
import { DocumentUploadArea } from "@/components/health/DocumentUploadArea";
import { PetPhotoCard } from "@/components/PetPhotoCard";
import { PhotoDescriptionHint } from "@/components/PhotoDescriptionHint";
import type { useImagePicker } from "@/hooks/use-image-picker";
import type { PetDocuments } from "@/hooks/use-pet-documents";
import type { PetPhotoDescription } from "@/hooks/use-pet-photo-description";
import type { VoiceDescription } from "@/hooks/use-voice-description";
import { useT } from "@/i18n";
import { useTheme, withAlpha } from "@/theme";

// The cards let the scenery behind them show through, just a little.
const CARD_GLASS = 0.86;

/**
 * Add a pet's Describe tab, on the full screen and in the sheet alike: the
 * photo and the description share a card (either one is enough for the AI),
 * with the vet papers under it.
 */
export function AddPetDescribeCards({
  description,
  onDescriptionChange,
  imagePicker,
  photoAi,
  voice,
  documents,
  busy,
  onExpand,
  boxHeight,
}: {
  description: string;
  onDescriptionChange: (text: string) => void;
  imagePicker: ReturnType<typeof useImagePicker>;
  photoAi: PetPhotoDescription;
  voice: VoiceDescription;
  documents: PetDocuments;
  /** Anything on the tab is working: the photo can't change meanwhile. */
  busy: boolean;
  onExpand: () => void;
  boxHeight: number;
}) {
  const { colors, shadows } = useTheme();
  const t = useT();
  return (
    <>
      <View
        className="mx-5 rounded-[24px] border border-card-line p-3"
        style={[shadows.card, { backgroundColor: withAlpha(colors.card, CARD_GLASS) }]}
      >
        <View className="pb-3">
          {/* Picking a photo here also has the AI describe the pet in it. */}
          <PetPhotoCard imagePicker={imagePicker} photoAi={photoAi} onPick={photoAi.pickPhoto} busy={busy} />
          {/* What the AI is doing with the photo, then what to add. */}
          <PhotoDescriptionHint photoAi={photoAi} />
        </View>
        <DescriptionBox
          description={description}
          onDescriptionChange={onDescriptionChange}
          placeholder={t.addPet.describePlaceholder}
          photoAi={photoAi}
          height={boxHeight}
          onExpand={onExpand}
          onVoice={voice.open}
          working={voice.writing}
          embedded
        />
      </View>

      <View className="mx-5 mt-4">
        <DocumentUploadArea documents={documents} translucent />
      </View>
    </>
  );
}
