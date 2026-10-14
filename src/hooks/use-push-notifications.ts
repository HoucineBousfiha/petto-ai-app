import { useAuth } from "@clerk/expo";
import * as Notifications from "expo-notifications";
import { router, useNavigationContainerRef } from "expo-router";
import { useCallback, useEffect } from "react";
import { Alert, AppState, Platform } from "react-native";
import { useApi } from "./use-api";
import { getLanguage, getT, subscribeToLanguage } from "@/i18n";
import { requestCareFocus } from "./use-care-focus";
import { syncLocalReminders } from "./use-local-reminders";
import { offerExactReminders } from "@/utils/exact-reminders";
import {
  markCareReminderRead,
  refreshNotifications,
  setNotificationRead,
} from "./use-notifications";
import { parseCareReminderPayload } from "@/server/notifications/care-reminder-payload";
import {
  clearStoredRegistration,
  ensureReminderChannel,
  getDeviceName,
  getExpoPushToken,
  getReminderPermission,
  getRemindersPromptedAt,
  getStoredRegistration,
  markRemindersPrompted,
  requestReminderPermission,
  storeRegistration,
} from "@/utils/push-notifications";

type ApiFetch = ReturnType<typeof useApi>["apiFetch"];

// Re-register daily so the server's record of the device, its time zone and
// language, stays current.
const REFRESH_REGISTRATION_MS = 24 * 60 * 60 * 1000;
// "Not now" on the reminders prompt holds for a week.
const REPROMPT_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
const UNREGISTER_TIMEOUT_MS = 4000;

const handledResponses = new Set<string>();
let promptedThisSession = false;
let registrationInFlight: Promise<void> | null = null;

/** Brings the server's record of this device in line with its notification permission. */
async function registerDevice(apiFetch: ApiFetch, userId: string): Promise<void> {
  if (Platform.OS !== "ios" && Platform.OS !== "android") return;
  await ensureReminderChannel();
  const stored = await getStoredRegistration();

  if ((await getReminderPermission()) !== "granted") {
    if (stored) {
      await apiFetch("/api/push-tokens", {
        method: "DELETE",
        body: JSON.stringify({ token: stored.token }),
      });
      await clearStoredRegistration();
    }
    return;
  }

  // Fetching the Expo token is a network call, so skip it while the last registration holds.
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // Reminders are worded on the server, in the language it has for the owner.
  const language = getLanguage();
  const upToDate =
    stored?.userId === userId &&
    stored.timezone === timezone &&
    stored.language === language &&
    Date.now() - stored.registeredAt < REFRESH_REGISTRATION_MS;
  if (upToDate) return;

  const token = await getExpoPushToken();
  if (!token) return;

  await apiFetch("/api/push-tokens", {
    method: "POST",
    body: JSON.stringify({
      token,
      platform: Platform.OS,
      deviceName: getDeviceName(),
      timezone,
      language,
    }),
  });
  await storeRegistration({ userId, token, timezone, language, registeredAt: Date.now() });
}

// Launch, returning to the foreground and the prompt can ask at the same
// moment; they share one attempt instead of registering several times.
function syncDeviceRegistration(apiFetch: ApiFetch, userId: string): Promise<void> {
  if (!registrationInFlight) {
    registrationInFlight = registerDevice(apiFetch, userId).finally(() => {
      registrationInFlight = null;
    });
  }
  return registrationInFlight;
}

/** Shows the system permission dialog, then registers the device and its reminders when allowed. */
async function turnOnReminders(apiFetch: ApiFetch, userId: string): Promise<boolean> {
  try {
    const granted = await requestReminderPermission();
    if (!granted) return false;
    await syncDeviceRegistration(apiFetch, userId);
    // The phone's own reminders, then the server hears which it needn't push.
    await syncLocalReminders(apiFetch, userId);
    await offerExactReminders();
    return true;
  } catch (err) {
    console.warn("[push] Enabling reminders failed:", (err as Error).message);
    return false;
  }
}

/**
 * Keeps this device registered for care reminders while signed in, keeps the
 * notification history current as reminders arrive, and turns a tapped
 * reminder into a request for Home to open that activity.
 */
