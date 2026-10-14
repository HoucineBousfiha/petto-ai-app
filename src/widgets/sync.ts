/**
 * Keeps the home screen widgets in step with the app: rebuilds their snapshot
 * (`snapshot.ts`) whenever the pet on show, its cached day, the offline queue,
 * the language or the appearance changes, downloads the pictures it names, and
 * takes the widgets' ticks into the offline queue (`taps.ts`). `WidgetSync`
 * runs it while the app is open; the widgets read what it last wrote.
 */

import { File, Directory } from "expo-file-system";
import PettoWidgets from "../../modules/petto-widgets";
import { pickActivePet } from "@/hooks/use-active-pet";
import type { OccurrenceCache } from "@/hooks/use-care";
import type { Pet } from "@/hooks/use-pets";
import { getLanguage, getT } from "@/i18n";
import { careQueue, withPendingTaps } from "@/offline/care-queue";
import { queryClient, queryKeys } from "@/offline/query-client";
import { slotKey } from "@/offline/queue";
import { isRTLLanguage } from "@/server/language";
import type { CareType } from "@/server/care/types";
import { getThemeColors } from "@/theme";
import { getAppearancePreference } from "@/theme/appearance";
import { careTypeWashes } from "@/theme/care-types";
import { careIllustrationUrl, petAvatarFor, petAvatarUrl, widgetImageUrl, widgetLogoUrl } from "@/utils/app-images";
import { getOptimizedImageUrl } from "@/utils/imagekit";
import {
  buildWidgetSnapshot,
  WIDGET_COLOR_TOKENS,
  type WidgetColors,
  type WidgetSnapshot,
  type WidgetState,
} from "./snapshot";
import { takeInWidgetTaps } from "./taps";

const CARE_TYPES: CareType[] = ["feeding", "medication", "exercise", "grooming", "appointment", "custom"];

/** Changes in a burst (a refetch, a tick and its send) write once. */
const WRITE_DELAY_MS = 400;
/** Written again at least this often while the app is open, so the widgets' 48 hours move on. */
const REWRITE_AFTER_MS = 60 * 60 * 1000;
/** The pet's picture is drawn at most ~56 pt wide; sharp at 3x. */
const PET_IMAGE_PX = 192;

/**
 * Who and which pet the widgets are about; set by `WidgetSync`. `settling`
 * while the account's cache and picked pet are still being read back, so
 * which pet is on show isn't known yet.
 */
type Source = { userId: string | null; activePetId: string | null; settling: boolean };
let source: Source | null = null;

/** Who and what the widgets show now, as last written by this run of the app. */
type Shown = { userId: string | null; petId: string | null; state: WidgetState };

let timer: ReturnType<typeof setTimeout> | null = null;
let writing: Promise<void> = Promise.resolve();
let last: { signature: string; at: number; shown: Shown } | null = null;
const downloading = new Set<string>();

function widgetColors(scheme: "light" | "dark"): WidgetColors {
  const palette = getThemeColors(scheme);
  return Object.fromEntries(WIDGET_COLOR_TOKENS.map((token) => [token, palette[token]])) as WidgetColors;
}

const COLORS = { light: widgetColors("light"), dark: widgetColors("dark") };

/** A short, stable file name for a picture's address: a new picture gets a new name. */
export function imageFileName(prefix: string, url: string): string {
  let hash = 5381;
  for (let i = 0; i < url.length; i++) hash = ((hash << 5) + hash + url.charCodeAt(i)) | 0;
  return `${prefix}-${(hash >>> 0).toString(36)}.img`;
}

function imagesDirectory(): Directory | null {
  const dir = PettoWidgets?.directory;
  return dir ? new Directory(dir, "images") : null;
}

