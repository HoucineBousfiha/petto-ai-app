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
  KeyboardAvoidingView,
  Platform,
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
} from "react-native-reanimated";
import { router } from "expo-router";
import { BottomSheet } from "./BottomSheet";
import { ImageSourceSheet } from "./ImageSourceSheet";
import { HeaderIconButton } from "./sheet";
import { TabSwitcher } from "./TabSwitcher";
import { UploadProgressOverlay } from "./UploadProgressOverlay";
import { useImagePicker } from "@/hooks/use-image-picker";
import { useApi } from "@/hooks/use-api";
import { invalidatePetsCache } from "@/hooks/use-pets";
import { petTypeIcon } from "@/utils/pet-details";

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
  { key: "describe", label: "Describe", icon: "chatbubble-ellipses-outline" as const },
  { key: "form", label: "Form", icon: "document-text-outline" as const },
];

const FORM_STEPS = [
  { key: "basic", label: "Basic Info" },
  { key: "health", label: "Health & Care" },
  { key: "routine", label: "Routine" },
  { key: "notes", label: "Notes" },
];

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
const GROOMING_OPTIONS = ["None", "Weekly", "Biweekly", "Monthly"];

const PET_TYPE_ICONS: {
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}[] = [
  { label: "Dog", icon: "dog" },
  { label: "Cat", icon: "cat" },
  { label: "Bird", icon: "bird" },
  { label: "Other", icon: "dots-horizontal" },
];

const PREDEFINED_SPECIES = new Set(["Dog", "Cat", "Bird"]);
const SEX_OPTIONS = ["Male", "Female"];
const ACTIVITY_OPTIONS: {
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}[] = [
  { label: "Low", icon: "leaf" },
  { label: "Moderate", icon: "heart-pulse" },
  { label: "High", icon: "run-fast" },
];

const ALL_PET_TYPES: {
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}[] = [
  { label: "Dog", icon: "dog" },
  { label: "Cat", icon: "cat" },
  { label: "Bird", icon: "bird" },
  { label: "Fish", icon: "fish" },
  { label: "Rabbit", icon: "rabbit" },
  { label: "Hamster", icon: "rodent" },
  { label: "Guinea Pig", icon: "rodent" },
  { label: "Turtle", icon: "turtle" },
  { label: "Snake", icon: "snake" },
  { label: "Lizard", icon: "snake" },
  { label: "Frog", icon: "turtle" },
  { label: "Parrot", icon: "bird" },
  { label: "Ferret", icon: "rodent" },
  { label: "Chinchilla", icon: "rodent" },
  { label: "Hedgehog", icon: "rodent" },
  { label: "Horse", icon: "horse-variant" },
  { label: "Pig", icon: "pig-variant" },
  { label: "Goat", icon: "sheep" },
  { label: "Chicken", icon: "bird" },
  { label: "Duck", icon: "duck" },
];

const CARD_STYLE = {
  borderWidth: 1,
  borderColor: "#F0EDE8",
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

function computeAge(birthdate: string): string {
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
    return months <= 1 ? "1 month" : `${months} months`;
  }
  return years === 1 ? "1 year" : `${years} years`;
}

function formatActivityLevel(level: string): string {
  if (!level) return "";
  const l = level.toLowerCase();
  if (l === "high") return "Very active";
  if (l === "moderate") return "Active";
  if (l === "low") return "Calm";
  return level;
}

