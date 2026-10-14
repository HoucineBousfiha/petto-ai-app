import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "@/components/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { CareActivitySkeleton } from "@/components/CareActivitySkeleton";
import { ScreenBackground } from "@/components/ScreenBackground";
import { ActionRow, SheetCard } from "@/components/sheet";
import { useDocumentViewer } from "@/components/health/DocumentViewer";
import { emptyEntry, HealthEntrySheet } from "@/components/health/HealthEntrySheet";
import { entryDetails, entryTitle, formatDay, KIND_ICONS } from "@/components/health/format";
import {
  daysBetween,
  HealthOverview,
  OVERDUE_SHOWN_DAYS,
  QuickAddChips,
  vaccineStatus,
  type UpcomingItem,
  type VaccineStatus,
} from "@/components/health/HealthOverview";
import { pickActivePet, useActivePet } from "@/hooks/use-active-pet";
import { useHealthReport } from "@/hooks/use-health-report";
import { useHealthRecords, type HealthRecordDocument, type HealthRecordEntry } from "@/hooks/use-health-records";
import { usePets, type Pet } from "@/hooks/use-pets";
import { getT, useT } from "@/i18n";
import { BACK_CHEVRON } from "@/i18n/direction";
import type { HealthEntryInput, HealthKind } from "@/server/health/types";
import { useTheme } from "@/theme";
import { CONTENT_COLUMN } from "@/theme/layout";
import { latestDoseIds } from "@/utils/health-status";
import { requireOnline } from "@/offline/require-online";
import { PlusBadge } from "@/components/plus/PlusBadge";
import { useEntitlement } from "@/hooks/use-entitlement";
import { openPaywall } from "@/utils/paywall";

const pad = (n: number) => String(n).padStart(2, "0");
function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The selected pet's health record: health card, vaccinations, vet visits, documents. */
export default function HealthRecordsScreen() {
  const { colors, shadows } = useTheme();
  const t = useT();
  const { pets, loading: petsLoading } = usePets();
  const { activePetId } = useActivePet();
  const pet = pickActivePet(pets, activePetId);
  const report = useHealthReport(pet);

  return (
    <ScreenBackground fullWidth>
      <SafeAreaView className="flex-1" edges={["top"]}>
        <View className={`flex-row items-center justify-between px-5 pb-3 pt-3 ${CONTENT_COLUMN}`}>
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
            <Text accessibilityRole="header" className="text-h1 font-bold text-text-primary">
              {t.healthRecords.screen.title}
            </Text>
          </View>
          {pet ? (
            <Pressable
              hitSlop={3}
              accessibilityRole="button"
              accessibilityLabel={
                report.exporting
                  ? t.healthRecords.report.preparing
                  : report.needsPlus
                    ? t.plus.withPlus(t.healthRecords.report.export)
                    : t.healthRecords.report.export
              }
              accessibilityState={{ busy: report.exporting, disabled: report.exporting }}
              onPress={() => requireOnline() && void report.exportPdf()}
              disabled={report.exporting}
              className="h-11 w-11 items-center justify-center rounded-full border border-card-line bg-card active:opacity-70"
              style={shadows.card}
            >
              {report.exporting ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <MaterialCommunityIcons name="file-download-outline" size={22} color={colors.primary} />
              )}
              {/* The PDF is part of Plus: a small mark, not a lock. */}
              {report.needsPlus && (
                <View className="absolute -right-1 -top-1">
                  <PlusBadge compact />
                </View>
              )}
            </Pressable>
          ) : (
            <View className="h-11 w-11" />
          )}
        </View>

        {petsLoading && !pet ? (
          <View className={`px-5 pt-2 ${CONTENT_COLUMN}`}>
            <CareActivitySkeleton count={4} variant="home" />
          </View>
        ) : pet ? (
          // Keyed by pet, so switching pets starts afresh.
          <PetHealthRecord key={pet.id} pet={pet} />
        ) : (
          <EmptyState icon="paw" title={t.healthRecords.screen.noPet} />
        )}
      </SafeAreaView>
    </ScreenBackground>
  );
}

