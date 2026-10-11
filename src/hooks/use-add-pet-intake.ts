import { router } from "expo-router";
import { useCallback, useState } from "react";
import { Alert } from "react-native";
import { useApi } from "./use-api";
import { handlePlanLimit } from "@/utils/paywall";
import type { useImagePicker } from "./use-image-picker";
import type { PetDocuments } from "./use-pet-documents";
import { getT } from "@/i18n";

export type PetFields = {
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

export type RoutineFields = {
  mealsPerDay: number | null;
  firstMealTime: string;
  exercisePerDay: number | null;
  takesMedication: boolean;
  medicationName: string;
  medicationTime: string;
  groomingFrequency: string;
  upcomingVetVisit: string;
};

function routinePreferences(routine: RoutineFields): Record<string, unknown> {
  const prefs: Record<string, unknown> = {};
  if (routine.mealsPerDay) prefs.mealsPerDay = routine.mealsPerDay;
  if (routine.firstMealTime) prefs.firstMealTime = routine.firstMealTime;
  if (routine.exercisePerDay != null) prefs.exercisePerDay = routine.exercisePerDay;
  if (routine.takesMedication) {
    prefs.takesMedication = true;
    if (routine.medicationName) prefs.medicationName = routine.medicationName;
    if (routine.medicationTime) prefs.medicationTime = routine.medicationTime;
  }
  if (routine.groomingFrequency && routine.groomingFrequency !== "None") {
    prefs.groomingFrequency = routine.groomingFrequency.toLowerCase();
  }
  if (routine.upcomingVetVisit) prefs.upcomingVetVisit = routine.upcomingVetVisit;
  return prefs;
}

/**
 * Add a pet's Continue, on the full screen and in the sheet alike: hands what
 * the owner gave (and their vet papers) to the shared intake, then opens the
 * review. `onLeave` runs just before, e.g. to close the sheet.
 */
export function useAddPetIntake({
  description,
  fields,
  routineFields,
  imagePicker,
  documents,
  onLeave,
}: {
  description: string;
  fields: PetFields;
  routineFields: RoutineFields;
  imagePicker: ReturnType<typeof useImagePicker>;
  documents: PetDocuments;
  onLeave?: () => void;
}) {
  const { apiFetch } = useApi();
  const [submitting, setSubmitting] = useState(false);

  /**
   * Hands what the owner gave to the shared intake job. Null when it couldn't
   * be started: the owner has been told why, or chose to go on without documents.
   */
  const startIntake = useCallback(
    (body: Record<string, unknown>, documentIds: string[]): Promise<string | null> => {
      const start = async (ids: string[]): Promise<string | null> => {
        try {
          const { intakeId } = (await apiFetch("/api/pets/intake", {
            method: "POST",
            body: JSON.stringify({
              ...body,
              documentIds: ids,
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            }),
          })) as { intakeId: string };
          return intakeId;
        } catch (err) {
          const e = err as Error & { code?: string; limit?: string };
          const t = getT();
          const copy = t.healthRecords;
          // Free's limits (a second pet, today's document reads): the paywall explains.
          if (handlePlanLimit(e)) return null;
          if (e.code === "daily_document_limit" && ids.length) {
            // A calm explanation, and a way on without the documents.
            return new Promise((resolve) => {
              Alert.alert(copy.limits.dailyTitle, copy.limits.dailyBody, [
                { text: t.common.cancel, style: "cancel", onPress: () => resolve(null) },
                {
                  text: copy.limits.continueWithout,
                  onPress: () => void start([]).then(resolve),
                },
              ]);
            });
          }
          if (/network/i.test(e.message)) {
            Alert.alert(copy.offline.title, copy.offline.body);
          } else {
            console.warn("[add-pet] Intake failed to start:", e.code ?? "error");
            Alert.alert(t.common.somethingWentWrong, t.addPet.saveFailed);
          }
          return null;
        }
      };
      return start(documentIds);
    },
    [apiFetch],
  );

  const submitDescribe = useCallback(async () => {
    if (!description.trim() || description.trim().length < 5) {
      const t = getT();
      Alert.alert(t.addPet.tellUsMore, t.addPet.tellUsMoreBody);
      return;
    }
    if (documents.uploading || submitting) return;
    const photoParams = imagePicker.uploadResult
      ? { photoFileId: imagePicker.uploadResult.fileId, photoUrl: imagePicker.uploadResult.url }
      : {};
    setSubmitting(true);
    const intakeId = await startIntake(
      { source: "describe", description: description.trim(), photoUrl: imagePicker.uploadResult?.url },
      documents.documentIds,
    );
    setSubmitting(false);
    if (!intakeId) return;
    onLeave?.();
    router.push({
      pathname: "/pet/review",
      params: { intakeId, description: description.trim(), fromAi: "true", ...photoParams },
    });
  }, [description, imagePicker.uploadResult, documents.uploading, documents.documentIds, submitting, startIntake, onLeave]);

  const submitForm = useCallback(async () => {
    if (!fields.name.trim()) {
      const t = getT();
      Alert.alert(t.common.nameRequired, t.common.giveYourPetAName);
      return;
    }
    if (documents.uploading || submitting) return;
    const photoParams = imagePicker.uploadResult
      ? { photoFileId: imagePicker.uploadResult.fileId, photoUrl: imagePicker.uploadResult.url }
      : {};
    const routinePrefs = routinePreferences(routineFields);
    const hasRoutineAnswers = Object.keys(routinePrefs).length > 0;
    // The same intake as Describe: the typed answers are never overwritten, and
    // documents are read alongside them. Without documents, if the intake can't
    // start, the form goes on with its answers as before.
    const typed = Object.fromEntries(
      Object.entries(fields).filter(([key, value]) => key !== "aiSummary" && value.trim()),
    );
    setSubmitting(true);
    const intakeId = await startIntake(
      { source: "form", fields: typed, photoUrl: imagePicker.uploadResult?.url, ...(hasRoutineAnswers ? { routinePreferences: routinePrefs } : {}) },
      documents.documentIds,
    );
    setSubmitting(false);
    if (!intakeId && documents.documentIds.length) return;
    onLeave?.();
    router.push({
      pathname: "/pet/review",
      params: {
        ...(intakeId ? { intakeId } : {}),
        fields: JSON.stringify(fields),
        fromAi: "false",
        ...(hasRoutineAnswers ? { routinePreferences: JSON.stringify(routinePrefs) } : {}),
        ...photoParams,
      },
    });
  }, [fields, routineFields, imagePicker.uploadResult, documents.uploading, documents.documentIds, submitting, startIntake, onLeave]);

  return { submitting, submitDescribe, submitForm };
}
