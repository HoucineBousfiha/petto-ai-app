import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Text } from "@/components/Text";
import { BottomSheet } from "../BottomSheet";
import { CareTypeTile } from "../CareTypeTile";
import { PrimaryButton } from "../PrimaryButton";
import { FieldLabel, SheetCard, SheetFooter, SheetHeader, SheetTextField, TipCard } from "../sheet";
import { useT, type Messages } from "@/i18n";
import { useTheme } from "@/theme";
import type {
  HealthEntryInput,
  IntakeDocumentStatus,
  ProfileField,
  ProfileValues,
  ProposedField,
  ProposedHealthItem,
  ProposedReminder,
} from "@/server/health/types";
import { translateValue } from "@/utils/pet-details";
import { DateInput, TimeInput } from "./DateInputs";
import { describeAge, formatBirth, parseBirth, type AgeEstimate } from "@/utils/pet-age";
import { entryDetails, entryTitle, formatDay, formatMonth, KIND_ICONS, reviewReasonText } from "./format";

export type HealthChoice = { included: boolean; entry: HealthEntryInput };
export type ReminderChoice = { included: boolean; title: string; date: string | null; times: string[] };

/** The checkbox every proposed item has. */
function Checkbox({ checked, disabled }: { checked: boolean; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      className={`h-6 w-6 items-center justify-center rounded-md ${disabled ? "opacity-40" : ""}`}
      // A fill under the border keeps its corners round on Android.
      style={
        checked
          ? { backgroundColor: colors.primary }
          : { borderWidth: 2, borderColor: colors.outline, backgroundColor: colors.field, overflow: "hidden" }
      }
    >
      {checked && <Ionicons name="checkmark" size={16} color={colors.onPrimary} />}
    </View>
  );
}

/** "⚠ Please check: this date could be read two ways". */
export function PleaseCheck({ text }: { text: string | null }) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <View className="mt-1.5 flex-row items-start gap-1.5 self-start rounded-lg bg-accent-tint px-2 py-1">
      <Ionicons name="alert-circle" size={14} color={colors.accentText} style={{ marginTop: 1 }} />
      <Text className="shrink text-[12px] font-medium leading-4 text-accent-text">
        {text ? t.healthRecords.review.pleaseCheckReason(text) : t.healthRecords.review.pleaseCheck}
      </Text>
    </View>
  );
}

/** "📄 From vaccine-card.jpg · View": opens the original next to what was read. */
export function SourceChip({
  name,
  opening,
  onOpen,
}: {
  name: string;
  opening?: boolean;
  onOpen: () => void;
}) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.healthRecords.review.viewSource(name)}
      onPress={onOpen}
      hitSlop={6}
      className="mt-1.5 min-h-[32px] flex-row items-center gap-1.5 self-start rounded-full bg-tint px-2.5 py-1 active:opacity-70"
    >
      {opening ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : (
        <MaterialCommunityIcons name="file-document-outline" size={14} color={colors.primary} />
      )}
      <Text numberOfLines={1} className="max-w-[220px] text-[12px] font-medium text-primary">
        {t.healthRecords.review.fromDocument(name)}
      </Text>
      <Ionicons name="open-outline" size={13} color={colors.primary} />
    </Pressable>
  );
}