function PetHealthRecord({ pet }: { pet: Pet }) {
  const { colors } = useTheme();
  const t = useT();
  const copy = t.healthRecords;
  const health = useHealthRecords(pet.id);
  const viewer = useDocumentViewer();
  const [refreshing, setRefreshing] = useState(false);
  const [sheet, setSheet] = useState<{ entry: HealthRecordEntry | null; draft: HealthEntryInput | null; chooseKind: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyEntry, setBusyEntry] = useState<string | null>(null);
  const today = todayIso();

  // Back from adding documents (or anything else): what they added shows.
  const focusedBefore = useRef(false);
  const { refetch } = health;
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) void refetch();
      focusedBefore.current = true;
    }, [refetch]),
  );

  const entries = health.record?.entries ?? [];
  const documents = health.record?.documents ?? [];
  // How many documents a pet holds comes from the owner's plan; at Free's, the + offers Plus.
  const { plan, limits } = useEntitlement();
  const documentsFull = documents.length >= limits.documentsPerPet;
  const byKind = (...kinds: HealthKind[]) => entries.filter((e) => kinds.includes(e.kind));
  const asInput = (e: HealthRecordEntry) => ({ kind: e.kind, data: e.data }) as HealthEntryInput;

  const failed = (err: unknown) => {
    const t = getT();
    if (/network/i.test((err as Error).message)) Alert.alert(t.healthRecords.offline.title, t.healthRecords.offline.body);
    else Alert.alert(t.common.couldntSave, t.healthRecords.screen.saveFailed);
  };

  // Health records change on the server only: offline, the screen says so instead.
  const openAdd = (kind?: HealthKind) =>
    requireOnline() &&
    setSheet({ entry: null, draft: kind ? emptyEntry(kind) : null, chooseKind: !kind });
  const openEdit = (entry: HealthRecordEntry) =>
    requireOnline() && setSheet({ entry, draft: asInput(entry), chooseKind: false });

  const save = async (input: HealthEntryInput) => {
    setSaving(true);
    try {
      if (sheet?.entry) {
        const stalePlan = await health.updateEntry(sheet.entry.id, input);
        setSheet(null);
        if (stalePlan) {
          // PETTO never moves a live reminder by itself: the owner decides.
          const t = getT();
          Alert.alert(t.healthRecords.screen.dateMovedTitle, t.healthRecords.screen.dateMovedBody, [
            { text: t.healthRecords.screen.keepReminder, style: "cancel" },
            {
              text: t.healthRecords.screen.removeReminder,
              style: "destructive",
              onPress: () => void health.removePlan(stalePlan).catch(failed),
            },
          ]);
        }
      } else {
        await health.addEntry(input);
        setSheet(null);
      }
    } catch (err) {
      failed(err);
    } finally {
      setSaving(false);
    }
  };

  const remove = (entry: HealthRecordEntry) => {
    if (!requireOnline()) return;
    const t = getT();
    Alert.alert(t.healthRecords.screen.deleteEntryTitle, t.healthRecords.screen.deleteEntryBody, [
      { text: t.common.cancel, style: "cancel" },
      {
        text: t.common.delete,
        style: "destructive",
        onPress: async () => {
          try {
            setSheet(null);
            const plans = await health.deleteEntry(entry.id);
            if (plans.length) {
              Alert.alert(t.healthRecords.screen.reminderLeftTitle(plans.length), t.healthRecords.screen.reminderLeftBody(plans.length), [
                { text: t.healthRecords.screen.keepReminder, style: "cancel" },
                {
                  text: t.healthRecords.screen.removeReminder,
                  style: "destructive",
                  onPress: () => void health.removePlan(plans).catch(failed),
                },
              ]);
            }
          } catch (err) {
            failed(err);
          }
        },
      },
    ]);
  };

  const remind = async (entry: HealthRecordEntry) => {
    if (!requireOnline()) return;
    setBusyEntry(entry.id);
    try {
      await health.remind(entry.id);
    } catch (err) {
      failed(err);
    } finally {
      setBusyEntry(null);
    }
  };

  // Vet documents for this pet, read and reviewed on their own screen.
  const addDocuments = () =>
    requireOnline() && router.push({ pathname: "/add-documents", params: { petId: pet.id } });

  const removeDocument = (doc: HealthRecordDocument) => {
    if (!requireOnline()) return;
    const t = getT();
    Alert.alert(t.healthRecords.screen.deleteDocumentTitle, t.healthRecords.screen.deleteDocumentBody(doc.displayName), [
      { text: t.common.cancel, style: "cancel" },
      { text: t.common.delete, style: "destructive", onPress: () => void health.deleteDocument(doc.id).catch(failed) },
    ]);
  };

  if (health.loading) {
    return (
      <View className={`px-5 pt-2 ${CONTENT_COLUMN}`}>
        <CareActivitySkeleton count={4} variant="home" />
      </View>
    );
  }
  if (health.error && !health.record) {
    return (
      <EmptyState
        icon={health.error === "offline" ? "cloud-offline-outline" : "alert-circle-outline"}
        title={health.error === "offline" ? copy.offline.title : t.common.somethingWentWrong}
        body={health.error === "offline" ? copy.offline.body : t.common.checkConnection}
        action={{ label: t.common.tryAgain, onPress: () => void health.refetch() }}
      />
    );
  }

  const cardEntries = byKind("allergy", "condition", "medication", "microchip", "spay_neuter", "vet_contact");
  const vaccinations = byKind("vaccination").sort((a, b) =>
    String((b.data as { dateGiven?: string }).dateGiven ?? "").localeCompare(String((a.data as { dateGiven?: string }).dateGiven ?? "")),
  );
  const visits = byKind("vet_visit").sort((a, b) =>
    String((b.data as { date?: string }).date ?? "").localeCompare(String((a.data as { date?: string }).date ?? "")),
  );
  const nothingYet = !entries.length && !documents.length && !pet.allergies;

  // Only a vaccine's latest dose says where it stands; older doses are history.
  const latestDoses = latestDoseIds(vaccinations);
  const statusOf = (e: HealthRecordEntry): VaccineStatus | undefined => {
    const nextDue = (e.data as { nextDue?: string | null }).nextDue;
    return latestDoses.has(e.id) && nextDue ? vaccineStatus(nextDue, today) : undefined;
  };

  type Dates = {
    dateGiven?: string | null;
    nextDue?: string | null;
    date?: string | null;
    followUpDate?: string | null;
    startDate?: string | null;
    status?: string;
  };
  // What's due next, the soonest per entry: a vaccination, vet visit or surgery still
  // ahead, a vaccine's next dose (lately missed ones too), a follow-up, a medicine's start.
  const datesOf = (e: HealthRecordEntry): string[] => {
    const d = e.data as Dates;
    const ahead = (...dates: (string | null | undefined)[]) => dates.filter((date): date is string => !!date && date >= today);
    switch (e.kind) {
      case "vaccination": {
        const due = latestDoses.has(e.id) && d.nextDue && daysBetween(today, d.nextDue) >= -OVERDUE_SHOWN_DAYS ? [d.nextDue] : [];
        return [...ahead(d.dateGiven), ...due];
      }
      case "vet_visit":
        return ahead(d.date, d.followUpDate);
      case "spay_neuter":
        return d.status === "yes" ? ahead(d.date) : [];
      case "medication":
        return ahead(d.startDate);
      default:
        return [];
    }
  };
  const upcoming: UpcomingItem[] = entries
    .flatMap((entry) => {
      const soonest = datesOf(entry).sort()[0];
      return soonest ? [{ entry, date: soonest }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 2);

  // The date an entry's reminder is for: its next dose or follow-up, else the appointment
  // itself, or a medicine's course while it runs. Null when nothing is ahead.
  const reminderDateOf = (e: HealthRecordEntry): string | null => {
    const d = e.data as Dates & { endDate?: string | null };
    if (e.kind === "vaccination" || e.kind === "vet_visit") {
      const due = e.kind === "vaccination" ? (latestDoses.has(e.id) ? d.nextDue : null) : d.followUpDate;
      const appointment = e.kind === "vaccination" ? d.dateGiven : d.date;
      if (due && due >= today) return due;
      return appointment && appointment >= today ? appointment : null;
    }
    if (e.kind === "spay_neuter") return d.status === "yes" && d.date && d.date >= today ? d.date : null;
    if (e.kind === "medication") {
      const last = d.endDate ?? d.startDate;
      return d.startDate && last && last >= today ? (d.startDate >= today ? d.startDate : today) : null;
    }
    return null;
  };

  const entryRow = (entry: HealthRecordEntry, reminderDate?: string | null, timeline?: { last: boolean }) => (
    <EntryRow
      key={entry.id}
      entry={entry}
      today={today}
      status={entry.kind === "vaccination" ? statusOf(entry) : undefined}
      timeline={timeline}
      onPress={() => openEdit(entry)}
      onOpenSource={entry.sourceDocumentId ? () => viewer.open(entry.sourceDocumentId!) : undefined}
      reminder={
        reminderDate && reminderDate >= today
          ? entry.reminder
            ? { on: true, label: copy.screen.reminderOn(formatDay(entry.reminder.date, t)) }
            : { on: false, label: copy.screen.remindMe, busy: busyEntry === entry.id, onPress: () => void remind(entry) }
          : undefined
      }
    />
  );

  return (
    <>
      <ScrollView
        className="flex-1"
        contentContainerClassName={CONTENT_COLUMN}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, gap: 14 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await health.refetch();
              setRefreshing(false);
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {health.error === "offline" && (
          <View className="flex-row items-center gap-2 rounded-2xl bg-tip px-4 py-3">
            <Ionicons name="cloud-offline-outline" size={18} color={colors.tipIcon} />
            <Text className="flex-1 text-caption text-text-secondary">{copy.offline.body}</Text>
          </View>
        )}

        <HealthOverview
          pet={pet}
          counts={{ vaccines: vaccinations.length, visits: visits.length, documents: documents.length }}
          upcoming={upcoming}
          nothingYet={nothingYet}
          today={today}
          busyEntry={busyEntry}
          onOpen={openEdit}
          onRemind={(entry) => void remind(entry)}
        />

        <QuickAddChips onAdd={openAdd} />

        <Section
          icon="card-account-details-outline"
          title={copy.screen.healthCard}
          // Once it has something; until then the dashed row is the way in.
          onAdd={cardEntries.length || pet.allergies ? () => openAdd() : undefined}
        >
          {pet.allergies ? (
            <InfoRow icon="alert-circle-outline" label={copy.screen.profileAllergies} value={pet.allergies} />
          ) : null}
          {cardEntries.length
            ? cardEntries.map((e) => entryRow(e, reminderDateOf(e)))
            : !pet.allergies && (
                <AddFirst title={copy.screen.addFirstCard} onPress={() => openAdd()} />
              )}
        </Section>

        <Section
          icon="needle"
          title={copy.screen.vaccinations} count={vaccinations.length}
          onAdd={vaccinations.length ? () => openAdd("vaccination") : undefined}
        >
          {vaccinations.length ? (
            vaccinations.map((e, i) =>
              entryRow(e, reminderDateOf(e), {
                last: i === vaccinations.length - 1,
              }),
            )
          ) : (
            <AddFirst
              title={copy.screen.addFirstVaccination}
              description={copy.screen.emptyVaccinations}
              onPress={() => openAdd("vaccination")}
            />
          )}
        </Section>

        <Section
          icon="stethoscope"
          title={copy.screen.vetVisits} count={visits.length}
          onAdd={visits.length ? () => openAdd("vet_visit") : undefined}
        >
          {visits.length ? (
            visits.map((e, i) =>
              entryRow(e, reminderDateOf(e), { last: i === visits.length - 1 }),
            )
          ) : (
            <AddFirst title={copy.screen.addFirstVisit} description={copy.screen.emptyVisits} onPress={() => openAdd("vet_visit")} />
          )}
        </Section>

        <Section
          icon="file-document-multiple-outline"
          title={copy.screen.documents}
          count={documents.length}
          onAdd={
            !documents.length
              ? undefined
              : !documentsFull
                ? addDocuments
                : plan === "free"
                  ? () => openPaywall("documentsPerPet")
                  : undefined
          }
        >
          {documents.length ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              // Out to the card's edges, so a long row scrolls under them.
              style={{ marginHorizontal: -14 }}
              contentContainerStyle={{ paddingHorizontal: 14, gap: 12 }}
            >
              {documents.map((doc) => (
                <DocumentThumb
                  key={doc.id}
                  doc={doc}
                  opening={viewer.opening === doc.id}
                  onOpen={() => viewer.open(doc.id)}
                  onDelete={() => removeDocument(doc)}
                />
              ))}
            </ScrollView>
          ) : (
            <AddFirst
              title={copy.addDocuments.addFirst}
              description={copy.screen.emptyDocuments}
              onPress={addDocuments}
            />
          )}
        </Section>
      </ScrollView>

      <HealthEntrySheet
        visible={!!sheet}
        entry={sheet?.draft ?? null}
        title={sheet?.entry ? copy.entrySheet.editTitle : copy.entrySheet.addTitle}
        chooseKind={sheet?.chooseKind}
        saving={saving}
        onClose={() => setSheet(null)}
        onSave={(input) => void save(input)}
        onDelete={sheet?.entry ? () => remove(sheet.entry!) : undefined}
      />
      {viewer.viewer}
    </>
  );
}

