import { Alert, Platform } from "react-native";
import { getT } from "@/i18n";
import ExactAlarms from "../../modules/exact-alarms";

/**
 * Whether reminders scheduled on the phone ring on the minute. Always on iOS;
 * on Android 12+ only with "Alarms & reminders" allowed (Android 14+ leaves it
 * off for new installs), otherwise Android may ring them minutes late while the
 * phone sleeps. True when it can't tell (a build without the module).
 */
export function remindersRingOnTime(): boolean {
  if (Platform.OS !== "android" || !ExactAlarms) return true;
  try {
    return ExactAlarms.canScheduleExactAlarms();
  } catch {
    return true;
  }
}

/** Opens PETTO's "Alarms & reminders" switch in Android's settings. */
export function openExactReminderSettings(): void {
  try {
    ExactAlarms?.openExactAlarmSettings();
  } catch (err) {
    console.warn("[reminders] Couldn't open the alarms settings:", (err as Error).message);
  }
}

/** After reminders are turned on: on Android, asks to let them ring on time when they can't yet. */
export async function offerExactReminders(): Promise<void> {
  if (remindersRingOnTime()) return;
  const t = getT();
  Alert.alert(t.reminders.exactTitle, t.reminders.exactBody, [
    { text: t.reminders.notNow, style: "cancel" },
    { text: t.reminders.openSettings, onPress: openExactReminderSettings },
  ]);
}
