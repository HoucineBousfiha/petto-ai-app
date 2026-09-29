import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useState } from "react";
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
import { SafeAreaView } from "react-native-safe-area-context";
import { TabSwitcher } from "@/components/TabSwitcher";
import { FormRow } from "@/components/FormRow";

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

const SPECIES_OPTIONS = ["Dog", "Cat", "Bird", "Fish", "Rabbit", "Hamster", "Reptile", "Other"];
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

  const showPicker = useCallback(
    (key: keyof PetFields, options: string[], title: string) => {
      Alert.alert(
        title,
        undefined,
        [
          ...options.map((opt) => ({
            text: opt,
            onPress: () => updateField(key, opt),
          })),
          {
            text: "Clear",
            style: "destructive" as const,
            onPress: () => updateField(key, ""),
          },
          { text: "Cancel", style: "cancel" as const },
        ],
      );
    },
    [updateField],
  );

  const showTextInput = useCallback(
    (key: keyof PetFields, title: string) => {
      Alert.prompt(
        title,
        undefined,
        (text: string) => updateField(key, text),
        "plain-text",
        fields[key],
      );
    },
    [fields, updateField],
  );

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
              onShowPicker={showPicker}
              onShowTextInput={showTextInput}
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

function FormTab({
  fields,
  onSubmit,
  onShowPicker,
  onShowTextInput,
}: {
  fields: PetFields;
  onSubmit: () => void;
  onShowPicker: (key: keyof PetFields, options: string[], title: string) => void;
  onShowTextInput: (key: keyof PetFields, title: string) => void;
}) {
  return (
    <View className="flex-1">
      <ScrollView
        className="flex-1 px-5"
        contentContainerStyle={{ paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Photo row (visual only) */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a photo"
          className="mb-3 flex-row items-center rounded-card bg-white px-4 py-3.5"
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
          <Ionicons name="chevron-forward" size={20} color="#D1D5DB" />
        </Pressable>

        <View className="gap-2">
          <FormRow
            icon="paw"
            label="Name"
            value={fields.name}
            placeholder="Required"
            onPress={() => onShowTextInput("name", "Pet Name")}
          />
          <FormRow
            icon="happy-outline"
            label="Species"
            value={fields.species}
            onPress={() => onShowPicker("species", SPECIES_OPTIONS, "Species")}
          />
          <FormRow
            icon="bonfire-outline"
            label="Breed"
            value={fields.breed}
            onPress={() => onShowTextInput("breed", "Breed")}
          />
          <FormRow
            icon="calendar-outline"
            label="Birthdate"
            value={fields.birthdate}
            onPress={() => onShowTextInput("birthdate", "Birthdate (e.g. 2022-03)")}
          />
          <FormRow
            icon="male-female-outline"
            label="Sex"
            value={fields.sex}
            onPress={() => onShowPicker("sex", SEX_OPTIONS, "Sex")}
          />
          <FormRow
            icon="scale-outline"
            label="Weight"
            value={fields.weightKg ? `${fields.weightKg} kg` : ""}
            onPress={() => onShowTextInput("weightKg", "Weight (kg)")}
          />
          <FormRow
            icon="flash-outline"
            label="Activity Level"
            value={fields.activityLevel}
            onPress={() =>
              onShowPicker("activityLevel", ACTIVITY_OPTIONS, "Activity Level")
            }
          />
          <FormRow
            icon="restaurant-outline"
            label="Diet"
            value={fields.diet}
            onPress={() => onShowTextInput("diet", "Diet")}
          />
          <FormRow
            icon="warning-outline"
            label="Allergies"
            value={fields.allergies}
            onPress={() => onShowTextInput("allergies", "Allergies")}
          />
          <FormRow
            icon="document-text-outline"
            label="Notes"
            value={fields.notes}
            onPress={() => onShowTextInput("notes", "Notes")}
          />
        </View>
      </ScrollView>

      {/* Create button */}
      <View className="px-5 pb-6 pt-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Create pet profile"
          onPress={onSubmit}
          disabled={!fields.name.trim()}
          className="h-14 items-center justify-center rounded-full bg-primary active:opacity-80"
          style={!fields.name.trim() ? { opacity: 0.5 } : undefined}
        >
          <Text className="text-button font-semibold text-white">
            Create pet profile
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
