import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Image } from "expo-image";
import * as Crypto from "expo-crypto";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated as RNAnimated,
  Alert,
  Easing,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  SlideInLeft,
  SlideInRight,
  SlideOutLeft,
  SlideOutRight,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";
import { router } from "expo-router";
import { BottomSheet } from "./BottomSheet";
import { FormScrollView } from "./FormScrollView";
import { AppImage, PetAvatarImage } from "./AppImage";
import { ImageSourceSheet } from "./ImageSourceSheet";
import { PetTypeAvatar } from "./PetPhoto";
import { HeaderIconButton } from "./sheet";
import { TabSwitcher } from "./TabSwitcher";
import { UploadProgressOverlay } from "./UploadProgressOverlay";
import { useImagePicker } from "@/hooks/use-image-picker";
import { useApi } from "@/hooks/use-api";
import { useKeyboardShown } from "@/hooks/use-keyboard-shown";
import { invalidatePetsCache } from "@/hooks/use-pets";
import { getT, useT, type Messages } from "@/i18n";
import { BACK_CHEVRON, FORWARD_ARROW, IS_RTL, READING_DIRECTION } from "@/i18n/direction";
import {
  ACTIVITY_OPTIONS,
  ALL_PET_TYPES,
  GROOMING_OPTIONS,
  MAIN_PET_TYPES,
  PREDEFINED_SPECIES,
  SEX_OPTIONS,
  translateValue,
} from "@/utils/pet-details";
import { useTheme, withAlpha } from "@/theme";
import { petAvatarFor } from "@/utils/app-images";

type PetFields = {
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
  aiSummary: string;
};

const EMPTY_FIELDS: PetFields = {
  name: "",
  species: "",
  breed: "",
  birthdate: "",
  sex: "",
  weightKg: "",
  activityLevel: "",
  diet: "",
  allergies: "",
  notes: "",
  aiSummary: "",
};

type SheetStep = "input" | "ai-loading" | "review";

const TABS = [
  { key: "describe", icon: "chatbubble-ellipses-outline" as const },
  { key: "form", icon: "document-text-outline" as const },
] as const;

const FORM_STEPS = ["basic", "health", "routine", "notes"] as const;

type RoutineFields = {
  mealsPerDay: number | null;
  firstMealTime: string;
  exercisePerDay: number | null;
  takesMedication: boolean;
  medicationName: string;
  medicationTime: string;
  groomingFrequency: string;
  upcomingVetVisit: string;
};

const EMPTY_ROUTINE: RoutineFields = {
  mealsPerDay: null,
  firstMealTime: "",
  exercisePerDay: null,
  takesMedication: false,
  medicationName: "",
  medicationTime: "",
  groomingFrequency: "",
  upcomingVetVisit: "",
};

const MEALS_OPTIONS = [1, 2, 3, 4, 5];
const EXERCISE_OPTIONS = [0, 1, 2, 3, 4, 5];

/** Pet types whose name, in the app's language or in English, contains `query`. */
function findPetTypes(query: string, t: Messages) {
  const q = query.trim().toLowerCase();
  return ALL_PET_TYPES.filter(
    (type) =>
      type.value.toLowerCase().includes(q) ||
      translateValue(t.petFacts.species, type.value).toLowerCase().includes(q),
  );
}

/** Keeps digits and one decimal point; a comma (French) counts as the point. */
function cleanWeight(value: string): string | null {
  const filtered = value.replace(",", ".").replace(/[^0-9.]/g, "");
  return (filtered.match(/\./g) || []).length <= 1 ? filtered : null;
}

// The border colour comes from the `border-card-line` class, so it follows the theme.
const CARD_STYLE = {
  borderWidth: 1,
  shadowColor: "#000",
  shadowOffset: { width: 0, height: 1 },
  shadowOpacity: 0.03,
  shadowRadius: 6,
  elevation: 1,
} as const;

function mapAiResult(r: Record<string, unknown>): PetFields {
  return {
    name: (r.name as string) || "",
    species: (r.species as string) || "",
    breed: (r.breed as string) || "",
    birthdate: (r.birthdate as string) || "",
    sex: (r.sex as string) || "",
    weightKg: r.weightKg != null ? String(r.weightKg) : "",
    activityLevel: (r.activityLevel as string) || "",
    diet: (r.diet as string) || "",
    allergies: (r.allergies as string) || "",
    notes: (r.notes as string) || "",
    aiSummary: (r.summary as string) || "",
  };
}

function computeAge(birthdate: string, t: Messages): string {
  if (!birthdate) return "";
  const parts = birthdate.split("-");
  const year = Number(parts[0]);
  const month = parts.length >= 2 ? Number(parts[1]) - 1 : 0;
  if (!year || isNaN(year)) return "";
  const born = new Date(year, month);
  const now = new Date();
  let years = now.getFullYear() - born.getFullYear();
  if (
    now.getMonth() < born.getMonth() ||
    (now.getMonth() === born.getMonth() && now.getDate() < born.getDate())
  ) {
    years--;
  }
  if (years < 1) {
    const months =
      (now.getFullYear() - born.getFullYear()) * 12 +
      (now.getMonth() - born.getMonth());
    return t.petFacts.ageMonths(Math.max(1, months));
  }
  return t.petFacts.ageYears(years);
}

function formatActivityLevel(level: string, t: Messages): string {
  return translateValue(t.petFacts.activityDescribed, level);
}

function formatDietShort(diet: string, t: Messages): string {
  if (!diet) return "";
  const match = diet.match(/(\d+)\s*(?:times?|meals?|x|fois|repas|مرات|وجبات)/i);
  if (match) return t.addPet.mealsPerDayShort(Number(match[1]));
  if (/twice|deux fois|مرتين/i.test(diet)) return t.addPet.mealsPerDayShort(2);
  if (/once|one|une fois|مرة واحدة/i.test(diet)) return t.addPet.mealsPerDayShort(1);
  if (/three|trois fois|ثلاث/i.test(diet)) return t.addPet.mealsPerDayShort(3);
  return diet.length > 20 ? diet.slice(0, 18) + "..." : diet;
}

type AddPetSheetProps = {
  visible: boolean;
  onClose: () => void;
  onPetCreated: () => void;
};

