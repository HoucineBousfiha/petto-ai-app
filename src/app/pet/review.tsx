import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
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

const aiIllustration = require("../../../design/loading-screen-illustration.png");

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

type BgItem = {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
};

const SHAPES: (BgItem & { size: number; opacity: number })[] = [
  { top: 30, right: -20, size: 120, opacity: 0.18 },
  { top: 200, left: -30, size: 90, opacity: 0.12 },
  { bottom: 220, right: 10, size: 100, opacity: 0.15 },
  { bottom: 60, left: -15, size: 110, opacity: 0.14 },
  { top: 420, right: -10, size: 80, opacity: 0.1 },
];

const SPARKLES: (BgItem & { size: number; opacity: number; rotate: string })[] = [
  { top: 60, left: 30, size: 18, opacity: 0.25, rotate: "15deg" },
  { top: 120, right: 40, size: 14, opacity: 0.18, rotate: "-10deg" },
  { top: 280, left: 15, size: 12, opacity: 0.15, rotate: "30deg" },
  { top: 350, right: 25, size: 16, opacity: 0.22, rotate: "5deg" },
  { bottom: 260, left: 45, size: 14, opacity: 0.18, rotate: "-20deg" },
  { bottom: 180, right: 20, size: 10, opacity: 0.14, rotate: "40deg" },
  { bottom: 80, left: 20, size: 16, opacity: 0.2, rotate: "-5deg" },
  { top: 500, right: 50, size: 12, opacity: 0.16, rotate: "25deg" },
];

function SparkleBackground() {
  return (
    <View className="absolute inset-0" pointerEvents="none">
      {SHAPES.map((sh, i) => (
        <View
          key={`shape-${i}`}
          style={{
            position: "absolute",
            top: sh.top,
            bottom: sh.bottom,
            left: sh.left,
            right: sh.right,
            width: sh.size,
            height: sh.size,
            borderRadius: sh.size / 2,
            backgroundColor: "#F0C9B8",
            opacity: sh.opacity,
          }}
        />
      ))}
      {SPARKLES.map((s, i) => (
        <View
          key={`sparkle-${i}`}
          style={{
            position: "absolute",
            top: s.top,
            bottom: s.bottom,
            left: s.left,
            right: s.right,
            transform: [{ rotate: s.rotate }],
          }}
        >
          <Ionicons name="sparkles" size={s.size} color="#af674d" style={{ opacity: s.opacity }} />
        </View>
      ))}
    </View>
  );
}

const DOT_COUNT = 3;
const DOT_CYCLE_MS = 600;

function AiLoadingScreen({ onCancel }: { onCancel: () => void }) {
  const [dotAnims] = useState(() =>
    Array.from({ length: DOT_COUNT }, () => new Animated.Value(0)),
  );

  useEffect(() => {
    let step = 0;
    const advance = () => {
      dotAnims.forEach((anim, i) => {
        Animated.timing(anim, {
          toValue: i === step ? 1 : 0,
          duration: 300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }).start();
      });
      step = (step + 1) % DOT_COUNT;
    };
    advance();
    const interval = setInterval(advance, DOT_CYCLE_MS);
    return () => clearInterval(interval);
  }, [dotAnims]);

  return (
    <View className="flex-1 bg-background-warm">
      <StatusBar style="dark" />
      <SparkleBackground />
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <View className="flex-1 items-center justify-center px-8">
          {/* Illustration */}
          <Image
            source={aiIllustration}
            resizeMode="contain"
            accessibilityLabel="AI robot analyzing pet information"
            style={{ width: 390, height: 390, marginRight: 20 }}
          />

          {/* Heading */}
          <Text
            className="mt-6 text-center font-semibold"
            style={{ fontSize: 30, lineHeight: 40, letterSpacing: 0.5, color: "#3D3024" }}
          >
            Understanding{"\n"}your pet...
          </Text>

          {/* Subtitle */}
          <Text
            className="mt-4 text-center"
            style={{ fontSize: 16, lineHeight: 24, maxWidth: 300, color: "#A0917F" }}
          >
            Our AI is extracting the important{"\n"}information from your
            description.
          </Text>

          {/* Dot indicators */}
          <View className="mt-8 flex-row items-center gap-3">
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
                <Animated.View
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
        </View>

        {/* Cancel */}
        <View className="items-center pb-6">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel"
            onPress={onCancel}
            className="rounded-full border border-primary-light bg-primary-light px-10 py-3.5 active:opacity-80"
          >
            <Text className="text-button font-semibold text-primary">
              Cancel
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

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
    return <AiLoadingScreen onCancel={() => router.back()} />;
  }

  if (aiError) {
    return (
      <View className="flex-1 bg-background-warm">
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
    <View className="flex-1 bg-background-warm">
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
            <Ionicons name="sparkles" size={20} color="#af674d" />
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
        <View className="px-5 pb-10">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Confirm and create pet"
            onPress={handleConfirm}
            disabled={saving}
            className="flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
            style={[
              { height: 56 },
              saving ? { opacity: 0.5 } : undefined,
            ]}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Text className="text-button font-medium text-white">
                  Looks good, create {fields.name || "pet"}
                </Text>
                <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
              </>
            )}
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}
