import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Pressable, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { ActionRow } from "@/components/sheet";
import type { Pet } from "@/hooks/use-pets";
import { useTheme } from "@/theme";
import { usePetArt } from "@/theme/pet-art";
import { getBlurPlaceholder, getPetImageUrl } from "@/utils/imagekit";
import {
  capitalize,
  formatPetAge,
  formatPetDetails,
  formatWeight,
  petTypeIcon,
} from "@/utils/pet-details";

/**
 * My Pets as a compact list, for scanning. A row opens the pet's full profile
 * (where it can be edited or deleted), the same as tapping its card.
 */
export function PetList({
  pets,
  activePetId,
  onOpenPet,
  onMakeActive,
  onAddPet,
}: {
  pets: Pet[];
  activePetId: string | null;
  onOpenPet: (pet: Pet) => void;
  onMakeActive: (pet: Pet) => void;
  onAddPet: () => void;
}) {
  return (
    <Animated.View entering={FadeIn.duration(180)} className="gap-2.5 px-5 pt-2">
      {pets.map((pet) => (
        <PetListRow
          key={pet.id}
          pet={pet}
          active={pet.id === activePetId}
          onPress={() => onOpenPet(pet)}
          onMakeActive={() => onMakeActive(pet)}
        />
      ))}
      <ActionRow dashed icon="plus" title="Add a new pet" onPress={onAddPet} />
    </Animated.View>
  );
}

function PetListRow({
  pet,
  active,
  onPress,
  onMakeActive,
}: {
  pet: Pet;
  active: boolean;
  onPress: () => void;
  onMakeActive: () => void;
}) {
  const { colors, shadows } = useTheme();
  const details = formatPetDetails(pet);
  const weight = formatWeight(pet.weightKg);
  const sex = pet.sex?.toLowerCase();
  const facts = [
    formatPetAge(pet.birthdate),
    weight && `${weight} kg`,
    sex === "male" || sex === "female" ? capitalize(sex) : "",
  ].filter(Boolean);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[pet.name, details, ...facts, active ? "active pet" : null].filter(Boolean).join(", ")}
      accessibilityHint="Opens their full profile"
      onPress={onPress}
      className="flex-row items-center rounded-[20px] border border-card-line bg-card p-3 active:opacity-90"
      style={shadows.card}
    >
      <PetAvatar pet={pet} size={58} />
      <View className="ml-3 flex-1">
        <Text numberOfLines={1} className="text-h3 font-bold text-text-primary">
          {pet.name}
        </Text>
        {details ? (
          <Text numberOfLines={1} className="text-caption text-text-secondary">
            {details}
          </Text>
        ) : null}
        {facts.length > 0 ? (
          <Text numberOfLines={1} className="mt-0.5 text-[12px] leading-4 text-text-muted">
            {facts.join(" · ")}
          </Text>
        ) : null}
      </View>
      {active ? (
        <View className="ml-2 flex-row items-center gap-1.5 rounded-full bg-success-light px-2.5 py-1">
          <View className="h-[7px] w-[7px] rounded-full bg-success" />
          <Text className="text-[12px] font-semibold text-success-text">Active</Text>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Show ${pet.name} on Home`}
          onPress={onMakeActive}
          hitSlop={6}
          className="ml-2 flex-row items-center gap-1 rounded-full border border-line bg-field px-2.5 py-1.5 active:opacity-70"
        >
          <MaterialCommunityIcons name="home-outline" size={14} color={colors.primary} />
          <Text className="text-[12px] font-semibold text-primary">Make active</Text>
        </Pressable>
      )}
      <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} style={{ marginLeft: 4 }} />
    </Pressable>
  );
}

/** A pet's photo; without one, its illustrated portrait, or its type's icon. */
export function PetAvatar({ pet, size }: { pet: Pet; size: number }) {
  const { colors } = useTheme();
  const art = usePetArt(pet.species);
  const photo = getPetImageUrl(pet.photoUrl, size > 48 ? "avatar" : "thumbnail");
  return (
    <View
      className="items-center justify-center overflow-hidden rounded-full"
      style={{ width: size, height: size, backgroundColor: art.wash }}
    >
      {photo ? (
        <Image
          source={{ uri: photo }}
          placeholder={getBlurPlaceholder(pet.photoUrl)}
          contentFit="cover"
          style={{ width: size, height: size }}
        />
      ) : art.illustration ? (
        <Image source={art.illustration} contentFit="cover" style={{ width: size, height: size }} />
      ) : (
        <MaterialCommunityIcons name={petTypeIcon(pet.species)} size={Math.round(size * 0.45)} color={colors.primary} />
      )}
    </View>
  );
}
