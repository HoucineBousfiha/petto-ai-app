import { Ionicons } from "@expo/vector-icons";
import { AppImage } from "@/components/AppImage";
import { PetProfileReview } from "@/components/PetProfileReview";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { useSession } from "@clerk/expo";
import { getPetImageUrl } from "@/utils/imagekit";
import { useApi } from "@/hooks/use-api";
import { invalidatePetsCache } from "@/hooks/use-pets";
import { useActivePet } from "@/hooks/use-active-pet";
import * as Crypto from "expo-crypto";
import { getLanguage, getT, useT } from "@/i18n";
import { LANGUAGE_HEADER } from "@/server/language";
import { useTheme, withAlpha } from "@/theme";
import { alertPetLimit } from "@/utils/pet-limit-alert";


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

// The border colour comes from the `border-card-line` class, so it follows the theme.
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
        alertPetLimit();
      } else {
        console.warn("[review] Creating the pet failed:", e.message);
        Alert.alert(t.common.couldntSave, t.addPet.saveFailed);
      }
    } finally {
      setSaving(false);
    }
  }, [fields, fromAi, params.description, params.routinePreferences, apiFetch, params.photoFileId, params.photoUrl, setActivePetId]);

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

  return (
    <ScreenBackground>
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          className="flex-1 pt-2"
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {/* The same review as the Add a pet sheet's. */}
          <PetProfileReview
            fields={fields}
            updateField={updateField}
            photoUri={params.photoUrl ? getPetImageUrl(params.photoUrl, "avatar") : null}
            fromAi={fromAi}
            saving={saving}
            onConfirm={handleConfirm}
            onBack={() => router.back()}
          />
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ScreenBackground>
  );
}