function formatDietShort(diet: string): string {
  if (!diet) return "";
  const match = diet.match(/(\d+)\s*(?:times?|meals?|x)/i);
  if (match) return `${match[1]} meals / day`;
  if (/twice/i.test(diet)) return "2 meals / day";
  if (/once|one/i.test(diet)) return "1 meal / day";
  if (/three|3/i.test(diet)) return "3 meals / day";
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
            throw new Error(
              (job.errorMessage as string) || "AI processing failed",
            );
          }
          pollTimerRef.current = setTimeout(poll, 1500);
        } catch (err) {
          if (aiCancelledRef.current) return;
          Alert.alert(
            "Error",
            err instanceof Error ? err.message : "Something went wrong",
          );
          setStep("input");
        }
      };

      pollTimerRef.current = setTimeout(poll, 2000);
    } catch (err) {
      if (aiCancelledRef.current) return;
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Something went wrong",
      );
      setStep("input");
    }
  }, [description, apiFetch]);

  const handleAiSubmit = useCallback(() => {
    if (!description.trim() || description.trim().length < 5) {
      Alert.alert(
        "Tell us more",
        "Please describe your pet in a bit more detail.",
      );
      return;
    }
    void startAiParsing();
  }, [description, startAiParsing]);

  const handleFormSubmit = useCallback(() => {
    if (!fields.name.trim()) {
      Alert.alert("Name required", "Please give your pet a name.");
      return;
    }
    setStep("review");
  }, [fields.name]);

  const handleCreatePet = useCallback(async () => {
    if (!fields.name.trim()) {
      Alert.alert("Name required", "Please give your pet a name.");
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
          fromAi: isFromAi ? "true" : hasRoutinePrefs ? "form-routine" : undefined,
          ...(imagePicker.uploadResult?.url
            ? { photoUrl: imagePicker.uploadResult.url }
            : {}),
        },
      });
    } catch (err) {
      const e = err as Error & { code?: string };
      if (e.code === "cap_reached") {
        Alert.alert(
          "Pet limit reached",
          "You've reached the limit of 3 pets on the free plan.",
        );
      } else {
        Alert.alert(
          "Couldn't save",
          `Something went wrong. Please try again.\n\nError: ${e.message}`,
        );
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
      <KeyboardAvoidingView
        className="flex-1 bg-background"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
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
      </KeyboardAvoidingView>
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
  return (
    <View className="flex-1">
      {/* Hero image behind header + tabs, only on describe */}
      {activeTab === "describe" && (
        <View className="absolute left-0 right-0" style={{ zIndex: 0, top: -40 }}>
          <Image
            source={require("../../assets/images/add-pet-bg-img.png")}
            style={{ width: "100%", height: 450 }}
            contentFit="cover"
            contentPosition="center"
          />
          {/* Gradient fade */}
          <View pointerEvents="none" style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 100 }}>
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.05)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.1)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.15)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.2)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.25)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.3)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.35)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.4)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.45)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.5)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.55)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.6)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.65)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.7)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.75)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.8)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.85)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.9)" }} />
            <View style={{ flex: 1, backgroundColor: "rgba(254,250,245,0.95)" }} />
            <View style={{ flex: 1, backgroundColor: "#fefaf5" }} />
          </View>
        </View>
      )}

      <View style={{ zIndex: 1 }}>
        <View className="flex-row items-center px-4 pb-3">
          <Text className="flex-1 text-center text-h3 font-bold text-text-primary">
            Add a pet
          </Text>
          {/* Out of the flow, so the title, tabs and hero image keep their places. */}
          <View className="absolute right-3" style={{ top: -5 }}>
            <HeaderIconButton icon="close" label="Close" onPress={onClose} />
          </View>
        </View>

        <View className="px-4 pb-0" style={{ zIndex: 20, position: 'relative' }}>
          <TabSwitcher
            tabs={TABS}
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
            entering={SlideInLeft.duration(200)}
            exiting={SlideOutLeft.duration(200)}
          >
            <CompactDescribeTab
              description={description}
              onDescriptionChange={onDescriptionChange}
              onSubmit={onAiSubmit}
              imagePicker={imagePicker}
            />
          </Animated.View>
        ) : (
          <Animated.View
            key="form"
            className="flex-1"
            entering={SlideInRight.duration(200)}
            exiting={SlideOutRight.duration(200)}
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
}: {
  description: string;
  onDescriptionChange: (text: string) => void;
  onSubmit: () => void;
  imagePicker: ReturnType<typeof useImagePicker>;
}) {
  const handlePhotoPick = useCallback(() => {
    imagePicker.showImageSourcePicker(async (source) => {
      await imagePicker.pickAndUpload(source, "/pets");
    });
  }, [imagePicker]);

  return (
    <View className="flex-1">
      <View
        className="flex-1"
        style={{ paddingBottom: 12, paddingTop: 230 }}
      >
        <View
          className="mx-4 rounded-2xl px-4 pb-2.5 pt-1.5"
          style={{
            backgroundColor: "#FFFCFA",
            borderWidth: 1,
            borderColor: "#E5E7EB",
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
            placeholder="e.g. Max, 4 year old golden retriever, eats twice a day"
            placeholderTextColor="#9CA3AF"
            value={description}
            onChangeText={onDescriptionChange}
            accessibilityLabel="Describe your pet"
            scrollEnabled
            className="min-h-[110px]"
            style={{
              textAlignVertical: "top",
              fontSize: 19,
              lineHeight: 30,
              letterSpacing: 0.3,
              color: "#585E6A",
              fontWeight: "500",
              maxHeight: 180,
            }}
          />
          <Text
            className="mt-1 self-end text-caption font-medium"
            style={{ color: "#9CA3AF" }}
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
                accessibilityLabel="Change photo"
                onPress={handlePhotoPick}
                disabled={imagePicker.uploading}
                className="items-center justify-center overflow-hidden"
                style={{
                  width: 140,
                  height: 140,
                  borderRadius: 70,
                  borderWidth: 2,
                  borderColor: "#F0C9B8",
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
                    accessibilityLabel="Change photo"
                    onPress={handlePhotoPick}
                    className="absolute items-center justify-center"
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      backgroundColor: "#FFFFFF",
                      bottom: 0,
                      right: 0,
                      shadowColor: "#000",
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 0.15,
                      shadowRadius: 4,
                      elevation: 4,
                      borderWidth: 1.5,
                      borderColor: "#F0C9B8",
                    }}
                  >
                    <Ionicons name="camera-outline" size={14} color="#af674d" />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Remove photo"
                    onPress={() => imagePicker.reset()}
                    className="absolute items-center justify-center"
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      backgroundColor: "#FCEAE7",
                      top: 0,
                      right: 0,
                      shadowColor: "#000",
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 0.1,
                      shadowRadius: 4,
                      elevation: 3,
                      borderWidth: 1.5,
                      borderColor: "#E36A5A",
                    }}
                  >
                    <Ionicons name="trash-outline" size={12} color="#E36A5A" />
                  </Pressable>
                </>
              )}
            </Animated.View>
          ) : (
            <Animated.View entering={FadeIn.duration(200)} className="items-center">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add a photo"
                onPress={handlePhotoPick}
                className="items-center justify-center overflow-hidden"
                style={{
                  width: 140,
                  height: 140,
                  borderRadius: 70,
                  borderWidth: 2,
                  borderStyle: "dashed",
                  borderColor: "#9CA3AF",
                  backgroundColor: "rgba(255,255,255,0.5)",
                }}
              >
                <Ionicons name="camera-outline" size={36} color="#6B7280" />
                <Text style={{ fontSize: 14, color: "#6B7280", marginTop: 4 }}>
                  Add a photo
                </Text>
              </Pressable>
              <View className="mt-2.5 flex-row items-center justify-center gap-1">
                <Ionicons
                  name="information-circle-outline"
                  size={14}
                  color="#6B7280"
                />
                <Text style={{ fontSize: 12, color: "#6B7280" }}>
                  Help us recognize your pet
                </Text>
              </View>
            </Animated.View>
          )}
        </View>
      </View>

      <View className="px-4 pb-8">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue"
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
          <Text className="text-body font-medium text-white">Continue</Text>
          <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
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
  return (
    <View className="flex-row items-start justify-center px-4 pb-4 pt-4">
      {FORM_STEPS.map((s, index) => {
        const stepNum = index + 1;
        const isActive = stepNum === currentStep;
        const isCompleted = stepNum < currentStep;
        const isLast = index === FORM_STEPS.length - 1;

        return (
          <Fragment key={s.key}>
            <Pressable
              className="items-center"
              style={{ width: 70 }}
              onPress={() => {
                if (stepNum <= currentStep) onStepPress(stepNum);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Step ${stepNum}: ${s.label}`}
            >
              <View
                className="items-center justify-center rounded-full"
                style={[
                  { width: 30, height: 30 },
                  isActive || isCompleted
                    ? { backgroundColor: "#af674d" }
                    : {
                        borderWidth: 1.5,
                        borderColor: "#D1D5DB",
                        backgroundColor: "#FFFFFF",
                      },
                ]}
              >
                {isCompleted ? (
                  <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                ) : (
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: "700",
                      color: isActive ? "#FFFFFF" : "#9CA3AF",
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
                  color: isActive ? "#af674d" : "#9CA3AF",
                }}
              >
                {s.label}
              </Text>
            </Pressable>
            {!isLast && (
              <View
                style={{
                  flex: 1,
                  height: 1.5,
                  backgroundColor: isCompleted ? "#af674d" : "#E5E7EB",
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
  return (
    <View className="mb-3 flex-row items-center gap-2">
      <Ionicons name={icon} size={18} color="#af674d" />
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
  const isCustom = !!selected && !PREDEFINED_SPECIES.has(selected);

  return (
    <View className="flex-row justify-between px-1">
      {PET_TYPE_ICONS.map(({ label, icon }) => {
        const isOther = label === "Other";
        const active = isOther ? isCustom : selected === label;

        return (
          <Pressable
            key={label}
            className="items-center"
            onPress={() => onSelect(label)}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected: active }}
          >
            <View>
              <View
                className="items-center justify-center rounded-full"
                style={[
                  { width: 72, height: 72 },
                  active
                    ? {
                        backgroundColor: "rgba(175,103,77,0.08)",
                        borderWidth: 2,
                        borderColor: "#F0C9B8",
                      }
                    : { backgroundColor: "#F3F4F6" },
                ]}
              >
                <MaterialCommunityIcons
                  name={icon}
                  size={32}
                  color={active ? "#af674d" : "#9CA3AF"}
                />
              </View>
              {active && (
                <View
                  className="absolute items-center justify-center rounded-full"
                  style={{
                    width: 16,
                    height: 16,
                    bottom: 0,
                    right: 0,
                    backgroundColor: "#af674d",
                  }}
                >
                  <Ionicons name="checkmark" size={10} color="#FFFFFF" />
                </View>
              )}
            </View>
            <Text
              className="mt-1.5"
              style={{
                fontSize: 12,
                fontWeight: "500",
                color: active ? "#af674d" : "#6B7280",
              }}
            >
              {isOther && isCustom ? selected : label}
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

  const buttonLabel = currentStep < totalSteps ? "Next" : "Create pet profile";

  return (
    <View className="flex-1">
      <CompactStepIndicator
        currentStep={currentStep}
        onStepPress={setCurrentStep}
      />

      <ScrollView
        className="flex-1 px-4"
        contentContainerStyle={{ paddingBottom: 16, paddingTop: 4 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {currentStep === 1 && (
          <View className="rounded-card bg-white p-5" style={CARD_STYLE}>
            <CompactFormCardHeader icon="id-card-outline" title="Basic Information" />

            <View className="mb-4 flex-row items-center gap-3">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  imagePicker.uri ? "Change photo" : "Add a photo"
                }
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
                  backgroundColor: "rgba(175,103,77,0.08)",
                  borderWidth: 2,
                  borderColor: "#F0C9B8",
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
                  <Ionicons name="camera-outline" size={20} color="#af674d" />
                )}
              </Pressable>
              <View className="flex-1">
                <CompactFormLabel label="Pet's Name" />
                <View
                  className="flex-row items-center rounded-input bg-white px-3"
                  style={{
                    borderWidth: 1,
                    borderColor: "#E5E7EB",
                    height: 48,
                  }}
                >
                  <Ionicons name="pricetag-outline" size={18} color="#9CA3AF" />
                  <TextInput
                    value={fields.name}
                    onChangeText={(v) => updateField("name", v)}
                    placeholder="What's your pet called?"
                    placeholderTextColor="#C0C4CC"
                    className="ml-2.5 flex-1 text-body text-text-primary"
                    style={{ lineHeight: undefined, paddingVertical: 0 }}
                  />
                </View>
              </View>
            </View>

            <CompactFormLabel label="Pet Type" />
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
              <CompactFormLabel label="Sex" />
              <View className="flex-row gap-2">
                {SEX_OPTIONS.map((opt) => {
                  const active = fields.sex === opt;
                  const icon =
                    opt === "Male" ? "gender-male" : "gender-female";
                  return (
                    <Pressable
                      key={opt}
                      accessibilityRole="button"
                      accessibilityLabel={opt}
                      accessibilityState={{ selected: active }}
                      onPress={() => updateField("sex", active ? "" : opt)}
                      className="flex-1 flex-row items-center justify-center gap-1 rounded-full py-2.5"
                      style={{
                        backgroundColor: active
                          ? "rgba(175,103,77,0.12)"
                          : "#FFFFFF",
                        borderWidth: 1,
                        borderColor: active
                          ? "rgba(175,103,77,0.25)"
                          : "#E5E7EB",
                      }}
                    >
                      <MaterialCommunityIcons
                        name={icon}
                        size={16}
                        color={active ? "#af674d" : "#9CA3AF"}
                      />
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: "600",
                          color: active ? "#af674d" : "#6B7280",
                        }}
                      >
                        {opt}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="mt-4">
              <CompactFormLabel label="Date of Birth" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Select birthdate${fields.birthdate ? `: ${fields.birthdate}` : ""}`}
                onPress={() => setShowDatePicker(true)}
                className="flex-row items-center rounded-input bg-white px-3"
                style={{
                  borderWidth: 1,
                  borderColor: "#E5E7EB",
                  height: 48,
                }}
              >
                <Ionicons name="calendar-outline" size={18} color="#9CA3AF" />
                <Text
                  className="mx-2.5 flex-1 text-body"
                  style={{
                    color: fields.birthdate ? "#1F2937" : "#C0C4CC",
                  }}
                  numberOfLines={1}
                >
                  {fields.birthdate || "Select date"}
                </Text>
                <Ionicons name="calendar-outline" size={16} color="#9CA3AF" />
              </Pressable>
            </View>
          </View>
        )}

        {currentStep === 2 && (
          <View className="rounded-card bg-white p-5" style={CARD_STYLE}>
            <CompactFormCardHeader icon="medkit-outline" title="Health & Care" />

            <CompactFormLabel label="Breed" />
            <View
              className="mb-4 flex-row items-center rounded-input bg-white px-3"
              style={{ borderWidth: 1, borderColor: "#E5E7EB", height: 48 }}
            >
              <MaterialCommunityIcons name="dna" size={18} color="#9CA3AF" />
              <TextInput
                value={fields.breed}
                onChangeText={(v) => updateField("breed", v)}
                placeholder="e.g. Golden Retriever"
                placeholderTextColor="#C0C4CC"
                className="ml-2.5 flex-1 text-body text-text-primary"
                style={{ lineHeight: undefined, paddingVertical: 0 }}
              />
            </View>

            <CompactFormLabel label="Weight" />
            <View
              className="mb-4 flex-row items-center rounded-input bg-white px-3"
              style={{ borderWidth: 1, borderColor: "#E5E7EB", height: 48 }}
            >
              <MaterialCommunityIcons
                name="weight-kilogram"
                size={16}
                color="#9CA3AF"
              />
              <TextInput
                value={fields.weightKg}
                onChangeText={(v) => {
                  const filtered = v.replace(/[^0-9.]/g, "");
                  if ((filtered.match(/\./g) || []).length <= 1)
                    updateField("weightKg", filtered);
                }}
                placeholder="0.0"
                placeholderTextColor="#C0C4CC"
                keyboardType="decimal-pad"
                className="mx-2 flex-1 text-body text-text-primary"
                style={{ lineHeight: undefined, paddingVertical: 0 }}
              />
              <Text className="text-body text-text-secondary">kg</Text>
            </View>

            <CompactFormLabel label="Activity Level" />
            <View className="mb-4 flex-row gap-2">
              {ACTIVITY_OPTIONS.map(({ label, icon }) => {
                const active = fields.activityLevel === label;
                return (
                  <Pressable
                    key={label}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityState={{ selected: active }}
                    onPress={() =>
                      updateField("activityLevel", active ? "" : label)
                    }
                    className="flex-1 flex-row items-center justify-center gap-1 rounded-full py-2.5"
                    style={{
                      backgroundColor: active
                        ? "rgba(175,103,77,0.12)"
                        : "#FFFFFF",
                      borderWidth: 1,
                      borderColor: active
                        ? "rgba(175,103,77,0.25)"
                        : "#E5E7EB",
                    }}
                  >
                    <MaterialCommunityIcons
                      name={icon}
                      size={16}
                      color={active ? "#af674d" : "#9CA3AF"}
                    />
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: "600",
                        color: active ? "#af674d" : "#6B7280",
                      }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <CompactFormLabel label="Diet" />
            <View
              className="mb-4 flex-row items-center rounded-input bg-white px-3"
              style={{ borderWidth: 1, borderColor: "#E5E7EB", height: 48 }}
            >
              <Ionicons name="restaurant-outline" size={16} color="#9CA3AF" />
              <TextInput
                value={fields.diet}
                onChangeText={(v) => updateField("diet", v)}
                placeholder="e.g. Dry food twice a day"
                placeholderTextColor="#C0C4CC"
                className="ml-2.5 flex-1 text-body text-text-primary"
                style={{ lineHeight: undefined, paddingVertical: 0 }}
              />
            </View>

            <CompactFormLabel label="Allergies" />
            <View
              className="flex-row items-center rounded-input bg-white px-3"
              style={{ borderWidth: 1, borderColor: "#E5E7EB", height: 48 }}
            >
              <Ionicons
                name="alert-circle-outline"
                size={16}
                color="#9CA3AF"
              />
              <TextInput
                value={fields.allergies}
                onChangeText={(v) => updateField("allergies", v)}
                placeholder="e.g. Chicken, pollen"
                placeholderTextColor="#C0C4CC"
                className="ml-2.5 flex-1 text-body text-text-primary"
                style={{ lineHeight: undefined, paddingVertical: 0 }}
              />
            </View>
          </View>
        )}

        {currentStep === 4 && (
          <View className="rounded-card bg-white p-5" style={CARD_STYLE}>
            <CompactFormCardHeader
              icon="document-text-outline"
              title="Additional Notes"
            />
            <CompactFormLabel label="Notes" />
            <View
              className="rounded-input bg-white px-3"
              style={{
                borderWidth: 1,
                borderColor: "#E5E7EB",
                minHeight: 120,
              }}
            >
              <TextInput
                value={fields.notes}
                onChangeText={(v) => updateField("notes", v)}
                placeholder="Special habits, medical history, favorite toys..."
                placeholderTextColor="#C0C4CC"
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
              <Ionicons name="information-circle-outline" size={14} color="#6B7280" />
              <Text style={{ fontSize: 12, color: "#6B7280" }}>
                Optional — fill in what you know and we{"'"}ll build a care routine.
              </Text>
            </View>

            <View className="rounded-card bg-white p-5" style={CARD_STYLE}>
              <CompactFormCardHeader icon="time-outline" title="Daily Routine" />

              <CompactFormLabel label="Meals per day" />
              <View className="mb-4 flex-row gap-2">
                {MEALS_OPTIONS.map((n) => {
                  const active = routineFields.mealsPerDay === n;
                  return (
                    <Pressable
                      key={n}
                      accessibilityRole="button"
                      accessibilityLabel={`${n} meal${n > 1 ? "s" : ""}`}
                      accessibilityState={{ selected: active }}
                      onPress={() =>
                        onRoutineFieldsChange((prev) => ({
                          ...prev,
                          mealsPerDay: active ? null : n,
                        }))
                      }
                      className="flex-1 items-center justify-center rounded-full py-2.5"
                      style={{
                        backgroundColor: active ? "rgba(175,103,77,0.12)" : "#FFFFFF",
                        borderWidth: 1,
                        borderColor: active ? "rgba(175,103,77,0.25)" : "#E5E7EB",
                      }}
                    >
                      <Text
                        style={{ fontSize: 13, fontWeight: "600", color: active ? "#af674d" : "#6B7280" }}
                      >
                        {n}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <CompactFormLabel label="First meal time" />
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowMealTimePicker(true)}
                className="mb-4 flex-row items-center rounded-input bg-white px-3"
                style={{ borderWidth: 1, borderColor: "#E5E7EB", height: 48 }}
              >
                <Ionicons name="time-outline" size={16} color="#9CA3AF" />
                <Text
                  className="mx-2.5 flex-1 text-body"
                  style={{ color: routineFields.firstMealTime ? "#1F2937" : "#C0C4CC" }}
                >
                  {routineFields.firstMealTime || "Select time"}
                </Text>
              </Pressable>

              <CompactFormLabel label={fields.species === "Dog" ? "Walks per day" : "Play sessions per day"} />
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
                        backgroundColor: active ? "rgba(175,103,77,0.12)" : "#FFFFFF",
                        borderWidth: 1,
                        borderColor: active ? "rgba(175,103,77,0.25)" : "#E5E7EB",
                      }}
                    >
                      <Text
                        style={{ fontSize: 13, fontWeight: "600", color: active ? "#af674d" : "#6B7280" }}
                      >
                        {n}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="mt-3 rounded-card bg-white p-5" style={CARD_STYLE}>
              <CompactFormCardHeader icon="medkit-outline" title="Medication" />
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
                <Text className="text-body font-medium text-text-primary">Takes medication</Text>
                <View
                  className="items-center justify-center rounded-full"
                  style={{
                    width: 44,
                    height: 26,
                    backgroundColor: routineFields.takesMedication ? "#af674d" : "#E5E7EB",
                  }}
                >
                  <View
                    className="rounded-full bg-white"
                    style={{
                      width: 20,
                      height: 20,
                      transform: [{ translateX: routineFields.takesMedication ? 9 : -9 }],
                    }}
                  />
                </View>
              </Pressable>

              {routineFields.takesMedication && (
                <View className="mt-3">
                  <CompactFormLabel label="Medication name" />
                  <View
                    className="mb-3 flex-row items-center rounded-input bg-white px-3"
                    style={{ borderWidth: 1, borderColor: "#E5E7EB", height: 48 }}
                  >
                    <Ionicons name="medical-outline" size={16} color="#9CA3AF" />
                    <TextInput
                      value={routineFields.medicationName}
                      onChangeText={(v) =>
                        onRoutineFieldsChange((prev) => ({ ...prev, medicationName: v }))
                      }
                      placeholder="e.g. Heartworm pill"
                      placeholderTextColor="#C0C4CC"
                      className="ml-2.5 flex-1 text-body text-text-primary"
                      style={{ lineHeight: undefined, paddingVertical: 0 }}
                    />
                  </View>

                  <CompactFormLabel label="Medication time" />
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setShowMedTimePicker(true)}
                    className="flex-row items-center rounded-input bg-white px-3"
                    style={{ borderWidth: 1, borderColor: "#E5E7EB", height: 48 }}
                  >
                    <Ionicons name="time-outline" size={16} color="#9CA3AF" />
                    <Text
                      className="mx-2.5 flex-1 text-body"
                      style={{ color: routineFields.medicationTime ? "#1F2937" : "#C0C4CC" }}
                    >
                      {routineFields.medicationTime || "Select time"}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>

            <View className="mt-3 rounded-card bg-white p-5" style={CARD_STYLE}>
              <CompactFormCardHeader icon="cut-outline" title="Grooming" />
              <CompactFormLabel label="Grooming frequency" />
              <View className="flex-row gap-2">
                {GROOMING_OPTIONS.map((opt) => {
                  const active = routineFields.groomingFrequency === opt;
                  return (
                    <Pressable
                      key={opt}
                      accessibilityRole="button"
                      accessibilityLabel={opt}
                      accessibilityState={{ selected: active }}
                      onPress={() =>
                        onRoutineFieldsChange((prev) => ({
                          ...prev,
                          groomingFrequency: active ? "" : opt,
                        }))
                      }
                      className="flex-1 items-center justify-center rounded-full py-2.5"
                      style={{
                        backgroundColor: active ? "rgba(175,103,77,0.12)" : "#FFFFFF",
                        borderWidth: 1,
                        borderColor: active ? "rgba(175,103,77,0.25)" : "#E5E7EB",
                      }}
                    >
                      <Text
                        style={{ fontSize: 13, fontWeight: "600", color: active ? "#af674d" : "#6B7280" }}
                      >
                        {opt}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="mt-3 rounded-card bg-white p-5" style={CARD_STYLE}>
              <CompactFormCardHeader icon="calendar-outline" title="Vet Visit" />
              <CompactFormLabel label="Upcoming vet visit" />
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowVetDatePicker(true)}
                className="flex-row items-center rounded-input bg-white px-3"
                style={{ borderWidth: 1, borderColor: "#E5E7EB", height: 48 }}
              >
                <Ionicons name="calendar-outline" size={16} color="#9CA3AF" />
                <Text
                  className="mx-2.5 flex-1 text-body"
                  style={{ color: routineFields.upcomingVetVisit ? "#1F2937" : "#C0C4CC" }}
                >
                  {routineFields.upcomingVetVisit || "Select date"}
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>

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
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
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
              accessibilityLabel="Back"
              onPress={() => setCurrentStep((prev) => prev - 1)}
              className="flex-row items-center justify-center rounded-full active:opacity-80"
              style={{
                height: 48,
                paddingHorizontal: 16,
                borderWidth: 1,
                borderColor: "#E5E7EB",
                backgroundColor: "#FFFFFF",
              }}
            >
              <Ionicons name="chevron-back" size={18} color="#6B7280" />
              <Text className="ml-1 text-body font-medium text-text-secondary">
                Back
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
            Select birthdate
          </Text>
          <DateTimePicker
            value={dateValue}
            mode="date"
            display="inline"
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
                  Clear
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowDatePicker(false)}
              className="flex-1 items-center justify-center rounded-full bg-primary py-3"
            >
              <Text className="text-body font-semibold text-white">Done</Text>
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
            First meal time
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
                <Text className="text-body font-medium text-text-secondary">Clear</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowMealTimePicker(false)}
              className="flex-1 items-center justify-center rounded-full bg-primary py-3"
            >
              <Text className="text-body font-semibold text-white">Done</Text>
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
            Medication time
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
                <Text className="text-body font-medium text-text-secondary">Clear</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowMedTimePicker(false)}
              className="flex-1 items-center justify-center rounded-full bg-primary py-3"
            >
              <Text className="text-body font-semibold text-white">Done</Text>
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
            Upcoming vet visit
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
                <Text className="text-body font-medium text-text-secondary">Clear</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowVetDatePicker(false)}
              className="flex-1 items-center justify-center rounded-full bg-primary py-3"
            >
              <Text className="text-body font-semibold text-white">Done</Text>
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
              Choose pet type
            </Text>
            <View
              className="mt-3 flex-row items-center rounded-full bg-surface px-3"
              style={{ borderWidth: 1, borderColor: "#E5E7EB", height: 42 }}
            >
              <Ionicons name="search" size={16} color="#9CA3AF" />
              <TextInput
                value={otherSpeciesText}
                onChangeText={setOtherSpeciesText}
                placeholder="Search pet type..."
                placeholderTextColor="#C0C4CC"
                autoFocus
                autoCorrect={false}
                className="mx-2.5 flex-1 text-body text-text-primary"
                style={{ lineHeight: undefined, paddingVertical: 0 }}
              />
              {otherSpeciesText.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  onPress={() => setOtherSpeciesText("")}
                  className="h-5 w-5 items-center justify-center rounded-full"
                  style={{ backgroundColor: "#E5E7EB" }}
                >
                  <Ionicons name="close" size={12} color="#6B7280" />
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
          {ALL_PET_TYPES.filter((t) =>
            t.label
              .toLowerCase()
              .includes(otherSpeciesText.toLowerCase().trim()),
          ).map(({ label, icon }) => {
            const isSelected = fields.species === label;
            return (
              <Pressable
                key={label}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  updateField("species", label);
                  setShowOtherSpecies(false);
                  setOtherSpeciesText("");
                }}
                className="flex-row items-center rounded-input px-2.5 py-2.5"
                style={
                  isSelected
                    ? { backgroundColor: "rgba(175,103,77,0.08)" }
                    : undefined
                }
              >
                <View
                  className="mr-2.5 items-center justify-center rounded-full"
                  style={{
                    width: 34,
                    height: 34,
                    backgroundColor: isSelected
                      ? "rgba(175,103,77,0.12)"
                      : "#F3F4F6",
                  }}
                >
                  <MaterialCommunityIcons
                    name={icon}
                    size={18}
                    color={isSelected ? "#af674d" : "#9CA3AF"}
                  />
                </View>
                <Text
                  className="flex-1 font-medium"
                  style={{
                    fontSize: 14,
                    color: isSelected ? "#af674d" : "#1F2937",
                  }}
                >
                  {label}
                </Text>
                {isSelected && (
                  <Ionicons
                    name="checkmark-circle"
                    size={20}
                    color="#af674d"
                  />
                )}
              </Pressable>
            );
          })}
          {ALL_PET_TYPES.filter((t) =>
            t.label
              .toLowerCase()
              .includes(otherSpeciesText.toLowerCase().trim()),
          ).length === 0 &&
            otherSpeciesText.trim().length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Use "${otherSpeciesText.trim()}"`}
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
                    backgroundColor: "#F3F4F6",
                  }}
                >
                  <Ionicons name="add" size={18} color="#af674d" />
                </View>
                <Text
                  className="flex-1 font-medium"
                  style={{ fontSize: 14, color: "#af674d" }}
                >
                  {`Use "${otherSpeciesText.trim()}"`}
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
      <Image
        source={require("../../assets/images/loading-screen-illustration.png")}
        style={{ width: 300, height: 300 }}
        contentFit="contain"
      />
      <Text
        className="mt-6 text-center font-semibold"
        style={{ fontSize: 26, lineHeight: 34, letterSpacing: 0.5, color: "#3D3024" }}
      >
        Understanding{"\n"}your pet...
      </Text>
      <Text
        className="mt-3 text-center"
        style={{ fontSize: 15, lineHeight: 22, maxWidth: 280, color: "#A0917F" }}
      >
        Our AI is extracting the important{"\n"}information from your description.
      </Text>
      <View className="mt-6 flex-row items-center gap-3">
        {dotAnims.map((anim, i) => {
          const scale = anim.interpolate({
            inputRange: [0, 1],
            outputRange: [1, 1.4],
          });
          const bgColor = anim.interpolate({
            inputRange: [0, 1],
            outputRange: ["#F0C9B8", "#af674d"],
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
        accessibilityLabel="Cancel"
        onPress={onCancel}
        className="mt-8 rounded-full border border-primary-light bg-primary-light px-10 py-3.5 active:opacity-80"
      >
        <Text className="text-button font-semibold text-primary">Cancel</Text>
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
  return (
    <View
      className="flex-1 flex-row items-center rounded-card bg-white px-2.5 py-3"
      style={CARD_STYLE}
    >
      <View
        className="mr-2.5 h-8 w-8 items-center justify-center rounded-full"
        style={{ backgroundColor: "#F6F4EE" }}
      >
        <Ionicons name={item.icon} size={16} color="#6B7280" />
      </View>
      <View className="flex-1">
        {editing ? (
          <TextInput
            value={editValue}
            onChangeText={onChangeText}
            placeholder={item.label}
            placeholderTextColor="#C0C4CC"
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
        <Text style={{ fontSize: 11, color: "#6B7280" }}>{item.label}</Text>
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
  const [editing, setEditing] = useState(false);
  const age = useMemo(() => computeAge(fields.birthdate), [fields.birthdate]);

  const quickInfoItems: QuickInfoItem[] = useMemo(
    () => [
      {
        label: "Age",
        value: age || (fields.birthdate ? fields.birthdate : "—"),
        icon: "time-outline" as const,
      },
      {
        label: "Breed",
        value: fields.breed || "—",
        icon: "ribbon-outline" as const,
      },
      {
        label: "Activity",
        value: formatActivityLevel(fields.activityLevel) || "—",
        icon: "flash-outline" as const,
      },
      {
        label: "Diet",
        value: formatDietShort(fields.diet) || "—",
        icon: "restaurant-outline" as const,
      },
    ],
    [age, fields.breed, fields.activityLevel, fields.diet, fields.birthdate],
  );

  const petName = fields.name || "your pet";

  return (
    <View className="flex-1">
      <View className="flex-row items-center px-4 pb-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={onBack}
          className="h-9 w-9 items-center justify-center"
        >
          <Ionicons name="chevron-back" size={22} color="#1F2937" />
        </Pressable>
        <Text className="flex-1 text-center text-h3 font-bold text-text-primary">
          {editing ? "Edit details" : `Meet ${petName}`}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={editing ? "Done editing" : "Edit details"}
          onPress={() => setEditing((prev) => !prev)}
          className="h-9 w-9 items-center justify-center"
        >
          {editing ? (
            <Ionicons name="checkmark" size={20} color="#6B8F71" />
          ) : (
            <Ionicons name="create-outline" size={20} color="#af674d" />
          )}
        </Pressable>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 16 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View className="items-center pb-4 pt-2">
          <View
            className="items-center justify-center overflow-hidden rounded-full"
            style={{
              width: 120,
              height: 120,
              borderWidth: 2.5,
              borderColor: photoUri ? "#F0C9B8" : "#E5E7EB",
              backgroundColor: "#F6F4EE",
            }}
          >
            {photoUri ? (
              <Image
                source={{ uri: photoUri }}
                style={{ width: 115, height: 115, borderRadius: 57.5 }}
                contentFit="cover"
              />
            ) : (
              <MaterialCommunityIcons name={petTypeIcon(fields.species)} size={46} color="#af674d" />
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
            className="flex-row items-center rounded-card bg-white px-3 py-3"
            style={CARD_STYLE}
          >
            <View
              className="mr-2.5 h-8 w-8 items-center justify-center rounded-full"
              style={{ backgroundColor: "#F6F4EE" }}
            >
              <MaterialCommunityIcons
                name="silverware-fork-knife"
                size={16}
                color="#6B7280"
              />
            </View>
            <View className="flex-1">
              <Text className="text-caption font-bold text-text-primary">
                Diet
              </Text>
              {editing ? (
                <TextInput
                  value={fields.diet}
                  onChangeText={(v) => updateField("diet", v)}
                  placeholder="Add diet..."
                  placeholderTextColor="#C0C4CC"
                  multiline
                  style={{
                    fontSize: 12,
                    lineHeight: 16,
                    color: "#6B7280",
                    paddingVertical: 0,
                    minHeight: 16,
                  }}
                />
              ) : (
                <Text
                  style={{ fontSize: 12, color: "#6B7280" }}
                  numberOfLines={2}
                >
                  {fields.diet || "Not set"}
                </Text>
              )}
            </View>
          </View>

          <View
            className="flex-row items-center rounded-card bg-white px-3 py-3"
            style={CARD_STYLE}
          >
            <View
              className="mr-2.5 h-8 w-8 items-center justify-center rounded-full"
              style={{ backgroundColor: "#F6F4EE" }}
            >
              <Ionicons name="document-text-outline" size={16} color="#6B7280" />
            </View>
            <View className="flex-1">
              <Text className="text-caption font-bold text-text-primary">
                Notes
              </Text>
              {editing ? (
                <TextInput
                  value={fields.notes}
                  onChangeText={(v) => updateField("notes", v)}
                  placeholder="Add notes..."
                  placeholderTextColor="#C0C4CC"
                  multiline
                  style={{
                    fontSize: 12,
                    lineHeight: 16,
                    color: "#6B7280",
                    paddingVertical: 0,
                    minHeight: 16,
                  }}
                />
              ) : (
                <Text
                  style={{ fontSize: 12, color: "#6B7280" }}
                  numberOfLines={2}
                >
                  {fields.notes || "Not set"}
                </Text>
              )}
            </View>
          </View>

          {editing && (
            <>
              <View
                className="flex-row items-center rounded-card bg-white px-3 py-3"
                style={CARD_STYLE}
              >
                <View
                  className="mr-2.5 h-8 w-8 items-center justify-center rounded-full"
                  style={{ backgroundColor: "#F6F4EE" }}
                >
                  <Ionicons name="pricetag-outline" size={16} color="#6B7280" />
                </View>
                <View className="flex-1">
                  <Text className="text-caption font-bold text-text-primary">
                    Name
                  </Text>
                  <TextInput
                    value={fields.name}
                    onChangeText={(v) => updateField("name", v)}
                    placeholder="Pet name"
                    placeholderTextColor="#C0C4CC"
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      color: "#6B7280",
                      paddingVertical: 0,
                      minHeight: 16,
                    }}
                  />
                </View>
              </View>
              <View
                className="flex-row items-center rounded-card bg-white px-3 py-3"
                style={CARD_STYLE}
              >
                <View
                  className="mr-2.5 h-8 w-8 items-center justify-center rounded-full"
                  style={{ backgroundColor: "#F6F4EE" }}
                >
                  <Ionicons name="happy-outline" size={16} color="#6B7280" />
                </View>
                <View className="flex-1">
                  <Text className="text-caption font-bold text-text-primary">
                    Species
                  </Text>
                  <TextInput
                    value={fields.species}
                    onChangeText={(v) => updateField("species", v)}
                    placeholder="Species"
                    placeholderTextColor="#C0C4CC"
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      color: "#6B7280",
                      paddingVertical: 0,
                      minHeight: 16,
                    }}
                  />
                </View>
              </View>
              <View
                className="flex-row items-center rounded-card bg-white px-3 py-3"
                style={CARD_STYLE}
              >
                <View
                  className="mr-2.5 h-8 w-8 items-center justify-center rounded-full"
                  style={{ backgroundColor: "#F6F4EE" }}
                >
                  <Ionicons
                    name="male-female-outline"
                    size={16}
                    color="#6B7280"
                  />
                </View>
                <View className="flex-1">
                  <Text className="text-caption font-bold text-text-primary">
                    Sex
                  </Text>
                  <TextInput
                    value={fields.sex}
                    onChangeText={(v) => updateField("sex", v)}
                    placeholder="Sex"
                    placeholderTextColor="#C0C4CC"
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      color: "#6B7280",
                      paddingVertical: 0,
                      minHeight: 16,
                    }}
                  />
                </View>
              </View>
              <View
                className="flex-row items-center rounded-card bg-white px-3 py-3"
                style={CARD_STYLE}
              >
                <View
                  className="mr-2.5 h-8 w-8 items-center justify-center rounded-full"
                  style={{ backgroundColor: "#F6F4EE" }}
                >
                  <Ionicons name="scale-outline" size={16} color="#6B7280" />
                </View>
                <View className="flex-1">
                  <Text className="text-caption font-bold text-text-primary">
                    Weight (kg)
                  </Text>
                  <TextInput
                    value={fields.weightKg}
                    onChangeText={(v) => {
                      const filtered = v.replace(/[^0-9.]/g, "");
                      if ((filtered.match(/\./g) || []).length <= 1)
                        updateField("weightKg", filtered);
                    }}
                    placeholder="Weight"
                    placeholderTextColor="#C0C4CC"
                    keyboardType="decimal-pad"
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      color: "#6B7280",
                      paddingVertical: 0,
                      minHeight: 16,
                    }}
                  />
                </View>
              </View>
              <View
                className="flex-row items-center rounded-card bg-white px-3 py-3"
                style={CARD_STYLE}
              >
                <View
                  className="mr-2.5 h-8 w-8 items-center justify-center rounded-full"
                  style={{ backgroundColor: "#F6F4EE" }}
                >
                  <Ionicons name="warning-outline" size={16} color="#6B7280" />
                </View>
                <View className="flex-1">
                  <Text className="text-caption font-bold text-text-primary">
                    Allergies
                  </Text>
                  <TextInput
                    value={fields.allergies}
                    onChangeText={(v) => updateField("allergies", v)}
                    placeholder="Allergies"
                    placeholderTextColor="#C0C4CC"
                    style={{
                      fontSize: 12,
                      lineHeight: 16,
                      color: "#6B7280",
                      paddingVertical: 0,
                      minHeight: 16,
                    }}
                  />
                </View>
              </View>
            </>
          )}
        </View>
      </ScrollView>

      <View className="px-4 pb-6 pt-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Create ${petName}'s profile`}
          onPress={onConfirm}
          disabled={saving}
          className="flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
          style={[{ height: 48 }, saving ? { opacity: 0.5 } : undefined]}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Text className="text-body font-medium text-white">
                Create {petName}{"'"}s profile
              </Text>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </>
          )}
        </Pressable>
        <Text className="mt-2 text-center" style={{ fontSize: 12, color: "#6B7280" }}>
          Review and edit anything before we create the profile.
        </Text>
      </View>
    </View>
  );
}

