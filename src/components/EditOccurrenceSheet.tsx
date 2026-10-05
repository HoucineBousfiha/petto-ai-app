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
import type { ComputedOccurrence, RepeatRule } from "@/server/care/types";
import { useTheme } from "@/theme";
import { useCareTypeIcons } from "@/theme/care-types";

/** How far ahead an occurrence can move: the week Home loads. */
const MAX_DAYS_AHEAD = 7;

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function describeRepeat(rule: RepeatRule): string {
  switch (rule.type) {
    case "once":
      return "One-time";
    case "weekdays": {
      const days = [...(rule.weekdays ?? [])].sort();
      if (days.length === 7) return "Every day";
      return `Every ${days.map((d) => DAY_NAMES[d]).join(", ")}`;
    }
    case "interval": {
      const n = rule.intervalDays ?? 1;
      return n === 1 ? "Every day" : `Every ${n} days`;
    }
    default:
      return "Every day";
  }
}

function formatClock(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

/** "today at 8:00 PM", "Tue, Oct 6 at 8:00 AM". */
function describeSlot(date: string, time: string): string {
  const relative = relativeDay(date);
  return `${relative ? relative.toLowerCase() : formatDay(date)} at ${formatClock(time)}`;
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
      const { message, status } = err as Error & { status?: number };
      // Completed, skipped or deleted elsewhere in the meantime: there's nothing left to edit.
      if (status === 409) {
        Alert.alert("Can't edit this activity", message);
        onSaved();
        onClose();
        return;
      }
      Alert.alert("Error", "Failed to save your changes. Try again.");
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    const when = describeSlot(occurrence.dueDate, occurrence.dueTime);
    Alert.alert(
      "Delete this activity?",
      repeats
        ? `${occurrence.title} ${when} will be removed. Your other ${occurrence.title} activities stay as they are.`
        : `${occurrence.title} ${when} will be removed from your schedule.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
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
        title="Edit Activity"
        subtitle={repeats ? "Changes apply to this one only" : undefined}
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
                {[petName, describeRepeat(occurrence.repeatRule)].filter(Boolean).join(" · ")}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete this activity"
              accessibilityHint={repeats ? "Removes only this one" : "Removes it from your schedule"}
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
          title="When"
          subtitle={repeats ? "Move just this one" : "Pick a new day or time"}
          accessory={
            <View className="rounded-full border border-line px-2.5 py-1">
              <Text className="text-caption font-medium text-text-secondary">24h</Text>
            </View>
          }
        >
          <FieldLabel>Day</FieldLabel>
          <DateStepper
            value={dueDate}
            onChange={setDueDate}
            min={occurrence.dueDate < today ? occurrence.dueDate : today}
            max={addDays(today, MAX_DAYS_AHEAD)}
          />
          <View className="mt-3">
            <FieldLabel>Time</FieldLabel>
          </View>
          <TimeStepper value={dueTime} onChange={setDueTime} />
          {awayFromSlot && (
            <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Move back to ${describeSlot(occurrence.date, occurrence.time)}`}
                onPress={() => {
                  setDueDate(occurrence.date);
                  setDueTime(occurrence.time);
                }}
                className="mt-3 flex-row items-center justify-center gap-1.5 py-1 active:opacity-70"
              >
                <Ionicons name="arrow-undo" size={14} color={colors.primary} />
                <Text className="text-caption font-semibold text-primary">
                  Back to {describeSlot(occurrence.date, occurrence.time)}
                </Text>
              </Pressable>
            </Animated.View>
          )}
        </SheetCard>

        <SheetCard
          icon={remindersOn ? "bell-outline" : "bell-off-outline"}
          title="Reminder"
          subtitle={repeats ? "Just for this one" : "When to notify you"}
        >
          <ReminderToggle value={remindersOn} onChange={setRemindersOn} />
          {remindersOn && (
            <Animated.View
              entering={FadeIn.duration(180)}
              exiting={FadeOut.duration(120)}
              className="mt-3"
            >
              <FieldLabel>Heads-up</FieldLabel>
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
            title="No reminder for this one"
            body="You won't get a notification for it."
          />
        )}
      </ScrollView>

      <SheetFooter>
        <PrimaryButton
          label="Save"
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
