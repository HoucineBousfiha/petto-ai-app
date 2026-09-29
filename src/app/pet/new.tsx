import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useMemo, useState } from "react";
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
import type { KeyboardTypeOptions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BottomSheet } from "@/components/BottomSheet";
import { TabSwitcher } from "@/components/TabSwitcher";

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

const TABS = [
  { key: "describe", label: "Describe", icon: "chatbubble-ellipses-outline" as const },
  { key: "form", label: "Form", icon: "document-text-outline" as const },
];

type SpeciesOption = {
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
};

const SPECIES_OPTIONS: SpeciesOption[] = [
  { label: "Dog", icon: "dog" },
  { label: "Cat", icon: "cat" },
  { label: "Bird", icon: "bird" },
  { label: "Fish", icon: "fish" },
  { label: "Rabbit", icon: "rabbit" },
  { label: "Hamster", icon: "paw" },
  { label: "Reptile", icon: "turtle" },
  { label: "Other", icon: "help-circle-outline" },
];
const SEX_OPTIONS = ["Male", "Female"];
const ACTIVITY_OPTIONS = ["Low", "Moderate", "High"];

export default function NewPetScreen() {
  const [activeTab, setActiveTab] = useState("describe");
  const [description, setDescription] = useState("");
  const [fields, setFields] = useState<PetFields>(EMPTY_FIELDS);

  const handleAiSubmit = useCallback(() => {
    if (!description.trim() || description.trim().length < 5) {
      Alert.alert("Tell us more", "Please describe your pet in a bit more detail.");
      return;
    }
    router.push({
      pathname: "/pet/review",
      params: { description: description.trim(), fromAi: "true" },
    });
  }, [description]);

  const handleFormSubmit = useCallback(() => {
    if (!fields.name.trim()) {
      Alert.alert("Name required", "Please give your pet a name.");
      return;
    }
    router.push({
      pathname: "/pet/review",
      params: {
        fields: JSON.stringify(fields),
        fromAi: "false",
      },
    });
  }, [fields]);

  const updateField = useCallback((key: keyof PetFields, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  }, []);

  return (
    <View className="flex-1 bg-background-warm">
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1" edges={["top"]}>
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
              <Ionicons name="chevron-back" size={24} color="#1F2937" />
            </Pressable>
            <Text className="flex-1 text-center text-h2 font-bold text-text-primary">
              Add a pet
            </Text>
            <View className="h-10 w-10" />
          </View>

          {/* Tab Switcher */}
          <View className="px-5 pb-6">
            <TabSwitcher
              tabs={TABS}
              activeTab={activeTab}
              onTabChange={setActiveTab}
            />
          </View>

          {activeTab === "describe" ? (
            <DescribeTab
              description={description}
              onDescriptionChange={setDescription}
              onSubmit={handleAiSubmit}
            />
          ) : (
            <FormTab
              fields={fields}
              onSubmit={handleFormSubmit}
              updateField={updateField}
            />
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

function DescribeTab({
  description,
  onDescriptionChange,
  onSubmit,
}: {
  description: string;
  onDescriptionChange: (text: string) => void;
  onSubmit: () => void;
}) {
  return (
    <View className="flex-1 px-5 pb-10">
      {/* Text input area */}
      <View
        className="rounded-3xl px-4 pb-3 pt-1"
        style={{
          backgroundColor: "#FFFCFA",
          borderWidth: 1,
          borderColor: "#E5E7EB",
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.04,
          shadowRadius: 3,
          elevation: 1,
        }}
      >
        <TextInput
          multiline
          maxLength={500}
          placeholder="e.g. Max, 4 year old golden retriever, eats twice a day, walks after work"
          placeholderTextColor="#9CA3AF"
          value={description}
          onChangeText={onDescriptionChange}
          accessibilityLabel="Describe your pet"
          scrollEnabled
          className="min-h-[140px]"
          style={{
            textAlignVertical: "top",
            fontSize: 21,
            lineHeight: 33,
            letterSpacing: 0.3,
            color: "#585E6A",
            fontWeight: "500",
            maxHeight: 200,
          }}
        />
        <Text className="mt-3 self-end text-caption font-medium" style={{ color: "#9CA3AF" }}>
          {description.length}/500
        </Text>
      </View>

      {/* Photo placeholder */}
      <View className="flex-1 items-center justify-center">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a photo"
          className="items-center justify-center"
          style={{
            width: 180,
            height: 180,
            borderRadius: 90,
            borderWidth: 2,
            borderStyle: "dashed",
            borderColor: "#9CA3AF",
          }}
        >
          <Ionicons name="camera-outline" size={44} color="#6B7280" />
          <Text
            className="mt-2"
            style={{ fontSize: 14, color: "#6B7280" }}
          >
            Add a photo
          </Text>
        </Pressable>
      </View>

      {/* Continue button */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Continue"
        onPress={onSubmit}
        disabled={!description.trim()}
        className="flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
        style={[
          { height: 56 },
          !description.trim() ? { opacity: 0.5 } : undefined,
        ]}
      >
        <Text className="text-button font-medium text-white">
          Continue
        </Text>
        <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

function SectionHeader({
  title,
  icon,
}: {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View className="mb-3 mt-5 flex-row items-center gap-2">
      <View
        className="h-7 w-7 items-center justify-center rounded-full"
        style={{ backgroundColor: "rgba(175,103,77,0.12)" }}
      >
        <Ionicons name={icon} size={14} color="#af674d" />
      </View>
      <Text
        className="font-semibold"
        style={{ fontSize: 14, color: "#3D3024", letterSpacing: 0.3 }}
      >
        {title}
      </Text>
    </View>
  );
}

function FieldLabel({
  label,
  required,
}: {
  label: string;
  required?: boolean;
}) {
  return (
    <Text className="mb-1.5 text-caption font-medium text-text-secondary">
      {label}
      {required && <Text className="text-primary"> *</Text>}
    </Text>
  );
}

function InlineInput({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  suffix,
  multiline,
  required,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  suffix?: string;
  multiline?: boolean;
  required?: boolean;
}) {
  return (
    <View className="flex-1">
      <FieldLabel label={label} required={required} />
      <View
        className="flex-row items-center rounded-input bg-white px-4"
        style={{
          borderWidth: 1,
          borderColor: "#E5E7EB",
          minHeight: multiline ? 80 : 48,
        }}
      >
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#C0C4CC"
          keyboardType={keyboardType}
          multiline={multiline}
          textAlignVertical={multiline ? "top" : "center"}
          className="flex-1 text-body text-text-primary"
          style={multiline ? { paddingTop: 12, paddingBottom: 12 } : undefined}
        />
        {suffix ? (
          <Text className="ml-2 text-body text-text-secondary">{suffix}</Text>
        ) : null}
      </View>
    </View>
  );
}

function ChipSelector({
  options,
  selected,
  onSelect,
}: {
  options: string[];
  selected: string;
  onSelect: (value: string) => void;
}) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {options.map((opt) => {
        const active = selected === opt;
        return (
          <Pressable
            key={opt}
            accessibilityRole="button"
            accessibilityLabel={opt}
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(active ? "" : opt)}
            className="rounded-full px-4 py-2.5"
            style={{
              backgroundColor: active ? "#af674d" : "#FFFFFF",
              borderWidth: 1,
              borderColor: active ? "#af674d" : "#E5E7EB",
            }}
          >
            <Text
              className="text-caption font-medium"
              style={{ color: active ? "#FFFFFF" : "#6B7280" }}
            >
              {opt}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const PREDEFINED_SPECIES = new Set(
  SPECIES_OPTIONS.filter((o) => o.label !== "Other").map((o) => o.label),
);

function SpeciesSelector({
  options,
  selected,
  onSelect,
}: {
  options: SpeciesOption[];
  selected: string;
  onSelect: (value: string) => void;
}) {
  const isCustom = !!selected && !PREDEFINED_SPECIES.has(selected);

  return (
    <View className="flex-row flex-wrap gap-2">
      {options.map(({ label, icon }) => {
        const active =
          label === "Other" ? isCustom : selected === label;
        return (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(active ? "" : label)}
            className="flex-row items-center gap-1.5 rounded-full px-4 py-2.5"
            style={{
              backgroundColor: active ? "#af674d" : "#FFFFFF",
              borderWidth: 1,
              borderColor: active ? "#af674d" : "#E5E7EB",
            }}
          >
            <MaterialCommunityIcons
              name={icon}
              size={17}
              color={active ? "#FFFFFF" : "#9CA3AF"}
            />
            <Text
              className="text-caption font-medium"
              style={{ color: active ? "#FFFFFF" : "#6B7280" }}
            >
              {label === "Other" && isCustom ? selected : label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function FormTab({
  fields,
  onSubmit,
  updateField,
}: {
  fields: PetFields;
  onSubmit: () => void;
  updateField: (key: keyof PetFields, value: string) => void;
}) {
  const [showDatePicker, setShowDatePicker] = useState(false);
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

  return (
    <View className="flex-1">
      <ScrollView
        className="flex-1 px-5"
        contentContainerStyle={{ paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Photo */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a photo"
          className="mb-2 flex-row items-center rounded-card bg-white px-4 py-3.5"
          style={{ borderWidth: 1, borderColor: "#E5E7EB" }}
        >
          <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-surface">
            <Ionicons name="camera-outline" size={20} color="#6B7280" />
          </View>
          <View className="flex-1">
            <Text className="text-body font-medium text-text-primary">
              Add a photo
            </Text>
            <Text className="text-caption text-text-secondary">
              Tap to upload or take a photo
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#D1D5DB" />
        </Pressable>

        {/* ─── Name ─── */}
        <SectionHeader title="Pet's name" icon="paw-outline" />
        <InlineInput
          label="Name"
          value={fields.name}
          onChangeText={(v) => updateField("name", v)}
          placeholder="What's your pet called?"
          required
        />

        {/* ─── Type & Breed ─── */}
        <SectionHeader title="Type & Breed" icon="happy-outline" />
        <FieldLabel label="Species" />
        <SpeciesSelector
          options={SPECIES_OPTIONS}
          selected={fields.species}
          onSelect={(v) => {
            if (v === "Other") {
              const isCustom = !!fields.species && !PREDEFINED_SPECIES.has(fields.species);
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
        <View className="mt-3">
          <InlineInput
            label="Breed"
            value={fields.breed}
            onChangeText={(v) => updateField("breed", v)}
            placeholder="e.g. Golden Retriever"
          />
        </View>

        {/* ─── Details ─── */}
        <SectionHeader title="Details" icon="information-circle-outline" />
        <View className="flex-row gap-3">
          <View className="flex-1">
            <FieldLabel label="Sex" />
            <ChipSelector
              options={SEX_OPTIONS}
              selected={fields.sex}
              onSelect={(v) => updateField("sex", v)}
            />
          </View>
          <InlineInput
            label="Weight"
            value={fields.weightKg}
            onChangeText={(v) => {
              const filtered = v.replace(/[^0-9.]/g, "");
              if ((filtered.match(/\./g) || []).length <= 1) {
                updateField("weightKg", filtered);
              }
            }}
            placeholder="0.0"
            keyboardType="decimal-pad"
            suffix="kg"
          />
        </View>

        <View className="mt-3 flex-row gap-3">
          <View className="flex-1">
            <FieldLabel label="Birthdate" />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Select birthdate${fields.birthdate ? `: ${fields.birthdate}` : ""}`}
              onPress={() => setShowDatePicker(true)}
              className="flex-row items-center rounded-input bg-white px-4"
              style={{ borderWidth: 1, borderColor: "#E5E7EB", height: 48 }}
            >
              <Text
                className="flex-1 text-body"
                style={{ color: fields.birthdate ? "#1F2937" : "#C0C4CC" }}
              >
                {fields.birthdate || "Select date"}
              </Text>
              <Ionicons name="calendar-outline" size={20} color="#af674d" />
            </Pressable>
          </View>
          <View className="flex-1">
            <FieldLabel label="Activity" />
            <ChipSelector
              options={ACTIVITY_OPTIONS}
              selected={fields.activityLevel}
              onSelect={(v) => updateField("activityLevel", v)}
            />
          </View>
        </View>

        {/* ─── Health & Care ─── */}
        <SectionHeader title="Health & Care" icon="medkit-outline" />
        <View className="gap-3">
          <InlineInput
            label="Diet"
            value={fields.diet}
            onChangeText={(v) => updateField("diet", v)}
            placeholder="e.g. Dry food twice a day"
          />
          <InlineInput
            label="Allergies"
            value={fields.allergies}
            onChangeText={(v) => updateField("allergies", v)}
            placeholder="e.g. Chicken, pollen"
          />
          <InlineInput
            label="Notes"
            value={fields.notes}
            onChangeText={(v) => updateField("notes", v)}
            placeholder="Anything else we should know?"
            multiline
          />
        </View>
      </ScrollView>

      {/* Create button */}
      <View className="px-5 pb-10">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Create pet profile"
          onPress={onSubmit}
          disabled={!fields.name.trim()}
          className="flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
          style={[
            { height: 56 },
            !fields.name.trim() ? { opacity: 0.5 } : undefined,
          ]}
        >
          <Text className="text-button font-medium text-white">
            Create pet profile
          </Text>
          <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
        </Pressable>
      </View>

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

      {/* Other species bottom sheet */}
      <BottomSheet
        visible={showOtherSpecies}
        onClose={() => setShowOtherSpecies(false)}
      >
        <View className="px-5">
          <Text
            className="text-center font-semibold text-text-primary"
            style={{ fontSize: 17 }}
          >
            What type of pet?
          </Text>
          <View
            className="mt-4 flex-row items-center rounded-input bg-surface px-4"
            style={{ borderWidth: 1, borderColor: "#E5E7EB", height: 48 }}
          >
            <TextInput
              value={otherSpeciesText}
              onChangeText={setOtherSpeciesText}
              placeholder="e.g. Guinea pig, Ferret..."
              placeholderTextColor="#C0C4CC"
              autoFocus
              returnKeyType="done"
              onSubmitEditing={() => {
                if (otherSpeciesText.trim()) {
                  updateField("species", otherSpeciesText.trim());
                  setShowOtherSpecies(false);
                }
              }}
              className="flex-1 text-body text-text-primary"
            />
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={!otherSpeciesText.trim()}
            onPress={() => {
              updateField("species", otherSpeciesText.trim());
              setShowOtherSpecies(false);
            }}
            className="mt-4 items-center justify-center rounded-full bg-primary py-3.5"
            style={!otherSpeciesText.trim() ? { opacity: 0.5 } : undefined}
          >
            <Text className="text-body font-semibold text-white">
              Confirm
            </Text>
          </Pressable>
        </View>
      </BottomSheet>
    </View>
  );
}
