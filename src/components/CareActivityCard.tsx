import { useT, type Messages } from "@/i18n";
import { hexToRgb, useTheme, type ThemeColors } from "@/theme";
import { Ionicons } from "@expo/vector-icons";
import { useEffect } from "react";
import { Pressable, View } from "react-native";
import { Text } from "@/components/Text";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { CareTypeTile } from "./CareTypeTile";

export type CareActivityStatus =
  | "upcoming"
  | "overdue"
  | "snoozed"
  | "rescheduled"
  | "completed"
  | "skipped"
  | "missed";

type IconName = keyof typeof Ionicons.glyphMap;

/** A chip's fill and text colour, as theme tokens. */
type ChipTone = { bg: keyof ThemeColors; color: keyof ThemeColors };
type Chip = { label: string; icon: IconName } & ChipTone;
/** A status chip; its label comes from the messages' care.status. */
type StatusChip = { label: keyof Messages["care"]["status"]; icon: IconName } & ChipTone;

const NEUTRAL_CHIP: ChipTone = { bg: "tip", color: "textSecondary" };
const PRIMARY_CHIP: ChipTone = { bg: "tint", color: "primary" };

const STATUS_CHIPS: Partial<Record<CareActivityStatus, StatusChip>> = {
  overdue: { label: "overdue", icon: "alert-circle", bg: "dangerTint", color: "danger" },
  snoozed: { label: "snoozed", icon: "alarm", bg: "accentTint", color: "accentText" },
  rescheduled: { label: "moved", icon: "arrow-redo", ...PRIMARY_CHIP },
  completed: { label: "done", icon: "checkmark-circle", bg: "successLight", color: "successText" },
  skipped: { label: "skipped", icon: "close-circle", ...NEUTRAL_CHIP },
  missed: { label: "missed", icon: "time", bg: "missedTint", color: "missedText" },
};

