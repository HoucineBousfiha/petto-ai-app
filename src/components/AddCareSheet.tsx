import { useCallback, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { Text } from "@/components/Text";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { CareIllustration } from "./AppImage";
import { BottomSheet } from "./BottomSheet";
import { FormScrollView } from "./FormScrollView";
import { TimeStepper } from "./DateTimeSteppers";
import { PrimaryButton } from "./PrimaryButton";
import {
  RemindBeforeChoices,
  RemindBeforeSummary,
  ReminderToggle,
  useRemindBefore,
} from "./RemindBeforePicker";
import {
  ChoiceGrid,
  ChoicePill,
  ChoiceTile,
  SheetCard,
  SheetFooter,
  SheetHeader,
  SheetTextField,
  TipCard,
} from "./sheet";
import { useCareActions } from "@/hooks/use-care";
import { getT, useT } from "@/i18n";
import type { CareType } from "@/server/care/types";
import { useCareTypeWashes } from "@/theme/care-types";
import { toast } from "@/utils/toast";

const CARE_TYPES: CareType[] = [
  "feeding",
  "medication",
  "exercise",
  "grooming",
  "appointment",
  "custom",
];

const REPEAT_OPTIONS = ["daily", "weekdays", "once"] as const;

// Space left above the Time card once it has scrolled to the top (the form's top padding).
const TIME_CARD_GAP = 4;

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type AddCareSheetProps = {
  visible: boolean;
  onClose: () => void;
  petId: string;
  preselectedType?: CareType;
  /** Gets the new activity's plan id, so the screen behind can bring it into view. */
  onCreated?: (planId: string) => void;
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
  onCreated?: (planId: string) => void;
}) {
  const { createPlan } = useCareActions();
  const t = useT();
  const washes = useCareTypeWashes();

  const [type, setType] = useState<CareType>(preselectedType ?? "feeding");
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("08:00");
  const [repeatType, setRepeatType] = useState<"once" | "daily" | "weekdays">(
    "daily",
  );
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const repeat = { type: repeatType, weekdays };
  const [remindBefore, setRemindBefore] = useRemindBefore(type, repeat);
  const [remindersOn, setRemindersOn] = useState(true);
  const [saving, setSaving] = useState(false);

  // When the iOS time wheel opens, the Time card moves to the top of the sheet,
  // so the rest of the form (and what Save will keep) stays in sight on small phones.
  const scrollRef = useRef<ScrollView>(null);
  const timeCardY = useRef(0);
  const showTimeCard = useCallback(() => {
    scrollRef.current?.scrollTo({ y: Math.max(0, timeCardY.current - TIME_CARD_GAP), animated: true });
  }, []);

  const toggleWeekday = useCallback((day: number) => {
    setWeekdays((prev) =>
      prev.includes(day)
        ? prev.filter((d) => d !== day)
        : [...prev, day].sort(),
    );
  }, []);

  const handleSave = useCallback(async () => {
    if (repeatType === "weekdays" && weekdays.length === 0) {
      const t = getT();
      Alert.alert(t.care.selectDays, t.care.selectDaysBody);
      return;
    }

    setSaving(true);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      // The title is optional; without one the activity is named after its type,
      // in the language the app is in.
      const typeLabel = getT().care.types[type] ?? getT().care.activity;
      const created: { plan: { id: string } } = await createPlan({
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
        remindersEnabled: remindersOn,
      });
      toast.success(getT().toast.activityAdded);
      onCreated?.(created.plan.id);
      onClose();
    } catch {
      toast.error(getT().toast.activityAddFailed);
      setSaving(false);
    }
  }, [petId, title, time, type, repeatType, weekdays, remindBefore, remindersOn, createPlan, onClose, onCreated]);

  return (
    <View className="flex-1">
      <SheetHeader title={t.care.newActivity} onBack={onClose} onClose={onClose} />

      <FormScrollView
        ref={scrollRef}
        className="flex-1"
        contentContainerClassName="gap-2.5 px-4 pb-4 pt-1"
        showsVerticalScrollIndicator={false}
      >
        <SheetCard
          icon="shape-outline"
          title={t.care.activityType}
          subtitle={t.care.activityTypeHint}
        >
          <ChoiceGrid
            items={CARE_TYPES}
            perRow={3}
            renderItem={(ct) => (
              <ChoiceTile
                key={ct}
                media={<CareIllustration type={ct} style={{ width: 40, height: 40 }} />}
                wash={washes[ct]}
                tall
                label={t.care.types[ct]}
                selected={ct === type}
                onPress={() => setType(ct)}
              />
            )}
          />
        </SheetCard>

        <SheetCard icon="pencil-outline" title={t.care.title} subtitle={t.care.titleHint}>
          <SheetTextField
            icon="note-text-outline"
            value={title}
            onChangeText={setTitle}
            placeholder={t.care.titlePlaceholder}
            maxLength={100}
            accessibilityLabel={t.care.title}
          />
        </SheetCard>

        <View onLayout={(e) => (timeCardY.current = e.nativeEvent.layout.y)}>
          <SheetCard
            icon="clock-outline"
            title={t.care.time}
            subtitle={t.care.timeHint}
            accessory={
              <View className="rounded-full border border-line px-2.5 py-1">
                <Text className="text-caption font-medium text-text-secondary">
                  {t.common.hours24}
                </Text>
              </View>
            }
          >
            <TimeStepper value={time} onChange={setTime} onPickerShown={showTimeCard} />
          </SheetCard>
        </View>

        <SheetCard icon="calendar-sync-outline" title={t.care.repeat} subtitle={t.care.repeatHint}>
          <View className="flex-row gap-2.5">
            {REPEAT_OPTIONS.map((option) => (
              <ChoicePill
                key={option}
                label={t.care.repeatOptions[option]}
                selected={option === repeatType}
                onPress={() => setRepeatType(option)}
              />
            ))}
          </View>

          {repeatType === "weekdays" && (
            <Animated.View
              entering={FadeIn.duration(180)}
              exiting={FadeOut.duration(120)}
              className="mt-3 flex-row gap-1.5"
            >
              {t.dates.weekdaysShort.map((label, i) => {
                const isActive = weekdays.includes(i);
                return (
                  <Pressable
                    key={i}
                    accessibilityRole="button"
                    accessibilityLabel={t.dates.weekdaysLong[i]}
                    accessibilityState={{ selected: isActive }}
                    onPress={() => toggleWeekday(i)}
                    className={`aspect-square flex-1 items-center justify-center rounded-full border ${
                      isActive ? "border-primary bg-primary" : "border-line bg-field"
                    }`}
                  >
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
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

        <SheetCard
          icon={remindersOn ? "bell-outline" : "bell-off-outline"}
          title={t.care.reminder}
          subtitle={t.care.reminderHint}
        >
          <ReminderToggle time={time} value={remindersOn} onChange={setRemindersOn} />
          {remindersOn && (
            <Animated.View
              entering={FadeIn.duration(180)}
              exiting={FadeOut.duration(120)}
              className="mt-4"
            >
              <RemindBeforeChoices
                type={type}
                repeat={repeat}
                time={time}
                value={remindBefore}
                onChange={setRemindBefore}
              />
            </Animated.View>
          )}
        </SheetCard>

        {remindersOn ? (
          <RemindBeforeSummary type={type} time={time} value={remindBefore} />
        ) : (
          <TipCard
            icon="bell-off-outline"
            title={t.care.noRemindersTitle}
            body={t.care.noRemindersBody}
          />
        )}
      </FormScrollView>

      <SheetFooter>
        <PrimaryButton
          label={t.common.save}
          onPress={handleSave}
          loading={saving}
          icon="checkmark"
          className="flex-1"
        />
      </SheetFooter>
    </View>
  );
}
