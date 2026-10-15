import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { Text } from "@/components/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppImage } from "@/components/AppImage";
import { LoadingDots } from "@/components/LoadingDots";
import { PettoLoader } from "@/components/PettoLoader";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ScreenBackground } from "@/components/ScreenBackground";
import { DocumentUploadArea } from "@/components/health/DocumentUploadArea";
import { useDocumentViewer } from "@/components/health/DocumentViewer";
import { HealthEntrySheet } from "@/components/health/HealthEntrySheet";
import {
  defaultProfileChoice,
  HealthReviewSection,
  ProfileChangesSection,
  RemindersReviewSection,
  ReviewSectionTitle,
  UnreadDocuments,
  type HealthChoice,
  type ReminderChoice,
} from "@/components/health/IntakeReview";
import { SheetFooter, TipCard } from "@/components/sheet";
import { useApi } from "@/hooks/use-api";
import { useHealthRecords } from "@/hooks/use-health-records";
import { usePetDocuments } from "@/hooks/use-pet-documents";
import { usePetIntake, type IntakeView } from "@/hooks/use-pet-intake";
import { invalidatePetsCache, usePets, type Pet } from "@/hooks/use-pets";
import { getT, useT, type Messages } from "@/i18n";
import { BACK_CHEVRON } from "@/i18n/direction";
import { requireOnline } from "@/offline/require-online";
import { petProfileBase, profileChanges } from "@/server/health/existing-pet";
import type { IntakeProposal, ProfileField } from "@/server/health/types";
import { useTheme } from "@/theme";
import { CONTENT_COLUMN } from "@/theme/layout";
import { PLAN_LIMITS } from "@/server/plan/limits";
import { handlePlanLimit } from "@/utils/paywall";

/** After confirming, how long to wait for the record to be written before going back anyway. */
const APPLY_WAIT_MS = 20_000;

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** What the wait says it's doing, from the intake's real progress. */
function readingStep(view: IntakeView | null, t: Messages): string {
  const copy = t.healthRecords.loading;
  const docs = view?.documents ?? [];
  const pending = docs.filter((d) => d.status === "uploaded" || d.status === "reading");
  if (docs.length && pending.length) return copy.readingDocuments(docs.length - pending.length + 1, docs.length);
  return copy.puttingTogether;
}

/**
 * Vet documents added to a pet that already exists, from Health Records: the
 * owner adds them, PETTO reads them, and the owner reviews what was found.
 * Nothing is written to the pet, its health record or its reminders until
 * they confirm. Profile facts a document contradicts are shown both ways.
 */
export default function AddDocumentsScreen() {
  const { colors } = useTheme();
  const t = useT();
  const { petId } = useLocalSearchParams<{ petId: string }>();
  const { pets } = usePets();
  const pet = pets.find((p) => p.id === petId) ?? null;

  return (
    <ScreenBackground fullWidth>
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <View className={`flex-row items-center px-5 pb-3 pt-3 ${CONTENT_COLUMN}`}>
          <Pressable
            hitSlop={3}
            accessibilityRole="button"
            accessibilityLabel={t.common.goBack}
            onPress={() => router.back()}
            className="h-11 w-11 items-center justify-center active:opacity-70"
          >
            <Ionicons name={BACK_CHEVRON} size={24} color={colors.textPrimary} />
          </Pressable>
          <View className="flex-1 items-center">
            <Text accessibilityRole="header" className="text-h2 font-bold text-text-primary">
              {t.healthRecords.addDocuments.title}
            </Text>
            {pet ? <Text className="text-caption text-text-secondary">{pet.name}</Text> : null}
          </View>
          <View className="h-11 w-11" />
        </View>
        {pet ? <AddDocumentsFlow key={pet.id} pet={pet} /> : <PettoLoader inline />}
      </SafeAreaView>
    </ScreenBackground>
  );
}

