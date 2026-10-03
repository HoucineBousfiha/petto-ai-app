import { BottomSheet } from "@/components/BottomSheet";
import { Ionicons } from "@expo/vector-icons";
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
    <BottomSheet visible={visible} onClose={onClose}>
      <View className="px-5 pb-4">
        <View className="mb-4 flex-row items-center justify-between">
          <View className="flex-1">
            <Text className="text-h2 font-bold text-text-primary">
              {pickingEnd ? "Select end date" : "Select date"}
            </Text>
            <Text className="mt-0.5 text-caption text-text-secondary">
              {rangeLabel}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Jump to today"
            onPress={goToday}
            className="rounded-full px-3 py-1.5 active:opacity-80"
            style={{ backgroundColor: "#FDF0ED" }}
          >
            <Text
              className="text-caption font-semibold"
              style={{ color: "#af674d" }}
            >
              Today
            </Text>
          </Pressable>
        </View>

        <View className="mb-3 flex-row items-center justify-between">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            onPress={goPrevMonth}
            hitSlop={8}
            className="h-9 w-9 items-center justify-center rounded-full active:opacity-70"
            style={{ backgroundColor: "#F6F4EE" }}
          >
            <Ionicons name="chevron-back" size={18} color="#1F2937" />
          </Pressable>
          <Text className="text-h3 font-semibold text-text-primary">
            {MONTH_LABELS[viewMonth.getMonth()]} {viewMonth.getFullYear()}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next month"
            onPress={goNextMonth}
            hitSlop={8}
            className="h-9 w-9 items-center justify-center rounded-full active:opacity-70"
            style={{ backgroundColor: "#F6F4EE" }}
          >
            <Ionicons name="chevron-forward" size={18} color="#1F2937" />
          </Pressable>
        </View>

        <View className="mb-1 flex-row">
          {DAY_LABELS.map((d, i) => (
            <View key={i} className="flex-1 items-center py-2">
              <Text className="text-caption font-medium text-text-secondary">
                {d}
              </Text>
            </View>
          ))}
        </View>

        <View className="flex-row flex-wrap">
          {cells.map((cell, i) => {
            if (!cell) {
              return (
                <View
                  key={`empty-${i}`}
                  style={{ width: `${100 / 7}%`, aspectRatio: 1 }}
                />
              );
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
              <View
                key={cell.dateStr}
                style={{ width: `${100 / 7}%`, aspectRatio: 1 }}
                className="justify-center"
              >
                <View
                  style={{
                    position: "absolute",
                    top: "15%",
                    bottom: "15%",
                    left: showEndCap ? 0 : showStartCap ? "50%" : inRange ? 0 : undefined,
                    right: showStartCap ? 0 : showEndCap ? "50%" : inRange ? 0 : undefined,
                    backgroundColor:
                      inRange || showStartCap || showEndCap
                        ? "#FDF0ED"
                        : "transparent",
                  }}
                />
                <View className="items-center justify-center p-1">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={cell.dateStr}
                    accessibilityState={{ selected: isEndpoint }}
                    onPress={() => handlePick(cell.dateStr)}
                    className="items-center justify-center rounded-full active:opacity-70"
                    style={{
                      width: 36,
                      height: 36,
                      backgroundColor: isEndpoint
                        ? "#af674d"
                        : isTodayCell
                          ? "#FDF0ED"
                          : "transparent",
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 15,
                        fontWeight: isEndpoint || isTodayCell ? "700" : "500",
                        color: isEndpoint
                          ? "#FFFFFF"
                          : isTodayCell
                            ? "#af674d"
                            : "#1F2937",
                      }}
                    >
                      {cell.day}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Apply date selection"
          onPress={handleApply}
          className="mt-5 items-center rounded-full py-3.5 active:opacity-80"
          style={{ backgroundColor: "#af674d" }}
        >
          <Text className="text-button font-semibold text-white">
            {isRange ? "Apply range" : "Apply date"}
          </Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}
