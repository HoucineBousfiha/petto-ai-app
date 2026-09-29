import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSession } from "@clerk/expo";
import { PawBackground } from "@/components/PawBackground";
import { useApi } from "@/hooks/use-api";
import * as Crypto from "expo-crypto";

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

type ReviewField = {
  key: keyof PetFields;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
};

const REVIEW_FIELDS: ReviewField[] = [
  { key: "name", label: "Name", icon: "paw" },
  { key: "species", label: "Species", icon: "happy-outline" },
  { key: "breed", label: "Breed", icon: "bonfire-outline" },
  { key: "birthdate", label: "Birthdate", icon: "calendar-outline" },
  { key: "sex", label: "Sex", icon: "male-female-outline" },
  { key: "weightKg", label: "Weight", icon: "scale-outline" },
  { key: "activityLevel", label: "Activity Level", icon: "flash-outline" },
  { key: "diet", label: "Diet", icon: "restaurant-outline" },
  { key: "allergies", label: "Allergies", icon: "warning-outline" },
  { key: "notes", label: "Notes", icon: "document-text-outline" },
];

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

export default function ReviewScreen() {
  const params = useLocalSearchParams<{
    fields?: string;
    description?: string;
    fromAi: string;
  }>();
  const { apiFetch } = useApi();
  const { session } = useSession();
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const didFetch = useRef(false);

  const fromAi = params.fromAi === "true";

  let initialFields = EMPTY_FIELDS;
  if (params.fields) {
    try {
      initialFields = JSON.parse(params.fields);
    } catch (e) {
      console.error("[Review] Failed to parse fields param:", e);
    }
  }

  const [fields, setFields] = useState<PetFields>(initialFields);

  useEffect(() => {
    if (!fromAi || !params.description || didFetch.current) return;
    didFetch.current = true;

    let cancelled = false;
    let pollTimer: ReturnType<typeof setTimeout>;

    const run = async () => {
      console.log("[Review] Starting AI parse for:", params.description?.slice(0, 50));
      setAiLoading(true);
      setAiError(null);

      try {
        const token = await session?.getToken();
        if (!token) {
          setAiError("Not authenticated. Please sign in again.");
          setAiLoading(false);
          return;
        }

        const headers = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        };

        const submitRes = await fetch("/api/pets/ai-parse", {
          method: "POST",
          headers,
          body: JSON.stringify({ description: params.description }),
        });

        if (!submitRes.ok) {
          const err = await submitRes.json().catch(() => ({}));
          throw new Error((err as Record<string, string>).error || `Submit failed (${submitRes.status})`);
        }

        const { jobId } = (await submitRes.json()) as { jobId: string };
        console.log("[Review] Job submitted:", jobId);

        const poll = async () => {
          if (cancelled) return;

          try {
            const freshToken = await session?.getToken();
            const pollRes = await fetch(`/api/pets/ai-parse/${jobId}`, {
              headers: {
                Authorization: `Bearer ${freshToken}`,
              },
            });

            if (!pollRes.ok) throw new Error(`Poll failed (${pollRes.status})`);

            const job = (await pollRes.json()) as {
              status: string;
              result: Record<string, unknown> | null;
              errorMessage: string | null;
            };

            console.log("[Review] Poll result:", job.status);

            if (job.status === "completed" && job.result) {
              setFields(mapAiResult(job.result));
              setAiLoading(false);
              return;
            }

            if (job.status === "failed") {
              throw new Error(job.errorMessage || "AI processing failed");
            }

            pollTimer = setTimeout(poll, 1500);
          } catch (err) {
            if (cancelled) return;
            const message = err instanceof Error ? err.message : "Unknown error";
            console.error("[Review] Poll error:", message);
            setAiError(message);
            setAiLoading(false);
          }
        };

        pollTimer = setTimeout(poll, 2000);
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : "Unknown error";
        console.error("[Review] AI parse failed:", message);
        setAiError(message);
        setAiLoading(false);
      }
    };

    void run();

    return () => {
      cancelled = true;
      clearTimeout(pollTimer);
    };
  }, [fromAi, params.description, session]);

  const updateField = useCallback(
    (key: keyof PetFields, value: string) => {
      setFields((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const handleEdit = useCallback(
    (key: keyof PetFields, label: string) => {
      Alert.prompt(
        `Edit ${label}`,
        undefined,
        (text: string) => updateField(key, text),
        "plain-text",
        fields[key],
      );
    },
    [fields, updateField],
  );

  const handleConfirm = useCallback(async () => {
    if (!fields.name.trim()) {
      Alert.alert("Name required", "Please give your pet a name.");
      return;
    }

    setSaving(true);
    try {
      const idempotencyKey = Crypto.randomUUID();
      const payload: Record<string, unknown> = {
        name: fields.name.trim(),
        idempotencyKey,
      };

      if (fields.species) payload.species = fields.species;
      if (fields.breed) payload.breed = fields.breed;
      if (fields.birthdate) payload.birthdate = fields.birthdate;
      if (fields.sex) payload.sex = fields.sex;
      if (fields.weightKg) payload.weightKg = parseFloat(fields.weightKg) || null;
      if (fields.activityLevel) payload.activityLevel = fields.activityLevel;
      if (fields.diet) payload.diet = fields.diet;
      if (fields.allergies) payload.allergies = fields.allergies;
      if (fields.notes) payload.notes = fields.notes;
      if (fields.aiSummary) payload.aiSummary = fields.aiSummary;

      const { pet } = await apiFetch("/api/pets", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      router.replace("/(tabs)");
    } catch (err) {
      console.error("[Review] Save pet failed:", err);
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
  }, [fields, apiFetch]);

  if (aiLoading) {
    return (
      <View className="flex-1 bg-background">
        <StatusBar style="dark" />
        <PawBackground />
        <SafeAreaView className="flex-1 items-center justify-center px-8" edges={["top"]}>
          <View
            className="items-center rounded-3xl p-10"
            style={{ backgroundColor: "rgba(255,255,255,0.8)" }}
          >
            <Ionicons name="sparkles" size={40} color="#D97757" />
            <Text className="mt-4 text-h3 font-semibold text-text-primary">
              Understanding your pet...
            </Text>
            <Text className="mt-2 text-center text-body text-text-secondary">
              {"We're reading your description and pulling out the important details."}
            </Text>
            <ActivityIndicator
              size="large"
              color="#D97757"
              style={{ marginTop: 24 }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              onPress={() => router.back()}
              className="mt-6"
            >
              <Text className="text-body font-medium text-text-secondary">
                Cancel
              </Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  if (aiError) {
    return (
      <View className="flex-1 bg-background">
        <StatusBar style="dark" />
        <PawBackground />
        <SafeAreaView className="flex-1 items-center justify-center px-8" edges={["top"]}>
          <View
            className="items-center rounded-3xl p-10"
            style={{ backgroundColor: "rgba(255,255,255,0.9)" }}
          >
            <Ionicons name="alert-circle" size={40} color="#E36A5A" />
            <Text className="mt-4 text-h3 font-semibold text-text-primary">
              Something went wrong
            </Text>
            <Text className="mt-2 text-center text-body text-text-secondary">
              {aiError}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back and try again"
              onPress={() => router.back()}
              className="mt-6 rounded-full bg-primary px-8 py-3"
            >
              <Text className="text-button font-medium text-white">
                Go back
              </Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <StatusBar style="dark" />
      <PawBackground />
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Header */}
        <View className="flex-row items-center px-5 pb-4 pt-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            className="h-10 w-10 items-center justify-center"
          >
            <Ionicons name="chevron-back" size={24} color="#1F2937" />
          </Pressable>
          <Text className="flex-1 text-center text-h2 font-bold text-text-primary">
            Review
          </Text>
          <View className="h-10 w-10" />
        </View>

        {fromAi && (
          <View className="mx-5 mb-4 flex-row items-center gap-2 rounded-2xl bg-white px-4 py-3" style={{ shadowColor: "#000", shadowOpacity: 0.04, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } }}>
            <Ionicons name="sparkles" size={20} color="#D97757" />
            <Text className="flex-1 text-caption text-text-secondary">
              We understood these details from your description. Tap any field
              to correct it.
            </Text>
          </View>
        )}

        {fields.aiSummary ? (
          <View className="mx-5 mb-4 rounded-2xl px-4 py-3" style={{ backgroundColor: "rgba(217, 119, 87, 0.05)" }}>
            <Text className="text-body italic text-text-primary">
              {`"${fields.aiSummary}"`}
            </Text>
          </View>
        ) : null}

        <ScrollView
          className="flex-1 px-5"
          contentContainerStyle={{ paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
        >
          <View className="gap-2">
            {REVIEW_FIELDS.map(({ key, label, icon }) => {
              const value = fields[key];
              const display =
                key === "weightKg" && value ? `${value} kg` : value;

              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${label}: ${display || "Not set"}`}
                  onPress={() => handleEdit(key, label)}
                  className="flex-row items-center rounded-card bg-white px-4 py-3.5"
                >
                  <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-surface">
                    <Ionicons name={icon} size={20} color="#6B7280" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-caption text-text-secondary">
                      {label}
                    </Text>
                    <Text
                      className={`text-body ${display ? "text-text-primary" : "text-text-secondary"}`}
                      numberOfLines={2}
                    >
                      {display || "Not set"}
                    </Text>
                  </View>
                  <Ionicons name="create-outline" size={18} color="#D1D5DB" />
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        {/* Confirm button */}
        <View className="px-5 pb-6 pt-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Confirm and create pet"
            onPress={handleConfirm}
            disabled={saving}
            className="h-14 flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
            style={saving ? { opacity: 0.6 } : undefined}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="checkmark-circle" size={22} color="#FFFFFF" />
                <Text className="text-button font-semibold text-white">
                  Looks good, create {fields.name || "pet"}
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}
