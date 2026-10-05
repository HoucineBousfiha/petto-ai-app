import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { BottomSheet } from "./BottomSheet";
import {
  DateStepper,
  TimeStepper,
  addDays,
  formatDay,
  localToday,
  relativeDay,
} from "./DateTimeSteppers";
import { PrimaryButton } from "./PrimaryButton";
import { RemindBeforeSelect, RemindBeforeSummary, ReminderToggle } from "./RemindBeforePicker";
import {
  FieldLabel,
  SheetCard,
  SheetFooter,
  SheetHeader,
  TipCard,
} from "./sheet";
import { useCareActions } from "@/hooks/use-care";
import { getT, useT, type Messages } from "@/i18n";
import type { ComputedOccurrence, RepeatRule } from "@/server/care/types";
import { useTheme } from "@/theme";
import { useCareTypeIcons } from "@/theme/care-types";

/** How far ahead an occurrence can move: the week Home loads. */
const MAX_DAYS_AHEAD = 7;

function describeRepeat(rule: RepeatRule, t: Messages): string {
  switch (rule.type) {
    case "once":
      return t.care.oneTime;
    case "weekdays": {
      const days = [...(rule.weekdays ?? [])].sort();
      if (days.length === 7) return t.care.everyDay;
      return t.care.everyWeekdays(days);
    }
    case "interval": {
      const n = rule.intervalDays ?? 1;
      return n === 1 ? t.care.everyDay : t.care.everyNDays(n);
    }
    default:
      return t.care.everyDay;
  }
}

/** "today at 8:00 PM", "Tue, Oct 6 at 8:00 AM". */
function describeSlot(date: string, time: string, t: Messages): string {
  const [h, m] = time.split(":").map(Number);
  return t.care.slot(relativeDay(date), formatDay(date, t), t.dates.time(h, m));
}

type EditOccurrenceSheetProps = {
  visible: boolean;
  occurrence: ComputedOccurrence | null;
  petName?: string;
  onClose: () => void;
  /** After an edit is saved. */
  onSaved: () => void;
  /** Once the owner confirms; the caller deletes it so its list can drop it straight away. */
  onDelete: (occurrence: ComputedOccurrence) => void;
};

/**
 * Edits one occurrence of a care activity: when it's due and its reminder, or
 * deletes it. Its plan and the plan's other occurrences stay as they are.
 */
export function EditOccurrenceSheet({
  visible,
  occurrence,
  petName,
  onClose,
  onSaved,
  onDelete,
}: EditOccurrenceSheetProps) {
  const [formKey, setFormKey] = useState(0);
  const [wasVisible, setWasVisible] = useState(false);

  if (visible && !wasVisible) {
    setFormKey((k) => k + 1);
  }
  if (visible !== wasVisible) {
    setWasVisible(visible);
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} fullScreen>
      {occurrence && (
        <EditOccurrenceForm
          key={formKey}
          occurrence={occurrence}
          petName={petName}
          onClose={onClose}
          onSaved={onSaved}
          onDelete={onDelete}
        />
      )}
    </BottomSheet>
  );
}

