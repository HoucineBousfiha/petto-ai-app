import { View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import { BottomSheet } from "@/components/BottomSheet";
import { DESCRIPTION_MAX } from "@/components/DescriptionBox";
import { PhotoDescriptionHint } from "@/components/PhotoDescriptionHint";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SheetFooter, SheetHeader } from "@/components/sheet";
import type { PetPhotoDescription } from "@/hooks/use-pet-photo-description";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";

/**
 * The pet's description, full screen: room to write at length without the
 * small box scrolling. It edits the same text as the box, so Done (at the
 * bottom, above the keyboard) and the close button both just close it.
 */
export function DescriptionEditorSheet({
  visible,
  onClose,
  description,
  onDescriptionChange,
  placeholder,
  photoAi,
}: {
  visible: boolean;
  onClose: () => void;
  description: string;
  onDescriptionChange: (text: string) => void;
  placeholder: string;
  photoAi: PetPhotoDescription;
}) {
  const { colors } = useTheme();
  const t = useT();

  return (
    <BottomSheet visible={visible} onClose={onClose} fullScreen>
      <SheetHeader title={t.addPet.describeLabel} onClose={onClose} />
      <Text className="px-8 text-center text-[13px] leading-[18px] text-text-secondary">
        {t.addPet.editorHint}
      </Text>

      <View className="mx-4 mt-3 flex-1 rounded-3xl border border-card-line bg-field px-4 pb-3 pt-2">
        <TextInput
          multiline
          autoFocus
          maxLength={DESCRIPTION_MAX}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          value={description}
          onChangeText={onDescriptionChange}
          accessibilityLabel={t.addPet.describeLabel}
          editable={!photoAi.busy}
          className="flex-1"
          style={{
            textAlignVertical: "top",
            fontSize: 20,
            lineHeight: 32,
            letterSpacing: 0.3,
            color: colors.textSoft,
            fontWeight: "500",
          }}
        />
        <PhotoDescriptionHint photoAi={photoAi} />
        <Text
          className="mt-2 self-end text-caption font-medium"
          style={{ color: colors.textMuted, direction: "ltr" }}
        >
          {description.length}/{DESCRIPTION_MAX}
        </Text>
      </View>

      <SheetFooter>
        <PrimaryButton label={t.common.done} onPress={onClose} icon="checkmark" className="flex-1" />
      </SheetFooter>
    </BottomSheet>
  );
}