export function usePushNotifications() {
  const { apiFetch } = useApi();
  const { userId } = useAuth();
  const navigationRef = useNavigationContainerRef();

  useEffect(() => {
    if (!userId) return;
    const sync = () =>
      syncDeviceRegistration(apiFetch, userId).catch((err) =>
        console.warn("[push] Device registration failed:", (err as Error).message),
      );

    void sync();
    // Picks up permission changed in Settings and a moved time zone. There's
    // deliberately no addPushTokenListener: on Android it fires on every token
    // fetch, including the app's own, so re-registering from it loops forever.
    // The daily re-registration covers real token rotation.
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") void sync();
    });
    // So the next reminder comes in the language just picked.
    const unsubscribeLanguage = subscribeToLanguage(() => void sync());
    return () => {
      appState.remove();
      unsubscribeLanguage();
    };
  }, [apiFetch, userId]);

  // Reminders that arrived while the app was in the background, or that
  // arrive while it's open, show up in the history and light Home's bell.
  useEffect(() => {
    if (!userId) return;
    const refresh = () => void refreshNotifications(apiFetch, userId);
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    const received = Notifications.addNotificationReceivedListener(refresh);
    return () => {
      appState.remove();
      received.remove();
    };
  }, [apiFetch, userId]);

  useEffect(() => {
    function open(response: Notifications.NotificationResponse | null) {
      if (response?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      const responseId = response.notification.request.identifier;
      if (handledResponses.has(responseId)) return;
      handledResponses.add(responseId);
      Notifications.clearLastNotificationResponse();

      const reminder = parseCareReminderPayload(response.notification.request.content.data);
      if (!reminder) return;
      if (userId) {
        // A reminder the phone rang by itself has no history id; it's found by its activity.
        const marked = reminder.notificationId
          ? setNotificationRead(apiFetch, userId, reminder.notificationId, true)
          : markCareReminderRead(apiFetch, userId, reminder);
        marked.catch((err) =>
          console.warn("[push] Could not mark the notification read:", (err as Error).message),
        );
      }
      requestCareFocus({
        petId: reminder.petId,
        planId: reminder.planId,
        occurrenceDate: reminder.occurrenceDate,
        occurrenceTime: reminder.occurrenceTime,
      });
      // On a cold start the navigator isn't up yet, but the app opens on Home anyway.
      if (navigationRef.isReady()) router.navigate("/(tabs)");
    }

    // The tap that launched the app, then taps while it's running.
    open(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [navigationRef, apiFetch, userId]);
}

/**
 * Asks whether to turn on care reminders, then shows the system permission
 * dialog. Used on the "You're all set" screen after a pet is created; asks at
 * most once per app session, and not again within a week of "Not now".
 */
export function useReminderPrompt() {
  const { apiFetch } = useApi();
  const { userId } = useAuth();

  return useCallback(
    async (petName: string) => {
      if (promptedThisSession || !userId) return;
      promptedThisSession = true;

      if ((await getReminderPermission()) !== "can-ask") return;
      const promptedAt = await getRemindersPromptedAt();
      if (promptedAt && Date.now() - promptedAt < REPROMPT_AFTER_MS) return;
      await markRemindersPrompted();

      const t = getT();
      Alert.alert(
        t.reminders.promptTitle(petName),
        t.reminders.promptBody(petName),
        [
          { text: t.reminders.notNow, style: "cancel" },
          {
            text: t.reminders.turnOn,
            onPress: () => void turnOnReminders(apiFetch, userId),
          },
        ],
      );
    },
    [apiFetch, userId],
  );
}

/** Turns reminders on from Settings while the system dialog can still be shown; resolves to whether they're on. */
export function useTurnOnReminders() {
  const { apiFetch } = useApi();
  const { userId } = useAuth();
  return useCallback(
    async () => (userId ? turnOnReminders(apiFetch, userId) : false),
    [apiFetch, userId],
  );
}

/** Stops reminders reaching this device. Call before signing out: it needs the session. */
export async function unregisterDevice(apiFetch: ApiFetch): Promise<void> {
  const stored = await getStoredRegistration();
  if (!stored) return;
  try {
    await Promise.race([
      apiFetch("/api/push-tokens", {
        method: "DELETE",
        body: JSON.stringify({ token: stored.token }),
      }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("timed out")), UNREGISTER_TIMEOUT_MS),
      ),
    ]);
  } catch (err) {
    console.warn("[push] Could not unregister this device:", (err as Error).message);
  } finally {
    await clearStoredRegistration();
  }
}
