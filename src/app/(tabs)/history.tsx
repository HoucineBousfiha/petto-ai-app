import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { BottomSheet } from "@/components/BottomSheet";
import { CareActivityCard, type CareActivityStatus } from "@/components/CareActivityCard";
import { DatePickerSheet } from "@/components/DatePickerSheet";
import { ScreenBackground } from "@/components/ScreenBackground";
import { TabTransitionView } from "@/components/TabTransitionView";
import { PettoLoader } from "@/components/PettoLoader";
import { ActionRow, SheetHeader } from "@/components/sheet";
import { usePets } from "@/hooks/use-pets";
import { pickActivePet, useActivePet } from "@/hooks/use-active-pet";
import {
  useCareActions,
  useCareLogs,
  type CareLogData,
  type DateRange,
} from "@/hooks/use-care";
import { getT, useT, type Messages } from "@/i18n";
import { useTheme } from "@/theme";

function toCardStatus(status: string): CareActivityStatus {
  return status === "skipped" || status === "missed" ? status : "completed";
}

/** A missed entry that can still be changed to done or skipped: one with its plan and slot. */
type FixableLog = CareLogData & { planId: string; occurrenceDate: string; occurrenceTime: string };

function isFixable(log: CareLogData): log is FixableLog {
  return log.status === "missed" && !!log.planId && !!log.occurrenceDate && !!log.occurrenceTime;
}

function formatTime(dateStr: string, t: Messages): string {
  const d = new Date(dateStr);
  return t.dates.time(d.getHours(), d.getMinutes());
}

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function isThisYear(date: Date): boolean {
  return date.getFullYear() === new Date().getFullYear();
}

/** "Mon, Sep 22", plus the year when it isn't this year. */
function formatFullDate(dateKey: string, t: Messages): string {
  const date = parseDateKey(dateKey);
  return t.dates.weekdayDayMonth(date, !isThisYear(date));
}

/** "Sep 22", plus the year when it isn't this year. */
function formatShortDate(dateKey: string, t: Messages): string {
  const date = parseDateKey(dateKey);
  return t.dates.dayMonth(date, !isThisYear(date));
}

function formatRange(range: DateRange, t: Messages): string {
  return range.from === range.to
    ? formatFullDate(range.from, t)
    : t.dates.range(formatShortDate(range.from, t), formatShortDate(range.to, t));
}

function groupByDate(
  logs: CareLogData[],
  t: Messages,
): { date: string; label: string; logs: CareLogData[] }[] {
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
    label: formatFullDate(date, t),
    logs: items,
  }));
}

