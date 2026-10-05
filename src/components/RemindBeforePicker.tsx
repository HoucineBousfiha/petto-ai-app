import { useState } from "react";
import { View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import {
  defaultRemindBefore,
  formatLeadTime,
  remindBeforeOptions,
  suggestedRemindBefore,
} from "@/server/care/remind-before";
import type { CareType, RepeatRule } from "@/server/care/types";
import { ChoiceGrid, ChoicePill, SelectRow, SuggestedBadge, TipCard } from "./sheet";

type RepeatShape = Pick<RepeatRule, "type" | "weekdays">;

const ONE_DAY = 24 * 60;

// The choices sit in an even grid, like the activity types and repeat options above them.
const CHOICES_PER_ROW = 3;

/** What a heads-up gives the owner time to do, finishing "Gives you time to …". */
function prepPhrase(type: CareType, minutes: number): string {
  switch (type) {
    case "feeding":
      return "get the food ready";
    case "medication":
      return "find the dose and a treat to hide it in";
    case "exercise":
      return "wrap up and get ready to go";
    case "grooming":
      return "set out the brush, towels and shampoo";
    case "appointment":
      return minutes >= ONE_DAY
        ? "prepare, since some visits need fasting or a sample"
        : "get the carrier and records and head out";
    default:
      return "get ready";
  }
}

function parseTime(time: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h < 24 && m < 60 ? h * 60 + m : null;
}

function formatClock(minutesOfDay: number): string {
  const h = Math.floor(minutesOfDay / 60);
  const m = minutesOfDay % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

/** "at 7:45 AM", "at 11:45 PM the night before", or "the day before at 8:00 AM". */
function describeHeadsUpTime(dueMinutes: number, lead: number): string {
  if (lead >= ONE_DAY) return `the day before at ${formatClock(dueMinutes)}`;
  const at = dueMinutes - lead;
  return at >= 0
    ? `at ${formatClock(at)}`
    : `at ${formatClock(at + ONE_DAY)} the night before`;
}

/**
 * The heads-up choice on a new-activity form. Until the owner picks one it
 * follows the smart default for the activity's type and repeat, and a pick
 * that the current type or repeat doesn't offer falls back to that default.
 */
export function useRemindBefore(type: CareType, repeat: RepeatShape) {
  const [picked, setPicked] = useState<{ type: CareType; minutes: number | null } | null>(null);
  const options = remindBeforeOptions(type, repeat);
  const pickStillFits =
    picked?.type === type && (picked.minutes === null || options.includes(picked.minutes));
  const minutes = pickStillFits ? picked.minutes : defaultRemindBefore(type, repeat);
  const setMinutes = (next: number | null) => setPicked({ type, minutes: next });
  return [minutes, setMinutes] as const;
}

/** Whether to be reminded at all, as two pills: "Remind me" and "No reminder". */
export function ReminderToggle({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <View className="flex-row gap-2.5">
      <ChoicePill
        icon="bell-outline"
        label="Remind me"
        selected={value}
        onPress={() => onChange(true)}
      />
      <ChoicePill
        icon="bell-off-outline"
        label="No reminder"
        selected={!value}
        onPress={() => onChange(false)}
      />
    </View>
  );
}

/** The current heads-up as a row; tapping it opens the choices for the activity's type. */
export function RemindBeforeSelect({
  type,
  repeat,
  value,
  onChange,
}: {
  type: CareType;
  repeat: RepeatShape;
  value: number | null;
  onChange: (minutes: number | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const options = remindBeforeOptions(type, repeat);
  const suggested = suggestedRemindBefore(type);
  const label = value === null ? "No heads-up" : `${formatLeadTime(value)} before`;

  const choose = (minutes: number | null) => {
    onChange(minutes);
    setOpen(false);
  };

  return (
    <View>
      <SelectRow
        icon={value === null ? "bell-off-outline" : "bell-outline"}
        label={label}
        badge={value !== null && value === suggested ? <SuggestedBadge /> : undefined}
        expanded={open}
        onPress={() => setOpen((o) => !o)}
        accessibilityLabel={`Heads-up: ${label}`}
        accessibilityHint="Shows the heads-up choices"
      />

      {open && (
        <Animated.View
          entering={FadeIn.duration(180)}
          exiting={FadeOut.duration(120)}
          className="mt-3"
        >
          <ChoiceGrid
            items={[null, ...options]}
            perRow={CHOICES_PER_ROW}
            renderItem={(minutes) => (
              <ChoicePill
                key={minutes ?? "off"}
                label={minutes === null ? "Off" : formatLeadTime(minutes)}
                accessibilityLabel={
                  minutes === null
                    ? "No heads-up"
                    : `${formatLeadTime(minutes)} before${minutes === suggested ? ", suggested" : ""}`
                }
                selected={value === minutes}
                suggested={minutes === suggested}
                onPress={() => choose(minutes)}
              />
            )}
          />
        </Animated.View>
      )}
    </View>
  );
}

/** What the owner will get, e.g. "Heads-up at 7:50 AM, then your reminder at 8:00 AM", and why it helps. */
export function RemindBeforeSummary({
  type,
  time,
  value,
}: {
  type: CareType;
  /** The activity's time, "HH:MM"; clock times are left out until it's valid. */
  time: string;
  value: number | null;
}) {
  const suggested = suggestedRemindBefore(type);
  const dueMinutes = parseTime(time);

  let headline: string;
  let detail: string;
  if (value === null) {
    headline =
      dueMinutes === null ? "One reminder, when it's time" : `One reminder at ${formatClock(dueMinutes)}`;
    detail = `Tip: a heads-up ${formatLeadTime(suggested)} before gives you time to ${prepPhrase(type, suggested)}.`;
  } else {
    headline =
      dueMinutes === null
        ? `Heads-up ${formatLeadTime(value)} before, then your reminder`
        : `Heads-up ${describeHeadsUpTime(dueMinutes, value)}, then your reminder at ${formatClock(dueMinutes)}`;
    detail = `Gives you time to ${prepPhrase(type, value)}.`;
  }

  return <TipCard title={headline} body={detail} />;
}