function Section({
  icon,
  title,
  count,
  onAdd,
  children,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  /** How many it holds, shown beside Add once there are any. */
  count?: number;
  onAdd?: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <SheetCard
      icon={icon}
      title={title}
      accessory={
        <View className="-my-2 flex-row items-center gap-1">
          {count ? (
            <View
              accessible
              accessibilityLabel={`${title}: ${count}`}
              className="min-w-[24px] items-center rounded-full bg-tint px-2 py-0.5"
            >
              <Text className="text-[12px] font-semibold text-primary">{count}</Text>
            </View>
          ) : null}
          {onAdd ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.healthRecords.screen.addTo(title)}
              onPress={onAdd}
              hitSlop={6}
              className="h-11 flex-row items-center gap-1 rounded-full px-2 active:opacity-60"
            >
              <Ionicons name="add" size={18} color={colors.primary} />
              <Text className="text-[13px] font-semibold text-primary">{t.healthRecords.screen.add}</Text>
            </Pressable>
          ) : null}
        </View>
      }
    >
      <View className="gap-2">{children}</View>
    </SheetCard>
  );
}

/** An empty section's way in: a dashed row that opens the right form. */
function AddFirst({ title, description, onPress }: { title: string; description?: string; onPress: () => void }) {
  return <ActionRow dashed compact icon="plus" title={title} description={description} onPress={onPress} />;
}

