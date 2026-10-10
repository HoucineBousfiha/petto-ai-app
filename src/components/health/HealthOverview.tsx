import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { Text } from "@/components/Text";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { PetTypeAvatar } from "@/components/PetPhoto";
import { entryTitle, formatDay, KIND_ICONS } from "@/components/health/format";
import type { HealthRecordEntry } from "@/hooks/use-health-records";
import type { Pet } from "@/hooks/use-pets";
import { useT, type Messages } from "@/i18n";
import type { HealthEntryInput, HealthKind } from "@/server/health/types";
import { useTheme } from "@/theme";
import { daysBetween, DUE_SOON_DAYS } from "@/utils/health-status";
import { getPetImageUrl } from "@/utils/imagekit";
import { translateValue } from "@/utils/pet-details";

export { daysBetween, DUE_SOON_DAYS, OVERDUE_SHOWN_DAYS, vaccineStatus, type VaccineStatus } from "@/utils/health-status";

export type UpcomingItem = {
  entry: HealthRecordEntry;
  /** The date that's due: a vaccine's next dose, a visit's follow-up. */
  date: string;
};

/** "Due in 12 days", "Due tomorrow", "3 days overdue". */
function dueText(days: number, t: Messages): string {
  const copy = t.healthRecords.screen;
  if (days < 0) return copy.overdueByDays(-days);
  if (days === 0) return copy.dueToday;
  if (days === 1) return copy.dueTomorrow;
  return copy.dueInDays(days);
}

/**
 * The top of Health Records: who it's for, how much is in it, and what's due
 * next, with a one-tap reminder.
 */
export function HealthOverview({
  pet,
  counts,
  upcoming,
  nothingYet,
  today,
  busyEntry,
  onOpen,
  onRemind,
}: {
  pet: Pet;
  counts: { vaccines: number; visits: number; documents: number };
  upcoming: UpcomingItem[];
  nothingYet: boolean;
  today: string;
  busyEntry: string | null;
  onOpen: (entry: HealthRecordEntry) => void;
  onRemind: (entry: HealthRecordEntry) => void;
}) {
  const { colors, shadows } = useTheme();
  const t = useT();
  const copy = t.healthRecords.screen;
  const photo = pet.photoUrl ? getPetImageUrl(pet.photoUrl, "avatar") : null;
  const about = [pet.species ? translateValue(t.petFacts.species, pet.species) : null, pet.breed]
    .filter(Boolean)
    .join(" · ");

  return (
    <Animated.View
      entering={FadeInDown.duration(300)}
      className="overflow-hidden rounded-[24px] border border-card-line bg-card"
      style={shadows.card}
    >
      {/* Who it's for */}
      <View className="flex-row items-center px-4 pb-3.5 pt-4">
        <View className="h-[56px] w-[56px] items-center justify-center overflow-hidden rounded-full border-2 border-primary-light bg-tint">
          {photo ? (
            <Image source={{ uri: photo }} style={{ width: 56, height: 56 }} contentFit="cover" />
          ) : (
            <PetTypeAvatar species={pet.species} size={56} />
          )}
        </View>
        <View className="ms-3 flex-1">
          <Text numberOfLines={1} className="text-h3 font-bold text-text-primary">
            {pet.name}
          </Text>
          {about ? (
            <Text numberOfLines={1} className="mt-0.5 text-caption text-text-secondary">
              {about}
            </Text>
          ) : null}
        </View>
      </View>

      {/* How much is in it */}
      <View className="mx-4 flex-row rounded-2xl bg-tint py-2.5">
        <Stat value={counts.vaccines} label={copy.statVaccines} />
        <View className="my-1 w-px bg-tint-line" />
        <Stat value={counts.visits} label={copy.statVisits} />
        <View className="my-1 w-px bg-tint-line" />
        <Stat value={counts.documents} label={copy.statDocuments} />
      </View>

      {/* What's due next */}
      <View className="px-4 pb-4 pt-4">
        <Text accessibilityRole="header" className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-text-secondary">
          {copy.comingUp}
        </Text>
        {upcoming.length ? (
          <View className="gap-2">
            {upcoming.map((item, index) => (
              <Animated.View key={item.entry.id} entering={FadeIn.delay(120 + index * 80).duration(250)}>
                <UpcomingRow
                  item={item}
                  today={today}
                  busy={busyEntry === item.entry.id}
                  onOpen={() => onOpen(item.entry)}
                  onRemind={() => onRemind(item.entry)}
                />
              </Animated.View>
            ))}
          </View>
        ) : (
          <View className="flex-row items-center gap-3 rounded-2xl border border-line bg-field px-3 py-3">
            <View className="h-9 w-9 items-center justify-center rounded-full bg-success-light">
              <Ionicons name={nothingYet ? "sparkles" : "checkmark"} size={18} color={colors.successText} />
            </View>
            <View className="flex-1">
              {!nothingYet && <Text className="text-body font-semibold text-text-primary">{copy.allClear}</Text>}
              <Text className="text-caption text-text-secondary">
                {nothingYet ? copy.startBody : copy.allClearBody}
              </Text>
            </View>
          </View>
        )}
      </View>
    </Animated.View>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} className="flex-1 items-center px-1">
      <Text className="text-[20px] font-bold leading-6 text-text-primary">{value}</Text>
      <Text numberOfLines={1} className="text-[12px] text-text-secondary">
        {label}
      </Text>
    </View>
  );
}

