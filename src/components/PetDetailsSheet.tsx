import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { Text } from "@/components/Text";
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
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { describeAge } from "@/utils/pet-age";
import {
  formatBirthdate,
  formatPetAge,
  formatPetDetails,
  formatWeight,
  petTypeIcon,
  translateValue,
} from "@/utils/pet-details";

/** "● Active": the pet Home is showing. */
export function ActivePetBadge() {
  const t = useT();
  return (
    <View className="flex-row items-center gap-1.5 rounded-full bg-success-light px-2.5 py-1">
      <View className="h-1.5 w-1.5 rounded-full bg-success" />
      <Text className="text-[12px] font-semibold leading-4 text-success">{t.pets.active}</Text>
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
  const t = useT();
  const sex = pet.sex?.toLowerCase();
  const weight = formatWeight(pet.weightKg);
  const facts: { icon: SheetIconName; label: string }[] = [];
  const age = formatPetAge(pet, t);
  if (age) facts.push({ icon: "cake-variant-outline", label: age });
  if (sex === "male" || sex === "female") {
    facts.push({
      icon: sex === "male" ? "gender-male" : "gender-female",
      label: translateValue(t.petFacts.sex, sex),
    });
  }
  if (weight) facts.push({ icon: "weight-kilogram", label: t.common.weight(weight) });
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
  const t = useT();
  const details = formatPetDetails(pet, t);
  // An estimated age has no birthday to show; its age reads "About 1–4 years (estimated) · Adult".
  const described = describeAge(pet, t);
  const birthday = described?.estimated ? "" : formatBirthdate(pet.birthdate, t);
  const age = described ? (described.estimated ? described.summary : [described.age, described.stage].filter(Boolean).join(" · ")) : "";
  const weight = formatWeight(pet.weightKg);
  const added = new Date(pet.createdAt);

  return (
    <View className="flex-1">
      <SheetHeader title={t.pets.profileTitle} onClose={onClose} />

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
          <SheetCard icon="creation" title={t.pets.about(pet.name)} subtitle={t.pets.summarizedBy}>
            <Text className="text-body text-text-primary">{pet.aiSummary}</Text>
          </SheetCard>
        ) : null}

        <SheetCard
          icon="card-account-details-outline"
          title={t.pets.details}
          subtitle={t.pets.detailsHint}
        >
          <DetailRow
            icon={petTypeIcon(pet.species)}
            label={t.pets.type}
            value={translateValue(t.petFacts.species, pet.species)}
          />
          <DetailRow icon="dna" label={t.pets.breed} value={pet.breed} />
          <DetailRow
            icon="gender-male-female"
            label={t.pets.sex}
            value={translateValue(t.petFacts.sex, pet.sex)}
          />
          <DetailRow
            icon="cake-variant-outline"
            label={t.pets.birthday}
            value={[birthday, age].filter(Boolean).join(" · ")}
          />
          <DetailRow
            icon="weight-kilogram"
            label={t.pets.weight}
            value={weight && t.common.weight(weight)}
          />
          <DetailRow
            icon="lightning-bolt-outline"
            label={t.pets.activityLevel}
            value={translateValue(t.petFacts.activity, pet.activityLevel)}
            last
          />
        </SheetCard>

        <SheetCard
          icon="food-apple-outline"
          title={t.pets.healthDiet}
          subtitle={t.pets.healthDietHint}
        >
          <DetailRow icon="silverware-fork-knife" label={t.pets.diet} value={pet.diet} stacked />
          <DetailRow
            icon="alert-circle-outline"
            label={t.pets.allergies}
            value={pet.allergies}
            stacked
            last
          />
        </SheetCard>

        <SheetCard icon="note-text-outline" title={t.pets.notes} subtitle={t.pets.notesHint}>
          <Text className={`text-body ${pet.notes ? "text-text-primary" : "text-text-muted"}`}>
            {pet.notes || t.pets.noNotes}
          </Text>
        </SheetCard>

        {!Number.isNaN(added.getTime()) && (
          <Text className="mt-1 text-center text-caption text-text-secondary">
            {t.pets.added(t.dates.dayMonth(added, true))}
          </Text>
        )}
      </ScrollView>

      <SheetFooter>
        <SecondaryButton
          label={t.common.delete}
          icon="trash-outline"
          tone="danger"
          accessibilityLabel={t.pets.deletePet(pet.name)}
          onPress={() => onDelete(pet)}
        />
        <PrimaryButton
          label={t.pets.editProfile}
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
  const t = useT();
  const shown = value?.trim() || t.common.notSet;
  const valueColor = value?.trim() ? "text-text-primary" : "text-text-muted";
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={t.common.labelValue(label, shown)}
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