function InfoRow({ icon, label, value }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View accessible className="flex-row items-start rounded-2xl border border-line bg-field px-3 py-3">
      <MaterialCommunityIcons name={icon} size={20} color={colors.textSecondary} style={{ marginTop: 1 }} />
      <View className="ms-3 flex-1">
        <Text className="text-[12px] font-medium text-text-secondary">{label}</Text>
        <Text className="mt-0.5 text-body text-text-primary">{value}</Text>
      </View>
    </View>
  );
}

function EntryRow({
  entry,
  today,
  onPress,
  onOpenSource,
  reminder,
  status,
  timeline,
}: {
  entry: HealthRecordEntry;
  today: string;
  onPress: () => void;
  onOpenSource?: () => void;
  reminder?: { on: boolean; label: string; busy?: boolean; onPress?: () => void };
  /** A vaccine's latest dose: up to date, due soon or overdue. */
  status?: VaccineStatus;
  /** Drawn on a timeline, newest first; the last one ends the line. */
  timeline?: { last: boolean };
}) {
  const { colors } = useTheme();
  const t = useT();
  const copy = t.healthRecords;
  const input = { kind: entry.kind, data: entry.data } as HealthEntryInput;
  const title = entryTitle(input, t);
  const details = entryDetails(input, t, today);
  const fromDocument = entry.origin === "document";

  const card = (
    <View className="rounded-2xl border border-line bg-field">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.common.labelValue(
          copy.kinds[entry.kind],
          [title, status ? copy.screen[status] : null, ...details].filter(Boolean).join(", "),
        )}
        accessibilityHint={copy.screen.editHint}
        onPress={onPress}
        className="flex-row items-start px-3 py-3 active:opacity-80"
      >
        {/* On a timeline the icon sits on the line instead. */}
        {!timeline && (
          <View className="me-3 h-9 w-9 items-center justify-center rounded-full bg-tint">
            <MaterialCommunityIcons name={KIND_ICONS[entry.kind]} size={18} color={colors.primary} />
          </View>
        )}
        <View className="flex-1">
          <View className="flex-row items-center gap-2">
            <Text className="shrink text-[12px] font-medium text-text-secondary">{copy.kinds[entry.kind]}</Text>
            {status && <StatusBadge status={status} />}
          </View>
          <Text className="text-body font-semibold text-text-primary">{title}</Text>
          {details.map((line, i) => (
            <Text key={i} className="mt-0.5 text-caption text-text-secondary">
              {line}
            </Text>
          ))}
        </View>
        <Ionicons name="pencil-outline" size={16} color={colors.textMuted} style={{ marginTop: 2 }} />
      </Pressable>
      {(fromDocument || reminder) && (
        <View className="flex-row flex-wrap items-center gap-2 px-3 pb-3">
          {fromDocument && (
            <Pressable
              hitSlop={6}
              accessibilityRole={onOpenSource ? "button" : "text"}
              accessibilityLabel={onOpenSource ? copy.screen.openSource : copy.screen.fromDocument}
              disabled={!onOpenSource}
              onPress={onOpenSource}
              className="min-h-[32px] flex-row items-center gap-1 rounded-full bg-tint px-2.5 active:opacity-70"
            >
              <MaterialCommunityIcons name="file-document-outline" size={13} color={colors.primary} />
              <Text className="text-[12px] font-medium text-primary">{copy.screen.fromDocument}</Text>
            </Pressable>
          )}
          {reminder &&
            (reminder.on ? (
              <View className="min-h-[32px] flex-row items-center gap-1 rounded-full bg-success-light px-2.5">
                <Ionicons name="notifications" size={13} color={colors.successText} />
                <Text className="text-[12px] font-medium text-success-text">{reminder.label}</Text>
              </View>
            ) : (
              <Pressable
                hitSlop={3}
                accessibilityRole="button"
                onPress={reminder.onPress}
                disabled={reminder.busy}
                className="h-11 flex-row items-center gap-1.5 overflow-hidden rounded-full border border-primary-light bg-card px-3.5 active:opacity-70"
              >
                {reminder.busy ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Ionicons name="notifications-outline" size={15} color={colors.primary} />
                )}
                <Text className="text-[13px] font-semibold text-primary">{reminder.label}</Text>
              </Pressable>
            ))}
        </View>
      )}
    </View>
  );

  if (!timeline) return card;
  // The kind's icon sits on the line, so the dates read as one history.
  return (
    <View className="flex-row">
      <View className="me-2.5 items-center" style={{ width: 32 }}>
        <View className="mt-2.5 h-8 w-8 items-center justify-center rounded-full border-2 border-card bg-tint">
          <MaterialCommunityIcons name={KIND_ICONS[entry.kind]} size={15} color={colors.primary} />
        </View>
        {!timeline.last && <View className="w-[2px] flex-1 rounded-full bg-tint-line" style={{ marginBottom: -10 }} />}
      </View>
      <View className="flex-1">{card}</View>
    </View>
  );
}