export function AddPetSheet({ visible, onClose, onPetCreated }: AddPetSheetProps) {
  const [step, setStep] = useState<SheetStep>("input");
  const [activeTab, setActiveTab] = useState("describe");
  const [description, setDescription] = useState("");
  const [fields, setFields] = useState<PetFields>(EMPTY_FIELDS);
  const [routineFields, setRoutineFields] = useState<RoutineFields>(EMPTY_ROUTINE);
  const [saving, setSaving] = useState(false);
  const imagePicker = useImagePicker();
  const { apiFetch } = useApi();
  const pollTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const aiCancelledRef = useRef(false);

  const prevVisible = useRef(false);
  useEffect(() => {
    if (visible && !prevVisible.current) {
      setStep("input");
      setActiveTab("describe");
      setDescription("");
      setFields(EMPTY_FIELDS);
      setRoutineFields(EMPTY_ROUTINE);
      setSaving(false);
      imagePicker.reset();
    }
    prevVisible.current = visible;
  }, [visible, imagePicker]);

  useEffect(() => {
    return () => {
      aiCancelledRef.current = true;
      clearTimeout(pollTimerRef.current);
    };
  }, []);

  const startAiParsing = useCallback(async () => {
    aiCancelledRef.current = false;
    setStep("ai-loading");
    try {
      const { jobId } = await apiFetch("/api/pets/ai-parse", {
        method: "POST",
        body: JSON.stringify({ description: description.trim() }),
      });

      const poll = async () => {
        if (aiCancelledRef.current) return;
        try {
          const job = await apiFetch(`/api/pets/ai-parse/${jobId}`);
          if (aiCancelledRef.current) return;
          if (job.status === "completed" && job.result) {
            setFields(mapAiResult(job.result as Record<string, unknown>));
            setStep("review");
            return;
          }
          if (job.status === "failed") {
            const t = getT();
            Alert.alert(t.common.error, t.addPet.aiNotEnough);
            setStep("input");
            return;
          }
          pollTimerRef.current = setTimeout(poll, 1500);
        } catch (err) {
          if (aiCancelledRef.current) return;
          console.warn("[add-pet] AI parsing failed:", (err as Error).message);
          const t = getT();
          Alert.alert(t.common.error, t.addPet.aiFailed);
          setStep("input");
        }
      };

      pollTimerRef.current = setTimeout(poll, 2000);
    } catch (err) {
      if (aiCancelledRef.current) return;
      console.warn("[add-pet] AI parsing failed:", (err as Error).message);
      const t = getT();
      Alert.alert(t.common.error, t.addPet.aiFailed);
      setStep("input");
    }
  }, [description, apiFetch]);

  const handleAiSubmit = useCallback(() => {
    if (!description.trim() || description.trim().length < 5) {
      const t = getT();
      Alert.alert(t.addPet.tellUsMore, t.addPet.tellUsMoreBody);
      return;
    }
    void startAiParsing();
  }, [description, startAiParsing]);

  const handleFormSubmit = useCallback(() => {
    if (!fields.name.trim()) {
      const t = getT();
      Alert.alert(t.common.nameRequired, t.common.giveYourPetAName);
      return;
    }
    setStep("review");
  }, [fields.name]);

  const handleCreatePet = useCallback(async () => {
    if (!fields.name.trim()) {
      const t = getT();
      Alert.alert(t.common.nameRequired, t.common.giveYourPetAName);
      return;
    }
    setSaving(true);
    try {
      const idempotencyKey = Crypto.randomUUID();
      const isFromAi = activeTab === "describe";

      const routinePrefs: Record<string, unknown> = {};
      if (!isFromAi) {
        if (routineFields.mealsPerDay) routinePrefs.mealsPerDay = routineFields.mealsPerDay;
        if (routineFields.firstMealTime) routinePrefs.firstMealTime = routineFields.firstMealTime;
        if (routineFields.exercisePerDay != null) routinePrefs.exercisePerDay = routineFields.exercisePerDay;
        if (routineFields.takesMedication) {
          routinePrefs.takesMedication = true;
          if (routineFields.medicationName) routinePrefs.medicationName = routineFields.medicationName;
          if (routineFields.medicationTime) routinePrefs.medicationTime = routineFields.medicationTime;
        }
        if (routineFields.groomingFrequency && routineFields.groomingFrequency !== "None") {
          routinePrefs.groomingFrequency = routineFields.groomingFrequency.toLowerCase();
        }
        if (routineFields.upcomingVetVisit) routinePrefs.upcomingVetVisit = routineFields.upcomingVetVisit;
      }
      const hasRoutinePrefs = Object.keys(routinePrefs).length > 0;

      const payload: Record<string, unknown> = {
        name: fields.name.trim(),
        idempotencyKey,
        creationSource: isFromAi ? "ai" : "form",
        originalDescription: isFromAi ? description : undefined,
        routinePreferences: hasRoutinePrefs ? routinePrefs : undefined,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      };
      if (fields.species) payload.species = fields.species;
      if (fields.breed) payload.breed = fields.breed;
      if (fields.birthdate) payload.birthdate = fields.birthdate;
      if (fields.sex) payload.sex = fields.sex;
      if (fields.weightKg)
        payload.weightKg = parseFloat(fields.weightKg) || null;
      if (fields.activityLevel) payload.activityLevel = fields.activityLevel;
      if (fields.diet) payload.diet = fields.diet;
      if (fields.allergies) payload.allergies = fields.allergies;
      if (fields.notes) payload.notes = fields.notes;
      if (fields.aiSummary) payload.aiSummary = fields.aiSummary;
      if (imagePicker.uploadResult) {
        payload.photoFileId = imagePicker.uploadResult.fileId;
        payload.photoUrl = imagePicker.uploadResult.url;
      }

      const result = await apiFetch("/api/pets", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const petId = result.pet?.id;

      invalidatePetsCache();
      onPetCreated();
      onClose();

      router.push({
        pathname: "/pet/done",
        params: {
          petId,
          name: fields.name.trim(),
          species: fields.species || undefined,
          fromAi: isFromAi ? "true" : hasRoutinePrefs ? "form-routine" : undefined,
          ...(imagePicker.uploadResult?.url
            ? { photoUrl: imagePicker.uploadResult.url }
            : {}),
        },
      });
    } catch (err) {
      const e = err as Error & { code?: string };
      const t = getT();
      if (e.code === "cap_reached") {
        Alert.alert(t.common.petLimitTitle, t.common.petLimitBody(3));
      } else {
        console.warn("[add-pet] Creating the pet failed:", e.message);
        Alert.alert(t.common.couldntSave, t.addPet.saveFailed);
      }
    } finally {
      setSaving(false);
    }
  }, [fields, routineFields, activeTab, description, apiFetch, imagePicker.uploadResult, onPetCreated, onClose]);

  const updateField = useCallback((key: keyof PetFields, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  }, []);

  const cancelAi = useCallback(() => {
    aiCancelledRef.current = true;
    clearTimeout(pollTimerRef.current);
    setStep("input");
  }, []);

  const handleClose = useCallback(() => {
    aiCancelledRef.current = true;
    clearTimeout(pollTimerRef.current);
    onClose();
  }, [onClose]);

  return (
    <BottomSheet visible={visible} onClose={handleClose} fullScreen>
      <View className="flex-1 bg-background">
        {step === "input" && (
          <InputStep
            onClose={handleClose}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            description={description}
            onDescriptionChange={setDescription}
            onAiSubmit={handleAiSubmit}
            fields={fields}
            updateField={updateField}
            routineFields={routineFields}
            onRoutineFieldsChange={setRoutineFields}
            onFormSubmit={handleFormSubmit}
            imagePicker={imagePicker}
          />
        )}
        {step === "ai-loading" && <AiLoadingStep onCancel={cancelAi} />}
        {step === "review" && (
          <ReviewStep
            fields={fields}
            updateField={updateField}
            photoUri={imagePicker.uri}
            saving={saving}
            onConfirm={handleCreatePet}
            onBack={() => setStep("input")}
          />
        )}
        {/* Done step removed — navigates to full Done screen */}
      </View>
      <ImageSourceSheet
        visible={imagePicker.sourcePickerVisible}
        onClose={imagePicker.hideSourcePicker}
        onSelect={imagePicker.handleSourceSelected}
      />
    </BottomSheet>
  );
}

/* ──────────────────────────────────────────────────────────────
   Input Step
   ────────────────────────────────────────────────────────────── */

function InputStep({
  onClose,
  activeTab,
  onTabChange,
  description,
  onDescriptionChange,
  onAiSubmit,
  fields,
  updateField,
  routineFields,
  onRoutineFieldsChange,
  onFormSubmit,
  imagePicker,
}: {
  onClose: () => void;
  activeTab: string;
  onTabChange: (key: string) => void;
  description: string;
  onDescriptionChange: (text: string) => void;
  onAiSubmit: () => void;
  fields: PetFields;
  updateField: (key: keyof PetFields, value: string) => void;
  routineFields: RoutineFields;
  onRoutineFieldsChange: React.Dispatch<React.SetStateAction<RoutineFields>>;
  onFormSubmit: () => void;
  imagePicker: ReturnType<typeof useImagePicker>;
}) {
  const { colors, isDark } = useTheme();
  const t = useT();
  // While the owner types, the description box moves up over where the picture was.
  const keyboardShown = useKeyboardShown();
  const heroStyle = useAnimatedStyle(() => ({
    opacity: withTiming(keyboardShown ? 0 : 1, { duration: 200 }),
  }));
  return (
    <View className="flex-1">
      {/* Hero image behind header + tabs, only on describe */}
      {activeTab === "describe" && (
        <Animated.View
          pointerEvents="none"
          className="absolute left-0 right-0"
          style={[{ zIndex: 0, top: -40 }, heroStyle]}
        >
          <AppImage name="add-pet-bg" style={{ width: "100%", height: 450 }} />
          {/* Dark mode dims the bright sky, most under the title and tabs. */}
          {isDark && (
            <View
              pointerEvents="none"
              className="absolute inset-0"
              style={{
                experimental_backgroundImage: `linear-gradient(to bottom, ${withAlpha(colors.background, 0.6)} 0%, ${withAlpha(colors.background, 0.25)} 45%)`,
              }}
            />
          )}
          {/* Fades the image into the sheet. */}
          <View
            pointerEvents="none"
            className="absolute inset-x-0 bottom-0 h-[100px]"
            style={{
              experimental_backgroundImage: `linear-gradient(to bottom, ${withAlpha(colors.background, 0)}, ${colors.background})`,
            }}
          />
        </Animated.View>
      )}

      <View style={{ zIndex: 1 }}>
        <View className="flex-row items-center px-4 pb-3">
          <Text className="flex-1 text-center text-h3 font-bold text-text-primary">
            {t.addPet.title}
          </Text>
          {/* Out of the flow, so the title, tabs and hero image keep their places. */}
          <View className="absolute right-3" style={{ top: -5 }}>
            <HeaderIconButton icon="close" label={t.common.close} onPress={onClose} />
          </View>
        </View>

        <View className="px-4 pb-0" style={{ zIndex: 20, position: 'relative' }}>
          <TabSwitcher
            tabs={TABS.map((tab) => ({ ...tab, label: t.addPet.tabs[tab.key] }))}
            activeTab={activeTab}
            onTabChange={onTabChange}
          />
        </View>
      </View>

      <View className="flex-1 overflow-hidden" style={{ zIndex: 1 }}>
        {activeTab === "describe" ? (
          <Animated.View
            key="describe"
            className="flex-1"
            // Describe is the first tab: on the left, or the right in Arabic.
            entering={(IS_RTL ? SlideInRight : SlideInLeft).duration(200)}
            exiting={(IS_RTL ? SlideOutRight : SlideOutLeft).duration(200)}
          >
            <CompactDescribeTab
              description={description}
              onDescriptionChange={onDescriptionChange}
              onSubmit={onAiSubmit}
              imagePicker={imagePicker}
              keyboardShown={keyboardShown}
            />
          </Animated.View>
        ) : (
          <Animated.View
            key="form"
            className="flex-1"
            entering={(IS_RTL ? SlideInLeft : SlideInRight).duration(200)}
            exiting={(IS_RTL ? SlideOutLeft : SlideOutRight).duration(200)}
          >
            <CompactFormTab
              fields={fields}
              routineFields={routineFields}
              onRoutineFieldsChange={onRoutineFieldsChange}
              onSubmit={onFormSubmit}
              updateField={updateField}
              imagePicker={imagePicker}
            />
          </Animated.View>
        )}
      </View>
    </View>
  );
}

/* ──────────────────────────────────────────────────────────────
   Compact Describe Tab
   ────────────────────────────────────────────────────────────── */

function CompactDescribeTab({
  description,
  onDescriptionChange,
  onSubmit,
  imagePicker,
  keyboardShown,
}: {
  description: string;
  onDescriptionChange: (text: string) => void;
  onSubmit: () => void;
  imagePicker: ReturnType<typeof useImagePicker>;
  keyboardShown: boolean;
}) {
  const { colors } = useTheme();
  const t = useT();
  const handlePhotoPick = useCallback(() => {
    imagePicker.showImageSourcePicker(async (source) => {
      await imagePicker.pickAndUpload(source, "/pets");
    });
  }, [imagePicker]);

  return (
    <View className="flex-1">
      {/* Scrolls once the keyboard leaves too little room above the button. */}
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 12, paddingTop: keyboardShown ? 16 : 230 }}
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical={false}
        keyboardShouldPersistTaps="handled"
      >
        <View
          className="mx-4 rounded-2xl px-4 pb-2.5 pt-1.5"
          style={{
            backgroundColor: colors.field,
            borderWidth: 1,
            borderColor: colors.border,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 3 },
            shadowOpacity: 0.08,
            shadowRadius: 8,
            elevation: 3,
          }}
        >
          <TextInput
            multiline
            maxLength={500}
            placeholder={t.addPet.describePlaceholderShort}
            placeholderTextColor={colors.textMuted}
            value={description}
            onChangeText={onDescriptionChange}
            accessibilityLabel={t.addPet.describeLabel}
            scrollEnabled
            className="min-h-[110px]"
            style={{
              textAlignVertical: "top",
              fontSize: 19,
              lineHeight: 30,
              letterSpacing: 0.3,
              color: colors.textSoft,
              fontWeight: "500",
              maxHeight: 180,
            }}
          />
          <Text
            className="mt-1 self-end text-caption font-medium"
            style={{ color: colors.textMuted }}
          >
            {description.length}/500
          </Text>
        </View>

        <View className="mt-8 self-center items-center justify-center">
          {imagePicker.uri ? (
            <Animated.View
              key={imagePicker.uri}
              entering={FadeIn.duration(250)}
              exiting={FadeOut.duration(200)}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.addPet.changePhoto}
                onPress={handlePhotoPick}
                disabled={imagePicker.uploading}
                className="items-center justify-center overflow-hidden"
                style={{
                  width: 140,
                  height: 140,
                  borderRadius: 70,
                  borderWidth: 2,
                  borderColor: colors.primaryLight,
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 3 },
                  shadowOpacity: 0.1,
                  shadowRadius: 8,
                  elevation: 4,
                }}
              >
                <Image
                  source={{ uri: imagePicker.uri }}
                  style={{ width: 136, height: 136, borderRadius: 68 }}
                  contentFit="cover"
                />
                <UploadProgressOverlay
                  stage={imagePicker.uploadStage}
                  size={136}
                />
              </Pressable>
              {!imagePicker.uploading && (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.addPet.changePhoto}
                    onPress={handlePhotoPick}
                    className="absolute items-center justify-center"
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      backgroundColor: colors.card,
                      bottom: 0,
                      right: 0,
                      shadowColor: "#000",
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 0.15,
                      shadowRadius: 4,
                      elevation: 4,
                      borderWidth: 1.5,
                      borderColor: colors.primaryLight,
                    }}
                  >
                    <Ionicons name="camera-outline" size={14} color={colors.primary} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.addPet.removePhoto}
                    onPress={() => imagePicker.reset()}
                    className="absolute items-center justify-center"
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      backgroundColor: colors.dangerTint,
                      top: 0,
                      right: 0,
                      shadowColor: "#000",
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 0.1,
                      shadowRadius: 4,
                      elevation: 3,
                      borderWidth: 1.5,
                      borderColor: colors.error,
                    }}
                  >
                    <Ionicons name="trash-outline" size={12} color={colors.error} />
                  </Pressable>
                </>
              )}
            </Animated.View>
          ) : (
            <Animated.View entering={FadeIn.duration(200)} className="items-center">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.addPet.addPhoto}
                onPress={handlePhotoPick}
                className="items-center justify-center overflow-hidden"
                style={{
                  width: 140,
                  height: 140,
                  borderRadius: 70,
                  borderWidth: 2,
                  borderStyle: "dashed",
                  borderColor: colors.textMuted,
                  backgroundColor: withAlpha(colors.card, 0.5),
                }}
              >
                <Ionicons name="camera-outline" size={36} color={colors.textSecondary} />
                <Text style={{ fontSize: 14, color: colors.textSecondary, marginTop: 4 }}>
                  {t.addPet.addPhoto}
                </Text>
              </Pressable>
              <View className="mt-2.5 flex-row items-center justify-center gap-1">
                <Ionicons
                  name="information-circle-outline"
                  size={14}
                  color={colors.textSecondary}
                />
                <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                  {t.addPet.recognizeHint}
                </Text>
              </View>
            </Animated.View>
          )}
        </View>
      </ScrollView>

      <View className="px-4 pb-8">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.common.continue}
          onPress={onSubmit}
          disabled={!description.trim() || imagePicker.uploading}
          className="flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
          style={[
            { height: 48 },
            !description.trim() || imagePicker.uploading
              ? { opacity: 0.5 }
              : undefined,
          ]}
        >
          <Text className="text-body font-medium text-white">{t.common.continue}</Text>
          <Ionicons name={FORWARD_ARROW} size={18} color={colors.onPrimary} />
        </Pressable>
      </View>
    </View>
  );
}