function EditOccurrenceForm({
  occurrence,
  petName,
  onClose,
  onSaved,
  onDelete,
}: {
  occurrence: ComputedOccurrence;
  petName?: string;
  onClose: () => void;
  onSaved: () => void;
  onDelete: (occurrence: ComputedOccurrence) => void;
}) {
  const { editOccurrence } = useCareActions();
  const { colors } = useTheme();
  const t = useT();
  const careTypeIcons = useCareTypeIcons();

  const [dueDate, setDueDate] = useState(occurrence.dueDate);
  const [dueTime, setDueTime] = useState(occurrence.dueTime);
  const [remindersOn, setRemindersOn] = useState(occurrence.remindersEnabled);
  const [remindBefore, setRemindBefore] = useState(occurrence.remindBeforeMinutes);
  const [saving, setSaving] = useState(false);

  const today = localToday();
  const typeIcon = careTypeIcons[occurrence.type] ?? careTypeIcons.custom;
  const repeats = occurrence.repeatRule.type !== "once";
  const awayFromSlot = dueDate !== occurrence.date || dueTime !== occurrence.time;
  const changed =
    dueDate !== occurrence.dueDate ||
    dueTime !== occurrence.dueTime ||
    remindersOn !== occurrence.remindersEnabled ||
    remindBefore !== occurrence.remindBeforeMinutes;

  const handleSave = async () => {
    setSaving(true);
    try {
      await editOccurrence(occurrence.planId, occurrence.date, occurrence.time, {
        dueDate,
        dueTime,
        remindersEnabled: remindersOn,
        remindBeforeMinutes: remindBefore,
      });
      onSaved();
      onClose();
    } catch (err) {
      const { status } = err as Error & { status?: number };
      const t = getT();
      // Completed, skipped or deleted elsewhere in the meantime: there's nothing left to edit.
      if (status === 409) {
        Alert.alert(t.care.cantEdit, t.care.cantEditBody);
        onSaved();
        onClose();
        return;
      }
      Alert.alert(t.common.error, t.care.saveFailed);
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    const when = describeSlot(occurrence.dueDate, occurrence.dueTime, t);
    Alert.alert(
      t.care.deleteTitle,
      repeats
        ? t.care.deleteRepeating(occurrence.title, when)
        : t.care.deleteOnce(occurrence.title, when),
      [
        { text: t.common.cancel, style: "cancel" },
        {
          text: t.common.delete,
          style: "destructive",
          onPress: () => {
            onDelete(occurrence);
            onClose();
          },
        },
      ],
    );
  };

  return (
    <View className="flex-1">
      <SheetHeader
        title={t.care.editActivity}
        subtitle={repeats ? t.care.thisOneOnly : undefined}
        onBack={onClose}
        onClose={onClose}
      />

      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-2.5 px-4 pb-4 pt-1"
        showsVerticalScrollIndicator={false}
      >
        {/* Which activity this is, and deleting it. Its type belongs to the plan, so it isn't edited here. */}
        <SheetCard>
          <View className="flex-row items-center">
            <View
              className="h-[44px] w-[44px] items-center justify-center rounded-[13px]"
              style={{ backgroundColor: typeIcon.iconBg }}
            >
              <Ionicons
                name={typeIcon.icon as keyof typeof Ionicons.glyphMap}
                size={21}
                color={typeIcon.iconColor}
              />
            </View>
            <View className="ml-3 flex-1">
              <Text
                numberOfLines={1}
                className="text-[16px] font-semibold leading-[21px] text-text-primary"
              >
                {occurrence.title}
              </Text>
              <Text
                numberOfLines={1}
                className="mt-0.5 text-[13px] font-medium leading-[17px] text-text-secondary"
              >
                {[petName, describeRepeat(occurrence.repeatRule, t)].filter(Boolean).join(" · ")}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.care.deleteActivity}
              accessibilityHint={repeats ? t.care.removesOnlyThis : t.care.removesFromSchedule}
              onPress={confirmDelete}
              hitSlop={6}
              className="ml-3 h-10 w-10 items-center justify-center rounded-full bg-danger-tint active:opacity-70"
            >
              <MaterialCommunityIcons
                name="trash-can-outline"
                size={20}
                color={colors.error}
              />
            </Pressable>
          </View>
        </SheetCard>

        <SheetCard
          icon="calendar-clock-outline"
          title={t.care.when}
          subtitle={repeats ? t.care.moveJustThis : t.care.pickNewTime}
          accessory={
            <View className="rounded-full border border-line px-2.5 py-1">
              <Text className="text-caption font-medium text-text-secondary">
                {t.common.hours24}
              </Text>
            </View>
          }
        >
          <FieldLabel>{t.care.day}</FieldLabel>
          <DateStepper
            value={dueDate}
            onChange={setDueDate}
            min={occurrence.dueDate < today ? occurrence.dueDate : today}
            max={addDays(today, MAX_DAYS_AHEAD)}
          />
          <View className="mt-3">
            <FieldLabel>{t.care.time}</FieldLabel>
          </View>
          <TimeStepper value={dueTime} onChange={setDueTime} />
          {awayFromSlot && (
            <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.care.moveBackTo(describeSlot(occurrence.date, occurrence.time, t))}
                onPress={() => {
                  setDueDate(occurrence.date);
                  setDueTime(occurrence.time);
                }}
                className="mt-3 flex-row items-center justify-center gap-1.5 py-1 active:opacity-70"
              >
                <Ionicons name="arrow-undo" size={14} color={colors.primary} />
                <Text className="text-caption font-semibold text-primary">
                  {t.care.backTo(describeSlot(occurrence.date, occurrence.time, t))}
                </Text>
              </Pressable>
            </Animated.View>
          )}
        </SheetCard>

        <SheetCard
          icon={remindersOn ? "bell-outline" : "bell-off-outline"}
          title={t.care.reminder}
          subtitle={repeats ? t.care.justThisOne : t.care.whenToNotify}
        >
          <ReminderToggle value={remindersOn} onChange={setRemindersOn} />
          {remindersOn && (
            <Animated.View
              entering={FadeIn.duration(180)}
              exiting={FadeOut.duration(120)}
              className="mt-3"
            >
              <FieldLabel>{t.care.headsUp}</FieldLabel>
              <RemindBeforeSelect
                type={occurrence.type}
                repeat={occurrence.repeatRule}
                value={remindBefore}
                onChange={setRemindBefore}
              />
            </Animated.View>
          )}
        </SheetCard>

        {remindersOn ? (
          <RemindBeforeSummary type={occurrence.type} time={dueTime} value={remindBefore} />
        ) : (
          <TipCard
            icon="bell-off-outline"
            title={t.care.noReminderThisOne}
            body={t.care.noReminderThisOneBody}
          />
        )}
      </ScrollView>

      <SheetFooter>
        <PrimaryButton
          label={t.common.save}
          onPress={handleSave}
          loading={saving}
          disabled={!changed}
          icon="checkmark"
          className="flex-1"
        />
      </SheetFooter>
    </View>
  );
}
