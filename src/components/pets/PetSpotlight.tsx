import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SecondaryButton, type SheetIconName } from "@/components/sheet";
import type { Pet } from "@/hooks/use-pets";
import { useTheme } from "@/theme";
import { capitalize, formatHumanYears, formatPetAge, formatWeight } from "@/utils/pet-details";

/**
 * The centred pet's key facts, and what you can do with them. Each action has
 * one home: the card opens the full profile; this panel puts the pet on Home,
 * deletes it, or edits it.
 */
export function PetSpotlight({
  pet,
  active,
  onMakeActive,
  onEdit,
  onDelete,
}: {
  pet: Pet;
  active: boolean;
  onMakeActive: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { shadows } = useTheme();
  const sex = pet.sex?.toLowerCase();
  const weight = formatWeight(pet.weightKg);

  return (
    <Animated.View key={pet.id} entering={FadeIn.duration(180)} className="gap-3">
      <View
        className="rounded-[20px] border border-card-line bg-card px-2 py-3.5"
        style={shadows.card}
      >
        <View className="flex-row">
          <Fact
            icon="cake-variant-outline"
            label="Age"
            value={formatPetAge(pet.birthdate)}
            hint={formatHumanYears(pet.species, pet.birthdate)}
          />
          <View className="w-px bg-card-line" />
          <Fact icon="weight-kilogram" label="Weight" value={weight && `${weight} kg`} />
          <View className="w-px bg-card-line" />
          <Fact
            icon={sex === "female" ? "gender-female" : sex === "male" ? "gender-male" : "gender-male-female"}
            label="Sex"
            value={sex === "male" || sex === "female" ? capitalize(sex) : ""}
          />
        </View>

        {pet.aiSummary ? (
          <View className="mx-2 mt-3.5 border-t border-card-line pt-3.5">
            <Text className="text-caption font-semibold text-text-primary">About {pet.name}</Text>
            <Text className="mt-1 text-body text-text-secondary">{pet.aiSummary}</Text>
          </View>
        ) : null}
      </View>

      {/* The active pet says so on its card, so only the others need this. */}
      {!active && (
        <PrimaryButton label={`Show ${pet.name} on Home`} icon="home-outline" onPress={onMakeActive} />
      )}

      <View className="flex-row gap-2.5">
        <SecondaryButton
          label="Delete"
          icon="trash-outline"
          tone="danger"
          accessibilityLabel={`Delete ${pet.name}`}
          onPress={onDelete}
        />
        <SecondaryButton
          label="Edit profile"
          icon="pencil"
          accessibilityLabel={`Edit ${pet.name}'s profile`}
          onPress={onEdit}
          className="flex-1"
        />
      </View>
    </Animated.View>
  );
}

/** One of the three facts; an unset one reads "Not set". */
function Fact({
  icon,
  label,
  value,
  hint,
}: {
  icon: SheetIconName;
  label: string;
  value: string;
  /** A line under the value, e.g. the age in human years. */
  hint?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${value || "not set"}${hint ? `, ${hint}` : ""}`}
      className="flex-1 items-center px-1"
    >
      <MaterialCommunityIcons name={icon} size={18} color={colors.primary} />
      <Text
        numberOfLines={1}
        className={`mt-1.5 text-[16px] font-bold leading-[21px] ${
          value ? "text-text-primary" : "text-text-muted"
        }`}
      >
        {value || "Not set"}
      </Text>
      <Text className="text-[12px] leading-4 text-text-secondary">{label}</Text>
      {hint ? (
        <Text numberOfLines={1} className="mt-0.5 text-[11px] font-medium leading-[14px] text-primary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