function UpcomingRow({
  item,
  today,
  busy,
  onOpen,
  onRemind,
}: {
  item: UpcomingItem;
  today: string;
  busy: boolean;
  onOpen: () => void;
  onRemind: () => void;
}) {
  const { colors } = useTheme();
  const t = useT();
  const copy = t.healthRecords.screen;
  const days = daysBetween(today, item.date);
  const overdue = days < 0;
  const soon = !overdue && days <= DUE_SOON_DAYS;
  const input = { kind: item.entry.kind, data: item.entry.data } as HealthEntryInput;
  // A visit's follow-up says so; the visit itself, or a vaccination, says what it is.
  const followUp = item.entry.kind === "vet_visit" && (item.entry.data as { followUpDate?: string | null }).followUpDate === item.date;
  const kindLabel = followUp ? copy.followUp : t.healthRecords.kinds[item.entry.kind];
  const due = dueText(days, t);
  // Reminders are for what's still ahead.
  const canRemind = days >= 0;

  return (
    <View
      className={`flex-row items-center rounded-2xl border px-3 py-2.5 ${
        overdue ? "border-danger-line bg-danger-surface" : "border-line bg-field"
      }`}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.common.labelValue(kindLabel, `${entryTitle(input, t)}, ${due}`)}
        accessibilityHint={copy.editHint}
        onPress={onOpen}
        className="flex-1 flex-row items-center active:opacity-70"
      >
        <View
          className={`h-10 w-10 items-center justify-center rounded-xl ${
            overdue ? "bg-danger-tint" : soon ? "bg-accent-tint" : "bg-tint"
          }`}
        >
          <MaterialCommunityIcons
            name={KIND_ICONS[item.entry.kind]}
            size={20}
            color={overdue ? colors.error : soon ? colors.accentText : colors.primary}
          />
        </View>
        <View className="ms-3 flex-1">
          <Text numberOfLines={1} className="text-[15px] font-semibold text-text-primary">
            {entryTitle(input, t)}
          </Text>
          <Text numberOfLines={1} className="text-[12px] text-text-secondary">
            {kindLabel}
            {" · "}
            <Text className={`font-semibold ${overdue ? "text-error" : soon ? "text-accent-text" : "text-text-secondary"}`}>
              {due}
            </Text>
          </Text>
        </View>
      </Pressable>
      {canRemind &&
        (item.entry.reminder ? (
          <View
            accessible
            accessibilityLabel={copy.reminderOn(formatDay(item.entry.reminder.date, t))}
            className="ms-2 h-9 w-9 items-center justify-center rounded-full bg-success-light"
          >
            <Ionicons name="notifications" size={16} color={colors.successText} />
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.remindMe}
            onPress={onRemind}
            disabled={busy}
            hitSlop={6}
            className="ms-2 h-9 w-9 items-center justify-center rounded-full border border-primary-light bg-card active:opacity-60"
          >
            {busy ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Ionicons name="notifications-outline" size={16} color={colors.primary} />
            )}
          </Pressable>
        ))}
    </View>
  );
}

const QUICK_KINDS: HealthKind[] = ["vaccination", "vet_visit", "medication", "allergy", "condition"];

/** One tap to the kind of entry the owner wants to add; More lists them all. */
export function QuickAddChips({ onAdd }: { onAdd: (kind?: HealthKind) => void }) {
  const { colors } = useTheme();
  const t = useT();
  const copy = t.healthRecords.screen;
  return (
    <View>
      <Text accessibilityRole="header" className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-text-secondary">
        {copy.quickAdd}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        // Let the chips run to the screen's edges.
        style={{ marginHorizontal: -16 }}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
      >
        {QUICK_KINDS.map((kind) => (
          <Pressable
            hitSlop={3}
            key={kind}
            accessibilityRole="button"
            accessibilityLabel={copy.addTo(t.healthRecords.kinds[kind])}
            onPress={() => onAdd(kind)}
            className="h-11 flex-row items-center gap-2 rounded-full border border-card-line bg-card pe-4 ps-1.5 active:opacity-70"
          >
            <View className="h-8 w-8 items-center justify-center rounded-full bg-tint">
              <MaterialCommunityIcons name={KIND_ICONS[kind]} size={16} color={colors.primary} />
            </View>
            <Text className="text-[14px] font-semibold text-text-primary">{t.healthRecords.kinds[kind]}</Text>
          </Pressable>
        ))}
        <Pressable
          hitSlop={3}
          accessibilityRole="button"
          accessibilityLabel={copy.more}
          onPress={() => onAdd()}
          className="h-11 flex-row items-center gap-1.5 rounded-full border border-dashed border-primary-light bg-tint px-4 active:opacity-70"
        >
          <Ionicons name="add" size={18} color={colors.primary} />
          <Text className="text-[14px] font-semibold text-primary">{copy.more}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
