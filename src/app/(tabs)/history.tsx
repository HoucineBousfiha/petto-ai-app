import { Ionicons } from "@expo/vector-icons";
import { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  View,
} from "react-native";
import { Text } from "@/components/Text";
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
import { useScrollToTopOnTabPress } from "@/hooks/use-scroll-to-top-on-tab-press";
import { useIsOnline } from "@/offline/network";
import { requireOnline } from "@/offline/require-online";
import { pickActivePet, useActivePet } from "@/hooks/use-active-pet";
import {
  useCareActions,
  useCareLogs,
  type CareLogData,
  type DateRange,
} from "@/hooks/use-care";
import { getT, useT, type Messages } from "@/i18n";
import { useTheme } from "@/theme";
import { CONTENT_COLUMN, CONTENT_COLUMN_STYLE } from "@/theme/layout";
import { toast } from "@/utils/toast";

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

/** One row of the list: a day's heading, or an entry under it. */
type HistoryRow =
  | { kind: "day"; key: string; label: string }
  | { kind: "log"; key: string; log: CareLogData };

/** The entries (newest first) with a heading before each new day. */
function rowsByDate(logs: CareLogData[], t: Messages): HistoryRow[] {
  const rows: HistoryRow[] = [];
  let day: string | null = null;
  for (const log of logs) {
    const key = toDateKey(new Date(log.scheduledAt));
    if (key !== day) {
      day = key;
      rows.push({ kind: "day", key: `day-${key}`, label: formatFullDate(key, t) });
    }
    rows.push({ kind: "log", key: log.id, log });
  }
  return rows;
}

export default function HistoryScreen() {
  const { pets } = usePets();
  const { activePetId } = useActivePet();
  const { colors } = useTheme();
  const t = useT();

  const currentPet = pickActivePet(pets, activePetId);

  // Tapping History again while it's open glides the list back to the top.
  const listRef = useRef<FlatList<HistoryRow>>(null);
  useScrollToTopOnTabPress(listRef);

  // null shows all history; a range shows only the days picked in the calendar.
  const [range, setRange] = useState<DateRange | null>(null);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  // The sheet resets its draft whenever `range` changes identity, so keep this stable.
  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const pickerRange = useMemo(
    () => range ?? { from: todayKey, to: todayKey },
    [range, todayKey],
  );

  const { logs, loading, loadingMore, hasMore, moreFailed, error, refetch, loadMore, updateLog } = useCareLogs(
    currentPet?.id ?? null,
    range,
  );
  const online = useIsOnline();
  const { completeOccurrence, skipOccurrence } = useCareActions();

  // The missed entry whose sheet is open, and late fixes on their way to the server.
  const [fixing, setFixing] = useState<FixableLog | null>(null);
  const [fixes, setFixes] = useState<ReadonlyMap<string, "completed" | "skipped">>(new Map());

  // Done or skipped after the fact: the server replaces the missed entry with it.
  async function fixMissed(log: FixableLog, status: "completed" | "skipped") {
    setFixing(null);
    if (!requireOnline()) return;
    setFixes((prev) => new Map(prev).set(log.id, status));
    try {
      const act = status === "completed" ? completeOccurrence : skipOccurrence;
      await act(log.planId, log.occurrenceDate, log.occurrenceTime);
      // In place, so the pages already scrolled through stay.
      updateLog(log.id, { status });
    } catch {
      toast.error(getT().toast.activityUpdateFailed);
    } finally {
      setFixes((prev) => {
        const next = new Map(prev);
        next.delete(log.id);
        return next;
      });
    }
  }

  const rows = useMemo(() => rowsByDate(logs, t), [logs, t]);

  const hasLogs = logs.length > 0;
  const rangeLabel = range ? formatRange(range, t) : "";

  return (
    <ScreenBackground fullWidth>
      <TabTransitionView tabName="history">
        <SafeAreaView className="flex-1" edges={["top"]}>
          {/* Header */}
          <View className={`flex-row items-center justify-between px-5 pb-4 pt-3 ${CONTENT_COLUMN}`}>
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
              className={`flex-row px-5 pb-1 ${CONTENT_COLUMN}`}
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
          ) : error && !online ? (
            <View className={`flex-1 items-center justify-center px-8 ${CONTENT_COLUMN}`}>
              <Ionicons name="cloud-offline-outline" size={48} color={colors.tipIcon} />
              <Text className="mt-4 text-center text-body text-text-secondary">
                {t.offline.historyOffline}
              </Text>
            </View>
          ) : error ? (
            <View className={`flex-1 items-center justify-center px-8 ${CONTENT_COLUMN}`}>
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
            <View className={`flex-1 items-center justify-center px-8 ${CONTENT_COLUMN}`}>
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
            <View className={`flex-1 items-center justify-center px-8 ${CONTENT_COLUMN}`}>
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
            <FlatList
              ref={listRef}
              className="flex-1"
              data={rows}
              keyExtractor={(row) => row.key}
              contentContainerStyle={[CONTENT_COLUMN_STYLE, { paddingBottom: 100 }]}
              showsVerticalScrollIndicator={false}
              // The next page loads as the owner nears the end of this one.
              onEndReached={hasMore && !moreFailed ? () => void loadMore() : undefined}
              onEndReachedThreshold={0.6}
              renderItem={({ item: row }) => {
                if (row.kind === "day") {
                  return (
                    <Text
                      accessibilityRole="header"
                      className="mb-2 mt-5 px-5 text-caption font-semibold uppercase text-text-secondary"
                    >
                      {row.label}
                    </Text>
                  );
                }
                const log = row.log;
                const status = fixes.get(log.id) ?? log.status;
                const fixable = !fixes.has(log.id) && isFixable(log);
                return (
                  <View className="mb-2.5 px-5">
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
              }}
              ListFooterComponent={
                loadingMore ? (
                  <View
                    accessible
                    accessibilityLabel={t.history.loadingMore}
                    className="items-center py-5"
                  >
                    <ActivityIndicator size="small" color={colors.primary} />
                  </View>
                ) : moreFailed ? (
                  <View className="items-center gap-2 px-8 py-5">
                    <Text className="text-center text-caption text-text-secondary">
                      {online ? t.history.loadMoreFailed : t.offline.historyOffline}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void loadMore()}
                      className="min-h-[44px] justify-center rounded-full border border-primary-light bg-card px-5 active:opacity-80"
                    >
                      <Text className="text-[13px] font-semibold text-primary">{t.common.retry}</Text>
                    </Pressable>
                  </View>
                ) : null
              }
            />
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
