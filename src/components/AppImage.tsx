import { Image, type ImageProps } from "expo-image";
import { cssInterop } from "nativewind";
import type { CareType } from "@/server/care/types";
import {
  appImagePlaceholder,
  appImageUrl,
  careIllustrationPlaceholder,
  careIllustrationUrl,
  petAvatarPlaceholder,
  petAvatarUrl,
  type AppImageName,
  type PetAvatarType,
} from "@/utils/app-images";

// Lets expo-image take a `className` like the rest of the app.
cssInterop(Image, { className: "style" });

type CachedImageProps = Omit<ImageProps, "source" | "placeholder"> & { className?: string };

/**
 * A picture from ImageKit (see `@/utils/app-images`). Its blurred copy shows on
 * the first frame and the picture fades in over it; after the first launch it
 * comes from the cache.
 */
function CachedImage({
  uri,
  placeholder,
  contentFit = "cover",
  transition = 150,
  ...props
}: CachedImageProps & { uri: string; placeholder: string }) {
  return (
    <Image
      source={uri}
      placeholder={placeholder}
      placeholderContentFit={contentFit}
      contentFit={contentFit}
      transition={transition}
      cachePolicy="memory-disk"
      {...props}
    />
  );
}

/** One of the app's own pictures. */
export function AppImage({ name, ...props }: CachedImageProps & { name: AppImageName }) {
  return <CachedImage uri={appImageUrl(name)} placeholder={appImagePlaceholder(name)} {...props} />;
}

/** A pet type's round illustrated avatar, for pets without a photo (see `usePetArt`). */
export function PetAvatarImage({ type, ...props }: CachedImageProps & { type: PetAvatarType }) {
  return <CachedImage uri={petAvatarUrl(type)} placeholder={petAvatarPlaceholder(type)} {...props} />;
}

/** A care type's illustration, trimmed to its drawing; give it a square box (see `CareTypeTile`). */
export function CareIllustration({ type, ...props }: CachedImageProps & { type: CareType }) {
  return (
    <CachedImage
      uri={careIllustrationUrl(type)}
      placeholder={careIllustrationPlaceholder(type)}
      contentFit="contain"
      {...props}
    />
  );
}
