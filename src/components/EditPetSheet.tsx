import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Image } from "expo-image";
import { useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { BottomSheet } from "./BottomSheet";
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
  type SheetIconName,
} from "./sheet";
import { UploadProgressOverlay } from "./UploadProgressOverlay";
import { useApi } from "@/hooks/use-api";
import { useImagePicker } from "@/hooks/use-image-picker";
import type { Pet } from "@/hooks/use-pets";
import { useTheme } from "@/theme";
import {
  formatBirthdate,
  formatPetAge,
  formatWeight,
  parseBirthdate,
  toBirthdate,
} from "@/utils/pet-details";

// The same choices as the Add a pet form, so an edit can't produce a value it wouldn't.
const PET_TYPES: { label: string; icon: SheetIconName }[] = [
  { label: "Dog", icon: "dog" },
  { label: "Cat", icon: "cat" },
  { label: "Bird", icon: "bird" },
  { label: "Other", icon: "dots-horizontal" },
];
const SEX_OPTIONS: { label: string; icon: SheetIconName }[] = [
  { label: "Male", icon: "gender-male" },
  { label: "Female", icon: "gender-female" },
];
const ACTIVITY_OPTIONS: { label: string; icon: SheetIconName }[] = [
  { label: "Low", icon: "leaf" },
  { label: "Moderate", icon: "heart-pulse" },
  { label: "High", icon: "run-fast" },
];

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
  return PET_TYPES.some((t) => t.label !== "Other" && sameText(t.label, species));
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
    : PET_TYPES.find((t) => t.label !== "Other" && sameText(t.label, form.species))?.label;

  const pickPhoto = () => {
    imagePicker.showImageSourcePicker(async (source) => {
      const uri = await imagePicker.pickImage(source);
      if (!uri) return;
      setPhotoRemoved(false);
      try {
        await imagePicker.uploadImage(uri, "/pets");
      } catch {
        imagePicker.reset();
        Alert.alert("Upload failed", "Couldn't upload the photo. Please try again.");
      }
    });
  };

  const removePhoto = () => {
    imagePicker.reset();
    setPhotoRemoved(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      Alert.alert("Name required", "Your pet needs a name.");
      return;
    }
    if (Number.isNaN(changes.weightKg)) {
      Alert.alert("Check the weight", "Enter the weight in kilograms, like 12.5.");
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
      onClose();
    } catch {
      Alert.alert("Couldn't save", "Something went wrong. Please try again.");
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <SheetHeader title="Edit Profile" subtitle={pet.name} onBack={onClose} onClose={onClose} />

      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-2.5 px-4 pb-4 pt-1"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <SheetCard icon="card-account-details-outline" title="Basics" subtitle="Photo, name and type">
          <View className="flex-row items-center">
            <View style={{ width: PHOTO_SIZE, height: PHOTO_SIZE }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={hasPhoto ? "Change photo" : "Add a photo"}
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
                    label="Change photo"
                    onPress={pickPhoto}
                    className="bottom-0 right-0 bg-card"
                    color={colors.primary}
                  />
                  <PhotoBadge
                    icon="close"
                    label="Remove photo"
                    onPress={removePhoto}
                    className="right-0 top-0 bg-danger-tint"
                    color={colors.error}
                  />
                </>
              )}
            </View>

            <View className="ml-3.5 flex-1">
              <FieldLabel>Name</FieldLabel>
              <SheetTextField
                icon="pencil-outline"
                value={form.name}
                onChangeText={(v) => set("name", v)}
                placeholder="Your pet's name"
                maxLength={100}
                accessibilityLabel="Name"
              />
            </View>
          </View>

          <View className="mt-4">
            <FieldLabel>Pet type</FieldLabel>
          </View>
          <ChoiceGrid
            items={PET_TYPES}
            perRow={4}
            renderItem={(t) => (
              <ChoiceTile
                key={t.label}
                icon={t.icon}
                label={t.label}
                selected={t.label === speciesChoice}
                onPress={() =>
                  setForm((prev) =>
                    t.label === "Other"
                      ? {
                          ...prev,
                          otherSpecies: true,
                          species: prev.otherSpecies ? prev.species : "",
                        }
                      : { ...prev, otherSpecies: false, species: t.label },
                  )
                }
              />
            )}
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
                placeholder="e.g. Rabbit, Hamster, Turtle"
                maxLength={50}
                accessibilityLabel="Pet type"
              />
            </Animated.View>
          )}

          <View className="mt-4">
            <FieldLabel>Breed</FieldLabel>
          </View>
          <SheetTextField
            icon="dna"
            value={form.breed}
            onChangeText={(v) => set("breed", v)}
            placeholder="e.g. Golden Retriever"
            maxLength={100}
            accessibilityLabel="Breed"
          />
        </SheetCard>

        <SheetCard
          icon="card-account-details-outline"
          title="Details"
          subtitle="Sex, age, size and energy"
        >
          <FieldLabel>Sex</FieldLabel>
          <View className="flex-row gap-2.5">
            {SEX_OPTIONS.map((opt) => {
              const selected = sameText(opt.label, form.sex);
              return (
                <ChoicePill
                  key={opt.label}
                  icon={opt.icon}
                  label={opt.label}
                  selected={selected}
                  onPress={() => set("sex", selected ? "" : opt.label)}
                />
              );
            })}
          </View>

          <View className="mt-4">
            <FieldLabel>Birthday</FieldLabel>
          </View>
          <BirthdayField value={form.birthdate} onChange={(v) => set("birthdate", v)} />

          <View className="mt-4">
            <FieldLabel>Weight</FieldLabel>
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
            accessibilityLabel="Weight in kilograms"
            trailing={<Text className="ml-2 text-body text-text-secondary">kg</Text>}
          />

          <View className="mt-4">
            <FieldLabel>Activity level</FieldLabel>
          </View>
          <View className="flex-row gap-2.5">
            {ACTIVITY_OPTIONS.map((opt) => {
              const selected = sameText(opt.label, form.activityLevel);
              return (
                <ChoicePill
                  key={opt.label}
                  icon={opt.icon}
                  label={opt.label}
                  selected={selected}
                  onPress={() => set("activityLevel", selected ? "" : opt.label)}
                />
              );
            })}
          </View>
        </SheetCard>

        <SheetCard
          icon="food-apple-outline"
          title="Health & diet"
          subtitle="What they eat and what to avoid"
        >
          <FieldLabel>Diet</FieldLabel>
          <SheetTextField
            icon="silverware-fork-knife"
            value={form.diet}
            onChangeText={(v) => set("diet", v)}
            placeholder="e.g. Dry food twice a day"
            maxLength={500}
            accessibilityLabel="Diet"
          />
          <View className="mt-4">
            <FieldLabel>Allergies</FieldLabel>
          </View>
          <SheetTextField
            icon="alert-circle-outline"
            value={form.allergies}
            onChangeText={(v) => set("allergies", v)}
            placeholder="e.g. Chicken, pollen"
            maxLength={500}
            accessibilityLabel="Allergies"
          />
        </SheetCard>

        <SheetCard icon="note-text-outline" title="Notes" subtitle="Habits, history, anything else">
          <SheetTextField
            multiline
            value={form.notes}
            onChangeText={(v) => set("notes", v)}
            placeholder="e.g. Scared of thunder, loves belly rubs…"
            maxLength={2000}
            accessibilityLabel="Notes"
          />
        </SheetCard>
      </ScrollView>

      <SheetFooter>
        <PrimaryButton
          label="Save"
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
    </KeyboardAvoidingView>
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
function BirthdayField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [showIosPicker, setShowIosPicker] = useState(false);
  const { colors, scheme } = useTheme();
  const parsed = parseBirthdate(value);
  const today = new Date();
  const pickerValue = parsed ? new Date(parsed.year, parsed.month, 1) : today;
  const shown = value ? [formatBirthdate(value), formatPetAge(value)].filter(Boolean).join(" · ") : "";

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
        accessibilityRole="button"
        accessibilityLabel={shown ? `Birthday: ${shown}` : "Birthday"}
        accessibilityHint="Opens a picker to choose the month and year"
        onPress={open}
        className="h-11 flex-row items-center rounded-input border border-line bg-field px-3.5 active:opacity-80"
      >
        <MaterialCommunityIcons name="cake-variant-outline" size={20} color={colors.textMuted} />
        <Text
          numberOfLines={1}
          className={`ml-2.5 flex-1 text-body ${shown ? "text-text-primary" : "text-text-muted"}`}
        >
          {shown || "Month and year"}
        </Text>
        {value ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear birthday"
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
