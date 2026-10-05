import { useState } from "react";
import { View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useT, type Messages } from "@/i18n";
import {
  defaultRemindBefore,
  remindBeforeOptions,
  suggestedRemindBefore,
} from "@/server/care/remind-before";
import type { CareType, RepeatRule } from "@/server/care/types";
import { ChoiceGrid, ChoicePill, SelectRow, SuggestedBadge, TipCard } from "./sheet";

type RepeatShape = Pick<RepeatRule, "type" | "weekdays">;

const ONE_DAY = 24 * 60;

// The choices sit in an even grid, like the activity types and repeat options above them.
const CHOICES_PER_ROW = 3;

function parseTime(time: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h < 24 && m < 60 ? h * 60 + m : null;
}

function formatClock(minutesOfDay: number, t: Messages): string {
  return t.dates.time(Math.floor(minutesOfDay / 60), minutesOfDay % 60);
}

/** "at 7:45 AM", "at 11:45 PM the night before", or "the day before at 8:00 AM". */
function describeHeadsUpTime(dueMinutes: number, lead: number, t: Messages): string {
  if (lead >= ONE_DAY) return t.care.headsUpDayBefore(formatClock(dueMinutes, t));
  const at = dueMinutes - lead;
  return at >= 0
    ? t.care.headsUpAt(formatClock(at, t))
    : t.care.headsUpNightBefore(formatClock(at + ONE_DAY, t));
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
  const t = useT();
  return (
    <View className="flex-row gap-2.5">
      <ChoicePill
        icon="bell-outline"
        label={t.care.remindMe}
        selected={value}
        onPress={() => onChange(true)}
      />
      <ChoicePill
        icon="bell-off-outline"
        label={t.care.noReminder}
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
  const t = useT();
  const options = remindBeforeOptions(type, repeat);
  const suggested = suggestedRemindBefore(type);
  const label = value === null ? t.care.noHeadsUp : t.dates.leadTimeBefore(value);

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
        accessibilityLabel={t.care.headsUpLabel(label)}
        accessibilityHint={t.care.headsUpHint}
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
                label={minutes === null ? t.care.off : t.dates.leadTime(minutes)}
                accessibilityLabel={
                  minutes === null
                    ? t.care.noHeadsUp
                    : minutes === suggested
                      ? t.care.leadSuggested(t.dates.leadTimeBefore(minutes))
                      : t.dates.leadTimeBefore(minutes)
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
  const t = useT();
  const suggested = suggestedRemindBefore(type);
  const dueMinutes = parseTime(time);

  let headline: string;
  let detail: string;
  if (value === null) {
    headline =
      dueMinutes === null
        ? t.care.oneReminder
        : t.care.oneReminderAt(formatClock(dueMinutes, t));
    detail = t.care.headsUpTip(suggested, t.care.prep(type, suggested));
  } else {
    headline =
      dueMinutes === null
        ? t.care.headsUpThenReminder(value)
        : t.care.headsUpAtThenReminder(
            describeHeadsUpTime(dueMinutes, value, t),
            formatClock(dueMinutes, t),
          );
    detail = t.care.givesTimeTo(t.care.prep(type, value));
  }

  return <TipCard title={headline} body={detail} />;
}
