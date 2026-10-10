import { useState } from "react";
import { View } from "react-native";
import { PrimaryButton } from "@/components/PrimaryButton";
import { useT } from "@/i18n";
import type { OfferedActivity } from "@/server/assistant/types";
import { describeSchedule } from "@/utils/care-repeat";
import { ReminderSuggestionCard } from "./ReminderSuggestionCard";

/**
 * The care activities one reply offers, a card each; dismissed ones are put
 * away. With two or more still open, one button adds them all.
 */
export function OfferedActivities({
  activities,
  petName,
  onAnswer,
}: {
  activities: OfferedActivity[];
  petName: string;
  onAnswer: (activityIds: string[], action: "add" | "dismiss") => Promise<void>;
}) {
  const t = useT();
  const [addingAll, setAddingAll] = useState(false);
  const shown = activities.filter((a) => a.status !== "dismissed");
  const open = shown.filter((a) => a.status === "pending");
  if (shown.length === 0) return null;

  const addAll = async () => {
    setAddingAll(true);
    try {
      await onAnswer(
        open.map((a) => a.id),
        "add",
      );
    } finally {
      setAddingAll(false);
    }
  };

  return (
    <View className="gap-3">
      {shown.map((activity) => (
        <ReminderSuggestionCard
          key={activity.id}
          type={activity.type}
          detail={`${activity.title} · ${describeSchedule(activity, t)}`}
          added={activity.status === "added"}
          confirmLabel={t.assistant.addToCare(petName)}
          addedLabel={t.assistant.added(petName)}
          footnote={activity.healthKind ? t.assistant.health.alsoInRecord(petName) : undefined}
          onConfirm={() => onAnswer([activity.id], "add")}
          onDismiss={() => void onAnswer([activity.id], "dismiss")}
        />
      ))}
      {open.length > 1 && (
        <PrimaryButton label={t.assistant.addAll(open.length)} onPress={addAll} loading={addingAll} />
      )}
    </View>
  );
}