// Warm, soft lift that matches the cream surfaces; Tailwind can't tint shadows.
// A warm shadow disappears on dark surfaces, so dark mode uses black.
const CARD_SHADOW = {
  light: { shadowColor: "#8A5A44", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 1 },
  dark: { shadowColor: "#000000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 1 },
} as const;

function isFinished(status: CareActivityStatus): boolean {
  return status === "completed" || status === "skipped" || status === "missed";
}

/**
 * One care activity, as Home and History list them: type tile, title, time,
 * a status chip and the check circle.
 */
export function CareActivityCard({
  type,
  title,
  time,
  status,
  lateLabel,
  headsUpMinutes,
  remindersOff,
  note,
  dimFinished = true,
  onComplete,
  onPress,
  isNew,
  accessibilityHint,
}: {
  type: string;
  title: string;
  /** Display time, e.g. "8:00 AM". */
  time: string;
  status: CareActivityStatus;
  /** Overdue only: how late it is, e.g. "2h late". Falls back to "Overdue". */
  lateLabel?: string | null;
  /** Upcoming only: how long before it the heads-up comes, in minutes. */
  headsUpMinutes?: number | null;
  /** Upcoming only: its reminders were turned off. */
  remindersOff?: boolean;
  note?: string | null;
  /**
   * Fades done, skipped and missed activities so open ones stand out. Off where
   * every row is finished, like History, which would otherwise read as all faded.
   */
  dimFinished?: boolean;
  /** Makes the check circle a button; without it the circle only shows status. */
  onComplete?: () => void;
  onPress?: () => void;
  /** Just added by the owner: a small "New" tag by the title, for a few seconds. */
  isNew?: boolean;
  /** What pressing the card does, for screen readers. */
  accessibilityHint?: string;
}) {
  const { colors, scheme } = useTheme();
  const t = useT();
  const dim = dimFinished && isFinished(status);
  const isOverdue = status === "overdue";
  const isMissed = status === "missed";

  const statusChip = STATUS_CHIPS[status];
  const chip: Chip | null = statusChip
    ? { ...statusChip, label: (isOverdue && lateLabel) || t.care.status[statusChip.label] }
    : status === "upcoming" && remindersOff
      ? { label: t.care.noReminder, icon: "notifications-off", ...NEUTRAL_CHIP }
      : status === "upcoming" && headsUpMinutes
        ? { label: t.dates.leadTimeBefore(headsUpMinutes), icon: "notifications", ...PRIMARY_CHIP }
        : null;

  return (
    <View
      style={dim ? undefined : CARD_SHADOW[scheme]}
      className={`flex-row items-center rounded-[18px] border px-3 py-[11px] ${
        isOverdue
          ? "border-danger-surface-line bg-danger-surface"
          : isMissed && !dim
            ? "border-dashed border-missed-line bg-card"
            : dim
            ? "border-card-line bg-card/60"
            : "border-card-line bg-card"
      }`}
    >
      <Pressable
        accessibilityRole={onPress ? "button" : undefined}
        accessibilityLabel={[isNew ? t.care.newTag : null, title, time, isMissed ? t.care.missedLabel : chip?.label]
          .filter(Boolean)
          .join(", ")}
        accessibilityHint={accessibilityHint}
        disabled={!onPress}
        onPress={onPress}
        className="flex-1 flex-row items-center"
      >
        <CareTypeTile type={type} size={44} className={dim ? "opacity-50" : ""} />

        <View className="ml-3 flex-1">
          <View className="flex-row items-center gap-1.5">
            <Text
              numberOfLines={1}
              className={`shrink text-[16px] font-semibold leading-[21px] ${
                dim ? "text-text-muted" : "text-text-primary"
              }`}
            >
              {title}
            </Text>
            {isNew ? (
              <Animated.View
                entering={FadeIn.duration(180)}
                exiting={FadeOut.duration(300)}
                className="h-[18px] justify-center rounded-full bg-primary px-2"
              >
                <Text className="text-[11px] font-bold text-on-primary">{t.care.newTag}</Text>
              </Animated.View>
            ) : null}
          </View>
          <View className="mt-1 flex-row flex-wrap items-center gap-x-2 gap-y-1">
            <Text
              className={`text-[13px] font-medium leading-[17px] ${
                dim ? "text-text-muted" : "text-text-secondary"
              }`}
            >
              {time}
            </Text>
            {chip && (
              <View
                className="h-[22px] flex-row items-center gap-1 rounded-full px-2"
                style={{ backgroundColor: colors[chip.bg] }}
              >
                <Ionicons name={chip.icon} size={11} color={colors[chip.color]} />
                <Text className="text-[11px] font-semibold" style={{ color: colors[chip.color] }}>
                  {chip.label}
                </Text>
              </View>
            )}
          </View>
          {note ? (
            <Text numberOfLines={1} className="mt-1 text-[12px] leading-[16px] text-text-secondary">
              {note}
            </Text>
          ) : null}
        </View>
      </Pressable>

      <StatusCheck status={status} onPress={onComplete} />
    </View>
  );
}

function StatusCheck({
  status,
  onPress,
}: {
  status: CareActivityStatus;
  onPress?: () => void;
}) {
  const isDone = status === "completed";
  const isDismissed = status === "skipped";
  const { colors } = useTheme();
  const t = useT();
  const [r, g, b] = hexToRgb(colors.success);
  const fill = useSharedValue(isDone ? 1 : 0);
  const scale = useSharedValue(1);

  // Pop when an activity becomes done; reset if an optimistic completion is rolled back.
  useEffect(() => {
    if (isDone && fill.get() === 0) {
      fill.set(withTiming(1, { duration: 160 }));
      scale.set(
        withSequence(
          withSpring(1.2, { damping: 8, stiffness: 400 }),
          withSpring(1, { damping: 12, stiffness: 300 }),
        ),
      );
    } else if (!isDone) {
      fill.set(0);
    }
  }, [isDone, fill, scale]);

  const circleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
    backgroundColor: `rgba(${r}, ${g}, ${b}, ${fill.get()})`,
  }));
  const checkStyle = useAnimatedStyle(() => ({ opacity: fill.get() }));

  if (status === "missed") {
    return (
      <View className="ml-3 h-[30px] w-[30px] items-center justify-center rounded-full bg-missed-tint">
        <Ionicons name="time-outline" size={16} color={colors.missedText} />
      </View>
    );
  }

  if (isDismissed) {
    return (
      <View className="ml-3 h-[30px] w-[30px] items-center justify-center rounded-full bg-track">
        <Ionicons name="close" size={16} color={colors.textMuted} />
      </View>
    );
  }

  const canPress = !!onPress && !isDone;
  return (
    <Pressable
      accessibilityRole={canPress ? "button" : undefined}
      accessibilityLabel={isDone ? t.care.completed : t.care.markComplete}
      disabled={!canPress}
      onPress={onPress}
      hitSlop={10}
      className="ml-3"
    >
      <Animated.View
        style={circleStyle}
        className={`h-[30px] w-[30px] items-center justify-center rounded-full ${
          isDone ? "" : status === "overdue" ? "border-2 border-error/50" : "border-2 border-ring"
        }`}
      >
        <Animated.View style={checkStyle}>
          <Ionicons name="checkmark" size={17} color={colors.onPrimary} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}
