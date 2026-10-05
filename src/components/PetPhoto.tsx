import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { View } from "react-native";
import { ImageWithSkeleton } from "./ImageWithSkeleton";
import { getBlurPlaceholder, getPetImageUrl } from "@/utils/imagekit";
import { useTheme } from "@/theme";
import { usePetArt } from "@/theme/pet-art";
import { petTypeIcon } from "@/utils/pet-details";

/**
 * A pet's round photo. Until it has one: its illustrated portrait, as on My
 * Pets, or else its type's icon. `ring` marks the active pet.
 */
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
  const { colors } = useTheme();
  const art = usePetArt(species);
  return (
    <View
      className={`items-center justify-center rounded-full ${
        ring ? "border-2 border-primary-light bg-card" : ""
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
        ) : art.illustration ? (
          <Image source={art.illustration} contentFit="cover" style={{ width: inner, height: inner }} />
        ) : (
          <MaterialCommunityIcons
            name={petTypeIcon(species)}
            size={Math.round(inner * 0.45)}
            color={colors.primary}
          />
        )}
      </View>
    </View>
  );
}