/** The picture's file name once it's on the phone; until then null, and it's fetched. */
function localImage(dir: Directory | null, prefix: string, url: string | null): string | null {
  if (!dir || !url) return null;
  const name = imageFileName(prefix, url);
  try {
    if (new File(dir, name).exists) return name;
  } catch {
    return null;
  }
  if (!downloading.has(name)) {
    downloading.add(name);
    void (async () => {
      try {
        if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
        await File.downloadFileAsync(url, new File(dir, name), { idempotent: true });
        // Now it's there: the widgets can show it.
        scheduleWidgetRefresh();
      } catch {
        // Offline or gone: the widgets draw the pet's initial, and it's tried again next time.
      } finally {
        downloading.delete(name);
      }
    })();
  }
  return null;
}

/** Removes pictures the widgets no longer name (an old photo, another account's pet). */
function pruneImages(dir: Directory | null, keep: ReadonlySet<string>) {
  if (!dir) return;
  try {
    if (!dir.exists) return;
    for (const entry of dir.list()) {
      if (entry instanceof File && !keep.has(entry.name) && !downloading.has(entry.name)) entry.delete();
    }
  } catch {
    // Left for the next write.
  }
}

function petImageUrl(pet: Pet): string {
  return pet.photoUrl
    ? getOptimizedImageUrl(pet.photoUrl, { width: PET_IMAGE_PX, height: PET_IMAGE_PX, quality: 80 })
    : petAvatarUrl(petAvatarFor(pet.species));
}

/** Whether a query is fetching now (not paused offline, not failed). */
function isFetching(queryKey: readonly unknown[]): boolean {
  return queryClient.getQueryState(queryKey)?.fetchStatus === "fetching";
}

/** The snapshot for the app as it is now, or null while it can't be told (pets not loaded yet). */
function currentSnapshot(dir: Directory | null): { snapshot: WidgetSnapshot; images: Set<string> } | null {
  if (!source) return null;
  const { userId } = source;
  const t = getT();
  const language = getLanguage();
  const careImages = new Map<CareType, string | null>();
  const images = new Set<string>();
  const shown = last?.shown ?? null;
  // The widgets show another account (or a skeleton already): never leave them on it.
  const otherAccount = shown !== null && (shown.state === "loading" || shown.userId !== userId);

  // Until the picked pet is read back, which pet is on show isn't known.
  const pets = !userId ? [] : source.settling ? undefined : queryClient.getQueryData<Pet[]>(queryKeys.pets(userId));
  // Not loaded yet on a launch: keep what the widgets show (this account's last day).
  if (userId && !pets && !otherAccount) return null;
  const pet = userId && pets ? pickActivePet(pets, source.activePetId) : null;
  let loading = !!userId && !pets;

  let occurrences: OccurrenceCache | undefined;
  let petImage: string | null = null;
  if (userId) {
    for (const type of CARE_TYPES) careImages.set(type, localImage(dir, "care", careIllustrationUrl(type)));
  }
  if (userId && pet) {
    const key = queryKeys.occurrences(userId, pet.id);
    occurrences = queryClient.getQueryData<OccurrenceCache>(key);
    petImage = localImage(dir, "pet", petImageUrl(pet));
    if (!occurrences) {
      // Just switched to it, and Home hasn't asked for its day yet; or it's on its way.
      const justSwitched = shown !== null && (otherAccount || shown.petId !== pet.id);
      loading = isFetching(key) || (justSwitched && !queryClient.getQueryState(key));
    }
  }
  // Kept signed in too (it's no one's data), so a sign-out offline still shows it.
  const backdrop = localImage(dir, "backdrop", widgetImageUrl("auth-screen-bg"));
  const logo = localImage(dir, "logo", widgetLogoUrl());
  const withTaps = occurrences && pet ? withPendingTaps(occurrences, pet.id) : null;
  const pendingKeys = new Set(
    careQueue
      .getState()
      .items.filter((i) => i.petId === pet?.id)
      .map(slotKey),
  );

  const snapshot = buildWidgetSnapshot({
    now: Date.now(),
    userId,
    pet: pet ? { id: pet.id, name: pet.name } : null,
    occurrences: withTaps ? [...withTaps.overdue, ...withTaps.today, ...withTaps.upcoming] : null,
    loading,
    pendingKeys,
    t,
    language,
    rtl: isRTLLanguage(language),
    appearance: getAppearancePreference(),
    colors: COLORS,
    washes: careTypeWashes,
    petImage,
    careImage: (type) => careImages.get(type) ?? null,
    backdrop,
    logo,
  });
  if (backdrop) images.add(backdrop);
  if (logo) images.add(logo);
  if (petImage) images.add(petImage);
  for (const name of careImages.values()) if (name) images.add(name);
  return { snapshot, images };
}