function OptionPills({
  options,
  value,
  label,
  onPick,
}: {
  options: string[];
  value: string | null;
  label: (option: string) => string;
  onPick: (option: string) => void;
}) {
  return (
    <View className="mt-2 flex-row flex-wrap gap-2">
      {options.map((option) => {
        const selected = value === option;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onPick(option)}
            className={`min-h-[44px] justify-center rounded-full border px-3.5 ${
              selected ? "border-primary bg-primary" : "border-line bg-field"
            }`}
          >
            <Text className={`text-[13px] font-semibold ${selected ? "text-on-primary" : "text-text-primary"}`}>
              {label(option)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Under a profile field: where its value came from, what a document changed,
 * or the two values to choose from when the owner and a document disagree.
 */
export function FieldNote({
  field,
  name,
  value,
  documentName,
  onChange,
  onOpenDocument,
  formatValue,
}: {
  field: ProposedField | undefined;
  name: string;
  value: string;
  documentName: (id: string) => string;
  onChange: (value: string) => void;
  onOpenDocument: (id: string) => void;
  formatValue?: (value: string) => string;
}) {
  const t = useT();
  const copy = t.healthRecords.review;
  if (!field) return null;
  const show = formatValue ?? ((v: string) => v);
  // A value the owner gave that a document only confirms needs no citation.
  const source =
    field.origin === "document" || field.changedFrom || field.options || field.needsReview
      ? (field.source ?? field.conflict?.source)
      : field.conflict?.source;
  const reason = field.needsReview ? reviewReasonText(field.reviewReasons ?? [], t) : null;

  return (
    <View className="mt-1.5" accessibilityLabel={name}>
      {field.changedFrom && value !== field.changedFrom ? (
        <View className="flex-row flex-wrap items-center gap-x-2">
          <Text className="text-[12px] leading-4 text-text-secondary">{copy.changedFrom(show(field.changedFrom))}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => onChange(field.changedFrom!)}
            hitSlop={8}
            className="min-h-[32px] justify-center"
          >
            <Text className="text-[12px] font-semibold text-primary">{copy.undo}</Text>
          </Pressable>
        </View>
      ) : null}
      {field.conflict ? (
        <>
          <Text className="text-[12px] leading-4 text-text-secondary">{copy.conflict}</Text>
          <OptionPills
            options={[field.conflict.typed, field.conflict.document]}
            value={value}
            label={(o) => (o === field.conflict!.typed ? copy.keepYours(show(o)) : copy.useDocument(show(o)))}
            onPick={onChange}
          />
        </>
      ) : null}
      {field.options && field.options.length > 1 ? (
        <>
          <Text className="text-[12px] leading-4 text-text-secondary">{copy.pickOne}</Text>
          <OptionPills options={field.options} value={value} label={show} onPick={onChange} />
        </>
      ) : null}
      {field.needsReview && !field.conflict && !(field.options && field.options.length > 1) ? (
        <PleaseCheck text={reason} />
      ) : null}
      {source ? (
        <SourceChip
          name={documentName(source.documentId)}
          onOpen={() => onOpenDocument(source.documentId)}
        />
      ) : null}
    </View>
  );
}

/**
 * Under the date of birth, when the description only estimated an age and a
 * document gives a date: both, as two choices. If they're far apart (12 years
 * against "about 1 to 4"), the paper may be another pet's, so it asks.
 */
export function BirthNote({
  field,
  birthdate,
  pet,
  documentName,
  onChange,
  onOpenDocument,
}: {
  field: ProposedField & { estimate: AgeEstimate };
  birthdate: string;
  pet: { species?: string | null; breed?: string | null; weightKg?: string | null };
  documentName: (id: string) => string;
  onChange: (birthdate: string) => void;
  onOpenDocument: (id: string) => void;
}) {
  const t = useT();
  const { colors } = useTheme();
  const copy = t.healthRecords.review;
  const fromDocument = describeAge({ ...pet, birthdate: field.value }, t);
  const estimate = describeAge({ ...pet, ageEstimate: field.estimate }, t);
  if (!fromDocument || !estimate) return null;
  const documentText = copy.bornOn(fromDocument.born ?? "", fromDocument.age);
  const mismatch = field.reviewReasons?.includes("age_mismatch");
  const options = [field.value, ""];

  return (
    <View className="mt-1.5">
      {mismatch ? (
        <View className="flex-row items-start gap-1.5 rounded-xl bg-accent-tint px-3 py-2.5">
          <Ionicons name="alert-circle" size={16} color={colors.accentText} style={{ marginTop: 1 }} />
          <View className="flex-1">
            <Text className="text-[13px] font-semibold text-accent-text">{copy.ageMismatchTitle}</Text>
            <Text className="mt-0.5 text-[12px] leading-4 text-text-secondary">
              {copy.ageMismatchBody(estimate.age, documentText)}
            </Text>
          </View>
        </View>
      ) : (
        <Text className="text-[12px] leading-4 text-text-secondary">{copy.estimateReplaced(estimate.age)}</Text>
      )}
      <OptionPills
        options={options}
        value={birthdate === field.value ? field.value : birthdate === "" ? "" : null}
        label={(o) => (o ? copy.useDocumentDate(documentText) : copy.keepEstimate(estimate.age))}
        onPick={onChange}
      />
      {field.source ? (
        <SourceChip name={documentName(field.source.documentId)} onOpen={() => onOpenDocument(field.source!.documentId)} />
      ) : null}
    </View>
  );
}

/** "Feb 25, 2014", "February 2014" or "2014" for a birth date; the text as is otherwise. */
export function formatBirthValue(value: string, t: Messages): string {
  const birth = parseBirth(value);
  return birth ? formatBirth(birth, t) : value;
}

/** Documents that couldn't be read: said plainly, and the flow carries on. */
export function UnreadDocuments({ documents }: { documents: IntakeDocumentStatus[] }) {
  const t = useT();
  const unread = documents.filter((d) => d.status === "unreadable" || d.status === "failed");
  if (!unread.length) return null;
  return (
    <TipCard
      icon="file-alert-outline"
      title={t.healthRecords.review.couldntRead(unread.length)}
      body={`${unread.map((d) => d.displayName).join(", ")}\n${t.healthRecords.review.couldntReadHint}`}
    />
  );
}

function sectionTitle(text: string) {
  return (
    <Text accessibilityRole="header" className="mt-2 px-1 text-[13px] font-bold uppercase tracking-wide text-text-secondary">
      {text}
    </Text>
  );
}

export function ReviewSectionTitle({ children }: { children: string }) {
  return sectionTitle(children);
}

/** The health record read from the documents: tick what's right, edit what isn't. */
export function HealthReviewSection({
  items,
  choices,
  documentName,
  opening,
  onToggle,
  onEdit,
  onPickDate,
  onOpenDocument,
}: {
  items: ProposedHealthItem[];
  choices: Record<string, HealthChoice>;
  documentName: (id: string) => string;
  opening: string | null;
  onToggle: (key: string) => void;
  onEdit: (key: string) => void;
  onPickDate: (key: string, field: string, iso: string) => void;
  onOpenDocument: (id: string) => void;
}) {
  const t = useT();
  const { colors } = useTheme();
  const copy = t.healthRecords.review;
  if (!items.length) return null;

  return (
    <SheetCard>
      <Text className="mb-2.5 text-caption text-text-secondary">{copy.healthHint}</Text>
      <View className="gap-2.5">
        {items.map((item) => {
          const choice = choices[item.key];
          if (!choice) return null;
          const entry = choice.entry;
          const title = entryTitle(entry, t);
          const details = entryDetails(entry, t);
          const data = entry.data as Record<string, unknown>;
          // Dates the document gave that still need the owner to pick one.
          const unsettled = Object.entries(item.unsettledDates ?? {}).filter(([field]) => !data[field]);
          const reason = item.needsReview ? reviewReasonText(item.reviewReasons, t) : null;
          return (
            <View
              key={item.key}
              className={`rounded-2xl border px-3 py-3 ${choice.included ? "border-line bg-field" : "border-card-line bg-card opacity-70"}`}
            >
              <View className="flex-row items-start">
                <Pressable
                  hitSlop={3}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: choice.included }}
                  accessibilityLabel={copy.include(t.healthRecords.kinds[entry.kind], title)}
                  onPress={() => onToggle(item.key)}
                  className="h-11 w-11 items-center justify-center"
                  style={{ marginStart: -8, marginTop: -8 }}
                >
                  <Checkbox checked={choice.included} />
                </Pressable>
                <View className="flex-1">
                  <View className="flex-row items-center gap-1.5">
                    <MaterialCommunityIcons name={KIND_ICONS[entry.kind]} size={15} color={colors.textSecondary} />
                    <Text className="text-[12px] font-medium text-text-secondary">{t.healthRecords.kinds[entry.kind]}</Text>
                  </View>
                  <Text className="mt-0.5 text-body font-semibold text-text-primary">{title}</Text>
                  {details.map((line, i) => (
                    <Text key={i} className="mt-0.5 text-caption text-text-secondary">
                      {line}
                    </Text>
                  ))}
                  {entry.kind === "medication" && entry.data.instructions ? (
                    <Text className="mt-0.5 text-[12px] italic text-text-secondary">{copy.asWritten}</Text>
                  ) : null}
                  {unsettled.map(([field, { raw, options }]) => (
                    <View key={field} className="mt-2">
                      <Text className="text-[12px] leading-4 text-text-secondary">
                        {copy.writtenAs(t.healthRecords.dateFields[field as keyof Messages["healthRecords"]["dateFields"]] ?? field, raw)}
                      </Text>
                      {options.length ? (
                        <OptionPills
                          options={options}
                          value={null}
                          label={(o) => formatDay(o, t)}
                          onPick={(o) => onPickDate(item.key, field, o)}
                        />
                      ) : (
                        <Text className="mt-1 text-[12px] text-text-secondary">{copy.addDateYourself}</Text>
                      )}
                    </View>
                  ))}
                  {item.needsReview && <PleaseCheck text={reason} />}
                  {item.source ? (
                    <SourceChip
                      name={documentName(item.source.documentId)}
                      opening={opening === item.source.documentId}
                      onOpen={() => onOpenDocument(item.source!.documentId)}
                    />
                  ) : null}
                </View>
                <Pressable
                  hitSlop={3}
                  accessibilityRole="button"
                  accessibilityLabel={copy.editItem(title)}
                  onPress={() => onEdit(item.key)}
                  className="h-11 w-11 items-center justify-center rounded-full active:opacity-60"
                  style={{ marginEnd: -6, marginTop: -8 }}
                >
                  <MaterialCommunityIcons name="pencil-outline" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>
    </SheetCard>
  );
}

/** Reminders proposed from the documents' dates: only the ticked ones are added. */
export function RemindersReviewSection({
  reminders,
  choices,
  documentName,
  opening,
  onToggle,
  onChange,
  onOpenDocument,
}: {
  reminders: ProposedReminder[];
  choices: Record<string, ReminderChoice>;
  documentName: (id: string) => string;
  opening: string | null;
  onToggle: (key: string) => void;
  onChange: (key: string, change: Partial<ReminderChoice>) => void;
  onOpenDocument: (id: string) => void;
}) {
  const t = useT();
  const { colors } = useTheme();
  const copy = t.healthRecords.review;
  const [editing, setEditing] = useState<string | null>(null);
  if (!reminders.length) return null;
  const editingProposal = reminders.find((r) => r.key === editing);

  return (
    <SheetCard>
      <Text className="mb-2.5 text-caption text-text-secondary">{copy.remindersHint}</Text>
      <View className="gap-2.5">
        {reminders.map((r) => {
          const choice = choices[r.key];
          if (!choice) return null;
          const needsDate = !choice.date;
          const times = choice.times.map((time) => {
            const [h, m] = time.split(":").map(Number);
            return t.dates.time(h, m);
          });
          const reason = r.needsReview ? reviewReasonText(r.reviewReasons, t) : null;
          return (
            <View
              key={r.key}
              className={`rounded-2xl border px-3 py-3 ${choice.included ? "border-line bg-field" : "border-card-line bg-card"}`}
            >
              <View className="flex-row items-start">
                <Pressable
                  hitSlop={3}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: choice.included, disabled: needsDate }}
                  accessibilityLabel={copy.includeReminder(choice.title)}
                  accessibilityHint={needsDate ? copy.pickDateFirst : undefined}
                  disabled={needsDate}
                  onPress={() => onToggle(r.key)}
                  className="h-11 w-11 items-center justify-center"
                  style={{ marginStart: -8, marginTop: -8 }}
                >
                  <Checkbox checked={choice.included} disabled={needsDate} />
                </Pressable>
                <CareTypeTile type={r.type} size={36} shape="circle" className="me-2.5" />
                <View className="flex-1">
                  <Text className="text-body font-semibold text-text-primary">{choice.title}</Text>
                  {choice.date ? (
                    <Text className="mt-0.5 text-caption font-medium text-text-primary">
                      {copy.reminderWhen(formatDay(choice.date, t), times)}
                    </Text>
                  ) : (
                    <>
                      <Text className="mt-0.5 text-[12px] leading-4 text-text-secondary">{copy.pickDate}</Text>
                      <OptionPills
                        options={r.dateOptions}
                        value={choice.date}
                        label={(o) => formatDay(o, t)}
                        onPick={(o) => onChange(r.key, { date: o, included: true })}
                      />
                    </>
                  )}
                  {r.repeat.type !== "once" && (
                    <Text className="mt-0.5 text-[12px] text-text-secondary">
                      {r.repeat.endDate ? copy.repeatsUntil(formatDay(r.repeat.endDate, t)) : copy.repeats}
                    </Text>
                  )}
                  {r.type === "medication" && <Text className="mt-0.5 text-[12px] text-text-secondary">{copy.timesSuggested}</Text>}
                  {r.needsReview && <PleaseCheck text={reason} />}
                  {r.source ? (
                    <SourceChip
                      name={documentName(r.source.documentId)}
                      opening={opening === r.source.documentId}
                      onOpen={() => onOpenDocument(r.source!.documentId)}
                    />
                  ) : null}
                </View>
                <Pressable
                  hitSlop={3}
                  accessibilityRole="button"
                  accessibilityLabel={copy.editItem(choice.title)}
                  onPress={() => setEditing(r.key)}
                  className="h-11 w-11 items-center justify-center rounded-full active:opacity-60"
                  style={{ marginEnd: -6, marginTop: -8 }}
                >
                  <MaterialCommunityIcons name="pencil-outline" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>
      <ReminderEditSheet
        visible={!!editingProposal}
        choice={editing ? choices[editing] : null}
        onClose={() => setEditing(null)}
        onSave={(change) => {
          if (editing) onChange(editing, { ...change, included: true });
          setEditing(null);
        }}
      />
    </SheetCard>
  );
}

/** Edits a proposed reminder's title, day and times before it's added. */
function ReminderEditSheet({
  visible,
  choice,
  onClose,
  onSave,
}: {
  visible: boolean;
  choice: ReminderChoice | null;
  onClose: () => void;
  onSave: (change: Pick<ReminderChoice, "title" | "date" | "times">) => void;
}) {
  const t = useT();
  return (
    <BottomSheet visible={visible} onClose={onClose} fullScreen surface="cream">
      <SheetHeader title={t.healthRecords.review.editReminder} onClose={onClose} />
      {/* Starts from the reminder each time the sheet opens. */}
      {choice && <ReminderEditForm key={`${visible}`} choice={choice} onSave={onSave} />}
    </BottomSheet>
  );
}

function ReminderEditForm({
  choice,
  onSave,
}: {
  choice: ReminderChoice;
  onSave: (change: Pick<ReminderChoice, "title" | "date" | "times">) => void;
}) {
  const t = useT();
  const copy = t.healthRecords.review;
  const [title, setTitle] = useState(choice.title);
  const [date, setDate] = useState<string | null>(choice.date);
  const [times, setTimes] = useState<string[]>(choice.times);
  const [today] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });

  return (
    <>
      <View className="flex-1 gap-3 px-4">
        <SheetCard>
          <FieldLabel>{copy.reminderTitle}</FieldLabel>
          <SheetTextField value={title} onChangeText={setTitle} maxLength={100} accessibilityLabel={copy.reminderTitle} />
          <View className="mt-3">
            <FieldLabel>{copy.reminderDate}</FieldLabel>
            <DateInput label={copy.reminderDate} value={date} onChange={setDate} minimumDate={today} clearable={false} />
          </View>
          {times.map((time, i) => (
            <View key={i} className="mt-3">
              <FieldLabel>{copy.reminderTime(i + 1, times.length)}</FieldLabel>
              <TimeInput
                label={copy.reminderTime(i + 1, times.length)}
                value={time}
                onChange={(v) => setTimes((prev) => prev.map((p, j) => (j === i ? v : p)))}
              />
            </View>
          ))}
        </SheetCard>
      </View>
      <SheetFooter>
        <View className="flex-1">
          <PrimaryButton
            label={t.common.save}
            disabled={!title.trim() || !date}
            onPress={() => date && onSave({ title: title.trim(), date, times })}
          />
        </View>
      </SheetFooter>
    </>
  );
}

/** The choice a profile field starts on: a clear document's value for an empty field, else what the pet has. */
export function defaultProfileChoice(field: ProposedField, current: string): string {
  if (field.conflict || (field.options && field.options.length > 1) || field.needsReview) return current;
  return field.origin === "document" && field.value ? field.value : current;
}

/** A profile value as the owner reads it: a translated species or sex, a birth date in words, kilograms. */
function showProfileValue(field: ProfileField, value: string, t: Messages): string {
  switch (field) {
    case "species":
      return translateValue(t.petFacts.species, value);
    case "sex":
      return translateValue(t.petFacts.sex, value);
    case "activityLevel":
      return translateValue(t.petFacts.activity, value);
    case "birthdate":
      return formatBirthValue(value, t);
    case "weightKg":
      return t.common.weight(value);
    default:
      return value;
  }
}

/**
 * Documents added to an existing pet: the profile fields they would change,
 * each with the pet's own value and the document's, for the owner to choose.
 * Nothing changes on the pet unless they pick the document's.
 */
export function ProfileChangesSection({
  profile,
  fields,
  current,
  ageEstimate,
  pet,
  choices,
  documentName,
  opening,
  onChange,
  onOpenDocument,
}: {
  profile: Record<ProfileField, ProposedField>;
  fields: ProfileField[];
  current: ProfileValues;
  /** The pet's estimated age, when it has no birth date. */
  ageEstimate: AgeEstimate | null;
  pet: { species?: string | null; breed?: string | null; weightKg?: string | null };
  choices: Partial<Record<ProfileField, string>>;
  documentName: (id: string) => string;
  opening: string | null;
  onChange: (field: ProfileField, value: string) => void;
  onOpenDocument: (id: string) => void;
}) {
  const t = useT();
  const copy = t.healthRecords.addDocuments;
  if (!fields.length) return null;
  const estimate = ageEstimate ? describeAge({ ...pet, ageEstimate }, t) : null;

  return (
    <SheetCard>
      <Text className="mb-2.5 text-caption text-text-secondary">{copy.profileHint}</Text>
      <View className="gap-2.5">
        {fields.map((name) => {
          const field = profile[name];
          const now = current[name];
          const fromDocuments = [field.conflict?.document, field.origin === "document" ? field.value : null, ...(field.options ?? [])];
          const options = [...new Set([now, ...fromDocuments.filter((v): v is string => !!v && v !== now)])];
          const chosen = choices[name] ?? now;
          const keepLabel = now
            ? t.healthRecords.review.keepYours(showProfileValue(name, now, t))
            : name === "birthdate" && estimate
              ? t.healthRecords.review.keepEstimate(estimate.age)
              : copy.leaveEmpty;
          const documentLabel = (value: string) => {
            if (name !== "birthdate") return t.healthRecords.review.useDocument(showProfileValue(name, value, t));
            const age = describeAge({ ...pet, birthdate: value }, t);
            return t.healthRecords.review.useDocumentDate(age ? t.healthRecords.review.bornOn(age.born ?? "", age.age) : formatBirthValue(value, t));
          };
          const reason = field.needsReview ? reviewReasonText(field.reviewReasons ?? [], t) : null;
          const source = field.source ?? field.conflict?.source;
          return (
            <View key={name} className="rounded-2xl border border-line bg-field px-3 py-3">
              <Text className="text-[12px] font-medium text-text-secondary">{copy.fieldLabels[name]}</Text>
              <Text className="mt-0.5 text-body font-semibold text-text-primary">
                {now ? showProfileValue(name, now, t) : name === "birthdate" && estimate ? estimate.age : copy.notSet}
              </Text>
              <Text className="mt-1 text-[12px] leading-4 text-text-secondary">
                {now ? t.healthRecords.review.conflict : copy.documentAdds}
              </Text>
              <OptionPills
                options={options}
                value={chosen}
                label={(o) => (o === now ? keepLabel : documentLabel(o))}
                onPick={(o) => onChange(name, o)}
              />
              {reason ? <PleaseCheck text={reason} /> : null}
              {source ? (
                <SourceChip
                  name={documentName(source.documentId)}
                  opening={opening === source.documentId}
                  onOpen={() => onOpenDocument(source.documentId)}
                />
              ) : null}
            </View>
          );
        })}
      </View>
    </SheetCard>
  );
}

export { formatMonth };
