import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { View } from "react-native";
import { Text } from "@/components/Text";
import { entryDetails, entryTitle, formatDay, KIND_ICONS } from "@/components/health/format";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SecondaryButton } from "@/components/sheet";
import { useT } from "@/i18n";
import type { OfferedHealthEntry } from "@/server/assistant/types";
import { useTheme } from "@/theme";
import { localToday } from "@/utils/pet-age";

/**
 * The health record entries one reply offers (a vaccine, a vet visit, an
 * allergy…), a card each; dismissed ones are put away. With two or more still
 * open, one button adds them all.
 */
export function OfferedHealthEntries({
  entries,
  petName,
  onAnswer,
}: {
  entries: OfferedHealthEntry[];
  petName: string;
  onAnswer: (entryIds: string[], action: "add" | "dismiss") => Promise<void>;
}) {
  const t = useT();
  const [addingAll, setAddingAll] = useState(false);
  const shown = entries.filter((e) => e.status !== "dismissed");
  const open = shown.filter((e) => e.status === "pending");
  if (shown.length === 0) return null;

  const addAll = async () => {
    setAddingAll(true);
    try {
      await onAnswer(
        open.map((e) => e.id),
        "add",
      );
    } finally {
      setAddingAll(false);
    }
  };

  return (
    <View className="gap-3">
      {shown.map((offered) => (
        <HealthEntryCard
          key={offered.id}
          offered={offered}
          petName={petName}
          onConfirm={() => onAnswer([offered.id], "add")}
          onDismiss={() => void onAnswer([offered.id], "dismiss")}
        />
      ))}
      {open.length > 1 && (
        <PrimaryButton label={t.assistant.addAll(open.length)} onPress={addAll} loading={addingAll} />
      )}
    </View>
  );
}

function HealthEntryCard({
  offered,
  petName,
  onConfirm,
  onDismiss,
}: {
  offered: OfferedHealthEntry;
  petName: string;
  onConfirm: () => Promise<void>;
  onDismiss: () => void;
}) {
  const { colors, shadows } = useTheme();
  const t = useT();
  const copy = t.assistant.health;
  const [adding, setAdding] = useState(false);
  const { entry } = offered;
  const added = offered.status === "added";
  const details = entryDetails(entry, t);
  // What PETTO will remind of once it's in the record.
  const data = entry.data as {
    dateGiven?: string | null;
    nextDue?: string | null;
    date?: string | null;
    followUpDate?: string | null;
    startDate?: string | null;
  };
  const today = localToday();
  const remindOn =
    [data.dateGiven, data.nextDue, data.date, data.followUpDate, data.startDate]
      .filter((d): d is string => !!d && d >= today)
      .sort()[0] ?? null;

  const confirm = async () => {
    setAdding(true);
    try {
      await onConfirm();
    } finally {
      setAdding(false);
    }
  };

  return (
    <View className="rounded-[20px] border border-card-line bg-card p-4" style={shadows.card}>
      <Text className="mb-3 text-left text-[12px] font-semibold uppercase tracking-wide text-text-secondary">
        {copy.title}
      </Text>
      <View className="flex-row items-start">
        <View className="h-[52px] w-[52px] items-center justify-center rounded-2xl bg-tint">
          <MaterialCommunityIcons name={KIND_ICONS[entry.kind]} size={26} color={colors.primary} />
        </View>
        {/* text-left reads from the tile's side: React Native swaps it to the right in Arabic. */}
        <View className="ml-3.5 flex-1">
          <Text className="text-left text-[12px] font-medium text-text-secondary">
            {t.healthRecords.kinds[entry.kind]}
          </Text>
          <Text accessibilityRole="header" className="text-left text-[17px] font-bold leading-6 text-text-primary">
            {entryTitle(entry, t)}
          </Text>
          {details.map((line, i) => (
            <Text key={i} className="mt-0.5 text-left text-[14px] leading-5 text-text-secondary">
              {line}
            </Text>
          ))}
        </View>
      </View>
      {remindOn && (
        <View className="mt-3 flex-row items-center gap-1.5 rounded-xl bg-tint px-3 py-2">
          <Ionicons name="notifications-outline" size={15} color={colors.primary} />
          <Text className="flex-1 text-left text-[13px] font-medium text-primary">
            {copy.remindsOn(formatDay(remindOn, t))}
          </Text>
        </View>
      )}
      {added ? (
        <View
          accessibilityLiveRegion="polite"
          className="mt-4 h-12 flex-row items-center justify-center gap-2 rounded-full bg-success-light"
        >
          <Ionicons name="checkmark-circle" size={20} color={colors.successText} />
          <Text className="text-[15px] font-semibold text-success-text">{copy.added(petName)}</Text>
        </View>
      ) : (
        <View className="mt-4 gap-2.5">
          <PrimaryButton label={copy.addToRecord(petName)} onPress={confirm} loading={adding} />
          <SecondaryButton label={t.assistant.dismiss} onPress={adding ? () => {} : onDismiss} />
        </View>
      )}
    </View>
  );
}
