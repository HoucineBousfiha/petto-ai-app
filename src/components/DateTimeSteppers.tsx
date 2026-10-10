import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, View } from "react-native";
import { Text } from "@/components/Text";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { Stepper } from "./sheet";
import { useT, type Messages } from "@/i18n";
import { useTheme } from "@/theme";

/** The time stepper's arrows move by this much; tapping the time picks it exactly. */
const TIME_STEP_MINUTES = 15;
const MINUTES_PER_DAY = 24 * 60;

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function toTimeStr(minutes: number): string {
  const wrapped = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

function timeToDate(time: string): Date {
  const [h, m] = time.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

function dateToTime(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Today on this device, "YYYY-MM-DD". */
export function localToday(): string {
  return toDateStr(new Date());
}

export function addDays(dateStr: string, days: number): string {
  const d = parseDateStr(dateStr);
  d.setDate(d.getDate() + days);
  return toDateStr(d);
}

/** "Sun, Oct 4". */
export function formatDay(dateStr: string, t: Messages): string {
  return t.dates.weekdayDayMonth(parseDateStr(dateStr));
}

/** Today or tomorrow, or null for any other day. */
export function relativeDay(dateStr: string): "today" | "tomorrow" | null {
  const today = localToday();
  if (dateStr === today) return "today";
  if (dateStr === addDays(today, 1)) return "tomorrow";
  return null;
}

/** A 24-hour time ("HH:MM") on a stepper, as on the New Activity sheet. */
export function TimeStepper({
  value,
  onChange,
  onPickerShown,
}: {
  value: string;
  onChange: (time: string) => void;
  /** Called once the iOS wheel has opened and taken its space, e.g. to scroll it into view. */
  onPickerShown?: () => void;
}) {
  const [showIosPicker, setShowIosPicker] = useState(false);
  const [hours, minutes] = value.split(":");

  const { scheme } = useTheme();
  const t = useT();
  const step = (delta: number) => {
    // Snap to the step first, so 08:07 moves to 08:15 or 08:00 rather than 08:22.
    const current = toMinutes(value);
    const snapped =
      delta > 0
        ? Math.floor(current / TIME_STEP_MINUTES) * TIME_STEP_MINUTES + TIME_STEP_MINUTES
        : Math.ceil(current / TIME_STEP_MINUTES) * TIME_STEP_MINUTES - TIME_STEP_MINUTES;
    onChange(toTimeStr(snapped));
  };

  const pickExactTime = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: timeToDate(value),
        mode: "time",
        is24Hour: true,
        onChange: (event, date) => {
          if (event.type === "set" && date) onChange(dateToTime(date));
        },
      });
    } else {
      setShowIosPicker((v) => !v);
    }
  };

  return (
    <>
      <Stepper
        previousLabel={t.care.earlier(TIME_STEP_MINUTES)}
        nextLabel={t.care.later(TIME_STEP_MINUTES)}
        onPrevious={() => step(-1)}
        onNext={() => step(1)}
        onPress={pickExactTime}
        accessibilityLabel={t.care.timeLabel(value)}
        accessibilityHint={t.care.timeHintPicker}
      >
        {/* A clock reads hours first, left to right, in Arabic too. */}
        <View className="flex-row items-center" style={{ direction: "ltr" }}>
          <Text className="text-[26px] font-bold leading-8 text-text-primary" style={{ fontVariant: ["tabular-nums"] }}>
            {hours}
          </Text>
          <Text className="mx-3 text-[22px] font-bold leading-8 text-text-secondary">:</Text>
          <Text className="text-[26px] font-bold leading-8 text-text-primary" style={{ fontVariant: ["tabular-nums"] }}>
            {minutes}
          </Text>
        </View>
      </Stepper>
      {Platform.OS === "ios" && showIosPicker && (
        <Animated.View
          entering={FadeIn.duration(180)}
          exiting={FadeOut.duration(120)}
          onLayout={onPickerShown}
        >
          <DateTimePicker
            value={timeToDate(value)}
            mode="time"
            display="spinner"
            themeVariant={scheme}
            locale="en_GB"
            onChange={(_, date) => {
              if (date) onChange(dateToTime(date));
            }}
            style={{ alignSelf: "center" }}
          />
        </Animated.View>
      )}
    </>
  );
}

/** A day ("YYYY-MM-DD") on a stepper, one day per arrow, kept between `min` and `max`. */
export function DateStepper({
  value,
  onChange,
  min,
  max,
}: {
  value: string;
  onChange: (date: string) => void;
  min: string;
  max: string;
}) {
  const [showIosPicker, setShowIosPicker] = useState(false);
  const { scheme } = useTheme();
  const t = useT();
  const relativeKey = relativeDay(value);
  const relative = relativeKey ? t.dates[relativeKey] : null;
  const day = formatDay(value, t);

  const pickExactDate = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: parseDateStr(value),
        mode: "date",
        minimumDate: parseDateStr(min),
        maximumDate: parseDateStr(max),
        onChange: (event, date) => {
          if (event.type === "set" && date) onChange(toDateStr(date));
        },
      });
    } else {
      setShowIosPicker((v) => !v);
    }
  };

  return (
    <>
      <Stepper
        previousLabel={t.care.dayBefore}
        nextLabel={t.care.dayAfter}
        onPrevious={() => onChange(addDays(value, -1))}
        onNext={() => onChange(addDays(value, 1))}
        previousDisabled={value <= min}
        nextDisabled={value >= max}
        onPress={pickExactDate}
        accessibilityLabel={t.care.dayLabel(relative ? `${relative}, ${day}` : day)}
        accessibilityHint={t.care.dayHintPicker}
      >
        <Text className="text-[18px] font-bold leading-8 text-text-primary">{relative ?? day}</Text>
        {relative && (
          <Text className="ml-2 text-caption font-medium text-text-secondary">{day}</Text>
        )}
      </Stepper>
      {Platform.OS === "ios" && showIosPicker && (
        <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
          <DateTimePicker
            value={parseDateStr(value)}
            mode="date"
            display="spinner"
            themeVariant={scheme}
            locale={t.dates.pickerLocale}
            minimumDate={parseDateStr(min)}
            maximumDate={parseDateStr(max)}
            onChange={(_, date) => {
              if (date) onChange(toDateStr(date));
            }}
            style={{ alignSelf: "center" }}
          />
        </Animated.View>
      )}
    </>
  );
}
