import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSession } from "@clerk/expo";
import { getPetImageUrl, getBlurPlaceholder } from "@/utils/imagekit";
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
          <Image
            source={aiIllustration}
            resizeMode="contain"
            accessibilityLabel="AI robot analyzing pet information"
            style={{ width: 390, height: 390, marginRight: 20 }}
          />
          <Text
            className="mt-6 text-center font-semibold"
            style={{ fontSize: 30, lineHeight: 40, letterSpacing: 0.5, color: "#3D3024" }}
          >
            Understanding{"\n"}your pet...
          </Text>
          <Text
            className="mt-4 text-center"
            style={{ fontSize: 16, lineHeight: 24, maxWidth: 300, color: "#A0917F" }}
          >
            Our AI is extracting the important{"\n"}information from your
            description.
          </Text>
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

const CARD_STYLE = {
  borderWidth: 1,
  borderColor: "#F0EDE8",
  shadowColor: "#000",
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.04,
  shadowRadius: 8,
  elevation: 2,
} as const;

type QuickInfoItem = {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
};

function QuickInfoCard({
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
      className="flex-1 flex-row items-center rounded-card bg-white px-3 py-4"
      style={CARD_STYLE}
    >
      <View
        className="mr-3 h-10 w-10 items-center justify-center rounded-full"
        style={{ backgroundColor: "#F6F4EE" }}
      >
        <Ionicons name={item.icon} size={20} color="#6B7280" />
      </View>
      <View className="flex-1">
        {editing ? (
          <TextInput
            value={editValue}
            onChangeText={onChangeText}
            placeholder={item.label}
            placeholderTextColor="#C0C4CC"
            className="text-body font-bold text-text-primary"
            style={{ lineHeight: undefined, paddingVertical: 0, minHeight: 22 }}
          />
        ) : (
          <Text className="text-body font-bold text-text-primary" numberOfLines={1}>
            {item.value || "—"}
          </Text>
        )}
        <Text className="text-caption text-text-secondary">{item.label}</Text>
      </View>
    </View>
  );
}

function DetailCard({
  icon,
  iconName,
  label,
  value,
  editing,
  editValue,
  onChangeText,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  iconName?: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  value: string;
  editing: boolean;
  editValue: string;
  onChangeText: (text: string) => void;
}) {
  return (
    <View
      className="flex-row items-center rounded-card bg-white px-4 py-4"
      style={CARD_STYLE}
    >
      <View
        className="mr-3 h-10 w-10 items-center justify-center rounded-full"
        style={{ backgroundColor: "#F6F4EE" }}
      >
        {iconName ? (
          <MaterialCommunityIcons name={iconName} size={20} color="#6B7280" />
        ) : (
          <Ionicons name={icon} size={20} color="#6B7280" />
        )}
      </View>
      <View className="flex-1">
        <Text className="text-body font-bold text-text-primary">{label}</Text>
        {editing ? (
          <TextInput
            value={editValue}
            onChangeText={onChangeText}
            placeholder={`Add ${label.toLowerCase()}...`}
            placeholderTextColor="#C0C4CC"
            multiline
            className="mt-0.5 text-caption text-text-secondary"
            style={{ lineHeight: 18, paddingVertical: 0, minHeight: 18 }}
          />
        ) : (
          <Text className="mt-0.5 text-caption text-text-secondary" numberOfLines={2}>
            {value || "Not set"}
          </Text>
        )}
      </View>
      {!editing && (
        <Ionicons name="chevron-forward" size={18} color="#D1D5DB" />
      )}
    </View>
  );
}

