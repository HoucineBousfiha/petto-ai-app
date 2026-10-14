import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Application from "expo-application";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Linking, Platform } from "react-native";
import { getT } from "@/i18n";
import { CARE_REMINDER_CHANNEL_ID } from "@/server/notifications/care-reminder-payload";

// AsyncStorage rather than SecureStore: neither value is secret, and both must
// reset on reinstall (iOS keeps SecureStore's Keychain items across reinstalls).
const REGISTRATION_KEY = "petto_push_registration_v1";
const PROMPTED_AT_KEY = "petto_push_prompted_at_v1";

/** Reminders that arrive while the app is open show the same as when it's closed. */
export function showNotificationsInForeground(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Android silently drops a push aimed at a channel the app hasn't created, and
 * Android 13+ won't show the permission prompt before a channel exists.
 */
export async function ensureReminderChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  // No `sound` key: leaving it out means the system default sound. Any string,
  // even "default", is read as a custom sound file name.
  // Named in the app's language; registering again after a switch renames it.
  const t = getT();
  await Notifications.setNotificationChannelAsync(CARE_REMINDER_CHANNEL_ID, {
    name: t.reminders.channelName,
    description: t.reminders.channelDescription,
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#af674d",
  });
}

/** "can-ask" means the system permission dialog can still be shown. */
export type ReminderPermission = "granted" | "can-ask" | "blocked";

export async function getReminderPermission(): Promise<ReminderPermission> {
  const settings = await Notifications.getPermissionsAsync();
  if (
    settings.granted ||
    settings.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  ) {
    return "granted";
  }
  // Not `status`: Android 13+ reports a permission that was never requested as
  // "denied", because notifications stay off until it's granted.
  return settings.canAskAgain ? "can-ask" : "blocked";
}

export async function requestReminderPermission(): Promise<boolean> {
  await ensureReminderChannel();
  const result = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  return (
    result.granted ||
    result.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  );
}

// UIApplication.openNotificationSettingsURLString (iOS 15.4+): PETTO's own
// Notifications page in iOS Settings, rather than its top-level page.
const IOS_NOTIFICATION_SETTINGS_URL = "app-settings:notifications";

/**
 * Opens the phone's notification settings for PETTO, where the owner turns
 * push on or off: iOS Settings › PETTO › Notifications, or Android's
 * App notifications screen. Falls back to PETTO's settings page.
 */
export async function openNotificationSettings(): Promise<void> {
  try {
    if (Platform.OS === "ios") {
      await Linking.openURL(IOS_NOTIFICATION_SETTINGS_URL);
      return;
    }
    if (Platform.OS === "android" && Application.applicationId) {
      await Linking.sendIntent("android.settings.APP_NOTIFICATION_SETTINGS", [
        { key: "android.provider.extra.APP_PACKAGE", value: Application.applicationId },
      ]);
      return;
    }
  } catch (err) {
    console.warn("[push] Couldn't open the notification settings:", (err as Error).message);
  }
  await Linking.openSettings().catch(() => {});
}

/**
 * This device's Expo push token, or null when push isn't available yet — no EAS
 * project linked, no Firebase/APNs credentials in the build, or no network.
 */
export async function getExpoPushToken(): Promise<string | null> {
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    console.warn(
      "[push] No EAS projectId in the app config. Run `npx eas-cli@latest init` to link the project.",
    );
    return null;
  }
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    if (__DEV__) console.log("[push] Expo push token:", data);
    return data;
  } catch (err) {
    console.warn("[push] Could not get an Expo push token:", (err as Error).message);
    return null;
  }
}

export function getDeviceName(): string | null {
  return Device.modelName ?? null;
}

/** What the server last accepted for this device, so launches don't re-register needlessly. */
export type StoredRegistration = {
  userId: string;
  token: string;
  timezone: string;
  /** Missing from registrations stored before reminders were translated. */
  language?: string;
  registeredAt: number;
};

export async function getStoredRegistration(): Promise<StoredRegistration | null> {
  const raw = await AsyncStorage.getItem(REGISTRATION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredRegistration;
  } catch {
    return null;
  }
}

export async function storeRegistration(registration: StoredRegistration): Promise<void> {
  await AsyncStorage.setItem(REGISTRATION_KEY, JSON.stringify(registration));
}

export async function clearStoredRegistration(): Promise<void> {
  await AsyncStorage.removeItem(REGISTRATION_KEY);
}

export async function getRemindersPromptedAt(): Promise<number | null> {
  const raw = await AsyncStorage.getItem(PROMPTED_AT_KEY);
  return raw ? Number(raw) : null;
}

export async function markRemindersPrompted(): Promise<void> {
  await AsyncStorage.setItem(PROMPTED_AT_KEY, String(Date.now()));
}
