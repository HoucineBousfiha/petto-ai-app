import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Pressable, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { ActionRow } from "@/components/sheet";
import type { Pet } from "@/hooks/use-pets";
import { useT } from "@/i18n";
import { FORWARD_CHEVRON_MCI } from "@/i18n/direction";
import { useTheme } from "@/theme";
import { usePetArt } from "@/theme/pet-art";
import { getBlurPlaceholder, getPetImageUrl } from "@/utils/imagekit";
import {
  formatPetAge,
  formatPetDetails,
  formatWeight,
  petTypeIcon,
  translateValue,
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
  const t = useT();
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
      <ActionRow dashed icon="plus" title={t.pets.addNewPet} onPress={onAddPet} />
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
  const t = useT();
  const details = formatPetDetails(pet, t);
  const weight = formatWeight(pet.weightKg);
  const sex = pet.sex?.toLowerCase();
  const facts = [
    formatPetAge(pet.birthdate, t),
    weight && t.common.weight(weight),
    sex === "male" || sex === "female" ? translateValue(t.petFacts.sex, sex) : "",
  ].filter(Boolean);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[pet.name, details, ...facts, active ? t.pets.activePet : null]
        .filter(Boolean)
        .join(", ")}
      accessibilityHint={t.pets.opensProfile}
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
          <Text className="text-[12px] font-semibold text-success-text">{t.pets.active}</Text>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.pets.showOnHome(pet.name)}
          onPress={onMakeActive}
          hitSlop={6}
          className="ml-2 flex-row items-center gap-1 rounded-full border border-line bg-field px-2.5 py-1.5 active:opacity-70"
        >
          <MaterialCommunityIcons name="home-outline" size={14} color={colors.primary} />
          <Text className="text-[12px] font-semibold text-primary">{t.pets.makeActive}</Text>
        </Pressable>
      )}
      <MaterialCommunityIcons
        name={FORWARD_CHEVRON_MCI}
        size={20}
        color={colors.textMuted}
        style={{ marginLeft: 4 }}
      />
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