export default function ReviewScreen() {
  const params = useLocalSearchParams<{
    fields?: string;
    description?: string;
    fromAi: string;
    photoFileId?: string;
    photoUrl?: string;
  }>();
  const { apiFetch } = useApi();
  const { session } = useSession();
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const fieldsSnapshot = useRef<PetFields | null>(null);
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
            setAiError(message);
            setAiLoading(false);
          }
        };

        pollTimer = setTimeout(poll, 2000);
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : "Unknown error";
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

  const updateField = useCallback((key: keyof PetFields, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleFinishEditing = useCallback(() => {
    setEditing(false);
    const prev = fieldsSnapshot.current;
    const changed = prev != null && (Object.keys(prev) as (keyof PetFields)[]).some(
      (k) => prev[k] !== fields[k],
    );
    if (!changed) return;

    setToastVisible(true);
    Animated.sequence([
      Animated.timing(toastOpacity, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.delay(2000),
      Animated.timing(toastOpacity, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start(() => setToastVisible(false));
  }, [toastOpacity, fields]);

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
      if (params.photoFileId) payload.photoFileId = params.photoFileId;
      if (params.photoUrl) payload.photoUrl = params.photoUrl;

      await apiFetch("/api/pets", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      router.replace({
        pathname: "/pet/done",
        params: {
          name: fields.name.trim(),
          ...(params.photoUrl ? { photoUrl: params.photoUrl } : {}),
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
  }, [fields, apiFetch, params.photoFileId, params.photoUrl]);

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
        icon: "paw-outline" as const,
      },
      {
        label: "Activity level",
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

  if (aiLoading) {
    return <AiLoadingScreen onCancel={() => router.back()} />;
  }

  if (aiError) {
    return (
      <View className="flex-1 bg-background-warm">
        <StatusBar style="dark" />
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

  const petName = fields.name || "your pet";

  return (
    <View className="flex-1 bg-background-warm">
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1" edges={["top"]}>
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {/* Header */}
          <View className="flex-row items-center px-5 pb-2 pt-2">
            {editing ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Reset changes"
                onPress={() => {
                  if (fieldsSnapshot.current) {
                    setFields({ ...fieldsSnapshot.current });
                  }
                }}
                className="h-10 w-10 items-center justify-center"
              >
                <Ionicons name="refresh-outline" size={22} color="#6B7280" />
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Go back"
                onPress={() => router.back()}
                className="h-10 w-10 items-center justify-center"
              >
                <Ionicons name="chevron-back" size={24} color="#1F2937" />
              </Pressable>
            )}
            <Text className="flex-1 text-center text-h2 font-bold text-text-primary">
              {editing ? "Edit details" : `Meet ${petName}`}
            </Text>
            {editing ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save edits"
                onPress={handleFinishEditing}
                className="h-10 w-10 items-center justify-center rounded-full"
                style={{ backgroundColor: "rgba(107,143,113,0.12)" }}
              >
                <Ionicons name="checkmark" size={22} color="#6B8F71" />
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Edit details"
                onPress={() => {
                  fieldsSnapshot.current = { ...fields };
                  setEditing(true);
                }}
                className="h-10 w-10 items-center justify-center"
              >
                <Ionicons name="create-outline" size={22} color="#af674d" />
              </Pressable>
            )}
          </View>

          <ScrollView
            className="flex-1"
            contentContainerStyle={{ paddingBottom: 24 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Pet Photo */}
            <View className="items-center pt-4 pb-5">
              <View
                className="items-center justify-center overflow-hidden rounded-full"
                style={{
                  width: 140,
                  height: 140,
                  borderWidth: 3,
                  borderColor: params.photoUrl ? "#F0C9B8" : "#E5E7EB",
                  backgroundColor: "#F6F4EE",
                }}
              >
                {params.photoUrl ? (
                  <ImageWithSkeleton
                    source={{ uri: getPetImageUrl(params.photoUrl, "avatar")! }}
                    placeholder={getBlurPlaceholder(params.photoUrl)}
                    contentFit="cover"
                    style={{ width: 134, height: 134, borderRadius: 67 }}
                  />
                ) : (
                  <Ionicons name="paw" size={56} color="#af674d" />
                )}
              </View>
              {editing && (
                <View
                  className="absolute items-center justify-center rounded-full"
                  style={{
                    width: 36,
                    height: 36,
                    backgroundColor: "#6B7280",
                    bottom: 20,
                    right: "35%",
                  }}
                >
                  <Ionicons name="pencil" size={16} color="#FFFFFF" />
                </View>
              )}
            </View>

            {/* Quick Info Grid — 2×2 */}
            <View className="gap-3 px-5">
              <View className="flex-row gap-3">
                <QuickInfoCard
                  item={quickInfoItems[0]}
                  editing={editing}
                  editValue={fields.birthdate}
                  onChangeText={(v) => updateField("birthdate", v)}
                />
                <QuickInfoCard
                  item={quickInfoItems[1]}
                  editing={editing}
                  editValue={fields.breed}
                  onChangeText={(v) => updateField("breed", v)}
                />
              </View>
              <View className="flex-row gap-3">
                <QuickInfoCard
                  item={quickInfoItems[2]}
                  editing={editing}
                  editValue={fields.activityLevel}
                  onChangeText={(v) => updateField("activityLevel", v)}
                />
                <QuickInfoCard
                  item={quickInfoItems[3]}
                  editing={editing}
                  editValue={fields.diet}
                  onChangeText={(v) => updateField("diet", v)}
                />
              </View>
            </View>

            {/* Detail Cards */}
            <View className="mt-4 gap-3 px-5">
              <DetailCard
                icon="restaurant-outline"
                iconName="silverware-fork-knife"
                label="Diet"
                value={fields.diet || "Not set"}
                editing={editing}
                editValue={fields.diet}
                onChangeText={(v) => updateField("diet", v)}
              />
              <DetailCard
                icon="document-text-outline"
                label="Notes"
                value={fields.notes || "Not set"}
                editing={editing}
                editValue={fields.notes}
                onChangeText={(v) => updateField("notes", v)}
              />

              {/* Extra fields visible in edit mode */}
              {editing && (
                <>
                  <DetailCard
                    icon="paw-outline"
                    label="Name"
                    value={fields.name}
                    editing={editing}
                    editValue={fields.name}
                    onChangeText={(v) => updateField("name", v)}
                  />
                  <DetailCard
                    icon="happy-outline"
                    label="Species"
                    value={fields.species || "Not set"}
                    editing={editing}
                    editValue={fields.species}
                    onChangeText={(v) => updateField("species", v)}
                  />
                  <DetailCard
                    icon="male-female-outline"
                    label="Sex"
                    value={fields.sex || "Not set"}
                    editing={editing}
                    editValue={fields.sex}
                    onChangeText={(v) => updateField("sex", v)}
                  />
                  <DetailCard
                    icon="scale-outline"
                    label="Weight (kg)"
                    value={fields.weightKg ? `${fields.weightKg} kg` : "Not set"}
                    editing={editing}
                    editValue={fields.weightKg}
                    onChangeText={(v) => {
                      const filtered = v.replace(/[^0-9.]/g, "");
                      if ((filtered.match(/\./g) || []).length <= 1) {
                        updateField("weightKg", filtered);
                      }
                    }}
                  />
                  <DetailCard
                    icon="warning-outline"
                    label="Allergies"
                    value={fields.allergies || "Not set"}
                    editing={editing}
                    editValue={fields.allergies}
                    onChangeText={(v) => updateField("allergies", v)}
                  />
                </>
              )}
            </View>

          </ScrollView>

          {/* Bottom area */}
          <View className="px-5 pb-10 pt-2">
            {/* Toast */}
            {toastVisible && (
              <Animated.View
                className="mb-3 flex-row items-center justify-center gap-2 self-center rounded-full px-5 py-2.5"
                style={{
                  backgroundColor: "#6B8F71",
                  opacity: toastOpacity,
                }}
              >
                <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
                <Text className="text-caption font-semibold text-white">
                  Details updated
                </Text>
              </Animated.View>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Create ${petName}'s profile`}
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
                    Create {petName}{"'"}s profile
                  </Text>
                  <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
                </>
              )}
            </Pressable>

            <Text
              className="mt-3 text-center text-caption text-text-secondary"
            >
              Review and edit anything before we create the profile.
            </Text>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
