import { MaterialCommunityIcons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Image } from "expo-image";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { BottomSheet } from "./BottomSheet";
import { FormScrollView } from "./FormScrollView";
import { PetTypeAvatar } from "./PetPhoto";
import { PetTypeSearchSheet } from "./PetTypeSearchSheet";
import { PrimaryButton } from "./PrimaryButton";
import {
  ChoicePill,
  ChoiceTile,
  FieldLabel,
  SheetCard,
  SheetFooter,
  SheetHeader,
  SheetSelectField,
  SheetTextField,
} from "./sheet";
import { useT, type Messages } from "@/i18n";
import { describeAge, type AgeEstimate } from "@/utils/pet-age";
import { FORWARD_ARROW } from "@/i18n/direction";
import { useTheme } from "@/theme";
import { CONTENT_COLUMN } from "@/theme/layout";
import { usePetArt } from "@/theme/pet-art";
import {
  ACTIVITY_OPTIONS,
  MAIN_PET_TYPES,
  SEX_OPTIONS,
  translateValue,
} from "@/utils/pet-details";

export type ReviewFields = {
  name: string;
  species: string;
  breed: string;
  birthdate: string;
  sex: string;
  weightKg: string;
  activityLevel: string;
  diet: string;
  allergies: string;
  notes: string;
};

// What counts towards "Profile details": everything the owner can fill in here.
const PROGRESS_FIELDS: (keyof ReviewFields)[] = [
  "name",
  "species",
  "breed",
  "birthdate",
  "sex",
  "weightKg",
  "activityLevel",
  "diet",
  "allergies",
  "notes",
];
// Dog, cat and bird up front, as on the form; any other type the AI found joins them.
const QUICK_TYPES = MAIN_PET_TYPES.filter(({ value }) => value !== "Other").map(({ value }) => value);

/** Keeps digits and one decimal point; a comma (French) counts as the point. */
function cleanWeight(value: string): string | null {
  const filtered = value.replace(",", ".").replace(/[^0-9.]/g, "");
  return (filtered.match(/\./g) || []).length <= 1 ? filtered : null;
}

