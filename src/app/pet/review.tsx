import { Ionicons } from "@expo/vector-icons";
import { AppImage } from "@/components/AppImage";
import { PetProfileReview, type ReviewFields } from "@/components/PetProfileReview";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  View,
} from "react-native";
import { Text } from "@/components/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { getPetImageUrl } from "@/utils/imagekit";
import { useApi } from "@/hooks/use-api";
import { invalidatePetsCache } from "@/hooks/use-pets";
import { useActivePet } from "@/hooks/use-active-pet";
import { usePetIntake, type IntakeView } from "@/hooks/use-pet-intake";
import * as Crypto from "expo-crypto";
import { getT, useT, type Messages } from "@/i18n";
import { useTheme, withAlpha } from "@/theme";
import { alertPetLimit } from "@/utils/pet-limit-alert";
import { handlePlanLimit } from "@/utils/paywall";
import { translateValue } from "@/utils/pet-details";
import { useDocumentViewer } from "@/components/health/DocumentViewer";
import { HealthEntrySheet } from "@/components/health/HealthEntrySheet";
import {
  BirthNote,
  FieldNote,
  formatBirthValue,
  HealthReviewSection,
  RemindersReviewSection,
  ReviewSectionTitle,
  UnreadDocuments,
  type HealthChoice,
  type ReminderChoice,
} from "@/components/health/IntakeReview";
import { TipCard } from "@/components/sheet";
import type { IntakeProposal, ProfileField } from "@/server/health/types";

type PetFields = ReviewFields & { aiSummary: string };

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

/** What the loading screen says it's doing, from the intake's real progress. */
function loadingStep(view: IntakeView | null, source: "describe" | "form", t: Messages): string {
  const copy = t.healthRecords.loading;
  const docs = view?.documents ?? [];
  const pending = docs.filter((d) => d.status === "uploaded" || d.status === "reading");
  if (docs.length && pending.length) {
    return copy.readingDocuments(docs.length - pending.length + 1, docs.length);
  }
  if (view?.status === "reading" && docs.length && !pending.length) return copy.puttingTogether;
  return source === "describe" ? copy.readingDescription : copy.checkingAnswers;
}

