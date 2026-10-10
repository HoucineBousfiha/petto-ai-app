import { useState } from "react";
import { View } from "react-native";
import { Text } from "@/components/Text";
import { useT, type Messages } from "@/i18n";
import { remindBeforeOptions, suggestedRemindBefore } from "@/server/care/remind-before";
import type { CareType, RepeatRule } from "@/server/care/types";
import { ChoiceGrid, ChoicePill, TipCard } from "./sheet";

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

/** The time of day a heads-up goes out, wrapping past midnight into the day before. */
function headsUpClock(dueMinutes: number, lead: number): number {
  return (((dueMinutes - lead) % ONE_DAY) + ONE_DAY) % ONE_DAY;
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
 * The heads-up choice on a new-activity form. It starts on the type's suggested
 * lead and follows the type until the owner picks one; a pick that the current
 * type or repeat doesn't offer falls back to the suggestion.
 */
export function useRemindBefore(type: CareType, repeat: RepeatShape) {
  const [picked, setPicked] = useState<{ type: CareType; minutes: number | null } | null>(null);
  const options = remindBeforeOptions(type, repeat);
  const pickStillFits =
    picked?.type === type && (picked.minutes === null || options.includes(picked.minutes));
  const minutes = pickStillFits ? picked.minutes : suggestedRemindBefore(type);
  const setMinutes = (next: number | null) => setPicked({ type, minutes: next });
  return [minutes, setMinutes] as const;
}

/**
 * Whether to be reminded at all, as two pills: "Remind me", with the time the
 * reminder goes out under it (following the time as it changes), and "No reminder".
 */
export function ReminderToggle({
  time,
  value,
  onChange,
}: {
  /** The activity's time, "HH:MM". */
  time: string;
  value: boolean;
  onChange: (on: boolean) => void;
}) {
  const t = useT();
  const dueMinutes = parseTime(time);
  const clock = dueMinutes === null ? undefined : formatClock(dueMinutes, t);
  return (
    <View className="flex-row gap-2.5">
      <ChoicePill
        icon="bell-outline"
        label={t.care.remindMe}
        detail={clock}
        tall
        accessibilityLabel={clock ? t.care.remindMeAt(clock) : t.care.remindMe}
        selected={value}
        onPress={() => onChange(true)}
      />
      <ChoicePill
        icon="bell-off-outline"
        label={t.care.noReminder}
        tall
        selected={!value}
        onPress={() => onChange(false)}
      />
    </View>
  );
}

/**
 * The optional heads-up, with its choices always in view: "None" and the leads
 * that suit the activity, the suggested one (a new activity's starting choice)
 * marked with a sparkle. Each shows the time it goes out, following the
 * activity's time as it changes. It sits under "Remind me", so it reads as an
 * extra notification on top of the reminder rather than something left to set up.
 */
export function RemindBeforeChoices({
  type,
  repeat,
  time,
  value,
  onChange,
}: {
  type: CareType;
  repeat: RepeatShape;
  /** The activity's time, "HH:MM". */
  time: string;
  value: number | null;
  onChange: (minutes: number | null) => void;
}) {
  const t = useT();
  const dueMinutes = parseTime(time);
  const options = remindBeforeOptions(type, repeat);
  const suggested = suggestedRemindBefore(type);
  // An edited activity can hold a lead its type no longer offers; it stays pickable.
  const leads =
    value !== null && !options.includes(value) ? [...options, value].sort((a, b) => a - b) : options;

  return (
    <View>
      <View className="flex-row items-center gap-2">
        <Text className="text-[13px] font-semibold leading-[18px] text-text-primary">
          {t.care.headsUp}
        </Text>
        <View className="rounded-full bg-well px-2 py-0.5">
          <Text className="text-[11px] font-medium leading-[14px] text-text-secondary">
            {t.care.optional}
          </Text>
        </View>
      </View>
      <Text className="mb-2.5 mt-0.5 text-[12px] leading-4 text-text-secondary">
        {t.care.headsUpExplain}
      </Text>
      <ChoiceGrid
        items={[null, ...leads]}
        perRow={CHOICES_PER_ROW}
        renderItem={(minutes) => {
          const clock =
            minutes === null || dueMinutes === null
              ? undefined
              : formatClock(headsUpClock(dueMinutes, minutes), t);
          const before =
            minutes === null
              ? t.care.noHeadsUp
              : clock
                ? t.care.leadAt(t.dates.leadTimeBefore(minutes), clock)
                : t.dates.leadTimeBefore(minutes);
          return (
            <ChoicePill
              key={minutes ?? "none"}
              label={minutes === null ? t.care.none : t.dates.leadTime(minutes)}
              detail={clock}
              tall
              accessibilityLabel={minutes === suggested ? t.care.leadSuggested(before) : before}
              selected={value === minutes}
              suggested={minutes === suggested}
              onPress={() => onChange(minutes)}
            />
          );
        }}
      />
    </View>
  );
}

/**
 * What the owner will get, e.g. "You'll be reminded at 8:00 AM" or "Heads-up at
 * 7:50 AM, then your reminder at 8:00 AM", and why a heads-up helps.
 */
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
        ? t.care.remindedWhenDue
        : t.care.remindedAt(formatClock(dueMinutes, t));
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

  return <TipCard icon="bell-check-outline" title={headline} body={detail} />;
}