function AddDocumentsFlow({ pet }: { pet: Pet }) {
  const t = useT();
  const copy = t.healthRecords.addDocuments;
  const { apiFetch } = useApi();
  const record = useHealthRecords(pet.id);
  const held = record.record?.documents.length ?? 0;
  const documents = usePetDocuments({ alreadyHeld: held });
  const viewer = useDocumentViewer();

  const [intakeId, setIntakeId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [saving, setSaving] = useState(false);
  const { view, error: pollError } = usePetIntake(intakeId);

  const [proposal, setProposal] = useState<IntakeProposal | null>(null);
  const [profile, setProfile] = useState<Partial<Record<ProfileField, string>>>({});
  const [health, setHealth] = useState<Record<string, HealthChoice>>({});
  const [reminders, setReminders] = useState<Record<string, ReminderChoice>>({});
  const [editingItem, setEditingItem] = useState<string | null>(null);

  // The pet as it is, which every document value is set against.
  const current = useMemo(() => petProfileBase(pet), [pet]);
  const changedFields = useMemo(
    () => (proposal ? profileChanges(proposal.profile, current.base) : []),
    [proposal, current],
  );

  // The proposal arrives once: everything starts from it, then it's the owner's.
  if (view?.status === "ready" && view.proposal && !proposal) {
    const p = view.proposal;
    setProposal(p);
    setProfile(
      Object.fromEntries(
        profileChanges(p.profile, current.base).map((f) => [f, defaultProfileChoice(p.profile[f], current.base[f])]),
      ),
    );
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
  const failed = !!pollError || view?.status === "failed";

  // Leaving before confirming lets go of the uploads; ones no pet takes are deleted after a day.
  const { clear } = documents;
  useEffect(() => clear, [clear]);

  const documentName = (id: string) =>
    proposal?.documents.find((d) => d.id === id)?.displayName ?? t.healthRecords.review.aDocument;

  const read = async () => {
    if (!requireOnline()) return;
    setSubmitting(true);
    try {
      const result = (await apiFetch(`/api/pets/${pet.id}/documents`, {
        method: "POST",
        body: JSON.stringify({ documentIds: documents.documentIds, timezone: timeZone() }),
      })) as { intakeId: string };
      setIntakeId(result.intakeId);
    } catch (err) {
      const e = err as Error & { code?: string };
      const t = getT();
      if (/network/i.test(e.message)) Alert.alert(t.healthRecords.offline.title, t.healthRecords.offline.body);
      // Free's documents or reads are used: the paywall explains.
      else if (handlePlanLimit(e)) return;
      else if (e.code === "daily_document_limit") Alert.alert(copy.limitTitle, copy.dailyLimit(PLAN_LIMITS.plus.documentReadsPerDay));
      else if (e.code === "too_many") Alert.alert(t.healthRecords.upload.limitTitle, t.healthRecords.upload.errors.too_many(documents.limit));
      else Alert.alert(t.common.somethingWentWrong, copy.readFailed);
    } finally {
      setSubmitting(false);
    }
  };

  const confirm = async () => {
    if (!intakeId || !proposal || !requireOnline()) return;
    setSaving(true);
    try {
      await apiFetch(`/api/pets/intake/${intakeId}/confirm`, {
        method: "POST",
        body: JSON.stringify({
          profile,
          healthItems: Object.entries(health)
            .filter(([, h]) => h.included)
            .map(([key, h]) => ({ key, entry: h.entry })),
          reminders: Object.entries(reminders)
            .filter(([, r]) => r.included && r.date)
            .map(([key, r]) => ({ key, title: r.title, date: r.date!, times: r.times })),
          timezone: timeZone(),
        }),
      });
      // The record and reminders are written in the background: wait for them, briefly.
      const started = Date.now();
      while (Date.now() - started < APPLY_WAIT_MS) {
        const next = (await apiFetch(`/api/pets/intake/${intakeId}`).catch(() => null)) as IntakeView | null;
        if (next?.status === "applied") break;
        await new Promise((r) => setTimeout(r, 1200));
      }
      if (changedFields.some((f) => profile[f] !== current.base[f])) invalidatePetsCache();
      router.back();
    } catch (err) {
      const e = err as Error & { code?: string };
      const t = getT();
      if (/network/i.test(e.message)) Alert.alert(t.healthRecords.offline.title, t.healthRecords.offline.body);
      else if (e.code === "reminder_in_past") Alert.alert(t.common.couldntSave, copy.reminderInPast);
      else Alert.alert(t.common.couldntSave, copy.saveFailed);
      setSaving(false);
    }
  };

  // ─── Reading ───
  if (intakeId && !proposal && !failed) {
    return (
      <View className={`flex-1 items-center justify-center px-8 ${CONTENT_COLUMN}`}>
        <AppImage name="processing-documents" contentFit="contain" style={{ width: 280, height: 224 }} />
        <Text accessibilityLiveRegion="polite" className="mt-6 text-center text-body text-text-secondary">
          {readingStep(view, t)}
        </Text>
        <LoadingDots className="mt-6" />
      </View>
    );
  }

  // ─── Couldn't read them ───
  if (intakeId && !proposal && failed) {
    return (
      <View className={`flex-1 justify-center px-4 ${CONTENT_COLUMN}`}>
        <TipCard
          icon="file-alert-outline"
          title={t.healthRecords.review.couldntReadAll}
          body={pollError === "offline" ? t.healthRecords.offline.body : copy.readFailed}
        />
        <SheetFooter>
          <View className="flex-1">
            <PrimaryButton label={t.common.goBack} onPress={() => router.back()} />
          </View>
        </SheetFooter>
      </View>
    );
  }

  // ─── Review ───
  if (proposal) {
    const editing = editingItem ? health[editingItem] : null;
    const nothing = !changedFields.length && !proposal.health.length && !proposal.reminders.length;
    return (
      <>
        <ScrollView
          className="flex-1"
          contentContainerClassName={CONTENT_COLUMN}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 12 }}
          showsVerticalScrollIndicator={false}
        >
          <Text className="px-1 text-body text-text-secondary">{copy.reviewIntro}</Text>
          <UnreadDocuments documents={proposal.documents} />
          {changedFields.length > 0 && (
            <>
              <ReviewSectionTitle>{t.healthRecords.sections.profile}</ReviewSectionTitle>
              <ProfileChangesSection
                profile={proposal.profile}
                fields={changedFields}
                current={current.base}
                ageEstimate={current.ageEstimate}
                pet={{ species: pet.species, breed: pet.breed, weightKg: pet.weightKg }}
                choices={profile}
                documentName={documentName}
                opening={viewer.opening}
                onChange={(field, value) => setProfile((prev) => ({ ...prev, [field]: value }))}
                onOpenDocument={viewer.open}
              />
            </>
          )}
          {proposal.health.length > 0 && (
            <>
              <ReviewSectionTitle>{t.healthRecords.sections.health}</ReviewSectionTitle>
              <HealthReviewSection
                items={proposal.health}
                choices={health}
                documentName={documentName}
                opening={viewer.opening}
                onToggle={(key) => setHealth((prev) => ({ ...prev, [key]: { ...prev[key], included: !prev[key].included } }))}
                onEdit={setEditingItem}
                onPickDate={(key, field, iso) => {
                  setHealth((prev) => ({
                    ...prev,
                    [key]: {
                      ...prev[key],
                      entry: { ...prev[key].entry, data: { ...prev[key].entry.data, [field]: iso } } as HealthChoice["entry"],
                    },
                  }));
                  // Picking a date the document left open also settles its reminder.
                  const linked = proposal.reminders.find((r) => r.healthItemKey === key && r.dateOptions.includes(iso));
                  if (linked) setReminders((prev) => ({ ...prev, [linked.key]: { ...prev[linked.key], date: iso, included: true } }));
                }}
                onOpenDocument={viewer.open}
              />
            </>
          )}
          {proposal.reminders.length > 0 && (
            <>
              <ReviewSectionTitle>{t.healthRecords.sections.reminders}</ReviewSectionTitle>
              <RemindersReviewSection
                reminders={proposal.reminders}
                choices={reminders}
                documentName={documentName}
                opening={viewer.opening}
                onToggle={(key) => setReminders((prev) => ({ ...prev, [key]: { ...prev[key], included: !prev[key].included } }))}
                onChange={(key, change) => setReminders((prev) => ({ ...prev, [key]: { ...prev[key], ...change } }))}
                onOpenDocument={viewer.open}
              />
            </>
          )}
          {nothing && <Text className="px-1 text-caption text-text-secondary">{copy.nothingNew}</Text>}
        </ScrollView>
        <SheetFooter>
          <View className="flex-1">
            <PrimaryButton label={copy.save} loading={saving} onPress={() => void confirm()} />
          </View>
        </SheetFooter>
        <HealthEntrySheet
          visible={!!editing}
          entry={editing?.entry ?? null}
          title={t.healthRecords.entrySheet.editTitle}
          onClose={() => setEditingItem(null)}
          onSave={(entry) => {
            if (editingItem) setHealth((prev) => ({ ...prev, [editingItem]: { included: true, entry } }));
            setEditingItem(null);
          }}
        />
        {viewer.viewer}
      </>
    );
  }

  // ─── Adding the documents ───
  const ready = documents.documentIds.length > 0 && !documents.uploading;
  return (
    <>
      <ScrollView
        className="flex-1"
        contentContainerClassName={CONTENT_COLUMN}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 12 }}
        showsVerticalScrollIndicator={false}
      >
        <Text className="px-1 text-body text-text-secondary">{copy.intro(pet.name)}</Text>
        <DocumentUploadArea documents={documents} />
        <TipCard icon="clipboard-check-outline" title={copy.reviewFirstTitle} body={copy.reviewFirstBody} />
      </ScrollView>
      <SheetFooter>
        <View className="flex-1">
          <PrimaryButton
            label={copy.read}
            loading={submitting}
            disabled={!ready || record.loading}
            onPress={() => void read()}
          />
        </View>
      </SheetFooter>
    </>
  );
}