export default function HistoryScreen() {
  const { pets } = usePets();
  const { activePetId } = useActivePet();
  const { colors } = useTheme();
  const t = useT();

  const currentPet = pickActivePet(pets, activePetId);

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
  const { completeOccurrence, skipOccurrence } = useCareActions();

  // The missed entry whose sheet is open, and late fixes on their way to the server.
  const [fixing, setFixing] = useState<FixableLog | null>(null);
  const [fixes, setFixes] = useState<ReadonlyMap<string, "completed" | "skipped">>(new Map());

  // Done or skipped after the fact: the server replaces the missed entry with it.
  async function fixMissed(log: FixableLog, status: "completed" | "skipped") {
    setFixing(null);
    setFixes((prev) => new Map(prev).set(log.id, status));
    try {
      const act = status === "completed" ? completeOccurrence : skipOccurrence;
      await act(log.planId, log.occurrenceDate, log.occurrenceTime);
      await refetch();
    } catch {
      const t = getT();
      Alert.alert(t.common.error, t.history.updateFailed);
    } finally {
      setFixes((prev) => {
        const next = new Map(prev);
        next.delete(log.id);
        return next;
      });
    }
  }

  const grouped = useMemo(() => groupByDate(logs, t), [logs, t]);

  const hasLogs = logs.length > 0;
  const rangeLabel = range ? formatRange(range, t) : "";

  return (
    <ScreenBackground>
      <TabTransitionView tabName="history">
        <SafeAreaView className="flex-1" edges={["top"]}>
          {/* Header */}
          <View className="flex-row items-center justify-between px-5 pb-4 pt-3">
            <Text className="text-h1 font-bold text-text-primary">{t.history.title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.history.openCalendar}
              accessibilityState={{ selected: !!range }}
              onPress={() => setDatePickerVisible(true)}
              className={`flex-row items-center gap-1.5 rounded-full border-[1.5px] px-3.5 py-2 active:opacity-80 ${
                range ? "border-primary bg-primary" : "border-clay bg-background"
              }`}
            >
              <Ionicons
                name="calendar-outline"
                size={16}
                color={range ? colors.onPrimary : colors.clay}
              />
              <Text className={`text-[13px] font-bold ${range ? "text-on-primary" : "text-clay"}`}>
                {t.history.calendar}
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
                accessibilityLabel={t.history.showingRange(rangeLabel)}
                onPress={() => setRange(null)}
                hitSlop={6}
                className="flex-row items-center gap-1.5 rounded-full border border-tint-line bg-tint py-1.5 pl-3 pr-2 active:opacity-80"
              >
                <Text className="text-caption font-semibold text-primary">{rangeLabel}</Text>
                <Ionicons name="close-circle" size={16} color={colors.primary} />
              </Pressable>
            </Animated.View>
          )}

          <Animated.View
            key={`${currentPet?.id ?? "none"}|${range?.from ?? ""}|${range?.to ?? ""}`}
            entering={FadeIn.duration(200)}
            className="flex-1"
          >
          {loading ? (
            <PettoLoader inline />
          ) : error ? (
            <View className="flex-1 items-center justify-center px-8">
              <Ionicons name="alert-circle-outline" size={48} color={colors.error} />
              <Text className="mt-4 text-h2 font-semibold text-text-primary">
                {t.common.somethingWentWrong}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={refetch}
                className="mt-4 rounded-full bg-primary px-6 py-2.5"
              >
                <Text className="text-button font-medium text-white">{t.common.retry}</Text>
              </Pressable>
            </View>
          ) : !hasLogs && range ? (
            <View className="flex-1 items-center justify-center px-8">
              <View className="h-20 w-20 items-center justify-center rounded-full bg-primary-light">
                <Ionicons name="calendar-outline" size={40} color={colors.primary} />
              </View>
              <Text className="mt-5 text-h2 font-semibold text-text-primary">
                {t.history.nothingLogged}
              </Text>
              <Text className="mt-2 text-center text-body text-text-secondary">
                {range.from === range.to
                  ? t.history.nothingOn(rangeLabel)
                  : t.history.nothingBetween(
                      formatShortDate(range.from, t),
                      formatShortDate(range.to, t),
                    )}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setRange(null)}
                className="mt-6 rounded-full bg-primary px-6 py-2.5 active:opacity-80"
              >
                <Text className="text-button font-medium text-white">{t.history.showAll}</Text>
              </Pressable>
            </View>
          ) : !hasLogs ? (
            <View className="flex-1 items-center justify-center px-8">
              <View className="h-20 w-20 items-center justify-center rounded-full bg-primary-light">
                <Ionicons name="time-outline" size={40} color={colors.primary} />
              </View>
              <Text className="mt-5 text-h2 font-semibold text-text-primary">
                {t.history.noHistory}
              </Text>
              <Text className="mt-2 text-center text-body text-text-secondary">
                {t.history.noHistoryBody}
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
                  {group.logs.map((log) => {
                    const status = fixes.get(log.id) ?? log.status;
                    const fixable = !fixes.has(log.id) && isFixable(log);
                    return (
                      <View key={log.id} className="mb-2.5">
                        <CareActivityCard
                          type={log.type}
                          title={log.title}
                          time={formatTime(log.scheduledAt, t)}
                          status={toCardStatus(status)}
                          note={log.notes}
                          dimFinished={false}
                          onPress={fixable ? () => setFixing(log) : undefined}
                          accessibilityHint={fixable ? t.history.missedHint : undefined}
                        />
                      </View>
                    );
                  })}
                </View>
              ))}
            </ScrollView>
          )}
          </Animated.View>
        </SafeAreaView>

        <BottomSheet visible={!!fixing} onClose={() => setFixing(null)} surface="cream">
          {fixing && (
            <>
              <SheetHeader
                title={fixing.title}
                subtitle={t.history.missedOn(
                  formatFullDate(toDateKey(new Date(fixing.scheduledAt)), t),
                  formatTime(fixing.scheduledAt, t),
                )}
                onClose={() => setFixing(null)}
              />
              <View className="gap-2.5 px-4 pt-1">
                <ActionRow
                  icon="check"
                  iconBg={colors.successLight}
                  iconColor={colors.success}
                  title={t.history.markDone}
                  description={t.history.markDoneHint}
                  onPress={() => void fixMissed(fixing, "completed")}
                />
                <ActionRow
                  icon="close"
                  iconBg={colors.surface}
                  iconColor={colors.textSecondary}
                  title={t.history.markSkipped}
                  description={t.history.markSkippedHint}
                  onPress={() => void fixMissed(fixing, "skipped")}
                />
              </View>
            </>
          )}
        </BottomSheet>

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
