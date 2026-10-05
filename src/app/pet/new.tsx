import { BottomSheet } from "@/components/BottomSheet";
import { ImageSourceSheet } from "@/components/ImageSourceSheet";
import { TabSwitcher } from "@/components/TabSwitcher";
import { UploadProgressOverlay } from "@/components/UploadProgressOverlay";
import { useImagePicker } from "@/hooks/use-image-picker";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Fragment, useCallback, useMemo, useState } from "react";
import {
  Alert,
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
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { useTheme, withAlpha } from "@/theme";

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

export default function NewPetScreen() {
  const { colors, isDark } = useTheme();
  const [activeTab, setActiveTab] = useState("describe");
  const [description, setDescription] = useState("");
  const [fields, setFields] = useState<PetFields>(EMPTY_FIELDS);
  const [routineFields, setRoutineFields] = useState<RoutineFields>(EMPTY_ROUTINE);
  const imagePicker = useImagePicker();

  const handleAiSubmit = useCallback(() => {
    if (!description.trim() || description.trim().length < 5) {
      Alert.alert("Tell us more", "Please describe your pet in a bit more detail.");
      return;
    }
    const photoParams = imagePicker.uploadResult
      ? { photoFileId: imagePicker.uploadResult.fileId, photoUrl: imagePicker.uploadResult.url }
      : {};
    router.push({
      pathname: "/pet/review",
      params: { description: description.trim(), fromAi: "true", ...photoParams },
    });
  }, [description, imagePicker.uploadResult]);

  const handleFormSubmit = useCallback(() => {
    if (!fields.name.trim()) {
      Alert.alert("Name required", "Please give your pet a name.");
      return;
    }
    const photoParams = imagePicker.uploadResult
      ? { photoFileId: imagePicker.uploadResult.fileId, photoUrl: imagePicker.uploadResult.url }
      : {};
    const routinePrefs: Record<string, unknown> = {};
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

    const hasRoutineAnswers = Object.keys(routinePrefs).length > 0;
    router.push({
      pathname: "/pet/review",
      params: {
        fields: JSON.stringify(fields),
        fromAi: "false",
        ...(hasRoutineAnswers ? { routinePreferences: JSON.stringify(routinePrefs) } : {}),
        ...photoParams,
      },
    });
  }, [fields, routineFields, imagePicker.uploadResult]);

  const updateField = useCallback((key: keyof PetFields, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  }, []);

  return (
    <ScreenBackground>

      {/* Hero image — absolutely positioned behind header + tabs, only on describe */}
      {activeTab === "describe" && (
        <View className="absolute left-0 right-0 top-0" style={{ zIndex: 0 }}>
          <Image
            source={require("../../../assets/images/add-pet-bg-img.png")}
            style={{ width: "100%", height: 480 }}
            contentFit="cover"
            contentPosition="center"
          />
          {/* Dark mode dims the bright sky, most under the title and tabs. */}
          {isDark && (
            <View
              pointerEvents="none"
              className="absolute inset-0"
              style={{
                experimental_backgroundImage: `linear-gradient(to bottom, ${withAlpha(colors.backgroundWarm, 0.6)} 0%, ${withAlpha(colors.backgroundWarm, 0.25)} 45%)`,
              }}
            />
          )}
          {/* Fades the image into the screen. */}
          <View
            pointerEvents="none"
            className="absolute inset-x-0 bottom-0 h-[100px]"
            style={{
              experimental_backgroundImage: `linear-gradient(to bottom, ${withAlpha(colors.backgroundWarm, 0)}, ${colors.backgroundWarm})`,
            }}
          />
        </View>
      )}

      <SafeAreaView className="flex-1" edges={["top"]} style={{ zIndex: 1 }}>
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {/* Header */}
          <View className="flex-row items-center px-5 pb-4 pt-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => router.canGoBack() ? router.back() : null}
              className="h-10 w-10 items-center justify-center"
            >
              <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
            </Pressable>
            <Text className="flex-1 text-center text-h2 font-bold text-text-primary">
              Add a pet
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Info"
              className="h-10 w-10 items-center justify-center"
            >
              <Ionicons name="information-circle-outline" size={24} color={colors.primary} />
            </Pressable>
          </View>

          {/* Tab Switcher */}
          <View className="px-5 pb-0" style={{ zIndex: 20, position: 'relative' }}>
            <TabSwitcher
              tabs={TABS}
              activeTab={activeTab}
              onTabChange={setActiveTab}
            />
          </View>

          <View className="flex-1 overflow-hidden">
            {activeTab === "describe" ? (
              <Animated.View
                key="describe"
                className="flex-1"
                entering={SlideInLeft.duration(200)}
                exiting={SlideOutLeft.duration(200)}
              >
                <DescribeTab
                  description={description}
                  onDescriptionChange={setDescription}
                  onSubmit={handleAiSubmit}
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
                <FormTab
                  fields={fields}
                  routineFields={routineFields}
                  onRoutineFieldsChange={setRoutineFields}
                  onSubmit={handleFormSubmit}
                  updateField={updateField}
                  imagePicker={imagePicker}
                />
              </Animated.View>
            )}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>

      <ImageSourceSheet
        visible={imagePicker.sourcePickerVisible}
        onClose={imagePicker.hideSourcePicker}
        onSelect={imagePicker.handleSourceSelected}
      />
    </ScreenBackground>
  );
}

function DescribeTab({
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
  const { colors } = useTheme();
  const handlePhotoPick = useCallback(() => {
    imagePicker.showImageSourcePicker(async (source) => {
      await imagePicker.pickAndUpload(source, "/pets");
    });
  }, [imagePicker]);

  return (
    <View className="flex-1">
    <View
      className="flex-1"
      style={{ paddingBottom: 24, paddingTop: 210 }}
    >
      {/* Text input area */}
      <View
        className="mx-5 rounded-3xl px-4 pb-3 pt-1"
        style={{
          backgroundColor: colors.field,
          borderWidth: 1,
          borderColor: colors.border,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.1,
          shadowRadius: 12,
          elevation: 4,
        }}
      >
        <TextInput
          multiline
          maxLength={500}
          placeholder="e.g. Max, 4 year old golden retriever, eats twice a day, walks after work"
          placeholderTextColor={colors.textMuted}
          value={description}
          onChangeText={onDescriptionChange}
          accessibilityLabel="Describe your pet"
          scrollEnabled
          className="min-h-[130px]"
          style={{
            textAlignVertical: "top",
            fontSize: 19,
            lineHeight: 30,
            letterSpacing: 0.3,
            color: colors.textSoft,
            fontWeight: "500",
            maxHeight: 200,
          }}
        />
        <Text className="mt-3 self-end text-caption font-medium" style={{ color: colors.textMuted }}>
          {description.length}/500
        </Text>
      </View>

      {/* Photo picker */}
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
                borderStyle: "solid",
                borderColor: colors.primaryLight,
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.12,
                shadowRadius: 12,
                elevation: 6,
              }}
            >
              <Image
                source={{ uri: imagePicker.uri }}
                style={{ width: 136, height: 136, borderRadius: 68 }}
                contentFit="cover"
              />
              <UploadProgressOverlay stage={imagePicker.uploadStage} size={136} />
            </Pressable>

            {/* Floating action buttons */}
            {!imagePicker.uploading && (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Change photo"
                  onPress={handlePhotoPick}
                  className="absolute items-center justify-center"
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: colors.card,
                    bottom: 4,
                    right: 4,
                    shadowColor: "#000",
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.15,
                    shadowRadius: 4,
                    elevation: 4,
                    borderWidth: 1.5,
                    borderColor: colors.primaryLight,
                  }}
                >
                  <Ionicons name="camera-outline" size={18} color={colors.primary} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Remove photo"
                  onPress={() => imagePicker.reset()}
                  className="absolute items-center justify-center"
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: colors.dangerTint,
                    top: 4,
                    right: 4,
                    shadowColor: "#000",
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.1,
                    shadowRadius: 4,
                    elevation: 3,
                    borderWidth: 1.5,
                    borderColor: colors.error,
                  }}
                >
                  <Ionicons name="trash-outline" size={16} color={colors.error} />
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
                borderColor: colors.textMuted,
                backgroundColor: withAlpha(colors.card, 0.5),
              }}
            >
              <Ionicons name="camera-outline" size={36} color={colors.textSecondary} />
              <Text className="mt-2" style={{ fontSize: 14, color: colors.textSecondary }}>
                Add a photo
              </Text>
            </Pressable>
            <View className="mt-3 flex-row items-center justify-center gap-1.5">
              <Ionicons name="information-circle-outline" size={16} color={colors.textSecondary} />
              <Text className="text-caption text-text-secondary">
                Help us recognize your pet
              </Text>
            </View>
          </Animated.View>
        )}
      </View>
    </View>

      {/* Continue button */}
      <View className="px-5 pb-10">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue"
          onPress={onSubmit}
          disabled={!description.trim() || imagePicker.uploading}
          className="flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
          style={[
            { height: 56 },
            !description.trim() || imagePicker.uploading ? { opacity: 0.5 } : undefined,
          ]}
        >
          <Text className="text-button font-medium text-white">
            Continue
          </Text>
          <Ionicons name="arrow-forward" size={20} color={colors.onPrimary} />
        </Pressable>
      </View>
    </View>
  );
}

