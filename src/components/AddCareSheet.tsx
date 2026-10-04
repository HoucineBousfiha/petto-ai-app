import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useCallback, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { BottomSheet } from "./BottomSheet";
import { PrimaryButton } from "./PrimaryButton";
import {
  RemindBeforeSelect,
  RemindBeforeSummary,
  useRemindBefore,
} from "./RemindBeforePicker";
import {
  ChoiceGrid,
  ChoicePill,
  ChoiceTile,
  CircleIconButton,
  SheetCard,
  SheetFooter,
  SheetHeader,
  SheetTextField,
  type SheetIconName,
} from "./sheet";
import { useCareActions } from "@/hooks/use-care";
import type { CareType } from "@/server/care/types";

const CARE_TYPES: { value: CareType; label: string; icon: SheetIconName }[] = [
  { value: "feeding", label: "Feeding", icon: "silverware-fork-knife" },
  { value: "medication", label: "Medication", icon: "pill" },
  { value: "exercise", label: "Exercise", icon: "run" },
  { value: "grooming", label: "Grooming", icon: "brush" },
  { value: "appointment", label: "Appointment", icon: "calendar-month-outline" },
  { value: "custom", label: "Custom", icon: "dots-horizontal" },
];

const REPEAT_OPTIONS = [
  { value: "daily", label: "Daily" },
  { value: "weekdays", label: "Weekdays" },
  { value: "once", label: "Once" },
] as const;

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The time stepper's arrows move by this much; tapping the time picks it exactly. */
const TIME_STEP_MINUTES = 15;
const MINUTES_PER_DAY = 24 * 60;

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function toTimeStr(minutes: number): string {
  const wrapped = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

function toDate(time: string): Date {
  const [h, m] = time.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
}

function fromDate(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

type AddCareSheetProps = {
  visible: boolean;
  onClose: () => void;
  petId: string;
  preselectedType?: CareType;
  onCreated?: () => void;
};

export function AddCareSheet({
  visible,
  onClose,
  petId,
  preselectedType,
  onCreated,
}: AddCareSheetProps) {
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
      <AddCareForm
        key={formKey}
        petId={petId}
        preselectedType={preselectedType}
        onClose={onClose}
        onCreated={onCreated}
      />
    </BottomSheet>
  );
}

/** The new-activity form; the sheet above hosts it, and so does the `care/add` route. */
export function AddCareForm({
  petId,
  preselectedType,
  onClose,
  onCreated,
}: {
  petId: string;
  preselectedType?: CareType;
  onClose: () => void;
  onCreated?: () => void;
}) {
  const { createPlan } = useCareActions();

  const [type, setType] = useState<CareType>(preselectedType ?? "feeding");
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("08:00");
  const [showIosTimePicker, setShowIosTimePicker] = useState(false);
  const [repeatType, setRepeatType] = useState<"once" | "daily" | "weekdays">(
    "daily",
  );
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const repeat = { type: repeatType, weekdays };
  const [remindBefore, setRemindBefore] = useRemindBefore(type, repeat);
  const [saving, setSaving] = useState(false);

  const [hours, minutes] = time.split(":");

  const toggleWeekday = useCallback((day: number) => {
    setWeekdays((prev) =>
      prev.includes(day)
        ? prev.filter((d) => d !== day)
        : [...prev, day].sort(),
    );
  }, []);

  const stepTime = (delta: number) => {
    // Snap to the step first, so 08:07 moves to 08:15 or 08:00 rather than 08:22.
    const current = toMinutes(time);
    const snapped =
      delta > 0
        ? Math.floor(current / TIME_STEP_MINUTES) * TIME_STEP_MINUTES + TIME_STEP_MINUTES
        : Math.ceil(current / TIME_STEP_MINUTES) * TIME_STEP_MINUTES - TIME_STEP_MINUTES;
    setTime(toTimeStr(snapped));
  };

  const pickExactTime = () => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: toDate(time),
        mode: "time",
        is24Hour: true,
        onChange: (event, date) => {
          if (event.type === "set" && date) setTime(fromDate(date));
        },
      });
    } else {
      setShowIosTimePicker((v) => !v);
    }
  };

  const handleSave = useCallback(async () => {
    if (repeatType === "weekdays" && weekdays.length === 0) {
      Alert.alert("Select days", "Pick at least one day of the week.");
      return;
    }

    setSaving(true);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      // The title is optional; without one the activity is named after its type.
      const typeLabel = CARE_TYPES.find((ct) => ct.value === type)?.label ?? "Activity";
      await createPlan({
        petId,
        type,
        title: title.trim() || typeLabel,
        description: null,
        timesOfDay: [time],
        timezone: tz,
        repeatRule: {
          type: repeatType,
          ...(repeatType === "weekdays" ? { weekdays } : {}),
        },
        startDate: todayStr(),
        extraDetails: null,
        remindBeforeMinutes: remindBefore,
      });
      onCreated?.();
      onClose();
    } catch {
      Alert.alert("Error", "Failed to create care plan. Try again.");
      setSaving(false);
    }
  }, [petId, title, time, type, repeatType, weekdays, remindBefore, createPlan, onClose, onCreated]);

  return (
    <View className="flex-1">
      <SheetHeader title="New Activity" onBack={onClose} onClose={onClose} />

      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-2.5 px-4 pb-4 pt-1"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <SheetCard icon="paw-outline" title="Activity Type" subtitle="Choose what your pet needs">
          <ChoiceGrid
            items={CARE_TYPES}
            perRow={3}
            renderItem={(ct) => (
              <ChoiceTile
                key={ct.value}
                icon={ct.icon}
                label={ct.label}
                selected={ct.value === type}
                onPress={() => setType(ct.value)}
              />
            )}
          />
        </SheetCard>

        <SheetCard icon="pencil-outline" title="Title" subtitle="Add a short description (optional)">
          <SheetTextField
            icon="note-text-outline"
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Breakfast, Evening walk…"
            maxLength={100}
            accessibilityLabel="Title"
          />
        </SheetCard>

        <SheetCard
          icon="clock-outline"
          title="Time"
          subtitle="When should it happen?"
          accessory={
            <View className="rounded-full border border-line px-2.5 py-1">
              <Text className="text-caption font-medium text-text-secondary">24h</Text>
            </View>
          }
        >
          <View className="flex-row items-center rounded-full border border-card-line bg-well p-1">
            <CircleIconButton
              icon="chevron-back"
              label={`${TIME_STEP_MINUTES} minutes earlier`}
              onPress={() => stepTime(-1)}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Time, ${time}`}
              accessibilityHint="Opens a picker to choose an exact time"
              onPress={pickExactTime}
              className="flex-1 flex-row items-center justify-center active:opacity-70"
            >
              <Text className="text-[26px] font-bold leading-8 text-text-primary" style={{ fontVariant: ["tabular-nums"] }}>
                {hours}
              </Text>
              <Text className="mx-3 text-[22px] font-bold leading-8 text-text-secondary">:</Text>
              <Text className="text-[26px] font-bold leading-8 text-text-primary" style={{ fontVariant: ["tabular-nums"] }}>
                {minutes}
              </Text>
            </Pressable>
            <CircleIconButton
              icon="chevron-forward"
              label={`${TIME_STEP_MINUTES} minutes later`}
              onPress={() => stepTime(1)}
            />
          </View>
          {Platform.OS === "ios" && showIosTimePicker && (
            <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
              <DateTimePicker
                value={toDate(time)}
                mode="time"
                display="spinner"
                locale="en_GB"
                onChange={(_, date) => {
                  if (date) setTime(fromDate(date));
                }}
                style={{ alignSelf: "center" }}
              />
            </Animated.View>
          )}
        </SheetCard>

        <SheetCard icon="calendar-sync-outline" title="Repeat" subtitle="How often should we do this?">
          <View className="flex-row gap-2.5">
            {REPEAT_OPTIONS.map((opt) => (
              <ChoicePill
                key={opt.value}
                label={opt.label}
                selected={opt.value === repeatType}
                onPress={() => setRepeatType(opt.value)}
              />
            ))}
          </View>

          {repeatType === "weekdays" && (
            <Animated.View
              entering={FadeIn.duration(180)}
              exiting={FadeOut.duration(120)}
              className="mt-3 flex-row gap-1.5"
            >
              {DAY_LABELS.map((label, i) => {
                const isActive = weekdays.includes(i);
                return (
                  <Pressable
                    key={i}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityState={{ selected: isActive }}
                    onPress={() => toggleWeekday(i)}
                    className={`aspect-square flex-1 items-center justify-center rounded-full border ${
                      isActive ? "border-primary bg-primary" : "border-line bg-field"
                    }`}
                  >
                    <Text
                      className={`text-[12px] font-semibold ${
                        isActive ? "text-white" : "text-text-secondary"
                      }`}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </Animated.View>
          )}
        </SheetCard>

        <SheetCard icon="bell-outline" title="Reminder" subtitle="Get a heads-up before the activity">
          <RemindBeforeSelect
            type={type}
            repeat={repeat}
            value={remindBefore}
            onChange={setRemindBefore}
          />
        </SheetCard>

        <RemindBeforeSummary type={type} time={time} value={remindBefore} />
      </ScrollView>

      <SheetFooter>
        <PrimaryButton
          label="Save"
          onPress={handleSave}
          loading={saving}
          icon="checkmark"
          className="flex-1"
        />
      </SheetFooter>
    </View>
  );
}