/* ──────────────────────────────────────────────────────────────
   Compact Form Tab
   ────────────────────────────────────────────────────────────── */

function CompactStepIndicator({
  currentStep,
  onStepPress,
}: {
  currentStep: number;
  onStepPress: (step: number) => void;
}) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <View className="flex-row items-start justify-center px-4 pb-4 pt-4">
      {FORM_STEPS.map((s, index) => {
        const stepNum = index + 1;
        const isActive = stepNum === currentStep;
        const isCompleted = stepNum < currentStep;
        const isLast = index === FORM_STEPS.length - 1;

        return (
          <Fragment key={s}>
            <Pressable
              className="items-center"
              style={{ width: 70 }}
              onPress={() => {
                if (stepNum <= currentStep) onStepPress(stepNum);
              }}
              accessibilityRole="button"
              accessibilityLabel={t.addPet.stepLabel(stepNum, t.addPet.steps[s], isActive, isCompleted)}
            >
              <View
                className="items-center justify-center rounded-full"
                style={[
                  { width: 30, height: 30 },
                  isActive || isCompleted
                    ? { backgroundColor: colors.primary }
                    : {
                        borderWidth: 1.5,
                        borderColor: colors.outline,
                        backgroundColor: colors.card,
                      },
                ]}
              >
                {isCompleted ? (
                  <Ionicons name="checkmark" size={15} color={colors.onPrimary} />
                ) : (
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: "700",
                      color: isActive ? colors.onPrimary : colors.textMuted,
                    }}
                  >
                    {stepNum}
                  </Text>
                )}
              </View>
              <Text
                className="mt-1 text-center"
                style={{
                  fontSize: 12,
                  fontWeight: "600",
                  color: isActive ? colors.primary : colors.textMuted,
                }}
              >
                {t.addPet.steps[s]}
              </Text>
            </Pressable>
            {!isLast && (
              <View
                style={{
                  flex: 1,
                  height: 1.5,
                  backgroundColor: isCompleted ? colors.primary : colors.border,
                  marginTop: 15,
                }}
              />
            )}
          </Fragment>
        );
      })}
    </View>
  );
}

function CompactFormLabel({ label }: { label: string }) {
  return (
    <Text
      className="mb-1.5 font-semibold text-text-primary"
      style={{ fontSize: 14 }}
    >
      {label}
    </Text>
  );
}

function CompactFormCardHeader({
  icon,
  title,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
}) {
  const { colors } = useTheme();
  return (
    <View className="mb-3 flex-row items-center gap-2">
      <Ionicons name={icon} size={18} color={colors.primary} />
      <Text className="font-bold text-text-primary" style={{ fontSize: 15 }}>
        {title}
      </Text>
    </View>
  );
}