/* ──────────────────────────────────────────────────────────────
   Form sub-components
   ────────────────────────────────────────────────────────────── */

function StepIndicator({
  currentStep,
  onStepPress,
}: {
  currentStep: number;
  onStepPress: (step: number) => void;
}) {
  const { colors } = useTheme();
  return (
    <View className="flex-row items-start justify-center px-6 pb-5 pt-6">
      {FORM_STEPS.map((step, index) => {
        const stepNum = index + 1;
        const isActive = stepNum === currentStep;
        const isCompleted = stepNum < currentStep;
        const isLast = index === FORM_STEPS.length - 1;

        return (
          <Fragment key={step.key}>
            <Pressable
              className="items-center"
              style={{ width: 85 }}
              onPress={() => {
                if (stepNum <= currentStep) onStepPress(stepNum);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Step ${stepNum}: ${step.label}${isActive ? ", current" : ""}${isCompleted ? ", completed" : ""}`}
            >
              <View
                className="items-center justify-center rounded-full"
                style={[
                  { width: 32, height: 32 },
                  isActive || isCompleted
                    ? { backgroundColor: colors.primary }
                    : { borderWidth: 1.5, borderColor: colors.outline, backgroundColor: colors.card },
                ]}
              >
                {isCompleted ? (
                  <Ionicons name="checkmark" size={16} color={colors.onPrimary} />
                ) : (
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: "700",
                      color: isActive ? colors.onPrimary : colors.textMuted,
                    }}
                  >
                    {stepNum}
                  </Text>
                )}
              </View>
              <Text
                className="mt-1.5 text-center"
                style={{
                  fontSize: 12,
                  fontWeight: "600",
                  color: isActive ? colors.primary : colors.textMuted,
                }}
              >
                {step.label}
              </Text>
            </Pressable>
            {!isLast && (
              <View
                style={{
                  flex: 1,
                  height: 1.5,
                  backgroundColor: isCompleted ? colors.primary : colors.border,
                  marginTop: 16,
                }}
              />
            )}
          </Fragment>
        );
      })}
    </View>
  );
}

function FormCardHeader({
  icon,
  title,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
}) {
  const { colors } = useTheme();
  return (
    <View className="mb-4 flex-row items-center gap-2">
      <Ionicons name={icon} size={18} color={colors.primary} />
      <Text className="font-bold text-text-primary" style={{ fontSize: 15 }}>
        {title}
      </Text>
    </View>
  );
}

function FormFieldLabel({ label }: { label: string }) {
  return (
    <Text
      className="mb-2 font-semibold text-text-primary"
      style={{ fontSize: 14 }}
    >
      {label}
    </Text>
  );
}

function PetTypeCircleSelector({
  selected,
  onSelect,
}: {
  selected: string;
  onSelect: (value: string) => void;
}) {
  const { colors } = useTheme();
  const isCustom = !!selected && !PREDEFINED_SPECIES.has(selected);

  return (
    <View className="flex-row justify-between px-2">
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
                        backgroundColor: withAlpha(colors.primary, 0.08),
                        borderWidth: 2.5,
                        borderColor: colors.primaryLight,
                      }
                    : { backgroundColor: colors.neutralTint },
                ]}
              >
                <MaterialCommunityIcons
                  name={icon}
                  size={32}
                  color={active ? colors.primary : colors.textMuted}
                />
              </View>
              {active && (
                <View
                  className="absolute items-center justify-center rounded-full"
                  style={{
                    width: 20,
                    height: 20,
                    bottom: 0,
                    right: 0,
                    backgroundColor: colors.primary,
                  }}
                >
                  <Ionicons name="checkmark" size={12} color={colors.onPrimary} />
                </View>
              )}
            </View>
            <Text
              className="mt-2"
              style={{
                fontSize: 13,
                fontWeight: "500",
                color: active ? colors.primary : colors.textSecondary,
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

// The border colour comes from the `border-card-line` class, so it follows the theme.
const CARD_STYLE = {
  borderWidth: 1,
  shadowColor: "#000",
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.04,
  shadowRadius: 8,
  elevation: 2,
} as const;

/* ──────────────────────────────────────────────────────────────
   Form tab — multi-step
   ────────────────────────────────────────────────────────────── */

function FormTab({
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
  const { colors } = useTheme();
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
    if (parts.length >= 2) {
      return new Date(Number(parts[0]), Number(parts[1]) - 1);
    }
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
      <StepIndicator currentStep={currentStep} onStepPress={setCurrentStep} />

      <ScrollView
        className="flex-1 px-5"
        contentContainerStyle={{ paddingBottom: 24, paddingTop: 8 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ─── Step 1: Basic Info ─── */}
        {currentStep === 1 && (
          <View className="rounded-card border-card-line bg-card p-5" style={CARD_STYLE}>
            <FormCardHeader
              icon="id-card-outline"
              title="Basic Information"
            />

            {/* Photo + Name */}
            <View className="mb-5 flex-row items-center gap-4">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={imagePicker.uri ? "Change photo" : "Add a photo"}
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
                    <UploadProgressOverlay stage={imagePicker.uploadStage} size={60} />
                  </>
                ) : (
                  <Ionicons name="camera-outline" size={24} color={colors.primary} />
                )}
              </Pressable>
              <View className="flex-1">
                <FormFieldLabel label="Pet's Name" />
                <View
                  className="flex-row items-center rounded-input bg-card px-4"
                  style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
                >
                  <Ionicons name="pricetag-outline" size={18} color={colors.textMuted} />
                  <TextInput
                    value={fields.name}
                    onChangeText={(v) => updateField("name", v)}
                    placeholder="What's your pet called?"
                    placeholderTextColor={colors.textFaint}
                    className="ml-3 flex-1 text-body text-text-primary"
                    style={{ lineHeight: undefined, paddingVertical: 0 }}
                  />
                </View>
              </View>
            </View>

            {/* Pet Type */}
            <FormFieldLabel label="Pet Type" />
            <PetTypeCircleSelector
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

            {/* Sex */}
            <View className="mt-6">
              <FormFieldLabel label="Sex" />
              <View className="flex-row gap-2">
                {SEX_OPTIONS.map((opt) => {
                  const active = fields.sex === opt;
                  const icon = opt === "Male" ? "gender-male" : "gender-female";
                  return (
                    <Pressable
                      key={opt}
                      accessibilityRole="button"
                      accessibilityLabel={opt}
                      accessibilityState={{ selected: active }}
                      onPress={() => updateField("sex", active ? "" : opt)}
                      className="flex-1 flex-row items-center justify-center gap-1.5 rounded-full py-3"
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
                        className="text-caption font-semibold"
                        style={{ color: active ? colors.primary : colors.textSecondary }}
                      >
                        {opt}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Date of Birth */}
            <View className="mt-5">
              <FormFieldLabel label="Date of Birth" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Select birthdate${fields.birthdate ? `: ${fields.birthdate}` : ""}`}
                onPress={() => setShowDatePicker(true)}
                className="flex-row items-center rounded-input bg-card px-3"
                style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
              >
                <Ionicons name="calendar-outline" size={18} color={colors.textMuted} />
                <Text
                  className="mx-3 flex-1 text-body"
                  style={{ color: fields.birthdate ? colors.textPrimary : colors.textFaint }}
                  numberOfLines={1}
                >
                  {fields.birthdate || "Select date"}
                </Text>
                <Ionicons name="calendar-outline" size={18} color={colors.textMuted} />
              </Pressable>
            </View>

          </View>
        )}

        {/* ─── Step 2: Health & Care ─── */}
        {currentStep === 2 && (
          <View className="rounded-card border-card-line bg-card p-5" style={CARD_STYLE}>
            <FormCardHeader
              icon="medkit-outline"
              title="Health & Care"
            />

            {/* Breed */}
            <FormFieldLabel label="Breed" />
            <View
              className="mb-5 flex-row items-center rounded-input bg-card px-4"
              style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
            >
              <MaterialCommunityIcons name="dna" size={18} color={colors.textMuted} />
              <TextInput
                value={fields.breed}
                onChangeText={(v) => updateField("breed", v)}
                placeholder="e.g. Golden Retriever"
                placeholderTextColor={colors.textFaint}
                className="ml-3 flex-1 text-body text-text-primary"
                style={{ lineHeight: undefined, paddingVertical: 0 }}
              />
            </View>

            {/* Weight */}
            <FormFieldLabel label="Weight" />
            <View
              className="mb-5 flex-row items-center rounded-input bg-card px-3"
              style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
            >
              <MaterialCommunityIcons
                name="weight-kilogram"
                size={18}
                color={colors.textMuted}
              />
              <TextInput
                value={fields.weightKg}
                onChangeText={(v) => {
                  const filtered = v.replace(/[^0-9.]/g, "");
                  if ((filtered.match(/\./g) || []).length <= 1) {
                    updateField("weightKg", filtered);
                  }
                }}
                placeholder="0.0"
                placeholderTextColor={colors.textFaint}
                keyboardType="decimal-pad"
                className="mx-2 flex-1 text-body text-text-primary"
                style={{ lineHeight: undefined, paddingVertical: 0 }}
              />
              <Text className="text-body text-text-secondary">kg</Text>
            </View>

            {/* Activity Level */}
            <FormFieldLabel label="Activity Level" />
            <View className="mb-5 flex-row gap-2">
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
                    className="flex-1 flex-row items-center justify-center gap-1.5 rounded-full py-3"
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
                      className="text-caption font-semibold"
                      style={{ color: active ? colors.primary : colors.textSecondary }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Diet */}
            <FormFieldLabel label="Diet" />
            <View
              className="mb-5 flex-row items-center rounded-input bg-card px-4"
              style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
            >
              <Ionicons name="restaurant-outline" size={18} color={colors.textMuted} />
              <TextInput
                value={fields.diet}
                onChangeText={(v) => updateField("diet", v)}
                placeholder="e.g. Dry food twice a day"
                placeholderTextColor={colors.textFaint}
                className="ml-3 flex-1 text-body text-text-primary"
                style={{ lineHeight: undefined, paddingVertical: 0 }}
              />
            </View>

            {/* Allergies */}
            <FormFieldLabel label="Allergies" />
            <View
              className="flex-row items-center rounded-input bg-card px-4"
              style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
            >
              <Ionicons name="alert-circle-outline" size={18} color={colors.textMuted} />
              <TextInput
                value={fields.allergies}
                onChangeText={(v) => updateField("allergies", v)}
                placeholder="e.g. Chicken, pollen"
                placeholderTextColor={colors.textFaint}
                className="ml-3 flex-1 text-body text-text-primary"
                style={{ lineHeight: undefined, paddingVertical: 0 }}
              />
            </View>
          </View>
        )}

        {/* ─── Step 4: Notes ─── */}
        {currentStep === 4 && (
          <View className="rounded-card border-card-line bg-card p-5" style={CARD_STYLE}>
            <FormCardHeader
              icon="document-text-outline"
              title="Additional Notes"
            />

            <FormFieldLabel label="Notes" />
            <View
              className="rounded-input bg-card px-4"
              style={{
                borderWidth: 1,
                borderColor: colors.border,
                minHeight: 140,
              }}
            >
              <TextInput
                value={fields.notes}
                onChangeText={(v) => updateField("notes", v)}
                placeholder="Special habits, medical history, favorite toys..."
                placeholderTextColor={colors.textFaint}
                multiline
                textAlignVertical="top"
                className="flex-1 text-body text-text-primary"
                style={{ paddingTop: 14, paddingBottom: 14 }}
              />
            </View>
          </View>
        )}

        {/* ─── Step 3: Routine ─── */}
        {currentStep === 3 && (
          <View>
            <View className="mb-3 flex-row items-center gap-2 px-1">
              <Ionicons name="information-circle-outline" size={16} color={colors.textSecondary} />
              <Text className="flex-1 text-caption text-text-secondary">
                Optional — fill in what you know and we{"'"}ll build a care routine.
              </Text>
            </View>

            <View className="rounded-card border-card-line bg-card p-5" style={CARD_STYLE}>
              <FormCardHeader icon="time-outline" title="Daily Routine" />

              {/* Meals per day */}
              <FormFieldLabel label="Meals per day" />
              <View className="mb-5 flex-row gap-2">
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
                      className="flex-1 items-center justify-center rounded-full py-3"
                      style={{
                        backgroundColor: active ? withAlpha(colors.primary, 0.12) : colors.card,
                        borderWidth: 1,
                        borderColor: active ? withAlpha(colors.primary, 0.25) : colors.border,
                      }}
                    >
                      <Text
                        className="text-caption font-semibold"
                        style={{ color: active ? colors.primary : colors.textSecondary }}
                      >
                        {n}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* First meal time */}
              <FormFieldLabel label="First meal time" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`First meal time${routineFields.firstMealTime ? `: ${routineFields.firstMealTime}` : ""}`}
                onPress={() => setShowMealTimePicker(true)}
                className="mb-5 flex-row items-center rounded-input bg-card px-3"
                style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
              >
                <Ionicons name="time-outline" size={18} color={colors.textMuted} />
                <Text
                  className="mx-3 flex-1 text-body"
                  style={{ color: routineFields.firstMealTime ? colors.textPrimary : colors.textFaint }}
                >
                  {routineFields.firstMealTime || "Select time"}
                </Text>
              </Pressable>

              {/* Exercise / walks per day */}
              <FormFieldLabel label={fields.species === "Dog" ? "Walks per day" : "Play sessions per day"} />
              <View className="mb-1 flex-row gap-2">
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
                      className="flex-1 items-center justify-center rounded-full py-3"
                      style={{
                        backgroundColor: active ? withAlpha(colors.primary, 0.12) : colors.card,
                        borderWidth: 1,
                        borderColor: active ? withAlpha(colors.primary, 0.25) : colors.border,
                      }}
                    >
                      <Text
                        className="text-caption font-semibold"
                        style={{ color: active ? colors.primary : colors.textSecondary }}
                      >
                        {n}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Medication */}
            <View className="mt-4 rounded-card border-card-line bg-card p-5" style={CARD_STYLE}>
              <FormCardHeader icon="medkit-outline" title="Medication" />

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
                  Takes medication
                </Text>
                <View
                  className="items-center justify-center rounded-full"
                  style={{
                    width: 48,
                    height: 28,
                    backgroundColor: routineFields.takesMedication ? colors.primary : colors.border,
                  }}
                >
                  <View
                    className="rounded-full bg-card"
                    style={{
                      width: 22,
                      height: 22,
                      transform: [{ translateX: routineFields.takesMedication ? 10 : -10 }],
                    }}
                  />
                </View>
              </Pressable>

              {routineFields.takesMedication && (
                <View className="mt-4">
                  <FormFieldLabel label="Medication name" />
                  <View
                    className="mb-4 flex-row items-center rounded-input bg-card px-4"
                    style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
                  >
                    <Ionicons name="medical-outline" size={18} color={colors.textMuted} />
                    <TextInput
                      value={routineFields.medicationName}
                      onChangeText={(v) =>
                        onRoutineFieldsChange((prev) => ({ ...prev, medicationName: v }))
                      }
                      placeholder="e.g. Heartworm pill"
                      placeholderTextColor={colors.textFaint}
                      className="ml-3 flex-1 text-body text-text-primary"
                      style={{ lineHeight: undefined, paddingVertical: 0 }}
                    />
                  </View>

                  <FormFieldLabel label="Medication time" />
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setShowMedTimePicker(true)}
                    className="flex-row items-center rounded-input bg-card px-3"
                    style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
                  >
                    <Ionicons name="time-outline" size={18} color={colors.textMuted} />
                    <Text
                      className="mx-3 flex-1 text-body"
                      style={{ color: routineFields.medicationTime ? colors.textPrimary : colors.textFaint }}
                    >
                      {routineFields.medicationTime || "Select time"}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>

            {/* Grooming */}
            <View className="mt-4 rounded-card border-card-line bg-card p-5" style={CARD_STYLE}>
              <FormCardHeader icon="cut-outline" title="Grooming" />

              <FormFieldLabel label="Grooming frequency" />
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
                      className="flex-1 items-center justify-center rounded-full py-3"
                      style={{
                        backgroundColor: active ? withAlpha(colors.primary, 0.12) : colors.card,
                        borderWidth: 1,
                        borderColor: active ? withAlpha(colors.primary, 0.25) : colors.border,
                      }}
                    >
                      <Text
                        className="text-caption font-semibold"
                        style={{ color: active ? colors.primary : colors.textSecondary }}
                      >
                        {opt}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Vet visit */}
            <View className="mt-4 rounded-card border-card-line bg-card p-5" style={CARD_STYLE}>
              <FormCardHeader icon="calendar-outline" title="Vet Visit" />

              <FormFieldLabel label="Upcoming vet visit" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Vet visit date${routineFields.upcomingVetVisit ? `: ${routineFields.upcomingVetVisit}` : ""}`}
                onPress={() => setShowVetDatePicker(true)}
                className="flex-row items-center rounded-input bg-card px-3"
                style={{ borderWidth: 1, borderColor: colors.border, height: 48 }}
              >
                <Ionicons name="calendar-outline" size={18} color={colors.textMuted} />
                <Text
                  className="mx-3 flex-1 text-body"
                  style={{ color: routineFields.upcomingVetVisit ? colors.textPrimary : colors.textFaint }}
                >
                  {routineFields.upcomingVetVisit || "Select date"}
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Bottom buttons — row-reverse keeps Next pinned to the right edge */}
      <Animated.View
        className="flex-row-reverse gap-3 px-5 pb-10"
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
            style={{ height: 56 }}
          >
            <Text className="text-button font-medium text-white">
              {buttonLabel}
            </Text>
            <Ionicons name="arrow-forward" size={20} color={colors.onPrimary} />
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
                height: 56,
                paddingHorizontal: 20,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.card,
              }}
            >
              <Ionicons name="chevron-back" size={20} color={colors.textSecondary} />
              <Text className="ml-1 text-button font-medium text-text-secondary">
                Back
              </Text>
            </Pressable>
          </Animated.View>
        )}
      </Animated.View>

      {/* Birthdate picker bottom sheet */}
      <BottomSheet
        visible={showDatePicker}
        onClose={() => setShowDatePicker(false)}
      >
        <View className="px-5">
          <Text
            className="text-center font-semibold text-text-primary"
            style={{ fontSize: 17 }}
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
                className="flex-1 items-center justify-center rounded-full border border-border py-3.5"
              >
                <Text className="text-body font-medium text-text-secondary">
                  Clear
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowDatePicker(false)}
              className="flex-1 items-center justify-center rounded-full bg-primary py-3.5"
            >
              <Text className="text-body font-semibold text-white">
                Done
              </Text>
            </Pressable>
          </View>
        </View>
      </BottomSheet>

      {/* First meal time picker */}
      <BottomSheet
        visible={showMealTimePicker}
        onClose={() => setShowMealTimePicker(false)}
      >
        <View className="px-5">
          <Text className="text-center font-semibold text-text-primary" style={{ fontSize: 17 }}>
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
                className="flex-1 items-center justify-center rounded-full border border-border py-3.5"
              >
                <Text className="text-body font-medium text-text-secondary">Clear</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowMealTimePicker(false)}
              className="flex-1 items-center justify-center rounded-full bg-primary py-3.5"
            >
              <Text className="text-body font-semibold text-white">Done</Text>
            </Pressable>
          </View>
        </View>
      </BottomSheet>

      {/* Medication time picker */}
      <BottomSheet
        visible={showMedTimePicker}
        onClose={() => setShowMedTimePicker(false)}
      >
        <View className="px-5">
          <Text className="text-center font-semibold text-text-primary" style={{ fontSize: 17 }}>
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
                className="flex-1 items-center justify-center rounded-full border border-border py-3.5"
              >
                <Text className="text-body font-medium text-text-secondary">Clear</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowMedTimePicker(false)}
              className="flex-1 items-center justify-center rounded-full bg-primary py-3.5"
            >
              <Text className="text-body font-semibold text-white">Done</Text>
            </Pressable>
          </View>
        </View>
      </BottomSheet>

      {/* Vet visit date picker */}
      <BottomSheet
        visible={showVetDatePicker}
        onClose={() => setShowVetDatePicker(false)}
      >
        <View className="px-5">
          <Text className="text-center font-semibold text-text-primary" style={{ fontSize: 17 }}>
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
                className="flex-1 items-center justify-center rounded-full border border-border py-3.5"
              >
                <Text className="text-body font-medium text-text-secondary">Clear</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowVetDatePicker(false)}
              className="flex-1 items-center justify-center rounded-full bg-primary py-3.5"
            >
              <Text className="text-body font-semibold text-white">Done</Text>
            </Pressable>
          </View>
        </View>
      </BottomSheet>

      {/* Pet type picker bottom sheet */}
      <BottomSheet
        visible={showOtherSpecies}
        onClose={() => setShowOtherSpecies(false)}
        expandable
        header={
          <View className="px-5 pb-2">
            <Text
              className="text-center font-semibold text-text-primary"
              style={{ fontSize: 17 }}
            >
              Choose pet type
            </Text>

            {/* Search bar */}
            <View
              className="mt-4 flex-row items-center rounded-full bg-surface px-4"
              style={{ borderWidth: 1, borderColor: colors.border, height: 46 }}
            >
              <Ionicons name="search" size={18} color={colors.textMuted} />
              <TextInput
                value={otherSpeciesText}
                onChangeText={setOtherSpeciesText}
                placeholder="Search pet type..."
                placeholderTextColor={colors.textFaint}
                autoFocus
                autoCorrect={false}
                className="mx-3 flex-1 text-body text-text-primary"
                style={{ lineHeight: undefined, paddingVertical: 0 }}
              />
              {otherSpeciesText.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  onPress={() => setOtherSpeciesText("")}
                  className="h-6 w-6 items-center justify-center rounded-full"
                  style={{ backgroundColor: colors.border }}
                >
                  <Ionicons name="close" size={14} color={colors.textSecondary} />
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
            t.label.toLowerCase().includes(otherSpeciesText.toLowerCase().trim()),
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
                className="flex-row items-center rounded-input px-3 py-3"
                style={
                  isSelected
                    ? { backgroundColor: withAlpha(colors.primary, 0.08) }
                    : undefined
                }
              >
                <View
                  className="mr-3 items-center justify-center rounded-full"
                  style={{
                    width: 40,
                    height: 40,
                    backgroundColor: isSelected
                      ? withAlpha(colors.primary, 0.12)
                      : colors.neutralTint,
                  }}
                >
                  <MaterialCommunityIcons
                    name={icon}
                    size={22}
                    color={isSelected ? colors.primary : colors.textMuted}
                  />
                </View>
                <Text
                  className="flex-1 font-medium"
                  style={{
                    fontSize: 15,
                    color: isSelected ? colors.primary : colors.textPrimary,
                  }}
                >
                  {label}
                </Text>
                {isSelected && (
                  <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
                )}
              </Pressable>
            );
          })}

          {/* No results — allow custom entry */}
          {ALL_PET_TYPES.filter((t) =>
            t.label.toLowerCase().includes(otherSpeciesText.toLowerCase().trim()),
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
                className="flex-row items-center rounded-input px-3 py-3"
              >
                <View
                  className="mr-3 items-center justify-center rounded-full"
                  style={{ width: 40, height: 40, backgroundColor: colors.neutralTint }}
                >
                  <Ionicons name="add" size={22} color={colors.primary} />
                </View>
                <Text
                  className="flex-1 font-medium"
                  style={{ fontSize: 15, color: colors.primary }}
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
