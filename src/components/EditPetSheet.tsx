import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Image } from "expo-image";
import { useRef, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  View,
} from "react-native";
import { Text } from "@/components/Text";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { PetAvatarImage } from "./AppImage";
import { BottomSheet } from "./BottomSheet";
import { FormScrollView } from "./FormScrollView";
import { ImageSourceSheet } from "./ImageSourceSheet";
import { PetPhoto } from "./PetPhoto";
import { PrimaryButton } from "./PrimaryButton";
import {
  ChoiceGrid,
  ChoicePill,
  ChoiceTile,
  FieldLabel,
  SheetCard,
  SheetFooter,
  SheetHeader,
  SheetTextField,
} from "./sheet";
import { UploadProgressOverlay } from "./UploadProgressOverlay";
import { useApi } from "@/hooks/use-api";
import { alertPhotoUploadFailed, useImagePicker } from "@/hooks/use-image-picker";
import type { Pet } from "@/hooks/use-pets";
import { getT, useT } from "@/i18n";
import { useTheme } from "@/theme";
import { describeAge, type AgeEstimate } from "@/utils/pet-age";
import { petAvatarFor } from "@/utils/app-images";
import {
  ACTIVITY_OPTIONS,
  formatBirthdate,
  formatWeight,
  MAIN_PET_TYPES,
  parseBirthdate,
  SEX_OPTIONS,
  toBirthdate,
  translateValue,
} from "@/utils/pet-details";
import { toast } from "@/utils/toast";

// The same choices as the Add a pet form, so an edit can't produce a value it wouldn't.

const PHOTO_SIZE = 76;

type PetForm = {
  name: string;
  species: string;
  /** "Other" is picked, so `species` is whatever the owner types. */
  otherSpecies: boolean;
  breed: string;
  sex: string;
  birthdate: string;
  weight: string;
  activityLevel: string;
  diet: string;
  allergies: string;
  notes: string;
};

function sameText(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

function isListedType(species: string): boolean {
  return MAIN_PET_TYPES.some((t) => t.value !== "Other" && sameText(t.value, species));
}

// Saved values stay as they are, even lowercase ones the AI wrote: a choice only
// shows as picked, and the value only changes when the owner picks another.
function toForm(pet: Pet): PetForm {
  const species = pet.species ?? "";
  return {
    name: pet.name,
    species,
    otherSpecies: species !== "" && !isListedType(species),
    breed: pet.breed ?? "",
    sex: pet.sex ?? "",
    birthdate: pet.birthdate ?? "",
    weight: formatWeight(pet.weightKg),
    activityLevel: pet.activityLevel ?? "",
    diet: pet.diet ?? "",
    allergies: pet.allergies ?? "",
    notes: pet.notes ?? "",
  };
}

/** Kilograms, null when blank, NaN when it isn't a weight. */
function parseWeight(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const kg = Number(trimmed);
  return Number.isFinite(kg) && kg > 0 ? kg : NaN;
}

function orNull(value: string | null | undefined): string | null {
  return value?.trim() || null;
}

/** Only the fields the owner changed, as the update endpoint takes them. */
function findChanges(pet: Pet, form: PetForm): Record<string, string | number | null> {
  const next = {
    name: form.name.trim(),
    species: orNull(form.species) ?? (form.otherSpecies ? "Other" : null),
    breed: orNull(form.breed),
    birthdate: orNull(form.birthdate),
    sex: orNull(form.sex),
    activityLevel: orNull(form.activityLevel),
    diet: orNull(form.diet),
    allergies: orNull(form.allergies),
    notes: orNull(form.notes),
  };
  const changes: Record<string, string | number | null> = {};
  for (const key of Object.keys(next) as (keyof typeof next)[]) {
    if (next[key] !== orNull(pet[key])) changes[key] = next[key];
  }
  const weight = parseWeight(form.weight);
  const savedWeight = pet.weightKg ? Number(pet.weightKg) : null;
  if (weight !== savedWeight) changes.weightKg = weight;
  return changes;
}

type EditPetSheetProps = {
  visible: boolean;
  pet: Pet | null;
  onClose: () => void;
  /** With the pet as saved, its new photo included. */
  onSaved: (pet: Pet) => void;
};

export function EditPetSheet({ visible, pet, onClose, onSaved }: EditPetSheetProps) {
  const [formKey, setFormKey] = useState(0);
  const [wasVisible, setWasVisible] = useState(false);

  if (visible && !wasVisible) {
    setFormKey((k) => k + 1);
  }
  if (visible !== wasVisible) {
    setWasVisible(visible);
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} fullScreen>
      {pet && <EditPetForm key={formKey} pet={pet} onClose={onClose} onSaved={onSaved} />}
    </BottomSheet>
  );
}

