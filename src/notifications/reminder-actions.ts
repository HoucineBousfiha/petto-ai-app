// The Snooze buttons on a care reminder ("Snooze 15 min", "Snooze 1 hour").
// Loaded once, early, from the root layout: it registers the buttons in the
// app's language, and handles a tap however it arrives:
// - the app is running (also in the background, iOS included): the response
//   listener;
// - the app was launched by the tap: the last response, read at load;
// - Android, the app in the background or closed: a background task, the only
//   way Android hands a button tap to the app without opening it.
//
// A tap rings again at once on the phone's own clock (a notification scheduled
// for the snooze time, so it works with no network), and the snooze goes to the
// offline queue like Done and Skip, so the server moves the activity too. With
// nobody signed in to the queue yet (a background task), it waits in an inbox
// that the queue takes in on the next start (`takeInSnoozeInbox`).

import AsyncStorage from "@react-native-async-storage/async-storage";
import { requireOptionalNativeModule } from "expo";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { getT, subscribeToLanguage } from "@/i18n";
import { careQueue } from "@/offline/care-queue";
import { NOTIFICATION_SNOOZE_CHOICES, snoozeTargetMs } from "@/server/care/snooze";
import {
  CARE_REMINDER_CATEGORY,
  CARE_REMINDER_CHANNEL_ID,
  parseCareReminderPayload,
  snoozeActionId,
  snoozeMinutesOf,
} from "@/server/notifications/care-reminder-payload";
import { localReminderId } from "@/utils/local-reminders";

const supported = Platform.OS === "ios" || Platform.OS === "android";

const SNOOZE_TASK = "petto-snooze-reminder";
/** Snoozes tapped while nobody was signed in to the queue (a background task). */
const INBOX_KEY = "petto:snooze-inbox";
/** Taps already handled, so a tap seen twice (listener and task, or after a restart) snoozes once. */
const HANDLED_KEY = "petto:snooze-handled";
const HANDLED_KEPT = 30;

type InboxItem = {
  petId: string;
  planId: string;
  occurrenceDate: string;
  occurrenceTime: string;
  snoozeMinutes: number;
  recordedAt: string;
};

/** A button tap, from the listener or the background task, reduced to what a snooze needs. */
type SnoozeTap = {
  actionIdentifier: string;
  /** The tapped notification's id: it's taken off the screen. */
  requestId: string;
  /** When that notification was shown (ms); with the id, tells taps apart. */
  shownAt: number;
  title: string | null;
  body: string | null;
  data: unknown;
};

/** Registers the reminder's buttons, in the app's language. Again on every language change. */
async function registerCategory() {
  const t = getT();
  try {
    await Notifications.setNotificationCategoryAsync(
      CARE_REMINDER_CATEGORY,
      NOTIFICATION_SNOOZE_CHOICES.map((minutes) => ({
        identifier: snoozeActionId(minutes),
        buttonTitle: t.home.snoozeFor(minutes),
        // Snoozing shouldn't open the app: the reminder rings again by itself.
        options: { opensAppToForeground: false },
      })),
    );
  } catch (err) {
    console.warn("[snooze] Couldn't register the reminder buttons:", (err as Error).message);
  }
}

const handledInMemory = new Set<string>();

/** True the first time a tap is seen, here or in an earlier run. */
async function firstSighting(key: string): Promise<boolean> {
  if (handledInMemory.has(key)) return false;
  handledInMemory.add(key);
  try {
    const raw = await AsyncStorage.getItem(HANDLED_KEY);
    const handled: string[] = raw ? JSON.parse(raw) : [];
    if (handled.includes(key)) return false;
    await AsyncStorage.setItem(HANDLED_KEY, JSON.stringify([...handled, key].slice(-HANDLED_KEPT)));
  } catch {
    // Unreadable storage: the in-memory check still stops a repeat in this run.
  }
  return true;
}

async function addToInbox(item: InboxItem) {
  const raw = await AsyncStorage.getItem(INBOX_KEY).catch(() => null);
  let inbox: InboxItem[] = [];
  try {
    inbox = raw ? JSON.parse(raw) : [];
  } catch {
    inbox = [];
  }
  await AsyncStorage.setItem(INBOX_KEY, JSON.stringify([...inbox, item])).catch(() => {});
}

/**
 * Moves snoozes tapped while the app was closed into the signed-in owner's
 * queue. Called once the queue has its owner, before Home shows.
 */
export async function takeInSnoozeInbox(): Promise<void> {
  if (!supported) return;
  let inbox: InboxItem[] = [];
  try {
    const raw = await AsyncStorage.getItem(INBOX_KEY);
    inbox = raw ? JSON.parse(raw) : [];
    await AsyncStorage.removeItem(INBOX_KEY);
  } catch {
    return;
  }
  // Nobody signed in to the queue yet: they keep waiting.
  const waiting: InboxItem[] = [];
  for (const item of inbox) {
    if (!item || typeof item.planId !== "string" || typeof item.snoozeMinutes !== "number") continue;
    if (!(await careQueue.add({ ...item, action: "snoozed" }))) waiting.push(item);
  }
  for (const item of waiting) await addToInbox(item);
}