function CompactPetTypeSelector({
  selected,
  onSelect,
}: {
  selected: string;
  onSelect: (value: string) => void;
}) {
  const { colors } = useTheme();
  const t = useT();
  const isCustom = !!selected && !PREDEFINED_SPECIES.has(selected);

  return (
    <View className="flex-row justify-between px-1">
      {MAIN_PET_TYPES.map(({ value, icon }) => {
        const isOther = value === "Other";
        const active = isOther ? isCustom : selected === value;
        const label = translateValue(t.petFacts.species, isOther && isCustom ? selected : value);
        // "Other" shows the type picked from its list, once there is one.
        const avatar = isOther && !isCustom ? null : petAvatarFor(isOther ? selected : value);

        return (
          <Pressable
            key={value}
            className="items-center"
            onPress={() => onSelect(value)}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected: active }}
          >
            <View>
              {/* The ring around the picked one sits outside the circle. */}
              <View
                className={`h-[72px] w-[72px] items-center justify-center overflow-hidden rounded-full bg-card ${
                  active ? "border-2 border-primary" : ""
                }`}
              >
                {avatar ? (
                  <PetAvatarImage type={avatar} style={{ width: 62, height: 62 }} />
                ) : (
                  <View
                    className="items-center justify-center rounded-full"
                    style={{
                      width: 62,
                      height: 62,
                      backgroundColor: active ? withAlpha(colors.primary, 0.08) : colors.neutralTint,
                    }}
                  >
                    <MaterialCommunityIcons
                      name={icon}
                      size={28}
                      color={active ? colors.primary : colors.textMuted}
                    />
                  </View>
                )}
              </View>
              {active && (
                <View
                  className="absolute items-center justify-center rounded-full"
                  style={{
                    width: 16,
                    height: 16,
                    bottom: 0,
                    right: 0,
                    backgroundColor: colors.primary,
                  }}
                >
                  <Ionicons name="checkmark" size={10} color={colors.onPrimary} />
                </View>
              )}
            </View>
            <Text
              className="mt-1.5"
              style={{
                fontSize: 12,
                fontWeight: "500",
                color: active ? colors.primary : colors.textSecondary,
              }}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function CompactFormTab({
  fields,
  routineFields,
  onRoutineFieldsChange,
  onSubmit,
  updateField,
  imagePicker,
}: {
  fields: PetFields;
  routineFields: RoutineFields;
  onRoutineFieldsChange: React.Dispatch<React.SetStateAction<RoutineFields>>;
  onSubmit: () => void;
  updateField: (key: keyof PetFields, value: string) => void;
  imagePicker: ReturnType<typeof useImagePicker>;
}) {
  const { colors, scheme } = useTheme();
  const t = useT();
  const [currentStep, setCurrentStep] = useState(1);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showMealTimePicker, setShowMealTimePicker] = useState(false);
  const [showMedTimePicker, setShowMedTimePicker] = useState(false);
  const [showVetDatePicker, setShowVetDatePicker] = useState(false);
  const [showOtherSpecies, setShowOtherSpecies] = useState(false);
  const [otherSpeciesText, setOtherSpeciesText] = useState("");
  const dateValue = useMemo(() => {
    if (!fields.birthdate) return new Date();
    const parts = fields.birthdate.split("-");
    if (parts.length >= 2)
      return new Date(Number(parts[0]), Number(parts[1]) - 1);
    return new Date();
  }, [fields.birthdate]);

  const handleDateChange = useCallback(
    (_event: unknown, date?: Date) => {
      if (date) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, "0");
        updateField("birthdate", `${y}-${m}`);
      }
    },
    [updateField],
  );

  const totalSteps = FORM_STEPS.length;

  const handleNext = useCallback(() => {
    if (currentStep < totalSteps) {
      setCurrentStep((prev) => prev + 1);
    } else {
      onSubmit();
    }
  }, [currentStep, totalSteps, onSubmit]);

  const buttonLabel = currentStep < totalSteps ? t.common.next : t.addPet.createProfile;
  const matchingPetTypes = findPetTypes(otherSpeciesText, t);

  return (
    <View className="flex-1">
      <CompactStepIndicator
        currentStep={currentStep}
        onStepPress={setCurrentStep}
      />

      <FormScrollView
        className="flex-1 px-4"
        contentContainerStyle={{ paddingBottom: 16, paddingTop: 4 }}
        showsVerticalScrollIndicator={false}
      >
        {currentStep === 1 && (
          <View className="rounded-card border-card-line bg-card p-5" style={CARD_STYLE}>
            <CompactFormCardHeader icon="id-card-outline" title={t.addPet.basicInfo} />

            <View className="mb-4 flex-row items-center gap-3">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={imagePicker.uri ? t.addPet.changePhoto : t.addPet.addPhoto}
                onPress={() => {
                  imagePicker.showImageSourcePicker(async (source) => {
                    await imagePicker.pickAndUpload(source, "/pets");
                  });
                }}
                disabled={imagePicker.uploading}
                className="items-center justify-center overflow-hidden rounded-full"
                style={{
                  width: 64,
                  height: 64,
                  backgroundColor: withAlpha(colors.primary, 0.08),
                  borderWidth: 2,
                  borderColor: colors.primaryLight,
                  borderStyle: imagePicker.uri ? "solid" : "dashed",
                }}
              >
                {imagePicker.uri ? (
                  <>
                    <Image
                      source={{ uri: imagePicker.uri }}
                      style={{ width: 60, height: 60, borderRadius: 30 }}
                      contentFit="cover"
                    />
                    <UploadProgressOverlay
                      stage={imagePicker.uploadStage}
                      size={60}
                    />
                  </>
                ) : (
                  <Ionicons name="camera-outline" size={20} color={colors.primary} />
                )}
              </Pressable>
              <View className="flex-1">
                <CompactFormLabel label={t.addPet.petName} />
                <View
                  className="flex-row items-center rounded-input bg-card px-3"
                  style={{
                    borderWidth: 1,
                    borderColor: colors.border,
                    height: 48,
                  }}
                >
                  <Ionicons name="pricetag-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    value={fields.name}
                    onChangeText={(v) => updateField("name", v)}
                    placeholder={t.addPet.petNamePlaceholder}
                    placeholderTextColor={colors.textFaint}
                    className="ml-2.5 flex-1 text-body text-text-primary"
                    style={{ lineHeight: undefined, paddingVertical: 0 }}
                  />
                </View>
              </View>
            </View>

            <CompactFormLabel label={t.addPet.petType} />
            <CompactPetTypeSelector
              selected={fields.species}
              onSelect={(v) => {
                if (v === "Other") {
                  const isCustom =
                    !!fields.species && !PREDEFINED_SPECIES.has(fields.species);
                  if (isCustom) {
                    updateField("species", "");
                  } else {
                    setOtherSpeciesText("");
                    setShowOtherSpecies(true);
                  }
                } else {
                  updateField("species", v);
                }
              }}
            />

            <View className="mt-5">
              <CompactFormLabel label={t.addPet.sex} />
              <View className="flex-row gap-2">
                {SEX_OPTIONS.map(({ value, icon }) => {
                  const active = fields.sex === value;
                  const label = translateValue(t.petFacts.sex, value);
                  return (
                    <Pressable
                      key={value}
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      accessibilityState={{ selected: active }}
                      onPress={() => updateField("sex", active ? "" : value)}
                      className="flex-1 flex-row items-center justify-center gap-1 rounded-full py-2.5"
                      style={{
                        backgroundColor: active
                          ? withAlpha(colors.primary, 0.12)
                          : colors.card,
                        borderWidth: 1,
                        borderColor: active
                          ? withAlpha(colors.primary, 0.25)
                          : colors.border,
                      }}
                    >
                      <MaterialCommunityIcons
                        name={icon}
                        size={16}
                        color={active ? colors.primary : colors.textMuted}
                      />
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: "600",
                          color: active ? colors.primary : colors.textSecondary,
                        }}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="mt-4">
              <CompactFormLabel label={t.addPet.dateOfBirth} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  fields.birthdate
                    ? t.addPet.birthdateLabel(fields.birthdate)
                    : t.addPet.selectBirthdate
                }
                onPress={() => setShowDatePicker(true)}
                className="flex-row items-center rounded-input bg-card px-3"
                style={{
                  borderWidth: 1,
                  borderColor: colors.border,
                  height: 48,
                }}
              >
                <Ionicons name="calendar-outline" size={18} color={colors.textMuted} />
                <Text
                  className="mx-2.5 flex-1 text-body"
                  style={{
                    color: fields.birthdate ? colors.textPrimary : colors.textFaint,
                  }}
                  numberOfLines={1}
                >
                  {fields.birthdate || t.common.selectDate}
                </Text>
                <Ionicons name="calendar-outline" size={16} color={colors.textMuted} />
              </Pressable>
            </View>
          </View>
        )}

        {currentStep === 2 && (
          <View className="rounded-card border-card-line bg-card p-5" style={CARD_STYLE}>
            <CompactFormCardHeader icon="medkit-outline" title={t.addPet.healthCare} />

            <CompactFormLabel label={t.addPet.breed} />
            <View
              className="mb-4 flex-row items-center rounded-input bg-card px-3"
              style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
            >
              <MaterialCommunityIcons name="dna" size={18} color={colors.textMuted} />
              <TextInput
                value={fields.breed}
                onChangeText={(v) => updateField("breed", v)}
                placeholder={t.addPet.breedPlaceholder}
                placeholderTextColor={colors.textFaint}
                className="ml-2.5 flex-1 text-body text-text-primary"
                style={{ lineHeight: undefined, paddingVertical: 0 }}
              />
            </View>

            <CompactFormLabel label={t.addPet.weight} />
            <View
              className="mb-4 flex-row items-center rounded-input bg-card px-3"
              style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
            >
              <MaterialCommunityIcons
                name="weight-kilogram"
                size={16}
                color={colors.textMuted}
              />
              <TextInput
                value={fields.weightKg}
                onChangeText={(v) => {
                  const weight = cleanWeight(v);
                  if (weight !== null) updateField("weightKg", weight);
                }}
                placeholder="0.0"
                placeholderTextColor={colors.textFaint}
                keyboardType="decimal-pad"
                className="mx-2 flex-1 text-body text-text-primary"
                style={{ lineHeight: undefined, paddingVertical: 0 }}
              />
              <Text className="text-body text-text-secondary">{t.common.kg}</Text>
            </View>

            <CompactFormLabel label={t.addPet.activityLevel} />
            <View className="mb-4 flex-row gap-2">
              {ACTIVITY_OPTIONS.map(({ value, icon }) => {
                const active = fields.activityLevel === value;
                const label = translateValue(t.petFacts.activity, value);
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityState={{ selected: active }}
                    onPress={() =>
                      updateField("activityLevel", active ? "" : value)
                    }
                    className="flex-1 flex-row items-center justify-center gap-1 rounded-full py-2.5"
                    style={{
                      backgroundColor: active
                        ? withAlpha(colors.primary, 0.12)
                        : colors.card,
                      borderWidth: 1,
                      borderColor: active
                        ? withAlpha(colors.primary, 0.25)
                        : colors.border,
                    }}
                  >
                    <MaterialCommunityIcons
                      name={icon}
                      size={16}
                      color={active ? colors.primary : colors.textMuted}
                    />
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: "600",
                        color: active ? colors.primary : colors.textSecondary,
                      }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <CompactFormLabel label={t.addPet.diet} />
            <View
              className="mb-4 flex-row items-center rounded-input bg-card px-3"
              style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
            >
              <Ionicons name="restaurant-outline" size={16} color={colors.textMuted} />
              <TextInput
                value={fields.diet}
                onChangeText={(v) => updateField("diet", v)}
                placeholder={t.addPet.dietPlaceholder}
                placeholderTextColor={colors.textFaint}
                className="ml-2.5 flex-1 text-body text-text-primary"
                style={{ lineHeight: undefined, paddingVertical: 0 }}
              />
            </View>

            <CompactFormLabel label={t.addPet.allergies} />
            <View
              className="flex-row items-center rounded-input bg-card px-3"
              style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
            >
              <Ionicons
                name="alert-circle-outline"
                size={16}
                color={colors.textMuted}
              />
              <TextInput
                value={fields.allergies}
                onChangeText={(v) => updateField("allergies", v)}
                placeholder={t.addPet.allergiesPlaceholder}
                placeholderTextColor={colors.textFaint}
                className="ml-2.5 flex-1 text-body text-text-primary"
                style={{ lineHeight: undefined, paddingVertical: 0 }}
              />
            </View>
          </View>
        )}

        {currentStep === 4 && (
          <View className="rounded-card border-card-line bg-card p-5" style={CARD_STYLE}>
            <CompactFormCardHeader
              icon="document-text-outline"
              title={t.addPet.additionalNotes}
            />
            <CompactFormLabel label={t.addPet.notes} />
            <View
              className="rounded-input bg-card px-3"
              style={{
                borderWidth: 1,
                borderColor: colors.border,
                minHeight: 120,
              }}
            >
              <TextInput
                value={fields.notes}
                onChangeText={(v) => updateField("notes", v)}
                placeholder={t.addPet.notesPlaceholder}
                placeholderTextColor={colors.textFaint}
                multiline
                textAlignVertical="top"
                className="flex-1 text-body text-text-primary"
                style={{ paddingTop: 12, paddingBottom: 12 }}
              />
            </View>
          </View>
        )}

        {currentStep === 3 && (
          <View>
            <View className="mb-2 flex-row items-center gap-1.5 px-1">
              <Ionicons name="information-circle-outline" size={14} color={colors.textSecondary} />
              <Text className="flex-1" style={{ fontSize: 12, color: colors.textSecondary }}>
                {t.addPet.routineOptional}
              </Text>
            </View>

            <View className="rounded-card border-card-line bg-card p-5" style={CARD_STYLE}>
              <CompactFormCardHeader icon="time-outline" title={t.addPet.dailyRoutine} />

              <CompactFormLabel label={t.addPet.mealsPerDay} />
              <View className="mb-4 flex-row gap-2">
                {MEALS_OPTIONS.map((n) => {
                  const active = routineFields.mealsPerDay === n;
                  return (
                    <Pressable
                      key={n}
                      accessibilityRole="button"
                      accessibilityLabel={t.addPet.mealsLabel(n)}
                      accessibilityState={{ selected: active }}
                      onPress={() =>
                        onRoutineFieldsChange((prev) => ({
                          ...prev,
                          mealsPerDay: active ? null : n,
                        }))
                      }
                      className="flex-1 items-center justify-center rounded-full py-2.5"
                      style={{
                        backgroundColor: active ? withAlpha(colors.primary, 0.12) : colors.card,
                        borderWidth: 1,
                        borderColor: active ? withAlpha(colors.primary, 0.25) : colors.border,
                      }}
                    >
                      <Text
                        style={{ fontSize: 13, fontWeight: "600", color: active ? colors.primary : colors.textSecondary }}
                      >
                        {n}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <CompactFormLabel label={t.addPet.firstMealTime} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  routineFields.firstMealTime
                    ? t.addPet.firstMealTimeLabel(routineFields.firstMealTime)
                    : t.addPet.firstMealTime
                }
                onPress={() => setShowMealTimePicker(true)}
                className="mb-4 flex-row items-center rounded-input bg-card px-3"
                style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
              >
                <Ionicons name="time-outline" size={16} color={colors.textMuted} />
                <Text
                  className="mx-2.5 flex-1 text-body"
                  style={{ color: routineFields.firstMealTime ? colors.textPrimary : colors.textFaint }}
                >
                  {routineFields.firstMealTime || t.common.selectTime}
                </Text>
              </Pressable>

              <CompactFormLabel
                label={fields.species === "Dog" ? t.addPet.walksPerDay : t.addPet.playSessionsPerDay}
              />
              <View className="flex-row gap-2">
                {EXERCISE_OPTIONS.map((n) => {
                  const active = routineFields.exercisePerDay === n;
                  return (
                    <Pressable
                      key={n}
                      accessibilityRole="button"
                      accessibilityLabel={`${n}`}
                      accessibilityState={{ selected: active }}
                      onPress={() =>
                        onRoutineFieldsChange((prev) => ({
                          ...prev,
                          exercisePerDay: active ? null : n,
                        }))
                      }
                      className="flex-1 items-center justify-center rounded-full py-2.5"
                      style={{
                        backgroundColor: active ? withAlpha(colors.primary, 0.12) : colors.card,
                        borderWidth: 1,
                        borderColor: active ? withAlpha(colors.primary, 0.25) : colors.border,
                      }}
                    >
                      <Text
                        style={{ fontSize: 13, fontWeight: "600", color: active ? colors.primary : colors.textSecondary }}
                      >
                        {n}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="mt-3 rounded-card border-card-line bg-card p-5" style={CARD_STYLE}>
              <CompactFormCardHeader icon="medkit-outline" title={t.addPet.medication} />
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: routineFields.takesMedication }}
                onPress={() =>
                  onRoutineFieldsChange((prev) => ({
                    ...prev,
                    takesMedication: !prev.takesMedication,
                    ...(!prev.takesMedication ? {} : { medicationName: "", medicationTime: "" }),
                  }))
                }
                className="flex-row items-center justify-between py-1"
              >
                <Text className="text-body font-medium text-text-primary">
                  {t.addPet.takesMedication}
                </Text>
                <View
                  className="items-center justify-center rounded-full"
                  style={{
                    width: 44,
                    height: 26,
                    backgroundColor: routineFields.takesMedication ? colors.primary : colors.border,
                  }}
                >
                  <View
                    className="rounded-full bg-card"
                    style={{
                      width: 20,
                      height: 20,
                      // On sits at the end: the right, or the left in Arabic.
                      transform: [
                        { translateX: (routineFields.takesMedication ? 9 : -9) * READING_DIRECTION },
                      ],
                    }}
                  />
                </View>
              </Pressable>

              {routineFields.takesMedication && (
                <View className="mt-3">
                  <CompactFormLabel label={t.addPet.medicationName} />
                  <View
                    className="mb-3 flex-row items-center rounded-input bg-card px-3"
                    style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
                  >
                    <Ionicons name="medical-outline" size={16} color={colors.textMuted} />
                    <TextInput
                      value={routineFields.medicationName}
                      onChangeText={(v) =>
                        onRoutineFieldsChange((prev) => ({ ...prev, medicationName: v }))
                      }
                      placeholder={t.addPet.medicationPlaceholder}
                      placeholderTextColor={colors.textFaint}
                      className="ml-2.5 flex-1 text-body text-text-primary"
                      style={{ lineHeight: undefined, paddingVertical: 0 }}
                    />
                  </View>

                  <CompactFormLabel label={t.addPet.medicationTime} />
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setShowMedTimePicker(true)}
                    className="flex-row items-center rounded-input bg-card px-3"
                    style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
                  >
                    <Ionicons name="time-outline" size={16} color={colors.textMuted} />
                    <Text
                      className="mx-2.5 flex-1 text-body"
                      style={{ color: routineFields.medicationTime ? colors.textPrimary : colors.textFaint }}
                    >
                      {routineFields.medicationTime || t.common.selectTime}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>

            <View className="mt-3 rounded-card border-card-line bg-card p-5" style={CARD_STYLE}>
              <CompactFormCardHeader icon="cut-outline" title={t.addPet.grooming} />
              <CompactFormLabel label={t.addPet.groomingFrequency} />
              <View className="flex-row gap-2">
                {GROOMING_OPTIONS.map((opt) => {
                  const active = routineFields.groomingFrequency === opt;
                  const label = translateValue(t.petFacts.grooming, opt);
                  return (
                    <Pressable
                      key={opt}
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      accessibilityState={{ selected: active }}
                      onPress={() =>
                        onRoutineFieldsChange((prev) => ({
                          ...prev,
                          groomingFrequency: active ? "" : opt,
                        }))
                      }
                      className="flex-1 items-center justify-center rounded-full py-2.5"
                      style={{
                        backgroundColor: active ? withAlpha(colors.primary, 0.12) : colors.card,
                        borderWidth: 1,
                        borderColor: active ? withAlpha(colors.primary, 0.25) : colors.border,
                      }}
                    >
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={{ fontSize: 13, fontWeight: "600", color: active ? colors.primary : colors.textSecondary }}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="mt-3 rounded-card border-card-line bg-card p-5" style={CARD_STYLE}>
              <CompactFormCardHeader icon="calendar-outline" title={t.addPet.vetVisit} />
              <CompactFormLabel label={t.addPet.upcomingVetVisit} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  routineFields.upcomingVetVisit
                    ? t.addPet.vetVisitLabel(routineFields.upcomingVetVisit)
                    : t.addPet.upcomingVetVisit
                }
                onPress={() => setShowVetDatePicker(true)}
                className="flex-row items-center rounded-input bg-card px-3"
                style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
              >
                <Ionicons name="calendar-outline" size={16} color={colors.textMuted} />
                <Text
                  className="mx-2.5 flex-1 text-body"
                  style={{ color: routineFields.upcomingVetVisit ? colors.textPrimary : colors.textFaint }}
                >
                  {routineFields.upcomingVetVisit || t.common.selectDate}
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </FormScrollView>

      <Animated.View
        className="flex-row-reverse gap-2.5 px-4 pb-8"
        layout={LinearTransition.duration(200)}
      >
        <Animated.View
          className="flex-1"
          layout={LinearTransition.duration(200)}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={buttonLabel}
            onPress={handleNext}
            className="flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
            style={{ height: 48 }}
          >
            <Text className="text-body font-medium text-white">
              {buttonLabel}
            </Text>
            <Ionicons name={FORWARD_ARROW} size={18} color={colors.onPrimary} />
          </Pressable>
        </Animated.View>
        {currentStep > 1 && (
          <Animated.View
            entering={FadeIn.duration(180)}
            exiting={FadeOut.duration(150)}
            layout={LinearTransition.duration(200)}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.common.back}
              onPress={() => setCurrentStep((prev) => prev - 1)}
              className="flex-row items-center justify-center rounded-full active:opacity-80"
              style={{
                height: 48,
                paddingHorizontal: 16,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.card,
              }}
            >
              <Ionicons name={BACK_CHEVRON} size={18} color={colors.textSecondary} />
              <Text className="ml-1 text-body font-medium text-text-secondary">
                {t.common.back}
              </Text>
            </Pressable>
          </Animated.View>
        )}
      </Animated.View>

      <BottomSheet
        visible={showDatePicker}
        onClose={() => setShowDatePicker(false)}
      >
        <View className="px-5">
          <Text
            className="text-center font-semibold text-text-primary"
            style={{ fontSize: 16 }}
          >
            {t.addPet.selectBirthdate}
          </Text>
          <DateTimePicker
            value={dateValue}
            mode="date"
            display="inline"
            themeVariant={scheme}
            locale={t.dates.pickerLocale}
            maximumDate={new Date()}
            onChange={handleDateChange}
            style={{ alignSelf: "center", marginTop: 8 }}
          />
          <View className="mt-2 flex-row gap-3 pb-2">
            {fields.birthdate ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  updateField("birthdate", "");
                  setShowDatePicker(false);
                }}
                className="flex-1 items-center justify-center rounded-full border border-border py-3"
              >
                <Text className="text-body font-medium text-text-secondary">
                  {t.common.clear}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowDatePicker(false)}
              className="flex-1 items-center justify-center rounded-full bg-primary py-3"
            >
              <Text className="text-body font-semibold text-white">{t.common.done}</Text>
            </Pressable>
          </View>
        </View>
      </BottomSheet>

      <BottomSheet
        visible={showMealTimePicker}
        onClose={() => setShowMealTimePicker(false)}
      >
        <View className="px-5">
          <Text className="text-center font-semibold text-text-primary" style={{ fontSize: 16 }}>
            {t.addPet.firstMealTime}
          </Text>
          <DateTimePicker
            value={(() => {
              if (routineFields.firstMealTime) {
                const [h, m] = routineFields.firstMealTime.split(":").map(Number);
                const d = new Date();
                d.setHours(h, m, 0, 0);
                return d;
              }
              const d = new Date();
              d.setHours(8, 0, 0, 0);
              return d;
            })()}
            mode="time"
            display="spinner"
            themeVariant={scheme}
            locale={t.dates.pickerLocale}
            onChange={(_e, date) => {
              if (date) {
                const hh = String(date.getHours()).padStart(2, "0");
                const mm = String(date.getMinutes()).padStart(2, "0");
                onRoutineFieldsChange((prev) => ({ ...prev, firstMealTime: `${hh}:${mm}` }));
              }
            }}
            style={{ alignSelf: "center", marginTop: 8 }}
          />
          <View className="mt-2 flex-row gap-3 pb-2">
            {routineFields.firstMealTime ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  onRoutineFieldsChange((prev) => ({ ...prev, firstMealTime: "" }));
                  setShowMealTimePicker(false);
                }}
                className="flex-1 items-center justify-center rounded-full border border-border py-3"
              >
                <Text className="text-body font-medium text-text-secondary">{t.common.clear}</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowMealTimePicker(false)}
              className="flex-1 items-center justify-center rounded-full bg-primary py-3"
            >
              <Text className="text-body font-semibold text-white">{t.common.done}</Text>
            </Pressable>
          </View>
        </View>
      </BottomSheet>

      <BottomSheet
        visible={showMedTimePicker}
        onClose={() => setShowMedTimePicker(false)}
      >
        <View className="px-5">
          <Text className="text-center font-semibold text-text-primary" style={{ fontSize: 16 }}>
            {t.addPet.medicationTime}
          </Text>
          <DateTimePicker
            value={(() => {
              if (routineFields.medicationTime) {
                const [h, m] = routineFields.medicationTime.split(":").map(Number);
                const d = new Date();
                d.setHours(h, m, 0, 0);
                return d;
              }
              const d = new Date();
              d.setHours(9, 0, 0, 0);
              return d;
            })()}
            mode="time"
            display="spinner"
            themeVariant={scheme}
            locale={t.dates.pickerLocale}
            onChange={(_e, date) => {
              if (date) {
                const hh = String(date.getHours()).padStart(2, "0");
                const mm = String(date.getMinutes()).padStart(2, "0");
                onRoutineFieldsChange((prev) => ({ ...prev, medicationTime: `${hh}:${mm}` }));
              }
            }}
            style={{ alignSelf: "center", marginTop: 8 }}
          />
          <View className="mt-2 flex-row gap-3 pb-2">
            {routineFields.medicationTime ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  onRoutineFieldsChange((prev) => ({ ...prev, medicationTime: "" }));
                  setShowMedTimePicker(false);
                }}
                className="flex-1 items-center justify-center rounded-full border border-border py-3"
              >
                <Text className="text-body font-medium text-text-secondary">{t.common.clear}</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowMedTimePicker(false)}
              className="flex-1 items-center justify-center rounded-full bg-primary py-3"
            >
              <Text className="text-body font-semibold text-white">{t.common.done}</Text>
            </Pressable>
          </View>
        </View>
      </BottomSheet>

      <BottomSheet
        visible={showVetDatePicker}
        onClose={() => setShowVetDatePicker(false)}
      >
        <View className="px-5">
          <Text className="text-center font-semibold text-text-primary" style={{ fontSize: 16 }}>
            {t.addPet.upcomingVetVisit}
          </Text>
          <DateTimePicker
            value={(() => {
              if (routineFields.upcomingVetVisit) {
                const [y, m, d] = routineFields.upcomingVetVisit.split("-").map(Number);
                return new Date(y, m - 1, d);
              }
              return new Date();
            })()}
            mode="date"
            display="inline"
            themeVariant={scheme}
            locale={t.dates.pickerLocale}
            minimumDate={new Date()}
            onChange={(_e, date) => {
              if (date) {
                const y = date.getFullYear();
                const m = String(date.getMonth() + 1).padStart(2, "0");
                const d = String(date.getDate()).padStart(2, "0");
                onRoutineFieldsChange((prev) => ({ ...prev, upcomingVetVisit: `${y}-${m}-${d}` }));
              }
            }}
            style={{ alignSelf: "center", marginTop: 8 }}
          />
          <View className="mt-2 flex-row gap-3 pb-2">
            {routineFields.upcomingVetVisit ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  onRoutineFieldsChange((prev) => ({ ...prev, upcomingVetVisit: "" }));
                  setShowVetDatePicker(false);
                }}
                className="flex-1 items-center justify-center rounded-full border border-border py-3"
              >
                <Text className="text-body font-medium text-text-secondary">{t.common.clear}</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowVetDatePicker(false)}
              className="flex-1 items-center justify-center rounded-full bg-primary py-3"
            >
              <Text className="text-body font-semibold text-white">{t.common.done}</Text>
            </Pressable>
          </View>
        </View>
      </BottomSheet>

      <BottomSheet
        visible={showOtherSpecies}
        onClose={() => setShowOtherSpecies(false)}
        expandable
        header={
          <View className="px-5 pb-2">
            <Text
              className="text-center font-semibold text-text-primary"
              style={{ fontSize: 16 }}
            >
              {t.addPet.choosePetType}
            </Text>
            <View
              className="mt-3 flex-row items-center rounded-full bg-surface px-3"
              style={{ borderWidth: 1, borderColor: colors.border, height: 42 }}
            >
              <Ionicons name="search" size={16} color={colors.textMuted} />
              <TextInput
                value={otherSpeciesText}
                onChangeText={setOtherSpeciesText}
                placeholder={t.addPet.searchPetType}
                placeholderTextColor={colors.textFaint}
                autoFocus
                autoCorrect={false}
                className="mx-2.5 flex-1 text-body text-text-primary"
                style={{ lineHeight: undefined, paddingVertical: 0 }}
              />
              {otherSpeciesText.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.addPet.clearSearch}
                  onPress={() => setOtherSpeciesText("")}
                  className="h-5 w-5 items-center justify-center rounded-full"
                  style={{ backgroundColor: colors.border }}
                >
                  <Ionicons name="close" size={12} color={colors.textSecondary} />
                </Pressable>
              )}
            </View>
          </View>
        }
      >
        {/* Fills the sheet below the header and scrolls; drag the header to go full screen. */}
        <ScrollView
          className="flex-1 px-5"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {matchingPetTypes.map(({ value, icon }) => {
            const isSelected = fields.species === value;
            const label = translateValue(t.petFacts.species, value);
            return (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  updateField("species", value);
                  setShowOtherSpecies(false);
                  setOtherSpeciesText("");
                }}
                className="flex-row items-center rounded-input px-2.5 py-2.5"
                style={
                  isSelected
                    ? { backgroundColor: withAlpha(colors.primary, 0.08) }
                    : undefined
                }
              >
                <View
                  className="mr-2.5 items-center justify-center overflow-hidden rounded-full"
                  style={{
                    width: 40,
                    height: 40,
                    backgroundColor: isSelected
                      ? withAlpha(colors.primary, 0.12)
                      : colors.neutralTint,
                  }}
                >
                  <PetTypeAvatar species={value} size={40} />
                </View>
                <Text
                  className="flex-1 font-medium"
                  style={{
                    fontSize: 14,
                    color: isSelected ? colors.primary : colors.textPrimary,
                  }}
                >
                  {label}
                </Text>
                {isSelected && (
                  <Ionicons
                    name="checkmark-circle"
                    size={20}
                    color={colors.primary}
                  />
                )}
              </Pressable>
            );
          })}
          {matchingPetTypes.length === 0 &&
            otherSpeciesText.trim().length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.addPet.useCustomType(otherSpeciesText.trim())}
                onPress={() => {
                  updateField("species", otherSpeciesText.trim());
                  setShowOtherSpecies(false);
                  setOtherSpeciesText("");
                }}
                className="flex-row items-center rounded-input px-2.5 py-2.5"
              >
                <View
                  className="mr-2.5 items-center justify-center rounded-full"
                  style={{
                    width: 34,
                    height: 34,
                    backgroundColor: colors.neutralTint,
                  }}
                >
                  <Ionicons name="add" size={18} color={colors.primary} />
                </View>
                <Text
                  className="flex-1 font-medium"
                  style={{ fontSize: 14, color: colors.primary }}
                >
                  {t.addPet.useCustomType(otherSpeciesText.trim())}
                </Text>
              </Pressable>
            )}
        </ScrollView>
      </BottomSheet>
    </View>
  );
}

