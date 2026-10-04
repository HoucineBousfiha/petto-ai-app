import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { CareActivityCard, type CareActivityStatus } from "@/components/CareActivityCard";
import { DatePickerSheet } from "@/components/DatePickerSheet";
import { ScreenBackground } from "@/components/ScreenBackground";
import { TabTransitionView } from "@/components/TabTransitionView";
import { usePets } from "@/hooks/use-pets";
import { useActivePet } from "@/hooks/use-active-pet";
import { useCareLogs, type CareLogData, type DateRange } from "@/hooks/use-care";

function toCardStatus(status: string): CareActivityStatus {
  return status === "skipped" || status === "missed" ? status : "completed";
}

function formatTime(dateStr: string): string {
  const d = new Date(dateStr);
  const h = d.getHours();
  const m = d.getMinutes();
  const period = h >= 12 ? "PM" : "AM";
  const displayH = h % 12 || 12;
  return `${displayH}:${String(m).padStart(2, "0")} ${period}`;
}

const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function withYearIfNotThisYear(label: string, date: Date): string {
  return date.getFullYear() === new Date().getFullYear() ? label : `${label}, ${date.getFullYear()}`;
}

/** "Mon, Sep 22", plus the year when it isn't this year. */
function formatFullDate(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return withYearIfNotThisYear(
    `${SHORT_DAYS[date.getDay()]}, ${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}`,
    date,
  );
}

/** "Sep 22", plus the year when it isn't this year. */
function formatShortDate(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return withYearIfNotThisYear(`${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}`, date);
}

function formatRange(range: DateRange): string {
  return range.from === range.to
    ? formatFullDate(range.from)
    : `${formatShortDate(range.from)} – ${formatShortDate(range.to)}`;
}

function groupByDate(logs: CareLogData[]): { date: string; label: string; logs: CareLogData[] }[] {
  const groups = new Map<string, CareLogData[]>();

  for (const log of logs) {
    const key = toDateKey(new Date(log.scheduledAt));
    const existing = groups.get(key);
    if (existing) {
      existing.push(log);
    } else {
      groups.set(key, [log]);
    }
  }

  return Array.from(groups.entries()).map(([date, items]) => ({
    date,
    label: formatFullDate(date),
    logs: items,
  }));
}

