import { Directory, File, Paths } from "expo-file-system";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { reminderPictureUrl } from "@/server/notifications/pet-picture";

// The pet's picture on the reminders the phone schedules itself, like the one
// the notification service extension adds to a pushed reminder. iOS only takes
// a file already on the phone, and moves it away when the reminder is
// scheduled, so each pet's picture is kept here once and copied per reminder.

type Attachment = Notifications.NotificationContentAttachmentIos;

// Made on first use: the web export (EAS Hosting's server bundle) loads this
// file too, and there a Directory can't be made.
let directory: Directory | null = null;
function picturesDirectory(): Directory {
  directory ??= new Directory(Paths.cache, "reminder-pictures");
  return directory;
}

/** Short, file-name-safe and stable for a URL: a new photo gets a new file. */
function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** iOS tells an attachment's type from its extension. */
function extensionOf(url: string): "png" | "jpg" {
  return /f-png|\.png(\?|$)/i.test(url) ? "png" : "jpg";
}

export type PetPictureSource = { photoUrl: string | null; species: string | null };

/**
 * Downloads the pictures of these pets that aren't on the phone yet, and
 * removes ones no pet uses any more. Returns each picture's URL with its file.
 * Never rejects: a pet whose picture can't be fetched is left out.
 */
export async function cacheReminderPictures(pets: PetPictureSource[]): Promise<Map<string, File>> {
  const files = new Map<string, File>();
  if (Platform.OS !== "ios") return files;
  try {
    const folder = picturesDirectory();
    folder.create({ intermediates: true, idempotent: true });
    for (const url of new Set(pets.map(reminderPictureUrl))) {
      const file = new File(folder, `${hash(url)}.${extensionOf(url)}`);
      try {
        if (!file.exists) await File.downloadFileAsync(url, file, { idempotent: true });
        files.set(url, file);
      } catch {
        // Offline: this sync's reminders go without it, the next one tries again.
      }
    }
    const keep = new Set([...files.values()].map((f) => f.uri));
    for (const entry of folder.list()) {
      if (entry instanceof File && !keep.has(entry.uri)) entry.delete();
    }
  } catch {
    // A full or unreadable disk only means reminders without pictures.
  }
  return files;
}

/** A copy of the picture for one reminder, for iOS to take; none if it can't be made. */
export function reminderAttachment(picture: File | undefined): Attachment[] {
  if (!picture) return [];
  try {
    // Left in the folder only if iOS doesn't take it; the next sync removes it.
    const copy = new File(picturesDirectory(), `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}-${picture.name}`);
    picture.copySync(copy);
    return [{ identifier: "pet-picture", url: copy.uri, type: null }];
  } catch {
    return [];
  }
}
