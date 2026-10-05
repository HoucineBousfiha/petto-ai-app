import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { BottomSheet } from "./BottomSheet";
import { PetPhoto } from "./PetPhoto";
import { PrimaryButton } from "./PrimaryButton";
import {
  SecondaryButton,
  SheetCard,
  SheetFooter,
  SheetHeader,
  type SheetIconName,
} from "./sheet";
import type { Pet } from "@/hooks/use-pets";
import { useTheme } from "@/theme";
import {
  capitalize,
  formatBirthdate,
  formatPetAge,
  formatPetDetails,
  formatWeight,
  petTypeIcon,
} from "@/utils/pet-details";

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "● Active": the pet Home is showing. */
export function ActivePetBadge() {
  return (
    <View className="flex-row items-center gap-1.5 rounded-full bg-success-light px-2.5 py-1">
      <View className="h-1.5 w-1.5 rounded-full bg-success" />
      <Text className="text-[12px] font-semibold leading-4 text-success">Active</Text>
    </View>
  );
}

/**
 * Age, sex and weight as a row of small chips, leaving out whatever isn't set,
 * after `leading` if given. Nothing at all when there's nothing to show.
 */
export function PetFactChips({
  pet,
  leading,
  className = "",
}: {
  pet: Pet;
  leading?: ReactNode;
  className?: string;
}) {
  const sex = pet.sex?.toLowerCase();
  const weight = formatWeight(pet.weightKg);
  const facts: { icon: SheetIconName; label: string }[] = [];
  const age = formatPetAge(pet.birthdate);
  if (age) facts.push({ icon: "cake-variant-outline", label: age });
  if (sex === "male" || sex === "female") {
    facts.push({ icon: sex === "male" ? "gender-male" : "gender-female", label: capitalize(sex) });
  }
  if (weight) facts.push({ icon: "weight-kilogram", label: `${weight} kg` });
  const { colors } = useTheme();
  if (facts.length === 0 && !leading) return null;

  return (
    <View className={`flex-row flex-wrap gap-1.5 ${className}`}>
      {leading}
      {facts.map((fact) => (
        <View
          key={fact.icon}
          className="flex-row items-center gap-1 rounded-full border border-card-line bg-well px-2.5 py-1"
        >
          <MaterialCommunityIcons name={fact.icon} size={14} color={colors.textSecondary} />
          <Text className="text-[12px] font-medium leading-4 text-text-secondary">
            {fact.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

type PetDetailsSheetProps = {
  visible: boolean;
  pet: Pet | null;
  isActive: boolean;
  onClose: () => void;
  onEdit: (pet: Pet) => void;
  onDelete: (pet: Pet) => void;
};

/** Everything saved about one pet, with ways to edit or delete it. */
export function PetDetailsSheet({
  visible,
  pet,
  isActive,
  onClose,
  onEdit,
  onDelete,
}: PetDetailsSheetProps) {
  return (
    <BottomSheet visible={visible} onClose={onClose} fullScreen>
      {pet && (
        <PetDetails
          pet={pet}
          isActive={isActive}
          onClose={onClose}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      )}
    </BottomSheet>
  );
}

function PetDetails({
  pet,
  isActive,
  onClose,
  onEdit,
  onDelete,
}: Omit<PetDetailsSheetProps, "visible" | "pet"> & { pet: Pet }) {
  const details = formatPetDetails(pet);
  const birthday = formatBirthdate(pet.birthdate);
  const age = formatPetAge(pet.birthdate);
  const weight = formatWeight(pet.weightKg);
  const added = new Date(pet.createdAt);

  return (
    <View className="flex-1">
      <SheetHeader title="Pet Profile" onClose={onClose} />

      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-2.5 px-4 pb-4 pt-1"
        showsVerticalScrollIndicator={false}
      >
        <SheetCard className="items-center py-5">
          <PetPhoto photoUrl={pet.photoUrl} species={pet.species} size={104} ring />
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            className="mt-3 text-[22px] font-bold leading-7 text-text-primary"
          >
            {pet.name}
          </Text>
          {details ? (
            <Text numberOfLines={1} className="mt-0.5 text-body text-text-secondary">
              {details}
            </Text>
          ) : null}
          <PetFactChips
            pet={pet}
            leading={isActive ? <ActivePetBadge /> : undefined}
            className="mt-3 justify-center"
          />
        </SheetCard>

        {pet.aiSummary ? (
          <SheetCard icon="creation" title={`About ${pet.name}`} subtitle="Summarized by PETTO">
            <Text className="text-body text-text-primary">{pet.aiSummary}</Text>
          </SheetCard>
        ) : null}

        <SheetCard
          icon="card-account-details-outline"
          title="Details"
          subtitle="Who they are at a glance"
        >
          <DetailRow icon={petTypeIcon(pet.species)} label="Type" value={capitalize(pet.species)} />
          <DetailRow icon="dna" label="Breed" value={pet.breed} />
          <DetailRow icon="gender-male-female" label="Sex" value={capitalize(pet.sex)} />
          <DetailRow
            icon="cake-variant-outline"
            label="Birthday"
            value={[birthday, age].filter(Boolean).join(" · ")}
          />
          <DetailRow icon="weight-kilogram" label="Weight" value={weight && `${weight} kg`} />
          <DetailRow
            icon="lightning-bolt-outline"
            label="Activity level"
            value={capitalize(pet.activityLevel)}
            last
          />
        </SheetCard>

        <SheetCard
          icon="food-apple-outline"
          title="Health & diet"
          subtitle="What they eat and what to avoid"
        >
          <DetailRow icon="silverware-fork-knife" label="Diet" value={pet.diet} stacked />
          <DetailRow
            icon="alert-circle-outline"
            label="Allergies"
            value={pet.allergies}
            stacked
            last
          />
        </SheetCard>

        <SheetCard icon="note-text-outline" title="Notes" subtitle="Habits, history, anything else">
          <Text className={`text-body ${pet.notes ? "text-text-primary" : "text-text-muted"}`}>
            {pet.notes || "No notes yet"}
          </Text>
        </SheetCard>

        {!Number.isNaN(added.getTime()) && (
          <Text className="mt-1 text-center text-caption text-text-secondary">
            Added {SHORT_MONTHS[added.getMonth()]} {added.getDate()}, {added.getFullYear()}
          </Text>
        )}
      </ScrollView>

      <SheetFooter>
        <SecondaryButton
          label="Delete"
          icon="trash-outline"
          tone="danger"
          accessibilityLabel={`Delete ${pet.name}`}
          onPress={() => onDelete(pet)}
        />
        <PrimaryButton
          label="Edit profile"
          icon="pencil"
          className="flex-1"
          onPress={() => onEdit(pet)}
        />
      </SheetFooter>
    </View>
  );
}

/** One saved detail; `stacked` puts a long value under its label. Unset ones say so. */
function DetailRow({
  icon,
  label,
  value,
  stacked,
  last,
}: {
  icon: SheetIconName;
  label: string;
  value: string | null | undefined;
  stacked?: boolean;
  last?: boolean;
}) {
  const shown = value?.trim() || "Not set";
  const valueColor = value?.trim() ? "text-text-primary" : "text-text-muted";
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${shown}`}
      className={`flex-row py-2.5 ${stacked ? "items-start" : "items-center"} ${
        last ? "" : "border-b border-card-line"
      }`}
    >
      <View className="h-8 w-8 items-center justify-center rounded-full bg-tint">
        <MaterialCommunityIcons name={icon} size={16} color={colors.primary} />
      </View>
      {stacked ? (
        <View className="ml-3 flex-1">
          <Text className="text-caption text-text-secondary">{label}</Text>
          <Text className={`mt-0.5 text-body ${valueColor}`}>{shown}</Text>
        </View>
      ) : (
        <>
          <Text className="ml-3 flex-1 text-body text-text-secondary">{label}</Text>
          <Text
            numberOfLines={2}
            className={`ml-3 max-w-[60%] text-right text-body font-semibold ${valueColor}`}
          >
            {shown}
          </Text>
        </>
      )}
    </View>
  );
}
