import { Ionicons } from "@expo/vector-icons";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { PrimaryButton } from "@/components/PrimaryButton";
import { useCareActions } from "@/hooks/use-care";
import { CARE_TYPE_ICONS } from "@/server/care/types";
import type { CareType } from "@/server/care/types";

const CARE_TYPES: { value: CareType; label: string }[] = [
  { value: "feeding", label: "Feeding" },
  { value: "medication", label: "Medication" },
  { value: "exercise", label: "Exercise" },
  { value: "grooming", label: "Grooming" },
  { value: "appointment", label: "Appointment" },
  { value: "custom", label: "Custom" },
];

const REPEAT_OPTIONS = [
  { value: "daily", label: "Daily" },
  { value: "weekdays", label: "Weekdays" },
  { value: "once", label: "Once" },
] as const;

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function AddCarePlanScreen() {
  const { petId, type: preselectedType } = useLocalSearchParams<{
    petId: string;
    type?: string;
  }>();
  const { createPlan } = useCareActions();

  const [type, setType] = useState<CareType>(
    (preselectedType as CareType) || "feeding",
  );
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("08:00");
  const [repeatType, setRepeatType] = useState<"once" | "daily" | "weekdays">(
    "daily",
  );
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [saving, setSaving] = useState(false);

  const toggleWeekday = useCallback((day: number) => {
    setWeekdays((prev) =>
      prev.includes(day)
        ? prev.filter((d) => d !== day)
        : [...prev, day].sort(),
    );
  }, []);

  const handleSave = useCallback(async () => {
    if (!petId) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      Alert.alert("Title required", "Give this activity a name.");
      return;
    }
    if (!time.match(/^\d{2}:\d{2}$/)) {
      Alert.alert("Invalid time", "Enter a time in HH:MM format.");
      return;
    }
    if (repeatType === "weekdays" && weekdays.length === 0) {
      Alert.alert("Select days", "Pick at least one day of the week.");
      return;
    }

    setSaving(true);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      await createPlan({
        petId,
        type,
        title: trimmedTitle,
        description: null,
        timesOfDay: [time],
        timezone: tz,
        repeatRule: {
          type: repeatType,
          ...(repeatType === "weekdays" ? { weekdays } : {}),
        },
        startDate: todayStr(),
        extraDetails: null,
      });
      router.back();
    } catch {
      Alert.alert("Error", "Failed to create care plan. Try again.");
      setSaving(false);
    }
  }, [petId, title, time, type, repeatType, weekdays, createPlan]);

  return (
    <ScreenBackground>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "New Activity",
          headerTintColor: "#af674d",
          headerStyle: { backgroundColor: "#fefaf5" },
          headerShadowVisible: false,
        }}
      />
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1" edges={["bottom"]}>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Type Picker */}
          <View className="px-5 pt-4">
            <Text className="mb-2 text-caption font-semibold uppercase text-text-secondary">
              Type
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {CARE_TYPES.map((ct) => {
                const isActive = ct.value === type;
                const iconConfig = CARE_TYPE_ICONS[ct.value];
                return (
                  <Pressable
                    key={ct.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    onPress={() => setType(ct.value)}
                    className="flex-row items-center gap-1.5 rounded-full px-3.5 py-2"
                    style={{
                      backgroundColor: isActive ? "#FDF0ED" : "#FFFFFF",
                      borderWidth: isActive ? 1.5 : 1,
                      borderColor: isActive ? "#af674d" : "#E5E7EB",
                    }}
                  >
                    <Ionicons
                      name={iconConfig.icon as keyof typeof Ionicons.glyphMap}
                      size={16}
                      color={isActive ? "#af674d" : "#6B7280"}
                    />
                    <Text
                      className="text-caption font-semibold"
                      style={{ color: isActive ? "#af674d" : "#6B7280" }}
                    >
                      {ct.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Title */}
          <View className="px-5 pt-5">
            <Text className="mb-2 text-caption font-semibold uppercase text-text-secondary">
              Title
            </Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Breakfast, Evening walk"
              placeholderTextColor="#9CA3AF"
              maxLength={100}
              className="rounded-input bg-white px-4 py-3.5 text-body text-text-primary"
              style={{ borderWidth: 1, borderColor: "#E5E7EB" }}
            />
          </View>

          {/* Time */}
          <View className="px-5 pt-5">
            <Text className="mb-2 text-caption font-semibold uppercase text-text-secondary">
              Time
            </Text>
            <TextInput
              value={time}
              onChangeText={setTime}
              placeholder="08:00"
              placeholderTextColor="#9CA3AF"
              keyboardType="numbers-and-punctuation"
              maxLength={5}
              className="rounded-input bg-white px-4 py-3.5 text-body text-text-primary"
              style={{ borderWidth: 1, borderColor: "#E5E7EB", width: 120 }}
            />
            <Text className="mt-1 text-caption text-text-secondary">
              24-hour format (HH:MM)
            </Text>
          </View>

          {/* Repeat */}
          <View className="px-5 pt-5">
            <Text className="mb-2 text-caption font-semibold uppercase text-text-secondary">
              Repeat
            </Text>
            <View className="flex-row gap-2">
              {REPEAT_OPTIONS.map((opt) => {
                const isActive = opt.value === repeatType;
                return (
                  <Pressable
                    key={opt.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    onPress={() => setRepeatType(opt.value)}
                    className="rounded-full px-4 py-2.5"
                    style={{
                      backgroundColor: isActive ? "#af674d" : "#FFFFFF",
                      borderWidth: 1,
                      borderColor: isActive ? "#af674d" : "#E5E7EB",
                    }}
                  >
                    <Text
                      className="text-caption font-semibold"
                      style={{ color: isActive ? "#FFFFFF" : "#6B7280" }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {repeatType === "weekdays" && (
              <View className="mt-3 flex-row gap-1.5">
                {DAY_LABELS.map((label, i) => {
                  const isActive = weekdays.includes(i);
                  return (
                    <Pressable
                      key={i}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isActive }}
                      onPress={() => toggleWeekday(i)}
                      className="h-10 w-10 items-center justify-center rounded-full"
                      style={{
                        backgroundColor: isActive ? "#af674d" : "#FFFFFF",
                        borderWidth: 1,
                        borderColor: isActive ? "#af674d" : "#E5E7EB",
                      }}
                    >
                      <Text
                        className="text-caption font-semibold"
                        style={{ color: isActive ? "#FFFFFF" : "#6B7280" }}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>

        <View className="px-5 pb-6">
          <PrimaryButton
            label="Save"
            onPress={handleSave}
            loading={saving}
            disabled={!title.trim()}
            icon="checkmark"
          />
        </View>
      </SafeAreaView>
    </ScreenBackground>
  );
}
