import { useAuth } from "@clerk/expo";
import { onlineManager } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { fetchOccurrences, type OccurrenceCache } from "./use-care";
import { useApi } from "./use-api";
import type { Pet } from "./use-pets";
import { getLanguage, subscribeToLanguage } from "@/i18n";
import { queryClient, queryKeys } from "@/offline/query-client";
import {
  CARE_REMINDER_CATEGORY,
  CARE_REMINDER_CHANNEL_ID,
} from "@/server/notifications/care-reminder-payload";
import {
  LOCAL_REMINDER_PREFIX,
  planLocalReminders,
  type LocalCoverage,
  type LocalReminder,
} from "@/utils/local-reminders";
import { remindersRingOnTime } from "@/utils/exact-reminders";
import {
  ensureReminderChannel,
  getReminderPermission,
  getStoredRegistration,
} from "@/utils/push-notifications";
import { cacheReminderPictures, reminderAttachment } from "@/notifications/reminder-picture";
import { reminderPictureUrl } from "@/server/notifications/pet-picture";

type ApiFetch = ReturnType<typeof useApi>["apiFetch"];

/** A pet's week is fetched again for the reminders when older than this. */
const PREFETCH_STALE_MS = 5 * 60 * 1000;
/** Changes in a burst (a refetch of every pet) schedule once. */
const SYNC_DELAY_MS = 500;
/** The server hears again once what's covered moves by more than this. */
const REPORT_AGAIN_AFTER_MS = 30 * 60 * 1000;

const supported = Platform.OS === "ios" || Platform.OS === "android";

/** The account reminders are scheduled for; a run for anyone else stops. */
let activeUserId: string | null = null;
let syncing: Promise<void> | null = null;
let syncAgain = false;
/** Whether reminders could ring on time at the last sync (Android's "Alarms & reminders"). */
let ringOnTime: boolean | null = null;
/** What the server last heard from this phone, per account; null = nothing yet. */
let reported: { userId: string; token: string; coverage: LocalCoverage | null } | null = null;

function scheduledFireAt(request: Notifications.NotificationRequest): number | null {
  const fireAt = request.content.data?.fireAt;
  return typeof fireAt === "number" ? fireAt : null;
}

/** The reminder at an activity's time has the Snooze buttons; a heads-up doesn't. */
function categoryOf(reminder: LocalReminder): string | null {
  return reminder.data.kind === "due" ? CARE_REMINDER_CATEGORY : null;
}

function isSame(
  request: Notifications.NotificationRequest,
  reminder: LocalReminder,
  picture: string | null,
): boolean {
  return (
    scheduledFireAt(request) === reminder.fireAt &&
    (request.content.data?.picture ?? null) === picture &&
    request.content.title === reminder.title &&
    request.content.body === reminder.body &&
    (request.content.categoryIdentifier || null) === categoryOf(reminder)
  );
}

async function ourScheduled(): Promise<Notifications.NotificationRequest[]> {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  return all.filter((n) => n.identifier.startsWith(LOCAL_REMINDER_PREFIX));
}

