import { BottomSheet } from "@/components/BottomSheet";
import { PrimaryButton } from "@/components/PrimaryButton";
import {
  CircleIconButton,
  SecondaryButton,
  SheetCard,
  SheetFooter,
  SheetHeader,
} from "@/components/sheet";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

const DAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];
const MONTH_LABELS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const SHORT_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseDateStr(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatShort(dateStr: string): string {
  const d = parseDateStr(dateStr);
  return `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`;
}

type DateRange = { from: string; to: string };

type DatePickerSheetProps = {
  visible: boolean;
  onClose: () => void;
  range: DateRange;
  onSelect: (range: DateRange) => void;
};

export function DatePickerSheet({
  visible,
  onClose,
  range,
  onSelect,
}: DatePickerSheetProps) {
  const [viewMonth, setViewMonth] = useState(() => {
    const d = parseDateStr(range.from);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const [draft, setDraft] = useState<DateRange>(range);
  const [pickingEnd, setPickingEnd] = useState(false);

  useEffect(() => {
    if (visible) {
      setDraft(range);
      setPickingEnd(false);
      const d = parseDateStr(range.from);
      setViewMonth(new Date(d.getFullYear(), d.getMonth(), 1));
    }
  }, [visible, range]);

  const todayStr = useMemo(() => toDateStr(new Date()), []);

  const cells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const result: ({ dateStr: string; day: number } | null)[] = [];
    for (let i = 0; i < firstDay; i++) result.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      result.push({
        dateStr: toDateStr(new Date(year, month, d)),
        day: d,
      });
    }
    while (result.length % 7 !== 0) result.push(null);
    return result;
  }, [viewMonth]);

  const goPrevMonth = () => {
    setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1));
  };
  const goNextMonth = () => {
    setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1));
  };
  const goToday = () => {
    const now = new Date();
    const t = toDateStr(now);
    setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    onSelect({ from: t, to: t });
    onClose();
  };

  const handlePick = (dateStr: string) => {
    if (!pickingEnd) {
      setDraft({ from: dateStr, to: dateStr });
      setPickingEnd(true);
    } else {
      const start = draft.from;
      if (dateStr < start) {
        setDraft({ from: dateStr, to: start });
      } else {
        setDraft({ from: start, to: dateStr });
      }
      setPickingEnd(false);
    }
  };

  const handleApply = () => {
    onSelect(draft);
    onClose();
  };

  const isRange = draft.from !== draft.to;
  const rangeLabel = isRange
    ? `${formatShort(draft.from)} → ${formatShort(draft.to)}`
    : formatShort(draft.from);

  return (
    <BottomSheet visible={visible} onClose={onClose} surface="cream">
      <SheetHeader
        title={pickingEnd ? "Select end date" : "Select date"}
        subtitle={rangeLabel}
        onClose={onClose}
      />
      <View className="px-4">
        <SheetCard
          icon="calendar-month-outline"
          title={`${MONTH_LABELS[viewMonth.getMonth()]} ${viewMonth.getFullYear()}`}
          subtitle={pickingEnd ? "Tap the last day of the range" : "Tap a day, or two for a range"}
          accessory={
            <View className="flex-row items-center gap-2">
              <CircleIconButton size="sm" icon="chevron-back" label="Previous month" onPress={goPrevMonth} />
              <CircleIconButton size="sm" icon="chevron-forward" label="Next month" onPress={goNextMonth} />
            </View>
          }
        >
          <View className="flex-row">
            {DAY_LABELS.map((d, i) => (
              <View key={i} className="flex-1 items-center pb-1">
                <Text className="text-[12px] font-semibold text-text-secondary">{d}</Text>
              </View>
            ))}
          </View>

          {/* Week by week with equal-flex days: percentage widths overflow and wrap on Android. */}
          {Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7)).map(
            (days, week) => (
              <View key={week} className="flex-row">
                {days.map((cell, i) => {
                  if (!cell) {
                    return <View key={`empty-${i}`} className="flex-1" style={{ aspectRatio: 1 }} />;
                  }
                  const isStart = cell.dateStr === draft.from;
                  const isEnd = cell.dateStr === draft.to;
                  const isEndpoint = isStart || isEnd;
                  const inRange =
                    !isEndpoint &&
                    cell.dateStr > draft.from &&
                    cell.dateStr < draft.to;
                  const isTodayCell = cell.dateStr === todayStr;
                  const hasRange = draft.from !== draft.to;
                  const showStartCap = isStart && hasRange;
                  const showEndCap = isEnd && hasRange;

                  return (
                    <View key={cell.dateStr} className="flex-1 justify-center" style={{ aspectRatio: 1 }}>
                      {/* The band joining a range's days. */}
                      <View
                        className={inRange || showStartCap || showEndCap ? "bg-tint" : ""}
                        style={{
                          position: "absolute",
                          top: "12%",
                          bottom: "12%",
                          left: showEndCap ? 0 : showStartCap ? "50%" : inRange ? 0 : undefined,
                          right: showStartCap ? 0 : showEndCap ? "50%" : inRange ? 0 : undefined,
                        }}
                      />
                      <View className="items-center justify-center">
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={cell.dateStr}
                          accessibilityState={{ selected: isEndpoint }}
                          onPress={() => handlePick(cell.dateStr)}
                          className={`h-9 w-9 items-center justify-center rounded-full active:opacity-70 ${
                            isEndpoint
                              ? "bg-primary"
                              : isTodayCell
                                ? "border border-primary-light bg-tint"
                                : ""
                          }`}
                        >
                          <Text
                            className={`text-[15px] ${
                              isEndpoint
                                ? "font-bold text-white"
                                : isTodayCell
                                  ? "font-bold text-primary"
                                  : "font-medium text-text-primary"
                            }`}
                          >
                            {cell.day}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            ),
          )}
        </SheetCard>
      </View>

      <SheetFooter compact>
        <SecondaryButton label="Today" onPress={goToday} />
        <PrimaryButton
          label={isRange ? "Apply range" : "Apply date"}
          icon="checkmark"
          className="flex-1"
          onPress={handleApply}
        />
      </SheetFooter>
    </BottomSheet>
  );
}