function StatusBadge({ status }: { status: VaccineStatus }) {
  const t = useT();
  const [bg, fg] =
    status === "overdue"
      ? ["bg-danger-tint", "text-error"]
      : status === "dueSoon"
        ? ["bg-accent-tint", "text-accent-text"]
        : ["bg-success-light", "text-success-text"];
  return (
    <View className={`rounded-full px-2 py-0.5 ${bg}`}>
      <Text className={`text-[11px] font-semibold ${fg}`}>{t.healthRecords.screen[status]}</Text>
    </View>
  );
}

function DocumentThumb({
  doc,
  opening,
  onOpen,
  onDelete,
}: {
  doc: HealthRecordDocument;
  opening: boolean;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <View style={{ width: 96 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.healthRecords.screen.openDocument(doc.displayName)}
        accessibilityHint={t.healthRecords.screen.documentHint}
        onPress={onOpen}
        onLongPress={onDelete}
        className="h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border border-line bg-tint active:opacity-80"
      >
        {doc.thumbnailUrl ? (
          <Image source={{ uri: doc.thumbnailUrl }} style={{ width: 96, height: 96 }} contentFit="cover" />
        ) : (
          <MaterialCommunityIcons name={doc.kind === "pdf" ? "file-pdf-box" : "file-image-outline"} size={36} color={colors.primary} />
        )}
        {opening && (
          <View className="absolute inset-0 items-center justify-center bg-card/60">
            <ActivityIndicator color={colors.primary} />
          </View>
        )}
      </Pressable>
      <View className="mt-1 flex-row items-center">
        <Text numberOfLines={1} className="flex-1 text-[12px] text-text-secondary">
          {doc.displayName}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.healthRecords.screen.deleteDocumentLabel(doc.displayName)}
          onPress={onDelete}
          hitSlop={10}
          className="h-7 w-7 items-center justify-center"
        >
          <Ionicons name="trash-outline" size={14} color={colors.textMuted} />
        </Pressable>
      </View>
    </View>
  );
}

function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void };
}) {
  const { colors } = useTheme();
  return (
    <View className={`flex-1 items-center justify-center px-8 ${CONTENT_COLUMN}`}>
      <Ionicons name={icon} size={48} color={colors.textMuted} />
      <Text className="mt-4 text-center text-h2 font-semibold text-text-primary">{title}</Text>
      {body ? <Text className="mt-2 text-center text-body text-text-secondary">{body}</Text> : null}
      {action ? (
        <Pressable
          accessibilityRole="button"
          onPress={action.onPress}
          className="mt-6 rounded-full bg-primary px-8 py-3 active:opacity-80"
        >
          <Text className="text-button font-semibold text-on-primary">{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
