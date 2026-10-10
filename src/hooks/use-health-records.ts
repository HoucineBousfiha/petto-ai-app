import { useCallback, useEffect, useState } from "react";
import { useApi } from "./use-api";
import type { HealthEntryInput, HealthKind } from "@/server/health/types";

export type HealthRecordEntry = {
  id: string;
  kind: HealthKind;
  data: HealthEntryInput["data"];
  origin: "document" | "owner";
  sourceDocumentId: string | null;
  confidence: string | null;
  location: string | null;
  /** The care plan reminding of it (a vaccine's next dose), while it's on. */
  reminder: { planId: string; date: string } | null;
};

export type HealthRecordDocument = {
  id: string;
  displayName: string;
  kind: "image" | "pdf";
  status: string;
  thumbnailUrl: string | null;
  createdAt: string;
};

type HealthRecord = { entries: HealthRecordEntry[]; documents: HealthRecordDocument[] };

/** The kinds whose dates PETTO reminds of. */
const REMINDED_KINDS: HealthEntryInput["kind"][] = ["vaccination", "vet_visit", "spay_neuter", "medication"];

/** About how long the reminder job takes to set a new entry's reminder. */
const REMINDER_SETTLE_MS = 3000;

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * The selected pet's health record, and the edits the Health Records screen
 * makes. Mount it keyed by the pet, so switching pets starts afresh.
 */
export function useHealthRecords(petId: string | null) {
  const { apiFetch } = useApi();
  const [record, setRecord] = useState<HealthRecord | null>(null);
  const [loading, setLoading] = useState(!!petId);
  const [error, setError] = useState<"offline" | "failed" | null>(null);

  const refetch = useCallback(async () => {
    if (!petId) return;
    try {
      setRecord((await apiFetch(`/api/pets/${petId}/health`)) as HealthRecord);
      setError(null);
    } catch (err) {
      setError(/network/i.test((err as Error).message) ? "offline" : "failed");
    } finally {
      setLoading(false);
    }
  }, [apiFetch, petId]);

  // The screen keys this by pet, so another pet starts afresh.
  useEffect(() => {
    if (!petId) return;
    let cancelled = false;
    apiFetch(`/api/pets/${petId}/health`)
      .then((data: HealthRecord) => {
        if (cancelled) return;
        setRecord(data);
        setError(null);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(/network/i.test(err.message) ? "offline" : "failed");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apiFetch, petId]);

  // A date ahead gets its reminder from a background job: look again once it's had time.
  const refetchForReminder = useCallback(
    (entry: HealthEntryInput) => {
      if (REMINDED_KINDS.includes(entry.kind)) setTimeout(() => void refetch(), REMINDER_SETTLE_MS);
    },
    [refetch],
  );

  const addEntry = useCallback(
    async (entry: HealthEntryInput) => {
      await apiFetch(`/api/pets/${petId}/health?timezone=${encodeURIComponent(timeZone())}`, {
        method: "POST",
        body: JSON.stringify(entry),
      });
      await refetch();
      refetchForReminder(entry);
    },
    [apiFetch, petId, refetch, refetchForReminder],
  );

  /** Returns the reminder's plan when the edit moved the date it was set for. */
  const updateEntry = useCallback(
    async (id: string, entry: HealthEntryInput) => {
      const result = (await apiFetch(`/api/pets/${petId}/health/${id}?timezone=${encodeURIComponent(timeZone())}`, {
        method: "PUT",
        body: JSON.stringify(entry),
      })) as { staleReminderPlanId: string | null };
      await refetch();
      refetchForReminder(entry);
      return result.staleReminderPlanId;
    },
    [apiFetch, petId, refetch, refetchForReminder],
  );

  /** Returns its reminders still ahead, which the owner may want to remove too. */
  const deleteEntry = useCallback(
    async (id: string) => {
      const result = (await apiFetch(`/api/pets/${petId}/health/${id}?timezone=${encodeURIComponent(timeZone())}`, {
        method: "DELETE",
      })) as { reminderPlanIds?: string[]; reminderPlanId: string | null };
      await refetch();
      return result.reminderPlanIds ?? (result.reminderPlanId ? [result.reminderPlanId] : []);
    },
    [apiFetch, petId, refetch],
  );

  const deleteDocument = useCallback(
    async (id: string) => {
      // Gone from the list at once; the server deletes the file in the background.
      setRecord((prev) => (prev ? { ...prev, documents: prev.documents.filter((d) => d.id !== id) } : prev));
      await apiFetch(`/api/pet-documents/${id}`, { method: "DELETE" });
      await refetch();
    },
    [apiFetch, refetch],
  );

  /** "Remind me": a suggestion for the entry's date, accepted through the usual endpoint. */
  const remind = useCallback(
    async (id: string) => {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const { suggestionId } = (await apiFetch(
        `/api/pets/${petId}/health/${id}/reminder?timezone=${encodeURIComponent(timezone)}`,
        { method: "POST" },
      )) as { suggestionId: string };
      await apiFetch("/api/care/suggestions", {
        method: "POST",
        body: JSON.stringify({ petId, selectedIds: [suggestionId], timezone, dismissRemaining: false }),
      });
      await refetch();
    },
    [apiFetch, petId, refetch],
  );

  const removePlan = useCallback(
    async (planIds: string | string[]) => {
      for (const planId of Array.isArray(planIds) ? planIds : [planIds]) {
        await apiFetch(`/api/care/plans/${planId}`, { method: "DELETE" });
      }
      await refetch();
    },
    [apiFetch, refetch],
  );

  return { record, loading, error, refetch, addEntry, updateEntry, deleteEntry, deleteDocument, remind, removePlan };
}
