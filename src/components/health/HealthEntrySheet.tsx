import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Text } from "@/components/Text";
import { BottomSheet } from "../BottomSheet";
import { PrimaryButton } from "../PrimaryButton";
import {
  ChoicePill,
  FieldLabel,
  SecondaryButton,
  SheetCard,
  SheetFooter,
  SheetHeader,
  SheetTextField,
  TipCard,
} from "../sheet";
import { useT } from "@/i18n";
import {
  HEALTH_KINDS,
  healthEntrySchema,
  type HealthEntryInput,
  type HealthKind,
} from "@/server/health/types";
import { DateInput } from "./DateInputs";
import { KIND_ICONS } from "./format";

/** An empty entry of a kind, for adding one by hand. */
export function emptyEntry(kind: HealthKind): HealthEntryInput {
  switch (kind) {
    case "vaccination":
      return { kind, data: { name: "", dateGiven: null, nextDue: null, clinic: null } };
    case "medication":
      return { kind, data: { name: "", instructions: null, startDate: null, endDate: null } };
    case "allergy":
    case "condition":
      return { kind, data: { name: "", notes: null } };
    case "vet_visit":
      return { kind, data: { date: null, clinic: null, reason: null, notes: null, followUpDate: null } };
    case "vet_contact":
      return { kind, data: { clinic: "", vetName: null, phone: null, address: null } };
    case "microchip":
      return { kind, data: { number: "" } };
    case "spay_neuter":
      return { kind, data: { status: "yes", date: null } };
  }
}

/**
 * Adds or edits one entry of the health record, by hand: no AI involved. On
 * the review screen it edits what a document said before it's saved.
 */
export function HealthEntrySheet(props: {
  visible: boolean;
  /** The entry to edit; null starts a new one. */
  entry: HealthEntryInput | null;
  title: string;
  /** Adding by hand: the owner picks what kind of entry first. */
  chooseKind?: boolean;
  onSave: (entry: HealthEntryInput) => void;
  onDelete?: () => void;
  onClose: () => void;
  saving?: boolean;
}) {
  return (
    <BottomSheet visible={props.visible} onClose={props.onClose} fullScreen surface="cream">
      <SheetHeader title={props.title} onClose={props.onClose} />
      {/* Starts from the entry each time the sheet opens. */}
      <EntryForm key={`${props.visible}`} {...props} />
    </BottomSheet>
  );
}

function EntryForm({
  entry,
  chooseKind,
  onSave,
  onDelete,
  saving,
}: {
  entry: HealthEntryInput | null;
  chooseKind?: boolean;
  onSave: (entry: HealthEntryInput) => void;
  onDelete?: () => void;
  saving?: boolean;
}) {
  const t = useT();
  const copy = t.healthRecords;
  const [draft, setDraft] = useState<HealthEntryInput>(entry ?? emptyEntry("vaccination"));
  const [invalid, setInvalid] = useState(false);

  // Every field is a string or null; blanks are saved as null.
  const set = (key: string, value: string | null) =>
    setDraft((d) => ({ ...d, data: { ...d.data, [key]: value === "" ? null : value } }) as HealthEntryInput);
  const setRequired = (key: string, value: string) =>
    setDraft((d) => ({ ...d, data: { ...d.data, [key]: value } }) as HealthEntryInput);
  const data = draft.data as Record<string, string | null | undefined>;
  const f = copy.fields;

  const save = () => {
    const checked = healthEntrySchema.safeParse(draft);
    if (!checked.success) {
      setInvalid(true);
      return;
    }
    onSave(checked.data);
  };

  const text = (key: string, label: string, opts: { required?: boolean; multiline?: boolean; phone?: boolean } = {}) => (
    <View className="mt-3" key={key}>
      <FieldLabel>{label}</FieldLabel>
      <SheetTextField
        value={data[key] ?? ""}
        onChangeText={(v) => (opts.required ? setRequired(key, v) : set(key, v))}
        placeholder={label}
        accessibilityLabel={label}
        multiline={opts.multiline}
        keyboardType={opts.phone ? "phone-pad" : "default"}
        maxLength={opts.multiline ? 1000 : 160}
      />
    </View>
  );
  const date = (key: string, label: string) => (
    <View className="mt-3" key={key}>
      <FieldLabel>{label}</FieldLabel>
      <DateInput label={label} value={data[key]} onChange={(v) => set(key, v)} />
    </View>
  );

  return (
    <>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 12 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {chooseKind && (
          <SheetCard title={copy.entrySheet.kindTitle}>
            <View className="flex-row flex-wrap gap-2">
              {HEALTH_KINDS.map((kind) => (
                <View key={kind} style={{ width: "48%" }}>
                  <ChoicePill
                    tall
                    label={copy.kinds[kind]}
                    icon={KIND_ICONS[kind]}
                    selected={draft.kind === kind}
                    onPress={() => setDraft(emptyEntry(kind))}
                  />
                </View>
              ))}
            </View>
          </SheetCard>
        )}

        <SheetCard icon={KIND_ICONS[draft.kind]} title={copy.kinds[draft.kind]}>
          <View className="-mt-3">
            {draft.kind === "vaccination" && [
              text("name", f.vaccineName, { required: true }),
              date("dateGiven", f.dateGiven),
              date("nextDue", f.nextDue),
              text("clinic", f.clinic),
            ]}
            {draft.kind === "medication" && [
              text("name", f.medicineName, { required: true }),
              text("instructions", f.instructions, { multiline: true }),
              date("startDate", f.startDate),
              date("endDate", f.endDate),
            ]}
            {(draft.kind === "allergy" || draft.kind === "condition") && [
              text("name", f.name, { required: true }),
              text("notes", f.notes, { multiline: true }),
            ]}
            {draft.kind === "vet_visit" && [
              date("date", f.visitDate),
              text("clinic", f.clinic),
              text("reason", f.reason),
              text("notes", f.notes, { multiline: true }),
              date("followUpDate", f.followUp),
            ]}
            {draft.kind === "vet_contact" && [
              text("clinic", f.clinic, { required: true }),
              text("vetName", f.vetName),
              text("phone", f.phone, { phone: true }),
              text("address", f.address, { multiline: true }),
            ]}
            {draft.kind === "microchip" && text("number", f.chipNumber, { required: true })}
            {draft.kind === "spay_neuter" && (
              <View className="mt-3">
                <FieldLabel>{f.spayed}</FieldLabel>
                <View className="flex-row gap-2">
                  {(["yes", "no"] as const).map((v) => (
                    <ChoicePill
                      tall
                      key={v}
                      label={v === "yes" ? f.yes : f.no}
                      selected={data.status === v}
                      onPress={() => setRequired("status", v)}
                    />
                  ))}
                </View>
                {date("date", f.spayDate)}
              </View>
            )}
          </View>
        </SheetCard>

        {draft.kind === "medication" && <TipCard icon="information-outline" body={copy.entrySheet.medicineNote} />}
        {invalid && (
          <Text accessibilityLiveRegion="polite" className="px-1 text-caption text-error">
            {copy.entrySheet.nameNeeded}
          </Text>
        )}
      </ScrollView>
      <SheetFooter>
        {onDelete && <SecondaryButton label={t.common.delete} tone="danger" icon="trash-outline" onPress={onDelete} />}
        <View className="flex-1">
          <PrimaryButton label={t.common.save} onPress={save} loading={saving} />
        </View>
      </SheetFooter>
    </>
  );
}