function sameValue(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * "Feb 25, 2014 · 12 years, 7 months · Senior", or "About 1–4 years
 * (estimated) · Young adult" while there's only an estimate.
 */
function formatBirthdate(fields: ReviewFields, estimate: AgeEstimate | null | undefined, t: Messages): string {
  return (
    describeAge(
      {
        birthdate: fields.birthdate || null,
        ageEstimate: fields.birthdate ? null : (estimate ?? null),
        species: fields.species,
        breed: fields.breed,
        weightKg: fields.weightKg,
      },
      t,
    )?.summary ?? fields.birthdate
  );
}

/**
 * "Meet your pet": the profile the AI (or the form) put together, laid out
 * as it will be saved and editable in place, with the name first because a
 * description or photo rarely gives one. A progress bar shows how complete
 * the profile is, to invite the owner to fill in the rest.
 */
export function PetProfileReview({
  fields,
  updateField,
  photoUri,
  fromAi,
  saving,
  onConfirm,
  onClose,
  onBack,
  fieldNotes,
  profileHeading,
  filledLabel,
  ageEstimate,
  children,
}: {
  fields: ReviewFields;
  updateField: (key: keyof ReviewFields, value: string) => void;
  photoUri: string | null;
  fromAi: boolean;
  saving: boolean;
  onConfirm: () => void;
  /** In the Add a pet sheet: closes it, with no going back to describe again. */
  onClose?: () => void;
  /** On the onboarding screen, a page of its own: back to the Add a pet screen. */
  onBack?: () => void;
  /** Under a field: where its value came from, or a choice when sources disagree. */
  fieldNotes?: Partial<Record<keyof ReviewFields, ReactNode>>;
  /** An age the owner only estimated, shown while no birth date is picked. */
  ageEstimate?: AgeEstimate | null;
  /** Replaces "Filled in from your description", e.g. when documents filled it. */
  filledLabel?: string;
  /** A heading over the profile, when more sections follow it. */
  profileHeading?: ReactNode;
  /** More sections after the profile (the health record and reminders). */
  children?: ReactNode;
}) {
  const { colors, shadows, scheme } = useTheme();
  const t = useT();
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const name = fields.name.trim();
  const filled = PROGRESS_FIELDS.filter((key) => fields[key].trim()).length;

  const [typeSearchOpen, setTypeSearchOpen] = useState(false);
  // A type beyond dog, cat and bird takes the fourth tile, which opens the search.
  const otherType =
    fields.species && !QUICK_TYPES.some((type) => sameValue(type, fields.species)) ? fields.species : null;

  const dateValue = useMemo(() => {
    const [year, month] = fields.birthdate.split("-").map(Number);
    return year ? new Date(year, (month || 1) - 1) : new Date();
  }, [fields.birthdate]);

  const toggle = (key: keyof ReviewFields, value: string) =>
    updateField(key, sameValue(fields[key], value) ? "" : value);

  return (
    <View className="flex-1">
      <SheetHeader title={t.addPet.meet(name || t.common.yourPet)} subtitle={t.addPet.reviewSubtitle} onClose={onClose} onBack={onBack} />

      <FormScrollView
        className="flex-1"
        contentContainerClassName={CONTENT_COLUMN}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16, gap: 12 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Photo and name, and how complete the profile is */}
        <Animated.View
          entering={FadeInDown.duration(350)}
          className="overflow-hidden rounded-[24px] border border-card-line p-4"
          style={{
            experimental_backgroundImage: `linear-gradient(to bottom, ${colors.primaryWash}, ${colors.card})`,
          }}
        >
          <View className="flex-row items-center">
            <View className="rounded-full border-[3px] border-card" style={shadows.raised}>
              {photoUri ? (
                <Image source={{ uri: photoUri }} style={{ width: 72, height: 72, borderRadius: 36 }} contentFit="cover" />
              ) : (
                <PetTypeAvatar species={fields.species} size={72} />
              )}
            </View>
            {/* The name first, and required: a description or photo rarely gives one. */}
            <View className="ml-3.5 flex-1">
              <FieldLabel>{t.addPet.petName}</FieldLabel>
              <View
                className={`h-11 flex-row items-center rounded-input border bg-field px-3.5 ${name ? "border-line" : "border-primary"}`}
              >
                <MaterialCommunityIcons name="pencil-outline" size={18} color={colors.textMuted} />
                <TextInput
                  value={fields.name}
                  onChangeText={(v) => updateField("name", v)}
                  placeholder={t.addPet.petNamePlaceholder}
                  placeholderTextColor={colors.textMuted}
                  accessibilityLabel={t.addPet.petName}
                  autoCapitalize="words"
                  maxLength={50}
                  returnKeyType="done"
                  className="ml-2 flex-1 text-body text-text-primary"
                  // A line height inside a fixed-height input clips the text on Android.
                  style={{ lineHeight: undefined, paddingVertical: 0 }}
                />
              </View>
            </View>
          </View>
          {!name && (
            <View className="mt-2 flex-row items-center gap-1">
              <MaterialCommunityIcons name="information-outline" size={14} color={colors.primary} />
              <Text className="text-[12px] font-medium text-primary">{t.addPet.nameNeeded}</Text>
            </View>
          )}
          <ProfileProgress filled={filled} total={PROGRESS_FIELDS.length} fromAi={fromAi} label={filledLabel} />
        </Animated.View>
        {fieldNotes?.name}

        {profileHeading}

        {/* About: type, breed, sex, age, size, energy */}
        <Animated.View entering={FadeInDown.delay(80).duration(350)}>
          <SheetCard icon="card-account-details-outline" title={t.addPet.aboutSection} subtitle={t.addPet.aboutSubtitle}>
            <FieldLabel>{t.addPet.petType}</FieldLabel>
            <View className="flex-row gap-2">
              {QUICK_TYPES.map((type) => (
                <PetTypeTile
                  key={type}
                  type={type}
                  selected={sameValue(fields.species, type)}
                  onPress={() => toggle("species", type)}
                />
              ))}
              {otherType ? (
                <PetTypeTile type={otherType} selected onPress={() => setTypeSearchOpen(true)} />
              ) : (
                <ChoiceTile
                  tall
                  media={
                    <View className="h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                      <MaterialCommunityIcons name="magnify" size={22} color={colors.primary} />
                    </View>
                  }
                  label={translateValue(t.petFacts.species, "Other")}
                  accessibilityLabel={t.addPet.choosePetType}
                  selected={false}
                  onPress={() => setTypeSearchOpen(true)}
                />
              )}
            </View>
            {fieldNotes?.species}

            <View className="mt-3">
              <FieldLabel>{t.addPet.breed}</FieldLabel>
              <SheetTextField
                icon="tag-outline"
                value={fields.breed}
                onChangeText={(v) => updateField("breed", v)}
                placeholder={t.addPet.breedPlaceholder}
                accessibilityLabel={t.addPet.breed}
              />
              {fieldNotes?.breed}
            </View>

            <View className="mt-3">
              <FieldLabel>{t.addPet.sex}</FieldLabel>
              <View className="flex-row gap-2">
                {SEX_OPTIONS.map(({ value, icon }) => (
                  <ChoicePill
                    key={value}
                    label={translateValue(t.petFacts.sex, value)}
                    icon={icon}
                    selected={sameValue(fields.sex, value)}
                    onPress={() => toggle("sex", value)}
                  />
                ))}
              </View>
              {fieldNotes?.sex}
            </View>

            <View className="mt-3">
              <FieldLabel>{t.addPet.dateOfBirth}</FieldLabel>
              <SheetSelectField
                icon="cake-variant-outline"
                value={fields.birthdate || ageEstimate ? formatBirthdate(fields, ageEstimate, t) : ""}
                placeholder={t.common.selectDate}
                onPress={() => setDatePickerOpen(true)}
                accessibilityLabel={t.addPet.dateOfBirth}
              />
              {fieldNotes?.birthdate}
            </View>

            <View className="mt-3">
              <FieldLabel>{t.addPet.weightKg}</FieldLabel>
              <SheetTextField
                icon="weight-kilogram"
                value={fields.weightKg}
                onChangeText={(v) => {
                  const weight = cleanWeight(v);
                  if (weight !== null) updateField("weightKg", weight);
                }}
                keyboardType="decimal-pad"
                placeholder={t.addPet.weightPlaceholder}
                accessibilityLabel={t.addPet.weightKg}
              />
              {fieldNotes?.weightKg}
            </View>

            <View className="mt-3">
              <FieldLabel>{t.addPet.activityLevel}</FieldLabel>
              <View className="flex-row gap-2">
                {ACTIVITY_OPTIONS.map(({ value, icon }) => (
                  <ChoicePill
                    key={value}
                    label={translateValue(t.petFacts.activity, value)}
                    icon={icon}
                    selected={sameValue(fields.activityLevel, value)}
                    onPress={() => toggle("activityLevel", value)}
                  />
                ))}
              </View>
            </View>
          </SheetCard>
        </Animated.View>

        {/* Care & health */}
        <Animated.View entering={FadeInDown.delay(160).duration(350)}>
          <SheetCard icon="heart-outline" title={t.addPet.careSection} subtitle={t.addPet.careSubtitle}>
            <FieldLabel>{t.addPet.diet}</FieldLabel>
            <SheetTextField
              icon="silverware-fork-knife"
              value={fields.diet}
              onChangeText={(v) => updateField("diet", v)}
              placeholder={t.addPet.dietPlaceholder}
              accessibilityLabel={t.addPet.diet}
            />
            <View className="mt-3">
              <FieldLabel>{t.addPet.allergies}</FieldLabel>
              <SheetTextField
                icon="alert-circle-outline"
                value={fields.allergies}
                onChangeText={(v) => updateField("allergies", v)}
                placeholder={t.addPet.allergiesPlaceholder}
                accessibilityLabel={t.addPet.allergies}
              />
              {fieldNotes?.allergies}
            </View>
            <View className="mt-3">
              <FieldLabel>{t.addPet.notes}</FieldLabel>
              <SheetTextField
                multiline
                value={fields.notes}
                onChangeText={(v) => updateField("notes", v)}
                placeholder={t.addPet.notesPlaceholder}
                accessibilityLabel={t.addPet.notes}
              />
            </View>
          </SheetCard>
        </Animated.View>

        {children}
      </FormScrollView>

      <SheetFooter>
        <View className="flex-1">
          <PrimaryButton
            label={name ? t.addPet.createNamedProfile(name) : t.addPet.createProfile}
            onPress={onConfirm}
            loading={saving}
            disabled={!name}
            icon={FORWARD_ARROW}
          />
          <Text className="mt-2 text-center text-[12px] text-text-secondary">
            {name ? t.addPet.reviewHint : t.addPet.nameNeeded}
          </Text>
        </View>
      </SheetFooter>

      <PetTypeSearchSheet
        visible={typeSearchOpen}
        onClose={() => setTypeSearchOpen(false)}
        selected={fields.species}
        onSelect={(type) => updateField("species", type)}
      />

      <BottomSheet visible={datePickerOpen} onClose={() => setDatePickerOpen(false)}>
        <View className="px-5">
          <Text className="text-center text-[16px] font-semibold text-text-primary">
            {t.addPet.selectBirthdate}
          </Text>
          <DateTimePicker
            value={dateValue}
            mode="date"
            display="inline"
            themeVariant={scheme}
            locale={t.dates.pickerLocale}
            maximumDate={new Date()}
            onChange={(_event, date) => {
              if (!date) return;
              updateField("birthdate", `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`);
            }}
            style={{ alignSelf: "center", marginTop: 8 }}
          />
          <View className="mt-2 flex-row gap-3 pb-2">
            {fields.birthdate ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  updateField("birthdate", "");
                  setDatePickerOpen(false);
                }}
                className="flex-1 items-center justify-center rounded-full border border-border py-3"
              >
                <Text className="text-body font-medium text-text-secondary">{t.common.clear}</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setDatePickerOpen(false)}
              className="flex-1 items-center justify-center rounded-full bg-primary py-3"
            >
              <Text className="text-body font-semibold text-on-primary">{t.common.done}</Text>
            </Pressable>
          </View>
        </View>
      </BottomSheet>
    </View>
  );
}

