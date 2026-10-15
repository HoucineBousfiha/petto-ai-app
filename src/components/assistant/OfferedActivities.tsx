import { useState } from "react";
import { View } from "react-native";
import Animated, { Easing, Keyframe, useReducedMotion } from "react-native-reanimated";
import { PrimaryButton } from "@/components/PrimaryButton";
import { useT } from "@/i18n";
import type { OfferedActivity } from "@/server/assistant/types";
import { describeSchedule } from "@/utils/care-repeat";
import { ReminderSuggestionCard } from "./ReminderSuggestionCard";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const ENTER_MS = 280;
/** Between one card's entrance and the next. */
const STAGGER_MS = 70;

/**
 * A card rising into place as the reply that offers it finishes typing; with
 * Reduce Motion on, the same arrival without the movement. A new keyframe
 * each time, since `delay()` changes the one it's called on.
 */
function riseIn(delay: number, reduceMotion: boolean) {
  const keyframes = reduceMotion
    ? { 0: { opacity: 0 }, 100: { opacity: 1, easing: EASE_OUT } }
    : {
        0: { opacity: 0, transform: [{ translateY: 14 }, { scale: 0.97 }] },
        100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }], easing: EASE_OUT },
      };
  return new Keyframe(keyframes).duration(ENTER_MS).delay(delay);
}

/**
 * The care activities one reply offers, a card each; dismissed ones are put
 * away. With two or more still open, one button adds them all. `animateIn`
 * when the reply has just been written in front of the owner: the cards rise
 * in one after another. Ones from earlier in the chat are simply there.
 */
export function OfferedActivities({
  activities,
  petName,
  animateIn = false,
  onAnswer,
}: {
  activities: OfferedActivity[];
  petName: string;
  animateIn?: boolean;
  onAnswer: (activityIds: string[], action: "add" | "dismiss") => Promise<void>;
}) {
  const t = useT();
  const reduceMotion = useReducedMotion();
  const entering = (index: number) => (animateIn ? riseIn(index * STAGGER_MS, reduceMotion) : undefined);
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
      {shown.map((activity, index) => (
        <Animated.View key={activity.id} entering={entering(index)}>
          <ReminderSuggestionCard
            type={activity.type}
            detail={`${activity.title} · ${describeSchedule(activity, t)}`}
            added={activity.status === "added"}
            confirmLabel={t.assistant.addToCare(petName)}
            addedLabel={t.assistant.added(petName)}
            footnote={activity.healthKind ? t.assistant.health.alsoInRecord(petName) : undefined}
            onConfirm={() => onAnswer([activity.id], "add")}
            onDismiss={() => void onAnswer([activity.id], "dismiss")}
          />
        </Animated.View>
      ))}
      {open.length > 1 && (
        <Animated.View entering={entering(shown.length)}>
          <PrimaryButton label={t.assistant.addAll(open.length)} onPress={addAll} loading={addingAll} />
        </Animated.View>
      )}
    </View>
  );
}