/** The snapshot without what moves with the clock, to tell a real change. */
function signatureOf(snapshot: WidgetSnapshot): string {
  const { generatedAt: _g, staleAt: _s, entries, ...rest } = snapshot;
  return JSON.stringify({ ...rest, entries: entries.map((e, i) => (i === 0 ? { ...e, at: 0 } : e)) });
}

function write(force: boolean): Promise<void> {
  writing = writing
    .then(() => {
      if (!PettoWidgets) return;
      const dir = imagesDirectory();
      const current = currentSnapshot(dir);
      if (!current) return;
      const signature = signatureOf(current.snapshot);
      const now = Date.now();
      if (!force && last?.signature === signature && now - last.at < REWRITE_AFTER_MS) return;
      PettoWidgets.setSnapshot(JSON.stringify(current.snapshot));
      const { snapshot } = current;
      last = { signature, at: now, shown: { userId: snapshot.userId, petId: snapshot.pet?.id ?? null, state: snapshot.state } };
      pruneImages(dir, current.images);
    })
    .catch((err) => {
      console.warn("[widgets] Couldn't update the widgets:", (err as Error).message);
    });
  return writing;
}

/**
 * Rewrites the widgets' snapshot soon, once a burst of changes settles; at
 * once while they show a skeleton, so the day replaces it as soon as it's in.
 */
export function scheduleWidgetRefresh() {
  if (!PettoWidgets || !source) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(
    () => {
      timer = null;
      void write(false);
    },
    last?.shown.state === "loading" ? 0 : WRITE_DELAY_MS,
  );
}

/** Rewrites it now (e.g. before the ticks it now shows from the queue lose their files). */
export function refreshWidgetsNow(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  return write(true);
}

/**
 * Who the widgets are about. Signed out, they forget the last account at once:
 * its pet, its pictures and any ticks it hadn't sent (its queue is gone too).
 * Another account or pet shows at once: its day if it's cached, else a
 * skeleton until it's fetched.
 */
export function setWidgetSource(next: Source) {
  const signedOut = !next.userId && source?.userId !== null;
  const switched =
    source !== null && (source.userId !== next.userId || source.activePetId !== next.activePetId);
  source = next;
  if (!PettoWidgets) return;
  if (signedOut) {
    try {
      const taps = PettoWidgets.readTaps();
      if (taps.length > 0) PettoWidgets.removeTaps(taps.map((t) => t.name));
    } catch {
      // Ticks for an account that's gone are dropped when read anyway (taps.ts).
    }
    void refreshWidgetsNow();
    return;
  }
  if (switched) {
    void refreshWidgetsNow();
    return;
  }
  scheduleWidgetRefresh();
}

/** Takes the widgets' ticks into the offline queue, which sends them. */
export function takeInTapsFromWidgets(): Promise<number> {
  const widgets = PettoWidgets;
  if (!widgets) return Promise.resolve(0);
  return takeInWidgetTaps({
    readTaps: () => widgets.readTaps(),
    removeTaps: (names) => widgets.removeTaps(names),
    owner: () => careQueue.getOwner(),
    add: (action) => careQueue.add(action),
    refreshWidgets: refreshWidgetsNow,
  }).catch((err) => {
    console.warn("[widgets] Couldn't take in the widget's ticks:", (err as Error).message);
    return 0;
  });
}
