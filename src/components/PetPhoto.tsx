import { MaterialCommunityIcons } from "@expo/vector-icons";
import { View } from "react-native";
import { ImageWithSkeleton } from "./ImageWithSkeleton";
import { SHEET_COLORS } from "./sheet";
import { getBlurPlaceholder, getPetImageUrl } from "@/utils/imagekit";
import { petTypeIcon } from "@/utils/pet-details";

/** A pet's round photo, or its type's icon until it has one. `ring` marks the active pet. */
export function PetPhoto({
  photoUrl,
  species,
  size,
  ring,
}: {
  photoUrl: string | null;
  species: string | null | undefined;
  size: number;
  ring?: boolean;
}) {
  // Thumbnails are 80px, too soft for anything bigger than the menu's avatars.
  const uri = getPetImageUrl(photoUrl, size > 48 ? "avatar" : "thumbnail");
  const inner = ring ? size - 6 : size;
  return (
    <View
      className={`items-center justify-center rounded-full ${
        ring ? "border-2 border-primary-light bg-white" : ""
      }`}
      style={{ width: size, height: size }}
    >
      <View
        className="items-center justify-center overflow-hidden rounded-full bg-tint"
        style={{ width: inner, height: inner }}
      >
        {uri ? (
          <ImageWithSkeleton
            source={{ uri }}
            placeholder={getBlurPlaceholder(photoUrl)}
            style={{ width: inner, height: inner, borderRadius: inner / 2 }}
            contentFit="cover"
          />
        ) : (
          <MaterialCommunityIcons
            name={petTypeIcon(species)}
            size={Math.round(inner * 0.45)}
            color={SHEET_COLORS.primary}
          />
        )}
      </View>
    </View>
  );
}