function EditPetForm({
  pet,
  onClose,
  onSaved,
}: {
  pet: Pet;
  onClose: () => void;
  onSaved: (pet: Pet) => void;
}) {
  const { apiFetch } = useApi();
  const { colors } = useTheme();
  const t = useT();
  const imagePicker = useImagePicker();
  const [form, setForm] = useState(() => toForm(pet));
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [saving, setSaving] = useState(false);
  // A retry after a failed save mustn't send the photo twice: the second upload
  // would replace the first and delete it, the very file it now points to.
  const photoSaved = useRef(false);

  const set = <K extends keyof PetForm>(key: K, value: PetForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const changes = findChanges(pet, form);
  const photoChanged = !!imagePicker.uploadResult || (photoRemoved && !!pet.photoUrl);
  const changed = Object.keys(changes).length > 0 || photoChanged;
  const savedPhotoUrl = photoRemoved ? null : pet.photoUrl;
  const hasPhoto = !!imagePicker.uri || !!savedPhotoUrl;

  const speciesChoice = form.otherSpecies
    ? "Other"
    : MAIN_PET_TYPES.find((type) => type.value !== "Other" && sameText(type.value, form.species))
        ?.value;

  const pickPhoto = () => {
    imagePicker.showImageSourcePicker(async (source) => {
      const uri = await imagePicker.pickImage(source);
      if (!uri) return;
      setPhotoRemoved(false);
      try {
        await imagePicker.uploadImage(uri, "/pets");
      } catch (err) {
        imagePicker.reset();
        const t = getT();
        alertPhotoUploadFailed(err, t.editPet.uploadFailedTitle, t.editPet.uploadFailedBody);
      }
    });
  };

  const removePhoto = () => {
    imagePicker.reset();
    setPhotoRemoved(true);
  };

  const handleSave = async () => {
    const t = getT();
    if (!form.name.trim()) {
      Alert.alert(t.common.nameRequired, t.editPet.nameRequiredBody);
      return;
    }
    if (Number.isNaN(changes.weightKg)) {
      Alert.alert(t.editPet.checkWeightTitle, t.editPet.checkWeightBody);
      return;
    }

    setSaving(true);
    try {
      const body = { ...changes };
      let photo = { photoUrl: pet.photoUrl, photoFileId: pet.photoFileId };
      const upload = imagePicker.uploadResult;
      if (upload) {
        photo = { photoUrl: upload.url, photoFileId: upload.fileId };
      } else if (photoRemoved && pet.photoUrl) {
        photo = { photoUrl: null, photoFileId: null };
        // Without a file there's nothing for the image endpoint to delete.
        if (!pet.photoFileId) body.photoUrl = null;
      }

      let saved = pet;
      if (Object.keys(body).length > 0) {
        const data = await apiFetch(`/api/pets/${pet.id}`, {
          method: "PUT",
          body: JSON.stringify(body),
        });
        saved = data.pet;
      }

      // Applied in the background, so the saved pet can still show the old photo for a moment.
      if (!photoSaved.current && (upload || (photoRemoved && pet.photoFileId))) {
        await apiFetch(`/api/pets/${pet.id}/image`, {
          method: upload ? "POST" : "DELETE",
          ...(upload ? { body: JSON.stringify(upload) } : {}),
        });
        photoSaved.current = true;
      }

      onSaved({ ...saved, ...photo });
      toast.success(t.toast.petSaved);
      onClose();
    } catch {
      toast.error(t.toast.petSaveFailed);
      setSaving(false);
    }
  };

  return (
    <View className="flex-1">
      <SheetHeader title={t.editPet.title} subtitle={pet.name} onBack={onClose} onClose={onClose} />

      <FormScrollView
        className="flex-1"
        contentContainerClassName="gap-2.5 px-4 pb-4 pt-1"
        showsVerticalScrollIndicator={false}
      >
        <SheetCard
          icon="card-account-details-outline"
          title={t.editPet.basics}
          subtitle={t.editPet.basicsHint}
        >
          <View className="flex-row items-center">
            <View style={{ width: PHOTO_SIZE, height: PHOTO_SIZE }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={hasPhoto ? t.editPet.changePhoto : t.editPet.addPhoto}
                onPress={pickPhoto}
                disabled={imagePicker.uploading}
                className="active:opacity-80"
              >
                {imagePicker.uri ? (
                  <View
                    className="items-center justify-center overflow-hidden rounded-full border-2 border-primary-light"
                    style={{ width: PHOTO_SIZE, height: PHOTO_SIZE }}
                  >
                    <Image
                      source={{ uri: imagePicker.uri }}
                      style={{
                        width: PHOTO_SIZE - 4,
                        height: PHOTO_SIZE - 4,
                        borderRadius: (PHOTO_SIZE - 4) / 2,
                      }}
                      contentFit="cover"
                      transition={250}
                    />
                    <UploadProgressOverlay stage={imagePicker.uploadStage} size={PHOTO_SIZE - 4} />
                  </View>
                ) : savedPhotoUrl ? (
                  <PetPhoto photoUrl={savedPhotoUrl} species={form.species} size={PHOTO_SIZE} ring />
                ) : (
                  <View
                    className="items-center justify-center rounded-full border-2 border-dashed border-primary-light bg-tint"
                    style={{ width: PHOTO_SIZE, height: PHOTO_SIZE }}
                  >
                    <MaterialCommunityIcons
                      name="camera-plus-outline"
                      size={26}
                      color={colors.primary}
                    />
                  </View>
                )}
              </Pressable>
              {hasPhoto && !imagePicker.uploading && (
                <>
                  <PhotoBadge
                    icon="camera-outline"
                    label={t.editPet.changePhoto}
                    onPress={pickPhoto}
                    className="bottom-0 right-0 bg-card"
                    color={colors.primary}
                  />
                  <PhotoBadge
                    icon="close"
                    label={t.editPet.removePhoto}
                    onPress={removePhoto}
                    className="right-0 top-0 bg-danger-tint"
                    color={colors.error}
                  />
                </>
              )}
            </View>

            <View className="ml-3.5 flex-1">
              <FieldLabel>{t.editPet.name}</FieldLabel>
              <SheetTextField
                icon="pencil-outline"
                value={form.name}
                onChangeText={(v) => set("name", v)}
                placeholder={t.editPet.namePlaceholder}
                maxLength={100}
                accessibilityLabel={t.editPet.name}
              />
            </View>
          </View>

          <View className="mt-4">
            <FieldLabel>{t.editPet.petType}</FieldLabel>
          </View>
          <ChoiceGrid
            items={MAIN_PET_TYPES}
            perRow={4}
            renderItem={(type) => {
              // "Other" shows the type typed in, once there is one: its avatar, or the unknown pet's.
              const isOther = type.value === "Other";
              const typedIn = form.otherSpecies && !!form.species.trim();
              const avatar =
                isOther && !typedIn ? null : petAvatarFor(isOther ? form.species : type.value);
              return (
                <ChoiceTile
                  key={type.value}
                  icon={type.icon}
                  media={
                    avatar ? (
                      <PetAvatarImage type={avatar} style={{ width: 30, height: 30 }} />
                    ) : undefined
                  }
                  label={translateValue(t.petFacts.species, type.value)}
                  selected={type.value === speciesChoice}
                  onPress={() =>
                    setForm((prev) =>
                      type.value === "Other"
                        ? {
                            ...prev,
                            otherSpecies: true,
                            species: prev.otherSpecies ? prev.species : "",
                          }
                        : { ...prev, otherSpecies: false, species: type.value },
                    )
                  }
                />
              );
            }}
          />
          {form.otherSpecies && (
            <Animated.View
              entering={FadeIn.duration(180)}
              exiting={FadeOut.duration(120)}
              className="mt-2.5"
            >
              <SheetTextField
                icon="shape-outline"
                value={form.species}
                onChangeText={(v) => set("species", v)}
                placeholder={t.editPet.otherTypePlaceholder}
                maxLength={50}
                accessibilityLabel={t.editPet.petType}
              />
            </Animated.View>
          )}

          <View className="mt-4">
            <FieldLabel>{t.editPet.breed}</FieldLabel>
          </View>
          <SheetTextField
            icon="dna"
            value={form.breed}
            onChangeText={(v) => set("breed", v)}
            placeholder={t.editPet.breedPlaceholder}
            maxLength={100}
            accessibilityLabel={t.editPet.breed}
          />
        </SheetCard>

        <SheetCard
          icon="card-account-details-outline"
          title={t.editPet.details}
          subtitle={t.editPet.detailsHint}
        >
          <FieldLabel>{t.editPet.sex}</FieldLabel>
          <View className="flex-row gap-2.5">
            {SEX_OPTIONS.map((opt) => {
              const selected = sameText(opt.value, form.sex);
              return (
                <ChoicePill
                  key={opt.value}
                  icon={opt.icon}
                  label={translateValue(t.petFacts.sex, opt.value)}
                  selected={selected}
                  onPress={() => set("sex", selected ? "" : opt.value)}
                />
              );
            })}
          </View>

          <View className="mt-4">
            <FieldLabel>{t.editPet.birthday}</FieldLabel>
          </View>
          <BirthdayField
            value={form.birthdate}
            onChange={(v) => set("birthdate", v)}
            // Until the owner picks a real date, an estimated age reads as one.
            estimate={form.birthdate === (pet.birthdate ?? "") ? pet.ageEstimate : null}
            species={form.species}
          />

          <View className="mt-4">
            <FieldLabel>{t.editPet.weight}</FieldLabel>
          </View>
          <SheetTextField
            icon="weight-kilogram"
            value={form.weight}
            onChangeText={(v) => {
              const cleaned = v.replace(",", ".").replace(/[^0-9.]/g, "");
              if ((cleaned.match(/\./g) ?? []).length <= 1) set("weight", cleaned);
            }}
            placeholder="0.0"
            keyboardType="decimal-pad"
            maxLength={6}
            accessibilityLabel={t.editPet.weightLabel}
            trailing={<Text className="ml-2 text-body text-text-secondary">{t.common.kg}</Text>}
          />

          <View className="mt-4">
            <FieldLabel>{t.editPet.activityLevel}</FieldLabel>
          </View>
          <View className="flex-row gap-2.5">
            {ACTIVITY_OPTIONS.map((opt) => {
              const selected = sameText(opt.value, form.activityLevel);
              return (
                <ChoicePill
                  key={opt.value}
                  icon={opt.icon}
                  label={translateValue(t.petFacts.activity, opt.value)}
                  selected={selected}
                  onPress={() => set("activityLevel", selected ? "" : opt.value)}
                />
              );
            })}
          </View>
        </SheetCard>

        <SheetCard
          icon="food-apple-outline"
          title={t.editPet.healthDiet}
          subtitle={t.editPet.healthDietHint}
        >
          <FieldLabel>{t.editPet.diet}</FieldLabel>
          <SheetTextField
            icon="silverware-fork-knife"
            value={form.diet}
            onChangeText={(v) => set("diet", v)}
            placeholder={t.editPet.dietPlaceholder}
            maxLength={500}
            accessibilityLabel={t.editPet.diet}
          />
          <View className="mt-4">
            <FieldLabel>{t.editPet.allergies}</FieldLabel>
          </View>
          <SheetTextField
            icon="alert-circle-outline"
            value={form.allergies}
            onChangeText={(v) => set("allergies", v)}
            placeholder={t.editPet.allergiesPlaceholder}
            maxLength={500}
            accessibilityLabel={t.editPet.allergies}
          />
        </SheetCard>

        <SheetCard icon="note-text-outline" title={t.editPet.notes} subtitle={t.editPet.notesHint}>
          <SheetTextField
            multiline
            value={form.notes}
            onChangeText={(v) => set("notes", v)}
            placeholder={t.editPet.notesPlaceholder}
            maxLength={2000}
            accessibilityLabel={t.editPet.notes}
          />
        </SheetCard>
      </FormScrollView>

      <SheetFooter>
        <PrimaryButton
          label={t.common.save}
          onPress={handleSave}
          loading={saving}
          disabled={!changed || imagePicker.uploading}
          icon="checkmark"
          className="flex-1"
        />
      </SheetFooter>

      <ImageSourceSheet
        visible={imagePicker.sourcePickerVisible}
        onClose={imagePicker.hideSourcePicker}
        onSelect={imagePicker.handleSourceSelected}
      />
    </View>
  );
}

/** A small round button pinned to a corner of the photo. */
function PhotoBadge({
  icon,
  label,
  onPress,
  className,
  color,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  className: string;
  color: string;
}) {
  const { shadows } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      className={`absolute h-7 w-7 items-center justify-center rounded-full border border-card-line active:opacity-70 ${className}`}
      style={shadows.raised}
    >
      <Ionicons name={icon} size={15} color={color} />
    </Pressable>
  );
}

/**
 * The month and year a pet was born, saved as "YYYY-MM". Tapping it opens the
 * date picker (a dialog on Android, a wheel below the field on iOS).
 */
function BirthdayField({
  value,
  onChange,
  estimate,
  species,
}: {
  value: string;
  onChange: (value: string) => void;
  estimate?: AgeEstimate | null;
  species?: string;
}) {
  const [showIosPicker, setShowIosPicker] = useState(false);
  const { colors, scheme } = useTheme();
  const t = useT();
  const parsed = parseBirthdate(value);
  const today = new Date();
  const pickerValue = parsed ? new Date(parsed.year, parsed.month, 1) : today;
  const shown = value
    ? (describeAge({ birthdate: value, ageEstimate: estimate ?? null, species }, t)?.summary ??
      formatBirthdate(value, t))
    : "";

  const pick = (date: Date) => onChange(toBirthdate(date.getFullYear(), date.getMonth()));

  const open = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: pickerValue,
        mode: "date",
        maximumDate: today,
        onChange: (event, date) => {
          if (event.type === "set" && date) pick(date);
        },
      });
    } else {
      setShowIosPicker((v) => !v);
    }
  };

  return (
    <>
      <Pressable
        hitSlop={3}
        accessibilityRole="button"
        accessibilityLabel={shown ? t.editPet.birthdayLabel(shown) : t.editPet.birthday}
        accessibilityHint={t.editPet.birthdayHint}
        onPress={open}
        className="h-11 flex-row items-center rounded-input border border-line bg-field px-3.5 active:opacity-80"
      >
        <MaterialCommunityIcons name="cake-variant-outline" size={20} color={colors.textMuted} />
        <Text
          numberOfLines={1}
          className={`ml-2.5 flex-1 text-body ${shown ? "text-text-primary" : "text-text-muted"}`}
        >
          {shown || t.editPet.monthAndYear}
        </Text>
        {value ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.editPet.clearBirthday}
            onPress={() => {
              onChange("");
              setShowIosPicker(false);
            }}
            hitSlop={8}
          >
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : (
          <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
        )}
      </Pressable>
      {Platform.OS === "ios" && showIosPicker && (
        <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
          <DateTimePicker
            value={pickerValue}
            mode="date"
            display="spinner"
            themeVariant={scheme}
            locale={t.dates.pickerLocale}
            maximumDate={today}
            onChange={(_, date) => {
              if (date) pick(date);
            }}
            style={{ alignSelf: "center" }}
          />
        </Animated.View>
      )}
    </>
  );
}
