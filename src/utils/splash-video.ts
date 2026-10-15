import { Directory, File, Paths } from "expo-file-system";
import { Appearance } from "react-native";
import type { ColorSchemeName } from "@/theme";
import manifest from "./app-images.json";

// The launch animation, one video per device appearance, pushed to ImageKit's
// /app-videos from assets/app-videos by `npm run images:upload`. The first
// launch streams it from ImageKit; after that it plays from a copy on the
// phone, so it starts on the first frame with no network. Each copy is named
// after its content, so a replaced video is fetched again.

type SplashVideo = { path: string; hash: string; bytes: number };

const VIDEOS: Record<ColorSchemeName, SplashVideo> = {
  light: manifest.videos["splash-light"],
  dark: manifest.videos["splash-dark"],
};

// Made on first use: the web export (EAS Hosting's server bundle) loads this
// file too, and there a Directory can't be made.
let directory: Directory | null = null;
function splashDirectory(): Directory {
  directory ??= new Directory(Paths.document, "splash");
  return directory;
}

/**
 * The device's appearance at launch, read before the saved in-app choice is
 * applied: the native splash can only follow the device, and the video must
 * match it frame for frame.
 */
export const LAUNCH_SCHEME: ColorSchemeName = Appearance.getColorScheme() === "dark" ? "dark" : "light";

function remoteUrl(video: SplashVideo): string {
  // orig-true: the file exactly as encoded. Without it ImageKit re-encodes the
  // video, softer, and slowly on the first request.
  return `${manifest.endpoint}/tr:orig-true${video.path}`;
}

function localFile(scheme: ColorSchemeName): File {
  return new File(splashDirectory(), `${scheme}_${VIDEOS[scheme].hash}.mp4`);
}

function isComplete(file: File, video: SplashVideo): boolean {
  try {
    return file.exists && file.size === video.bytes;
  } catch {
    return false;
  }
}

/** The video to play: the copy on the phone when there is one, else ImageKit's. */
export function splashVideoUri(scheme: ColorSchemeName): string {
  try {
    const file = localFile(scheme);
    if (isComplete(file, VIDEOS[scheme])) return file.uri;
  } catch {
    // No file system (the web export that builds the server): stream it.
  }
  return remoteUrl(VIDEOS[scheme]);
}

let caching: Promise<void> | null = null;

/**
 * Keeps both videos on the phone, so the next launch plays from disk whichever
 * appearance the device is in, and removes old versions. Safe to call often;
 * never rejects.
 */
export function cacheSplashVideos(): Promise<void> {
  caching ??= (async () => {
    try {
      const folder = splashDirectory();
      folder.create({ intermediates: true, idempotent: true });
      const keep = new Set<string>();
      for (const scheme of ["light", "dark"] as const) {
        const video = VIDEOS[scheme];
        const file = localFile(scheme);
        keep.add(file.uri);
        if (isComplete(file, video)) continue;

        // Downloaded under another name and moved into place whole, so a
        // launch never finds half a video.
        const partialName = `${scheme}_${video.hash}.part`;
        try {
          const partial = new File(folder, partialName);
          await File.downloadFileAsync(remoteUrl(video), partial, { idempotent: true });
          if (isComplete(partial, video)) {
            if (file.exists) file.delete();
            await partial.move(file);
          }
        } catch {
          // Offline or interrupted: the next launch streams it and tries again.
        }
      }
      for (const entry of folder.list()) {
        if (!keep.has(entry.uri)) entry.delete();
      }
    } catch {
      // A full or unreadable disk only means streaming next time.
    } finally {
      caching = null;
    }
  })();
  return caching;
}
