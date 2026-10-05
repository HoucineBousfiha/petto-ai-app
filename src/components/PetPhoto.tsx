import { View } from "react-native";
import { PetAvatarImage } from "./AppImage";
import { ImageWithSkeleton } from "./ImageWithSkeleton";
import { getBlurPlaceholder, getPetImageUrl } from "@/utils/imagekit";
import { petAvatarFor } from "@/utils/app-images";

/**
 * A pet's round photo. Until it has one: its type's illustrated avatar, as on
 * My Pets, or the unknown pet's. `ring` marks the active pet.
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
        ) : (
          <PetTypeAvatar species={species} size={inner} />
        )}
      </View>
    </View>
  );
}

/**
 * Where a pet has no photo: its type's round avatar, `size` wide, or for a
 * type without one (one the owner typed in), the unknown pet's. Put it in a
 * round, clipped circle.
 */
export function PetTypeAvatar({
  species,
  size,
}: {
  species: string | null | undefined;
  size: number;
}) {
  return <PetAvatarImage type={petAvatarFor(species)} style={{ width: size, height: size }} />;
}