async function snooze(tap: SnoozeTap): Promise<void> {
  const minutes = snoozeMinutesOf(tap.actionIdentifier);
  if (!minutes) return;
  const reminder = parseCareReminderPayload(tap.data);
  if (!reminder) return;
  if (!(await firstSighting(`${tap.requestId}|${tap.actionIdentifier}|${tap.shownAt}`))) return;

  const tappedAt = Date.now();
  const fireAt = snoozeTargetMs(tappedAt, minutes);
  const slot = { planId: reminder.planId, date: reminder.occurrenceDate, time: reminder.occurrenceTime };

  // Off the screen first: a reminder the phone rang itself has the id the snooze reuses.
  await Notifications.dismissNotificationAsync(tap.requestId).catch(() => {});
  Notifications.clearLastNotificationResponse();

  // Rings again even with no network. The same id the phone's reminders use, so
  // the next sync keeps it (or moves it) rather than adding a second one.
  try {
    await Notifications.scheduleNotificationAsync({
      identifier: localReminderId(slot, "due"),
      content: {
        title: tap.title ?? "",
        body: tap.body ?? "",
        data: {
          type: "care-reminder",
          kind: "due",
          petId: reminder.petId,
          planId: reminder.planId,
          occurrenceDate: reminder.occurrenceDate,
          occurrenceTime: reminder.occurrenceTime,
          local: true,
          fireAt,
        },
        sound: "default",
        categoryIdentifier: CARE_REMINDER_CATEGORY,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: fireAt, channelId: CARE_REMINDER_CHANNEL_ID },
    });
  } catch (err) {
    console.warn("[snooze] Couldn't schedule the snoozed reminder:", (err as Error).message);
  }

  const item: InboxItem = {
    petId: reminder.petId,
    planId: reminder.planId,
    occurrenceDate: reminder.occurrenceDate,
    occurrenceTime: reminder.occurrenceTime,
    snoozeMinutes: minutes,
    recordedAt: new Date(tappedAt).toISOString(),
  };
  const queued = await careQueue.add({ ...item, action: "snoozed" });
  if (!queued) await addToInbox(item);
}

function fromResponse(response: Notifications.NotificationResponse): SnoozeTap {
  const { request, date } = response.notification;
  return {
    actionIdentifier: response.actionIdentifier,
    requestId: request.identifier,
    shownAt: date,
    title: request.content.title,
    body: request.content.body,
    data: request.content.data,
  };
}

/** Android's background task payload: the response as a bundle (see NotificationSerializer). */
function fromTaskData(data: unknown): SnoozeTap | null {
  if (!data || typeof data !== "object" || !("actionIdentifier" in data)) return null;
  const d = data as {
    actionIdentifier?: string;
    notification?: {
      date?: number;
      request?: {
        identifier?: string;
        content?: { title?: string; body?: string; data?: unknown; dataString?: string };
      };
    };
  };
  const request = d.notification?.request;
  if (typeof d.actionIdentifier !== "string" || !request?.identifier) return null;
  let payload = request.content?.data;
  if (!payload && request.content?.dataString) {
    try {
      payload = JSON.parse(request.content.dataString);
    } catch {
      payload = null;
    }
  }
  return {
    actionIdentifier: d.actionIdentifier,
    requestId: request.identifier,
    shownAt: d.notification?.date ?? 0,
    title: request.content?.title ?? null,
    body: request.content?.body ?? null,
    data: payload,
  };
}

if (supported) {
  // Only in a build that has expo-task-manager: an older dev client would fail to start.
  if (Platform.OS === "android" && requireOptionalNativeModule("ExpoTaskManager")) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const TaskManager: typeof import("expo-task-manager") = require("expo-task-manager");
    // Defined and registered at module scope, as expo-notifications asks.
    TaskManager.defineTask(SNOOZE_TASK, async ({ data }) => {
      const tap = fromTaskData(data);
      if (tap) await snooze(tap);
    });
    Notifications.registerTaskAsync(SNOOZE_TASK).catch((err) =>
      console.warn("[snooze] Couldn't register the background task:", (err as Error).message),
    );
  }

  void registerCategory();
  subscribeToLanguage(() => void registerCategory());

  Notifications.addNotificationResponseReceivedListener((response) => void snooze(fromResponse(response)));
  // A tap that launched the app arrives before the listener is there.
  const launchedBy = Notifications.getLastNotificationResponse();
  if (launchedBy) void snooze(fromResponse(launchedBy));
}