/** "Profile details 6/10" over a bar that fills as the owner adds more. */
function ProfileProgress({
  filled,
  total,
  fromAi,
  label,
}: {
  filled: number;
  total: number;
  fromAi: boolean;
  label?: string;
}) {
  const { colors } = useTheme();
  const t = useT();
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(filled / total, { duration: 500, easing: Easing.out(Easing.cubic) });
  }, [filled, total, progress]);
  const barStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  return (
    <View className="mt-4">
      <View className="mb-1.5 flex-row items-center gap-2">
        <Text className="text-[12px] font-semibold text-text-secondary">{t.addPet.profileDetails}</Text>
        <Text className="flex-1 text-[12px] font-semibold text-primary" style={{ direction: "ltr" }}>
          {filled}/{total}
        </Text>
        {fromAi && (
          <View className="flex-row items-center gap-1 rounded-full bg-card px-2 py-0.5">
            <MaterialCommunityIcons name="creation" size={11} color={colors.primary} />
            <Text className="text-[11px] font-semibold text-primary">{label ?? t.addPet.aiFilled}</Text>
          </View>
        )}
      </View>
      <View className="h-2 overflow-hidden rounded-full bg-track">
        <Animated.View className="h-full rounded-full bg-primary" style={barStyle} />
      </View>
    </View>
  );
}

/** A pet type as its avatar on its own wash, like the pet cards elsewhere. */
function PetTypeTile({ type, selected, onPress }: { type: string; selected: boolean; onPress: () => void }) {
  const t = useT();
  const { wash } = usePetArt(type);
  return (
    <ChoiceTile
      tall
      wash={wash}
      media={<PetTypeAvatar species={type} size={40} />}
      label={translateValue(t.petFacts.species, type)}
      selected={selected}
      onPress={onPress}
    />
  );
}