function AiLoadingScreen({ step, onCancel }: { step: string; onCancel: () => void }) {
  const { colors } = useTheme();
  const t = useT();
  const [dotAnims] = useState(() =>
    Array.from({ length: DOT_COUNT }, () => new Animated.Value(0)),
  );

  useEffect(() => {
    let current = 0;
    const advance = () => {
      dotAnims.forEach((anim, i) => {
        Animated.timing(anim, {
          toValue: i === current ? 1 : 0,
          duration: 300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }).start();
      });
      current = (current + 1) % DOT_COUNT;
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
          <Text accessibilityRole="header"
            className="mt-6 text-center font-semibold"
            style={{ fontSize: 30, lineHeight: 40, letterSpacing: 0.5, color: colors.inkWarm }}
          >
            {t.addPet.understanding}
          </Text>
          <Text
            accessibilityLiveRegion="polite"
            className="mt-4 text-center"
            style={{ fontSize: 16, lineHeight: 24, maxWidth: 300, color: colors.inkWarmSoft }}
          >
            {step}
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

/** The profile fields to start the review from. */
function fieldsFromProposal(proposal: IntakeProposal): PetFields {
  const value = (f: ProfileField) => proposal.profile[f]?.value ?? "";
  return {
    name: value("name"),
    species: value("species"),
    breed: value("breed"),
    birthdate: value("birthdate"),
    sex: value("sex"),
    weightKg: value("weightKg"),
    activityLevel: value("activityLevel"),
    diet: value("diet"),
    allergies: value("allergies"),
    notes: value("notes"),
    aiSummary: proposal.summary ?? "",
  };
}

export default function ReviewScreen() {
  const { colors } = useTheme();
  const t = useT();
  const params = useLocalSearchParams<{
    intakeId?: string;
    fields?: string;
    description?: string;
    fromAi: string;
    photoFileId?: string;
    photoUrl?: string;
    routinePreferences?: string;
  }>();
  const { apiFetch } = useApi();
  const { setActivePetId } = useActivePet();
  const [saving, setSaving] = useState(false);
  const fromAi = params.fromAi === "true";
  const source = fromAi ? "describe" : "form";
  const { view, error: pollError } = usePetIntake(params.intakeId);
  const viewer = useDocumentViewer();

  const typedFields = useMemo<PetFields>(() => {
    if (!params.fields) return EMPTY_FIELDS;
    try {
      return { ...EMPTY_FIELDS, ...JSON.parse(params.fields) };
    } catch {
      return EMPTY_FIELDS;
    }
  }, [params.fields]);

  const [fields, setFields] = useState<PetFields>(typedFields);
  const [proposal, setProposal] = useState<IntakeProposal | null>(null);
  const [health, setHealth] = useState<Record<string, HealthChoice>>({});
  const [reminders, setReminders] = useState<Record<string, ReminderChoice>>({});
  const [editingItem, setEditingItem] = useState<string | null>(null);

  // The proposal arrives once: everything starts from it, then it's the owner's.
  const intakeFailed = !!pollError || view?.status === "failed";
  if (view?.status === "ready" && view.proposal && !proposal) {
    const p = view.proposal;
    setProposal(p);
    setFields(fieldsFromProposal(p));
    setHealth(
      Object.fromEntries(
        p.health.map((h) => [h.key, { included: !h.reviewReasons.includes("low_confidence"), entry: h.entry }]),
      ),
    );
    setReminders(
      Object.fromEntries(
        p.reminders.map((r) => [r.key, { included: r.preselected, title: r.title, date: r.date, times: r.times }]),
      ),
    );
  }

  const documentName = useCallback(
    (id: string) => proposal?.documents.find((d) => d.id === id)?.displayName ?? t.healthRecords.review.aDocument,
    [proposal, t],
  );

  const updateField = useCallback((key: keyof ReviewFields, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  }, []);

  /** Picking a date the document left open also settles its reminder. */
  const pickItemDate = useCallback(
    (key: string, field: string, iso: string) => {
      setHealth((prev) => ({
        ...prev,
        [key]: { ...prev[key], entry: { ...prev[key].entry, data: { ...prev[key].entry.data, [field]: iso } } as HealthChoice["entry"] },
      }));
      const linked = proposal?.reminders.find((r) => r.healthItemKey === key && r.dateOptions.includes(iso));
      if (linked) {
        setReminders((prev) => ({ ...prev, [linked.key]: { ...prev[linked.key], date: iso, included: true } }));
      }
    },
    [proposal],
  );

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

      const chosenReminders = proposal
        ? Object.entries(reminders)
            .filter(([, r]) => r.included && r.date)
            .map(([key, r]) => ({ key, title: r.title, date: r.date!, times: r.times }))
        : [];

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
      // A real date, or else the estimate as an estimate: never an invented date.
      const estimate = proposal?.profile.birthdate?.estimate;
      if (fields.birthdate) payload.birthdate = fields.birthdate;
      else if (estimate) payload.ageEstimate = estimate;
      if (fields.sex) payload.sex = fields.sex;
      if (fields.weightKg) payload.weightKg = parseFloat(fields.weightKg) || null;
      if (fields.activityLevel) payload.activityLevel = fields.activityLevel;
      if (fields.diet) payload.diet = fields.diet;
      if (fields.allergies) payload.allergies = fields.allergies;
      if (fields.notes) payload.notes = fields.notes;
      if (fields.aiSummary) payload.aiSummary = fields.aiSummary;
      if (params.photoFileId) payload.photoFileId = params.photoFileId;
      if (params.photoUrl) payload.photoUrl = params.photoUrl;
      if (proposal && params.intakeId) {
        payload.intake = {
          id: params.intakeId,
          healthItems: Object.entries(health)
            .filter(([, h]) => h.included)
            .map(([key, h]) => ({ key, entry: h.entry })),
          reminders: chosenReminders,
        };
      }

      const result = await apiFetch("/api/pets", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const petId = result.pet?.id;

      invalidatePetsCache();
      if (petId) setActivePetId(petId);

      // The reminders the owner ticked become care activities on the server
      // (apply-pet-intake), linked to their health record entries.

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
      if (handlePlanLimit(e)) {
        // Free's pet is taken: the paywall explains; once on Plus, Create works.
      } else if (e.code === "cap_reached") {
        alertPetLimit();
      } else if (/network/i.test(e.message)) {
        Alert.alert(t.healthRecords.offline.title, t.healthRecords.offline.body);
      } else {
        console.warn("[review] Creating the pet failed:", e.code ?? "error");
        Alert.alert(t.common.couldntSave, t.addPet.saveFailed);
      }
    } finally {
      setSaving(false);
    }
  }, [fields, fromAi, params.description, params.routinePreferences, params.intakeId, apiFetch, params.photoFileId, params.photoUrl, setActivePetId, proposal, health, reminders]);

  // ─── Waiting for the intake ───
  if (params.intakeId && !proposal && !intakeFailed) {
    return <AiLoadingScreen step={loadingStep(view, source, t)} onCancel={() => router.back()} />;
  }

  // ─── The intake failed: the form keeps the owner's answers; a description can be tried again ───
  if (params.intakeId && !proposal && intakeFailed && fromAi) {
    const message =
      pollError === "offline"
        ? t.healthRecords.offline.body
        : view?.errorCode === "description_unreadable"
          ? t.addPet.aiNotEnough
          : t.addPet.aiFailed;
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
            <Text className="mt-2 text-center text-body text-text-secondary">{message}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.addPet.goBackAndRetry}
              onPress={() => router.back()}
              className="mt-6 rounded-full bg-primary px-8 py-3"
            >
              <Text className="text-button font-medium text-on-primary">{t.common.goBack}</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  const copy = t.healthRecords;
  const note = (key: ProfileField, formatValue?: (v: string) => string) =>
    proposal ? (
      <FieldNote
        field={proposal.profile[key]}
        name={key}
        value={fields[key]}
        documentName={documentName}
        onChange={(v) => updateField(key, v)}
        onOpenDocument={viewer.open}
        formatValue={formatValue}
      />
    ) : null;
  // The description's estimated age, when it gave no date: kept as an estimate.
  const ageEstimate = proposal?.profile.birthdate?.estimate ?? null;
  const birthNote = () => {
    const field = proposal?.profile.birthdate;
    if (field?.estimate && field.origin === "document" && field.value) {
      return (
        <BirthNote
          field={{ ...field, estimate: field.estimate }}
          birthdate={fields.birthdate}
          pet={{ species: fields.species, breed: fields.breed, weightKg: fields.weightKg }}
          documentName={documentName}
          onChange={(v) => updateField("birthdate", v)}
          onOpenDocument={viewer.open}
        />
      );
    }
    return note("birthdate", (v) => formatBirthValue(v, t));
  };
  const hasRecord = !!proposal && (proposal.health.length > 0 || proposal.reminders.length > 0 || proposal.documents.length > 0);
  const editing = editingItem ? health[editingItem] : null;

  return (
    // The form scrolls from the window's edges; PetProfileReview keeps its parts to the column.
    <ScreenBackground fullWidth>
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          className="flex-1 pt-2"
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <PetProfileReview
            fields={fields}
            updateField={updateField}
            photoUri={params.photoUrl ? getPetImageUrl(params.photoUrl, "avatar") : null}
            fromAi={fromAi || !!proposal?.documents.some((d) => d.status === "read")}
            saving={saving}
            onConfirm={handleConfirm}
            onBack={() => router.back()}
            filledLabel={!fromAi && proposal ? copy.review.filledFromDocuments : undefined}
            ageEstimate={ageEstimate}
            profileHeading={hasRecord ? <ReviewSectionTitle>{copy.sections.profile}</ReviewSectionTitle> : undefined}
            fieldNotes={
              proposal
                ? {
                    name: note("name"),
                    species: note("species", (v) => translateValue(t.petFacts.species, v)),
                    breed: note("breed"),
                    sex: note("sex", (v) => translateValue(t.petFacts.sex, v)),
                    birthdate: birthNote(),
                    weightKg: note("weightKg", (v) => `${v} ${t.common.kg}`),
                    allergies: note("allergies"),
                  }
                : undefined
            }
          >
            {params.intakeId && intakeFailed && !proposal ? (
              <TipCard icon="file-alert-outline" title={copy.review.couldntReadAll} body={copy.review.couldntReadHint} />
            ) : null}
            {proposal?.descriptionFailed ? (
              <Text className="px-1 text-caption text-text-secondary">{copy.review.descriptionFailed}</Text>
            ) : null}
            {proposal && <UnreadDocuments documents={proposal.documents} />}
            {proposal && proposal.health.length > 0 && (
              <>
                <ReviewSectionTitle>{copy.sections.health}</ReviewSectionTitle>
                <HealthReviewSection
                  items={proposal.health}
                  choices={health}
                  documentName={documentName}
                  opening={viewer.opening}
                  onToggle={(key) =>
                    setHealth((prev) => ({ ...prev, [key]: { ...prev[key], included: !prev[key].included } }))
                  }
                  onEdit={setEditingItem}
                  onPickDate={pickItemDate}
                  onOpenDocument={viewer.open}
                />
              </>
            )}
            {proposal && proposal.documents.length > 0 && proposal.health.length === 0 && (
              <Text className="px-1 text-caption text-text-secondary">{copy.review.nothingFound}</Text>
            )}
            {proposal && proposal.reminders.length > 0 && (
              <>
                <ReviewSectionTitle>{copy.sections.reminders}</ReviewSectionTitle>
                <RemindersReviewSection
                  reminders={proposal.reminders}
                  choices={reminders}
                  documentName={documentName}
                  opening={viewer.opening}
                  onToggle={(key) =>
                    setReminders((prev) => ({ ...prev, [key]: { ...prev[key], included: !prev[key].included } }))
                  }
                  onChange={(key, change) => setReminders((prev) => ({ ...prev, [key]: { ...prev[key], ...change } }))}
                  onOpenDocument={viewer.open}
                />
              </>
            )}
          </PetProfileReview>
        </KeyboardAvoidingView>
      </SafeAreaView>

      <HealthEntrySheet
        visible={!!editing}
        entry={editing?.entry ?? null}
        title={copy.entrySheet.editTitle}
        onClose={() => setEditingItem(null)}
        onSave={(entry) => {
          if (editingItem) {
            setHealth((prev) => ({ ...prev, [editingItem]: { included: true, entry } }));
          }
          setEditingItem(null);
        }}
      />
      {viewer.viewer}
    </ScreenBackground>
  );
}
