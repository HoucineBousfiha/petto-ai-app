import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { Text } from "@/components/Text";
import { SheetSelectField } from "../sheet";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { formatDay } from "./format";

const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (iso: string | null | undefined) => {
  if (!iso) return new Date();
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/**
 * A day, picked in place: inline under the field on iOS (no sheet over the
 * sheet), the system dialog on Android. Calendar days only: no time zone.
 */
export function DateInput({
  label,
  value,
  onChange,
  minimumDate,
  clearable = true,
}: {
  label: string;
  value: string | null | undefined;
  onChange: (iso: string | null) => void;
  minimumDate?: Date;
  clearable?: boolean;
}) {
  const t = useT();
  const { scheme } = useTheme();
  const [open, setOpen] = useState(false);

  const press = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: fromIso(value),
        mode: "date",
        minimumDate,
        onChange: (event, date) => {
          if (event.type === "set" && date) onChange(toIso(date));
        },
      });
      return;
    }
    setOpen((o) => !o);
  };

  return (
    <View>
      <SheetSelectField
        icon="calendar-outline"
        value={value ? formatDay(value, t) : ""}
        placeholder={t.common.selectDate}
        onPress={press}
        accessibilityLabel={label}
      />
      {open && Platform.OS === "ios" && (
        <View className="mt-2 rounded-2xl border border-line bg-field px-2 pb-2">
          <DateTimePicker
            value={fromIso(value)}
            mode="date"
            display="inline"
            themeVariant={scheme}
            locale={t.dates.pickerLocale}
            minimumDate={minimumDate}
            onChange={(_e, date) => date && onChange(toIso(date))}
          />
          <View className="flex-row justify-end gap-2">
            {clearable && value ? (
              <Pressable
                hitSlop={3}
                accessibilityRole="button"
                onPress={() => {
                  onChange(null);
                  setOpen(false);
                }}
                className="h-11 justify-center rounded-full px-4 active:opacity-70"
              >
                <Text className="text-body font-medium text-text-secondary">{t.common.clear}</Text>
              </Pressable>
            ) : null}
            <Pressable
              hitSlop={3}
              accessibilityRole="button"
              onPress={() => setOpen(false)}
              className="h-11 justify-center rounded-full bg-primary px-5 active:opacity-80"
            >
              <Text className="text-body font-semibold text-on-primary">{t.common.done}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

/** A time of day, "HH:MM", picked the same way. */
export function TimeInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (time: string) => void;
}) {
  const t = useT();
  const { scheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [h, m] = value.split(":").map(Number);
  const asDate = new Date(2000, 0, 1, h || 0, m || 0);
  const set = (date?: Date) => date && onChange(`${pad(date.getHours())}:${pad(date.getMinutes())}`);

  const press = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: asDate,
        mode: "time",
        is24Hour: true,
        onChange: (event, date) => event.type === "set" && set(date),
      });
      return;
    }
    setOpen((o) => !o);
  };

  return (
    <View>
      <SheetSelectField
        icon="clock-outline"
        value={t.dates.time(h || 0, m || 0)}
        placeholder={t.common.selectTime}
        onPress={press}
        accessibilityLabel={label}
      />
      {open && Platform.OS === "ios" && (
        <View className="mt-2 items-center rounded-2xl border border-line bg-field pb-2">
          <DateTimePicker
            value={asDate}
            mode="time"
            display="spinner"
            themeVariant={scheme}
            locale={t.dates.pickerLocale}
            onChange={(_e, date) => set(date)}
          />
          <Pressable
            hitSlop={3}
            accessibilityRole="button"
            onPress={() => setOpen(false)}
            className="h-11 justify-center rounded-full bg-primary px-5 active:opacity-80"
          >
            <Text className="text-body font-semibold text-on-primary">{t.common.done}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