export default function HistoryScreen() {
  const { pets } = usePets();
  const { activePetId } = useActivePet();

  const currentPet =
    pets.find((p) => p.id === activePetId) ?? pets[pets.length - 1] ?? null;

  // null shows all history; a range shows only the days picked in the calendar.
  const [range, setRange] = useState<DateRange | null>(null);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  // The sheet resets its draft whenever `range` changes identity, so keep this stable.
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const pickerRange = useMemo(
    () => range ?? { from: todayKey, to: todayKey },
    [range, todayKey],
  );

  const { logs, loading, error, refetch } = useCareLogs(currentPet?.id ?? null, range);

  const grouped = useMemo(() => groupByDate(logs), [logs]);

  const hasLogs = logs.length > 0;
  const rangeLabel = range ? formatRange(range) : "";

  return (
    <ScreenBackground>
      <TabTransitionView tabName="history">
        <StatusBar style="dark" />
        <SafeAreaView className="flex-1" edges={["top"]}>
          {/* Header */}
          <View className="flex-row items-center justify-between px-5 pb-4 pt-3">
            <Text className="text-h1 font-bold text-text-primary">History</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open calendar"
              accessibilityState={{ selected: !!range }}
              onPress={() => setDatePickerVisible(true)}
              className={`flex-row items-center gap-1.5 rounded-full border-[1.5px] px-3.5 py-2 active:opacity-80 ${
                range ? "border-primary bg-primary" : "border-[#b58371] bg-background"
              }`}
            >
              <Ionicons
                name="calendar-outline"
                size={16}
                color={range ? "#FFFFFF" : "#b58371"}
              />
              <Text className={`text-[13px] font-bold ${range ? "text-white" : "text-[#b58371]"}`}>
                Calendar
              </Text>
            </Pressable>
          </View>

          {range && (
            <Animated.View
              entering={FadeIn.duration(160)}
              exiting={FadeOut.duration(120)}
              className="flex-row px-5 pb-1"
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Showing ${rangeLabel}. Show all history`}
                onPress={() => setRange(null)}
                hitSlop={6}
                className="flex-row items-center gap-1.5 rounded-full border border-tint-line bg-tint py-1.5 pl-3 pr-2 active:opacity-80"
              >
                <Text className="text-caption font-semibold text-primary">{rangeLabel}</Text>
                <Ionicons name="close-circle" size={16} color="#af674d" />
              </Pressable>
            </Animated.View>
          )}

          <Animated.View
            key={`${currentPet?.id ?? "none"}|${range?.from ?? ""}|${range?.to ?? ""}`}
            entering={FadeIn.duration(200)}
            className="flex-1"
          >
          {loading ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="large" color="#af674d" />
            </View>
          ) : error ? (
            <View className="flex-1 items-center justify-center px-8">
              <Ionicons name="alert-circle-outline" size={48} color="#E36A5A" />
              <Text className="mt-4 text-h2 font-semibold text-text-primary">
                Something went wrong
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={refetch}
                className="mt-4 rounded-full bg-primary px-6 py-2.5"
              >
                <Text className="text-button font-medium text-white">Retry</Text>
              </Pressable>
            </View>
          ) : !hasLogs && range ? (
            <View className="flex-1 items-center justify-center px-8">
              <View className="h-20 w-20 items-center justify-center rounded-full bg-primary-light">
                <Ionicons name="calendar-outline" size={40} color="#af674d" />
              </View>
              <Text className="mt-5 text-h2 font-semibold text-text-primary">
                Nothing logged
              </Text>
              <Text className="mt-2 text-center text-body text-text-secondary">
                {range.from === range.to
                  ? `No completed or skipped activities on ${rangeLabel}.`
                  : `No completed or skipped activities from ${formatShortDate(range.from)} to ${formatShortDate(range.to)}.`}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setRange(null)}
                className="mt-6 rounded-full bg-primary px-6 py-2.5 active:opacity-80"
              >
                <Text className="text-button font-medium text-white">Show all history</Text>
              </Pressable>
            </View>
          ) : !hasLogs ? (
            <View className="flex-1 items-center justify-center px-8">
              <View
                className="h-20 w-20 items-center justify-center rounded-full"
                style={{ backgroundColor: "#F0C9B8" }}
              >
                <Ionicons name="time-outline" size={40} color="#af674d" />
              </View>
              <Text className="mt-5 text-h2 font-semibold text-text-primary">
                No history yet
              </Text>
              <Text className="mt-2 text-center text-body text-text-secondary">
                {"Completed and skipped care activities\nwill appear here."}
              </Text>
            </View>
          ) : (
            <ScrollView
              className="flex-1"
              contentContainerStyle={{ paddingBottom: 100 }}
              showsVerticalScrollIndicator={false}
            >
              {grouped.map((group) => (
                <View key={group.date} className="px-5">
                  <Text className="mb-2 mt-5 text-caption font-semibold uppercase text-text-secondary">
                    {group.label}
                  </Text>
                  {group.logs.map((log) => (
                    <View key={log.id} className="mb-2.5">
                      <CareActivityCard
                        type={log.type}
                        title={log.title}
                        time={formatTime(log.scheduledAt)}
                        status={toCardStatus(log.status)}
                        note={log.notes}
                        dimFinished={false}
                      />
                    </View>
                  ))}
                </View>
              ))}
            </ScrollView>
          )}
          </Animated.View>
        </SafeAreaView>

        <DatePickerSheet
          visible={datePickerVisible}
          onClose={() => setDatePickerVisible(false)}
          range={pickerRange}
          onSelect={setRange}
        />
      </TabTransitionView>
    </ScreenBackground>
  );
}