/* ──────────────────────────────────────────────────────────────
   AI Loading Step
   ────────────────────────────────────────────────────────────── */

const LOADING_DOT_COUNT = 3;
const LOADING_DOT_CYCLE_MS = 600;

function AiLoadingStep({ onCancel }: { onCancel: () => void }) {
  const { colors } = useTheme();
  const t = useT();
  const [dotAnims] = useState(() =>
    Array.from({ length: LOADING_DOT_COUNT }, () => new RNAnimated.Value(0)),
  );

  useEffect(() => {
    let step = 0;
    const advance = () => {
      dotAnims.forEach((anim, i) => {
        RNAnimated.timing(anim, {
          toValue: i === step ? 1 : 0,
          duration: 300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }).start();
      });
      step = (step + 1) % LOADING_DOT_COUNT;
    };
    advance();
    const interval = setInterval(advance, LOADING_DOT_CYCLE_MS);
    return () => clearInterval(interval);
  }, [dotAnims]);

  return (
    <View className="flex-1 items-center justify-center px-8">
      <AppImage
        name="ai-loading-illustration"
        style={{ width: 300, height: 300 }}
        contentFit="contain"
      />
      <Text
        className="mt-6 text-center font-semibold"
        style={{ fontSize: 26, lineHeight: 34, letterSpacing: 0.5, color: colors.inkWarm }}
      >
        {t.addPet.understanding}
      </Text>
      <Text
        className="mt-3 text-center"
        style={{ fontSize: 15, lineHeight: 22, maxWidth: 280, color: colors.inkWarmSoft }}
      >
        {t.addPet.extracting}
      </Text>
      <View className="mt-6 flex-row items-center gap-3">
        {dotAnims.map((anim, i) => {
          const scale = anim.interpolate({
            inputRange: [0, 1],
            outputRange: [1, 1.4],
          });
          const bgColor = anim.interpolate({
            inputRange: [0, 1],
            outputRange: [colors.primaryLight, colors.primary],
          });
          return (
            <RNAnimated.View
              key={i}
              style={{
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: bgColor,
                transform: [{ scale }],
              }}
            />
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.common.cancel}
        onPress={onCancel}
        className="mt-8 rounded-full border border-primary-light bg-primary-light px-10 py-3.5 active:opacity-80"
      >
        <Text className="text-button font-semibold text-primary">{t.common.cancel}</Text>
      </Pressable>
    </View>
  );
}

/* ──────────────────────────────────────────────────────────────
   Review Step
   ────────────────────────────────────────────────────────────── */

type QuickInfoItem = {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
};

function CompactQuickInfoCard({
  item,
  editing,
  editValue,
  onChangeText,
}: {
  item: QuickInfoItem;
  editing: boolean;
  editValue: string;
  onChangeText: (text: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      className="flex-1 flex-row items-center rounded-card border-card-line bg-card px-2.5 py-3"
      style={CARD_STYLE}
    >
      <View
        className="mr-2.5 h-8 w-8 items-center justify-center rounded-full"
        style={{ backgroundColor: colors.surface }}
      >
        <Ionicons name={item.icon} size={16} color={colors.textSecondary} />
      </View>
      <View className="flex-1">
        {editing ? (
          <TextInput
            value={editValue}
            onChangeText={onChangeText}
            placeholder={item.label}
            placeholderTextColor={colors.textFaint}
            className="text-caption font-bold text-text-primary"
            style={{
              lineHeight: undefined,
              paddingVertical: 0,
              minHeight: 18,
            }}
          />
        ) : (
          <Text
            className="text-caption font-bold text-text-primary"
            numberOfLines={1}
          >
            {item.value || "—"}
          </Text>
        )}
        <Text style={{ fontSize: 11, color: colors.textSecondary }}>{item.label}</Text>
      </View>
    </View>
  );
}

function ReviewStep({
  fields,
  updateField,
  photoUri,
  saving,
  onConfirm,
  onBack,
}: {
  fields: PetFields;
  updateField: (key: keyof PetFields, value: string) => void;
  photoUri: string | null;
  saving: boolean;
  onConfirm: () => void;
  onBack: () => void;
}) {
  const { colors } = useTheme();
  const t = useT();
  const [editing, setEditing] = useState(false);
  const age = useMemo(() => computeAge(fields.birthdate, t), [fields.birthdate, t]);

  const quickInfoItems: QuickInfoItem[] = useMemo(
    () => [
      {
        label: t.addPet.age,
        value: age || (fields.birthdate ? fields.birthdate : "—"),
        icon: "time-outline" as const,
      },
      {
        label: t.addPet.breed,
        value: fields.breed || "—",
        icon: "ribbon-outline" as const,
      },
      {
        label: t.addPet.activity,
        value: formatActivityLevel(fields.activityLevel, t) || "—",
        icon: "flash-outline" as const,
      },
      {
        label: t.addPet.diet,
        value: formatDietShort(fields.diet, t) || "—",
        icon: "restaurant-outline" as const,
      },
    ],
    [age, fields.breed, fields.activityLevel, fields.diet, fields.birthdate, t],
  );

  const petName = fields.name || t.common.yourPet;

  return (
    <View className="flex-1">
      <View className="flex-row items-center px-4 pb-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.common.goBack}
          onPress={onBack}
          className="h-9 w-9 items-center justify-center"
        >
          <Ionicons name={BACK_CHEVRON} size={22} color={colors.textPrimary} />
        </Pressable>
        <Text className="flex-1 text-center text-h3 font-bold text-text-primary">
          {editing ? t.addPet.editDetails : t.addPet.meet(petName)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={editing ? t.addPet.doneEditing : t.addPet.editDetails}
          onPress={() => setEditing((prev) => !prev)}
          className="h-9 w-9 items-center justify-center"
        >
          {editing ? (
            <Ionicons name="checkmark" size={20} color={colors.success} />
          ) : (
            <Ionicons name="create-outline" size={20} color={colors.primary} />
          )}
        </Pressable>
      </View>

      <FormScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 16 }}
        showsVerticalScrollIndicator={false}
      >
        <View className="items-center pb-4 pt-2">
          <View
            className="items-center justify-center overflow-hidden rounded-full"
            style={{
              width: 120,
              height: 120,
              borderWidth: 2.5,
              borderColor: photoUri ? colors.primaryLight : colors.border,
              backgroundColor: colors.surface,
            }}
          >
            {photoUri ? (
              <Image
                source={{ uri: photoUri }}
                style={{ width: 115, height: 115, borderRadius: 57.5 }}
                contentFit="cover"
              />
            ) : (
              <PetTypeAvatar species={fields.species} size={115} />
            )}
          </View>
        </View>

        <View className="gap-2.5 px-4">
          <View className="flex-row gap-2.5">
            <CompactQuickInfoCard
              item={quickInfoItems[0]}
              editing={editing}
              editValue={fields.birthdate}
              onChangeText={(v) => updateField("birthdate", v)}
            />
            <CompactQuickInfoCard
              item={quickInfoItems[1]}
              editing={editing}
              editValue={fields.breed}
              onChangeText={(v) => updateField("breed", v)}
            />
          </View>
          <View className="flex-row gap-2.5">
            <CompactQuickInfoCard
              item={quickInfoItems[2]}
              editing={editing}
              editValue={fields.activityLevel}
              onChangeText={(v) => updateField("activityLevel", v)}
            />
            <CompactQuickInfoCard
              item={quickInfoItems[3]}
              editing={editing}
              editValue={fields.diet}
              onChangeText={(v) => updateField("diet", v)}
            />
          </View>
        </View>

        <View className="mt-3 gap-2.5 px-4">
          <View
            className="flex-row items-center rounded-card border-card-line bg-card px-3 py-3"
            style={CARD_STYLE}
          >
            <View
              className="mr-2.5 h-8 w-8 items-center justify-center rounded-full"
              style={{ backgroundColor: colors.surface }}
            >
              <MaterialCommunityIcons
                name="silverware-fork-knife"
                size={16}
                color={colors.textSecondary}
              />
            </View>
            <View className="flex-1">
              <Text className="text-caption font-bold text-text-primary">
                {t.addPet.diet}
              </Text>
              {editing ? (
                <TextInput
                  value={fields.diet}
                  onChangeText={(v) => updateField("diet", v)}
                  placeholder={t.addPet.addDiet}
                  placeholderTextColor={colors.textFaint}
                  multiline
                  style={{
                    fontSize: 12,
                    lineHeight: 16,
                    color: colors.textSecondary,
                    paddingVertical: 0,
                    minHeight: 16,
                  }}
                />
              ) : (
                <Text
                  style={{ fontSize: 12, color: colors.textSecondary }}
                  numberOfLines={2}
                >
                  {fields.diet || t.common.notSet}
                </Text>
              )}
            </View>
          </View>

          <View
            className="flex-row items-center rounded-card border-card-line bg-card px-3 py-3"
            style={CARD_STYLE}
          >
            <View
              className="mr-2.5 h-8 w-8 items-center justify-center rounded-full"
              style={{ backgroundColor: colors.surface }}
            >
              <Ionicons name="document-text-outline" size={16} color={colors.textSecondary} />
            </View>
            <View className="flex-1">
              <Text className="text-caption font-bold text-text-primary">
                {t.addPet.notes}
              </Text>
              {editing ? (
                <TextInput
                  value={fields.notes}
                  onChangeText={(v) => updateField("notes", v)}
                  placeholder={t.addPet.addNotes}
                  placeholderTextColor={colors.textFaint}
                  multiline
                  style={{
                    fontSize: 12,
                    lineHeight: 16,
                    color: colors.textSecondary,
                    paddingVertical: 0,
                    minHeight: 16,
                  }}
                />
              ) : (
                <Text
                  style={{ fontSize: 12, color: colors.textSecondary }}
                  numberOfLines={2}
                >
                  {fields.notes || t.common.notSet}
                </Text>
              )}
            </View>
          </View>

          {editing && (
            <>
              <View
                className="flex-row items-center rounded-card border-card-line bg-card px-3 py-3"
                style={CARD_STYLE}
              >
                <View
                  className="mr-2.5 h-8 w-8 items-center justify-center rounded-full"
                  style={{ backgroundColor: colors.surface }}
                >
                  <Ionicons name="pricetag-outline" size={16} color={colors.textSecondary} />
                </View>
                <View className="flex-1">
                  <Text className="text-caption font-bold text-text-primary">
                    {t.addPet.name}
                  </Text>
                  <TextInput
                    value={fields.name}
                    onChangeText={(v) => updateField("name", v)}
                    placeholder={t.addPet.petNameShort}
                    placeholderTextColor={colors.textFaint}
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      color: colors.textSecondary,
                      paddingVertical: 0,
                      minHeight: 16,
                    }}
                  />
                </View>
              </View>
              <View
                className="flex-row items-center rounded-card border-card-line bg-card px-3 py-3"
                style={CARD_STYLE}
              >
                <View
                  className="mr-2.5 h-8 w-8 items-center justify-center rounded-full"
                  style={{ backgroundColor: colors.surface }}
                >
                  <Ionicons name="happy-outline" size={16} color={colors.textSecondary} />
                </View>
                <View className="flex-1">
                  <Text className="text-caption font-bold text-text-primary">
                    {t.addPet.species}
                  </Text>
                  <TextInput
                    value={fields.species}
                    onChangeText={(v) => updateField("species", v)}
                    placeholder={t.addPet.species}
                    placeholderTextColor={colors.textFaint}
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      color: colors.textSecondary,
                      paddingVertical: 0,
                      minHeight: 16,
                    }}
                  />
                </View>
              </View>
              <View
                className="flex-row items-center rounded-card border-card-line bg-card px-3 py-3"
                style={CARD_STYLE}
              >
                <View
                  className="mr-2.5 h-8 w-8 items-center justify-center rounded-full"
                  style={{ backgroundColor: colors.surface }}
                >
                  <Ionicons
                    name="male-female-outline"
                    size={16}
                    color={colors.textSecondary}
                  />
                </View>
                <View className="flex-1">
                  <Text className="text-caption font-bold text-text-primary">
                    {t.addPet.sex}
                  </Text>
                  <TextInput
                    value={fields.sex}
                    onChangeText={(v) => updateField("sex", v)}
                    placeholder={t.addPet.sex}
                    placeholderTextColor={colors.textFaint}
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      color: colors.textSecondary,
                      paddingVertical: 0,
                      minHeight: 16,
                    }}
                  />
                </View>
              </View>
              <View
                className="flex-row items-center rounded-card border-card-line bg-card px-3 py-3"
                style={CARD_STYLE}
              >
                <View
                  className="mr-2.5 h-8 w-8 items-center justify-center rounded-full"
                  style={{ backgroundColor: colors.surface }}
                >
                  <Ionicons name="scale-outline" size={16} color={colors.textSecondary} />
                </View>
                <View className="flex-1">
                  <Text className="text-caption font-bold text-text-primary">
                    {t.addPet.weightKg}
                  </Text>
                  <TextInput
                    value={fields.weightKg}
                    onChangeText={(v) => {
                      const weight = cleanWeight(v);
                      if (weight !== null) updateField("weightKg", weight);
                    }}
                    placeholder={t.addPet.weight}
                    placeholderTextColor={colors.textFaint}
                    keyboardType="decimal-pad"
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      color: colors.textSecondary,
                      paddingVertical: 0,
                      minHeight: 16,
                    }}
                  />
                </View>
              </View>
              <View
                className="flex-row items-center rounded-card border-card-line bg-card px-3 py-3"
                style={CARD_STYLE}
              >
                <View
                  className="mr-2.5 h-8 w-8 items-center justify-center rounded-full"
                  style={{ backgroundColor: colors.surface }}
                >
                  <Ionicons name="warning-outline" size={16} color={colors.textSecondary} />
                </View>
                <View className="flex-1">
                  <Text className="text-caption font-bold text-text-primary">
                    {t.addPet.allergies}
                  </Text>
                  <TextInput
                    value={fields.allergies}
                    onChangeText={(v) => updateField("allergies", v)}
                    placeholder={t.addPet.allergies}
                    placeholderTextColor={colors.textFaint}
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      color: colors.textSecondary,
                      paddingVertical: 0,
                      minHeight: 16,
                    }}
                  />
                </View>
              </View>
            </>
          )}
        </View>
      </FormScrollView>

      <View className="px-4 pb-6 pt-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.addPet.createNamedProfile(petName)}
          onPress={onConfirm}
          disabled={saving}
          className="flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
          style={[{ height: 48 }, saving ? { opacity: 0.5 } : undefined]}
        >
          {saving ? (
            <ActivityIndicator size="small" color={colors.onPrimary} />
          ) : (
            <>
              <Text className="text-body font-medium text-white">
                {t.addPet.createNamedProfile(petName)}
              </Text>
              <Ionicons name={FORWARD_ARROW} size={18} color={colors.onPrimary} />
            </>
          )}
        </Pressable>
        <Text className="mt-2 text-center" style={{ fontSize: 12, color: colors.textSecondary }}>
          {t.addPet.reviewHint}
        </Text>
      </View>
    </View>
  );
}