/** Cancels every care reminder this phone scheduled, e.g. on sign-out. */
export async function cancelLocalReminders(): Promise<void> {
  if (!supported) return;
  reported = null;
  try {
    const scheduled = await ourScheduled();
    await Promise.all(
      scheduled.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
  } catch (err) {
    console.warn("[reminders] Couldn't cancel local reminders:", (err as Error).message);
  }
}

/** Tells the server what this phone rings by itself, so it isn't pushed the same reminders. */
async function reportCoverage(apiFetch: ApiFetch, userId: string, coverage: LocalCoverage | null) {
  const registration = await getStoredRegistration();
  // No push token here: the server sends this phone nothing to skip.
  if (!registration || registration.userId !== userId) return;
  const last = reported?.userId === userId && reported.token === registration.token ? reported : null;
  const unchanged =
    last &&
    (last.coverage === null || coverage === null
      ? last.coverage === coverage
      : last.coverage.asOf === coverage.asOf &&
        Math.abs(Date.parse(last.coverage.until) - Date.parse(coverage.until)) < REPORT_AGAIN_AFTER_MS);
  if (unchanged || !onlineManager.isOnline()) return;
  try {
    await apiFetch("/api/push-tokens/local-reminders", {
      method: "PUT",
      body: JSON.stringify({ token: registration.token, coverage }),
    });
    reported = { userId, token: registration.token, coverage };
  } catch (err) {
    // Tried again on the next sync; until then the server keeps pushing as before.
    console.warn("[reminders] Couldn't report local reminders:", (err as Error).message);
  }
}

async function syncOnce(apiFetch: ApiFetch, userId: string) {
  if (activeUserId !== userId) return;
  const scheduled = await ourScheduled();

  if ((await getReminderPermission()) !== "granted") {
    await Promise.all(scheduled.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
    return;
  }

  const pets = queryClient.getQueryData<Pet[]>(queryKeys.pets(userId));
  if (!pets) return;
  // Android drops a notification aimed at a channel that doesn't exist yet.
  await ensureReminderChannel();
  const { reminders, coverage } = planLocalReminders({
    pets: pets.map((pet) => {
      const week = queryClient.getQueryData<OccurrenceCache>(queryKeys.occurrences(userId, pet.id));
      return {
        petId: pet.id,
        petName: pet.name,
        occurrences: week ? [...week.overdue, ...week.today, ...week.upcoming] : null,
        asOf: week?.asOf ?? null,
      };
    }),
    language: getLanguage(),
    now: Date.now(),
  });

  // Alarms set before "Alarms & reminders" was allowed stay approximate: set them again.
  const onTime = remindersRingOnTime();
  const rescheduleAll = ringOnTime !== null && onTime !== ringOnTime;
  ringOnTime = onTime;

  // iOS: the pet's picture beside the text, as on a pushed reminder (null when it can't be had).
  const pictureFiles = await cacheReminderPictures(pets);
  const pictureUrls = new Map(pets.map((pet) => [pet.id, reminderPictureUrl(pet)]));
  const pictureOf = (reminder: LocalReminder): string | null => {
    const url = pictureUrls.get(reminder.data.petId);
    return url && pictureFiles.has(url) ? url : null;
  };

  const wanted = new Map(reminders.map((r) => [r.id, r]));
  const kept = new Set<string>();
  for (const request of scheduled) {
    const reminder = wanted.get(request.identifier);
    if (reminder && !rescheduleAll && isSame(request, reminder, pictureOf(reminder))) {
      kept.add(reminder.id);
    } else {
      await Notifications.cancelScheduledNotificationAsync(request.identifier);
    }
  }
  for (const reminder of reminders) {
    if (kept.has(reminder.id)) continue;
    // Signed out (or switched account) meanwhile: schedule nothing more for this one.
    if (activeUserId !== userId) return;
    const category = categoryOf(reminder);
    const picture = pictureOf(reminder);
    await Notifications.scheduleNotificationAsync({
      identifier: reminder.id,
      content: {
        title: reminder.title,
        body: reminder.body,
        data: { ...reminder.data, fireAt: reminder.fireAt, picture },
        ...(picture ? { attachments: reminderAttachment(pictureFiles.get(picture)) } : {}),
        sound: "default",
        ...(category ? { categoryIdentifier: category } : {}),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: reminder.fireAt,
        channelId: CARE_REMINDER_CHANNEL_ID,
      },
    });
  }

  await reportCoverage(apiFetch, userId, coverage);
}

/**
 * Brings the phone's scheduled reminders in line with the cached care: done
 * or skipped ones (also offline) are cancelled, new and moved ones scheduled.
 * One run at a time; a call during a run runs it again after.
 */
export function syncLocalReminders(apiFetch: ApiFetch, userId: string): Promise<void> {
  if (!supported) return Promise.resolve();
  if (syncing) {
    syncAgain = true;
    return syncing;
  }
  syncing = (async () => {
    do {
      syncAgain = false;
      try {
        await syncOnce(apiFetch, userId);
      } catch (err) {
        console.warn("[reminders] Couldn't schedule local reminders:", (err as Error).message);
      }
    } while (syncAgain);
  })().finally(() => {
    syncing = null;
  });
  return syncing;
}

/** Loads every pet's week, not only the one on Home, so all of them can ring offline. */
function prefetchEveryPet(apiFetch: ApiFetch, userId: string) {
  if (!onlineManager.isOnline()) return;
  const pets = queryClient.getQueryData<Pet[]>(queryKeys.pets(userId));
  for (const pet of pets ?? []) {
    void queryClient.prefetchQuery({
      queryKey: queryKeys.occurrences(userId, pet.id),
      queryFn: () => fetchOccurrences(apiFetch, pet.id),
      staleTime: PREFETCH_STALE_MS,
    });
  }
}

/**
 * Keeps care reminders scheduled on the phone itself, so they ring with no
 * network: re-planned whenever the cached pets or weeks change (a fetch, a
 * Done/Skip tap, offline too), when the language changes and when the app
 * comes back. Mounted once, while signed in.
 */
export function useLocalReminders() {
  const { apiFetch } = useApi();
  const { userId } = useAuth();

  useEffect(() => {
    if (!supported || !userId) return;
    activeUserId = userId;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const sync = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void syncLocalReminders(apiFetch, userId), SYNC_DELAY_MS);
    };

    const offCache = queryClient.getQueryCache().subscribe((event) => {
      const kind = event.query.queryKey[0];
      if (kind !== "pets" && kind !== "occurrences") return;
      if (event.type !== "updated" && event.type !== "removed") return;
      if (kind === "pets" && event.type === "updated" && event.action.type === "success") {
        prefetchEveryPet(apiFetch, userId);
      }
      sync();
    });
    const appState = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      prefetchEveryPet(apiFetch, userId);
      // Time has moved on: reminders further ahead now fall within the 48 hours.
      sync();
    });
    const offOnline = onlineManager.subscribe((online) => {
      if (online) prefetchEveryPet(apiFetch, userId);
    });
    const offLanguage = subscribeToLanguage(sync);

    prefetchEveryPet(apiFetch, userId);
    sync();

    return () => {
      if (activeUserId === userId) activeUserId = null;
      if (timer) clearTimeout(timer);
      offCache();
      appState.remove();
      offOnline();
      offLanguage();
    };
  }, [apiFetch, userId]);
}
