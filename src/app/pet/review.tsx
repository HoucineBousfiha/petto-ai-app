import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { AppImage } from "@/components/AppImage";
import { FormScrollView } from "@/components/FormScrollView";
import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { PetTypeAvatar } from "@/components/PetPhoto";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { useSession } from "@clerk/expo";
import { getPetImageUrl, getBlurPlaceholder } from "@/utils/imagekit";
import { useApi } from "@/hooks/use-api";
import { invalidatePetsCache } from "@/hooks/use-pets";
import { useActivePet } from "@/hooks/use-active-pet";
import * as Crypto from "expo-crypto";
import { getLanguage, getT, useT, type Messages } from "@/i18n";
import { BACK_CHEVRON, FORWARD_ARROW, FORWARD_CHEVRON } from "@/i18n/direction";
import { LANGUAGE_HEADER } from "@/server/language";
import { useTheme, withAlpha } from "@/theme";
import { translateValue } from "@/utils/pet-details";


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

const DOT_COUNT = 3;
const DOT_CYCLE_MS = 600;

function AiLoadingScreen({ onCancel }: { onCancel: () => void }) {
  const { colors } = useTheme();
  const t = useT();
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
    <ScreenBackground>
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <View className="flex-1 items-center justify-center px-8">
          <AppImage
            name="ai-loading-illustration"
            contentFit="contain"
            accessible
            accessibilityLabel={t.addPet.aiIllustration}
            style={{ width: 390, height: 390, marginRight: 20 }}
          />
          <Text
            className="mt-6 text-center font-semibold"
            style={{ fontSize: 30, lineHeight: 40, letterSpacing: 0.5, color: colors.inkWarm }}
          >
            {t.addPet.understanding}
          </Text>
          <Text
            className="mt-4 text-center"
            style={{ fontSize: 16, lineHeight: 24, maxWidth: 300, color: colors.inkWarmSoft }}
          >
            {t.addPet.extracting}
          </Text>
          <View className="mt-8 flex-row items-center gap-3">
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
            accessibilityLabel={t.common.cancel}
            onPress={onCancel}
            className="rounded-full border border-primary-light bg-primary-light px-10 py-3.5 active:opacity-80"
          >
            <Text className="text-button font-semibold text-primary">
              {t.common.cancel}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </ScreenBackground>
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

// The border colour comes from the `border-card-line` class, so it follows the theme.
const CARD_STYLE = {
  borderWidth: 1,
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
  const { colors } = useTheme();
  return (
    <View
      className="flex-1 flex-row items-center rounded-card border-card-line bg-card px-3 py-4"
      style={CARD_STYLE}
    >
      <View
        className="mr-3 h-10 w-10 items-center justify-center rounded-full"
        style={{ backgroundColor: colors.surface }}
      >
        <Ionicons name={item.icon} size={20} color={colors.textSecondary} />
      </View>
      <View className="flex-1">
        {editing ? (
          <TextInput
            value={editValue}
            onChangeText={onChangeText}
            placeholder={item.label}
            placeholderTextColor={colors.textFaint}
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
  const { colors } = useTheme();
  const t = useT();
  return (
    <View
      className="flex-row items-center rounded-card border-card-line bg-card px-4 py-4"
      style={CARD_STYLE}
    >
      <View
        className="mr-3 h-10 w-10 items-center justify-center rounded-full"
        style={{ backgroundColor: colors.surface }}
      >
        {iconName ? (
          <MaterialCommunityIcons name={iconName} size={20} color={colors.textSecondary} />
        ) : (
          <Ionicons name={icon} size={20} color={colors.textSecondary} />
        )}
      </View>
      <View className="flex-1">
        <Text className="text-body font-bold text-text-primary">{label}</Text>
        {editing ? (
          <TextInput
            value={editValue}
            onChangeText={onChangeText}
            placeholder={t.addPet.addField(label)}
            placeholderTextColor={colors.textFaint}
            multiline
            className="mt-0.5 text-caption text-text-secondary"
            style={{ lineHeight: 18, paddingVertical: 0, minHeight: 18 }}
          />
        ) : (
          <Text className="mt-0.5 text-caption text-text-secondary" numberOfLines={2}>
            {value || t.common.notSet}
          </Text>
        )}
      </View>
      {!editing && (
        <Ionicons name={FORWARD_CHEVRON} size={18} color={colors.outline} />
      )}
    </View>
  );
}

export default function ReviewScreen() {
  const { colors } = useTheme();
  const t = useT();
  const params = useLocalSearchParams<{
    fields?: string;
    description?: string;
    fromAi: string;
    photoFileId?: string;
    photoUrl?: string;
    routinePreferences?: string;
  }>();
  const { apiFetch } = useApi();
  const { session } = useSession();
  const { setActivePetId } = useActivePet();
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
          setAiError(getT().addPet.notSignedIn);
          setAiLoading(false);
          return;
        }

        const headers = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          // The summary and free-text details come back in this language.
          [LANGUAGE_HEADER]: getLanguage(),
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
                [LANGUAGE_HEADER]: getLanguage(),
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
              setAiError(getT().addPet.aiNotEnough);
              setAiLoading(false);
              return;
            }

            pollTimer = setTimeout(poll, 1500);
          } catch (err) {
            if (cancelled) return;
            console.warn("[review] AI parsing failed:", (err as Error).message);
            setAiError(getT().addPet.aiFailed);
            setAiLoading(false);
          }
        };

        pollTimer = setTimeout(poll, 2000);
      } catch (err) {
        if (cancelled) return;
        console.warn("[review] AI parsing failed:", (err as Error).message);
        setAiError(getT().addPet.aiFailed);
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
      const t = getT();
      Alert.alert(t.common.nameRequired, t.common.giveYourPetAName);
      return;
    }

    setSaving(true);
    try {
      const idempotencyKey = Crypto.randomUUID();
      let parsedRoutinePrefs: Record<string, unknown> | undefined;
      if (params.routinePreferences) {
        try {
          parsedRoutinePrefs = JSON.parse(params.routinePreferences);
        } catch {}
      }

      const payload: Record<string, unknown> = {
        name: fields.name.trim(),
        idempotencyKey,
        creationSource: fromAi ? "ai" : "form",
        originalDescription: fromAi ? params.description : undefined,
        routinePreferences: parsedRoutinePrefs,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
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

      const result = await apiFetch("/api/pets", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const petId = result.pet?.id;

      invalidatePetsCache();
      if (petId) setActivePetId(petId);

      const hasRoutinePrefs = !!parsedRoutinePrefs && Object.keys(parsedRoutinePrefs).length > 0;

      if (!fromAi && !hasRoutinePrefs) {
        router.replace({
          pathname: "/pet/routine-setup",
          params: {
            petId,
            name: fields.name.trim(),
            species: fields.species || undefined,
            ...(params.photoUrl ? { photoUrl: params.photoUrl } : {}),
          },
        });
      } else {
        router.replace({
          pathname: "/pet/done",
          params: {
            petId,
            name: fields.name.trim(),
            species: fields.species || undefined,
            fromAi: fromAi ? "true" : "form-routine",
            ...(params.photoUrl ? { photoUrl: params.photoUrl } : {}),
          },
        });
      }
    } catch (err) {
      const e = err as Error & { code?: string };
      const t = getT();
      if (e.code === "cap_reached") {
        Alert.alert(t.common.petLimitTitle, t.common.petLimitBody(3));
      } else {
        console.warn("[review] Creating the pet failed:", e.message);
        Alert.alert(t.common.couldntSave, t.addPet.saveFailed);
      }
    } finally {
      setSaving(false);
    }
  }, [fields, fromAi, params.description, params.routinePreferences, apiFetch, params.photoFileId, params.photoUrl, setActivePetId]);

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
        label: t.addPet.activityLevel,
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

  if (aiLoading) {
    return <AiLoadingScreen onCancel={() => router.back()} />;
  }

  if (aiError) {
    return (
      <ScreenBackground>
        <SafeAreaView className="flex-1 items-center justify-center px-8" edges={["top"]}>
          <View
            className="items-center rounded-3xl p-10"
            style={{ backgroundColor: withAlpha(colors.card, 0.9) }}
          >
            <Ionicons name="alert-circle" size={40} color={colors.error} />
            <Text className="mt-4 text-h3 font-semibold text-text-primary">
              {t.common.somethingWentWrong}
            </Text>
            <Text className="mt-2 text-center text-body text-text-secondary">
              {aiError}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.addPet.goBackAndRetry}
              onPress={() => router.back()}
              className="mt-6 rounded-full bg-primary px-8 py-3"
            >
              <Text className="text-button font-medium text-white">
                {t.common.goBack}
              </Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  const petName = fields.name || t.common.yourPet;

  return (
    <ScreenBackground>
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
                accessibilityLabel={t.addPet.resetChanges}
                onPress={() => {
                  if (fieldsSnapshot.current) {
                    setFields({ ...fieldsSnapshot.current });
                  }
                }}
                className="h-10 w-10 items-center justify-center"
              >
                <Ionicons name="refresh-outline" size={22} color={colors.textSecondary} />
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.common.goBack}
                onPress={() => router.back()}
                className="h-10 w-10 items-center justify-center"
              >
                <Ionicons name={BACK_CHEVRON} size={24} color={colors.textPrimary} />
              </Pressable>
            )}
            <Text className="flex-1 text-center text-h2 font-bold text-text-primary">
              {editing ? t.addPet.editDetails : t.addPet.meet(petName)}
            </Text>
            {editing ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.addPet.saveEdits}
                onPress={handleFinishEditing}
                className="h-10 w-10 items-center justify-center rounded-full"
                style={{ backgroundColor: withAlpha(colors.success, 0.12) }}
              >
                <Ionicons name="checkmark" size={22} color={colors.success} />
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.addPet.editDetails}
                onPress={() => {
                  fieldsSnapshot.current = { ...fields };
                  setEditing(true);
                }}
                className="h-10 w-10 items-center justify-center"
              >
                <Ionicons name="create-outline" size={22} color={colors.primary} />
              </Pressable>
            )}
          </View>

          <FormScrollView
            className="flex-1"
            contentContainerStyle={{ paddingBottom: 24 }}
            showsVerticalScrollIndicator={false}
          >
            {/* Pet Photo */}
            <View className="items-center pt-4 pb-5">
              <View
                className="items-center justify-center overflow-hidden rounded-full"
                style={{
                  width: 140,
                  height: 140,
                  borderWidth: 3,
                  borderColor: params.photoUrl ? colors.primaryLight : colors.border,
                  backgroundColor: colors.surface,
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
                  <PetTypeAvatar species={fields.species} size={134} />
                )}
              </View>
              {editing && (
                <View
                  className="absolute items-center justify-center rounded-full"
                  style={{
                    width: 36,
                    height: 36,
                    backgroundColor: colors.textSecondary,
                    bottom: 20,
                    right: "35%",
                  }}
                >
                  <Ionicons name="pencil" size={16} color={colors.onPrimary} />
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
                label={t.addPet.diet}
                value={fields.diet || t.common.notSet}
                editing={editing}
                editValue={fields.diet}
                onChangeText={(v) => updateField("diet", v)}
              />
              <DetailCard
                icon="document-text-outline"
                label={t.addPet.notes}
                value={fields.notes || t.common.notSet}
                editing={editing}
                editValue={fields.notes}
                onChangeText={(v) => updateField("notes", v)}
              />

              {/* Extra fields visible in edit mode */}
              {editing && (
                <>
                  <DetailCard
                    icon="pricetag-outline"
                    label={t.addPet.name}
                    value={fields.name}
                    editing={editing}
                    editValue={fields.name}
                    onChangeText={(v) => updateField("name", v)}
                  />
                  <DetailCard
                    icon="happy-outline"
                    label={t.addPet.species}
                    value={translateValue(t.petFacts.species, fields.species) || t.common.notSet}
                    editing={editing}
                    editValue={fields.species}
                    onChangeText={(v) => updateField("species", v)}
                  />
                  <DetailCard
                    icon="male-female-outline"
                    label={t.addPet.sex}
                    value={translateValue(t.petFacts.sex, fields.sex) || t.common.notSet}
                    editing={editing}
                    editValue={fields.sex}
                    onChangeText={(v) => updateField("sex", v)}
                  />
                  <DetailCard
                    icon="scale-outline"
                    label={t.addPet.weightKg}
                    value={fields.weightKg ? t.common.weight(fields.weightKg) : t.common.notSet}
                    editing={editing}
                    editValue={fields.weightKg}
                    onChangeText={(v) => {
                      // A comma (French) counts as the decimal point.
                      const filtered = v.replace(",", ".").replace(/[^0-9.]/g, "");
                      if ((filtered.match(/\./g) || []).length <= 1) {
                        updateField("weightKg", filtered);
                      }
                    }}
                  />
                  <DetailCard
                    icon="warning-outline"
                    label={t.addPet.allergies}
                    value={fields.allergies || t.common.notSet}
                    editing={editing}
                    editValue={fields.allergies}
                    onChangeText={(v) => updateField("allergies", v)}
                  />
                </>
              )}
            </View>

          </FormScrollView>

          {/* Bottom area */}
          <View className="px-5 pb-10 pt-2">
            {/* Toast */}
            {toastVisible && (
              <Animated.View
                className="mb-3 flex-row items-center justify-center gap-2 self-center rounded-full px-5 py-2.5"
                style={{
                  backgroundColor: colors.success,
                  opacity: toastOpacity,
                }}
              >
                <Ionicons name="checkmark-circle" size={16} color={colors.onPrimary} />
                <Text className="text-caption font-semibold text-white">
                  {t.addPet.detailsUpdated}
                </Text>
              </Animated.View>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.addPet.createNamedProfile(petName)}
              onPress={handleConfirm}
              disabled={saving}
              className="flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
              style={[
                { height: 56 },
                saving ? { opacity: 0.5 } : undefined,
              ]}
            >
              {saving ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <>
                  <Text className="text-button font-medium text-white">
                    {t.addPet.createNamedProfile(petName)}
                  </Text>
                  <Ionicons name={FORWARD_ARROW} size={20} color={colors.onPrimary} />
                </>
              )}
            </Pressable>

            <Text
              className="mt-3 text-center text-caption text-text-secondary"
            >
              {t.addPet.reviewHint}
            </Text>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ScreenBackground>
  );
}
