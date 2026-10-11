import { requireOptionalNativeModule } from "expo";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import { getT } from "@/i18n";
import { useApi } from "./use-api";
import { useEntitlement } from "./use-entitlement";
import { checkDocumentFile, DOCUMENT_PHOTO_MAX_EDGE, MAX_DOCUMENT_BYTES } from "@/utils/document-limits";
import { openPaywall } from "@/utils/paywall";

const UPLOAD_URL = "https://upload.imagekit.io/api/v1/files/upload";
/** A stalled upload gives up after this, so the file can be retried. */
const UPLOAD_TIMEOUT_MS = 120_000;

export type DocumentSource = "camera" | "gallery" | "files";

export type DocumentUploadStatus = "preparing" | "uploading" | "done" | "failed";

export type DocumentErrorCode = "offline" | "too_large" | "unsupported_type" | "too_many" | "invalid_file" | "failed";

export type PetDocumentUpload = {
  /** Stable while on screen, before and after the server knows it. */
  localId: string;
  documentId: string | null;
  name: string;
  mimeType: string;
  kind: "image" | "pdf";
  uri: string;
  sizeBytes: number;
  status: DocumentUploadStatus;
  /** 0–1 while uploading. */
  progress: number;
  error: DocumentErrorCode | null;
};

type Picked = { uri: string; name: string; mimeType: string; sizeBytes: number | null };

type UploadTicket = {
  documentId: string;
  upload: { token: string; expire: number; signature: string; publicKey: string; fileName: string; folder: string };
};

// Both are native modules: an app built before they were added doesn't have
// them. Asked once, without throwing, so such a build still uploads photos (as
// they are) and simply doesn't offer files, instead of failing.
const HAS_DOCUMENT_PICKER = !!requireOptionalNativeModule("ExpoDocumentPicker");
const HAS_IMAGE_MANIPULATOR = !!requireOptionalNativeModule("ExpoImageManipulator");

let counter = 0;
const nextLocalId = () => `doc-${Date.now()}-${++counter}`;

function isNetworkError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return /network request failed|network error|offline|timed out|timeout|aborted/i.test(message);
}

async function fileSize(uri: string): Promise<number | null> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    return info.exists && "size" in info ? info.size : null;
  } catch {
    return null;
  }
}

/**
 * More documents than the pet can hold: on Free, Plus holds more, so the
 * owner can look at it; on Plus, a calm note.
 */
function explainDocumentLimit({ plan, limit }: { plan: "free" | "plus"; limit: number }) {
  const t = getT();
  const copy = t.healthRecords.upload;
  if (plan === "free") {
    Alert.alert(copy.limitTitle, t.plus.limits.documentsPerPet(limit), [
      { text: t.common.close, style: "cancel" },
      { text: t.plus.seePlus, onPress: () => openPaywall("documentsPerPet") },
    ]);
    return;
  }
  Alert.alert(copy.limitTitle, copy.errors.too_many(limit));
}

/**
 * A photo of a page, shrunk on the device to a size that still reads well:
 * the long edge at most DOCUMENT_PHOTO_MAX_EDGE, as a JPEG. A PDF is kept as is.
 */
async function prepareImage(picked: Picked): Promise<Picked> {
  if (!HAS_IMAGE_MANIPULATOR) {
    return { ...picked, sizeBytes: picked.sizeBytes ?? (await fileSize(picked.uri)) };
  }
  const { ImageManipulator, SaveFormat } = await import("expo-image-manipulator");
  const context = ImageManipulator.manipulate(picked.uri);
  const original = await context.renderAsync();
  const longEdge = Math.max(original.width, original.height);
  const image =
    longEdge > DOCUMENT_PHOTO_MAX_EDGE
      ? await context
          .resize(
            original.width >= original.height
              ? { width: DOCUMENT_PHOTO_MAX_EDGE }
              : { height: DOCUMENT_PHOTO_MAX_EDGE },
          )
          .renderAsync()
      : original;
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  const base = picked.name.replace(/\.[a-z0-9]+$/i, "") || "document";
  return {
    uri: saved.uri,
    name: `${base}.jpg`,
    mimeType: "image/jpeg",
    sizeBytes: await fileSize(saved.uri),
  };
}

/** Uploads to ImageKit as a private file, reporting progress. */
function uploadFile(
  file: { uri: string; name: string; mimeType: string },
  ticket: UploadTicket,
  onProgress: (fraction: number) => void,
  register: (xhr: XMLHttpRequest) => void,
): Promise<{ fileId: string }> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    // React Native's FormData takes a file by its local uri.
    form.append("file", { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
    form.append("fileName", ticket.upload.fileName);
    form.append("folder", ticket.upload.folder);
    form.append("isPrivateFile", "true");
    form.append("useUniqueFileName", "false");
    form.append("publicKey", ticket.upload.publicKey);
    form.append("signature", ticket.upload.signature);
    form.append("expire", String(ticket.upload.expire));
    form.append("token", ticket.upload.token);

    const xhr = new XMLHttpRequest();
    register(xhr);
    xhr.open("POST", UPLOAD_URL);
    xhr.timeout = UPLOAD_TIMEOUT_MS;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText) as { fileId?: string };
          if (data.fileId) return resolve({ fileId: data.fileId });
        } catch {}
      }
      reject(new Error(`Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Network request failed"));
    xhr.ontimeout = () => reject(new Error("Upload timed out"));
    xhr.onabort = () => reject(new Error("Upload aborted"));
    xhr.send(form);
  });
}

/**
 * The vet documents the owner adds in Add a pet: picked from the camera,
 * photos or files, shrunk if they're photos, checked against the limits,
 * then uploaded straight to ImageKit as private files, each on its own: one
 * that fails can be retried without touching the others.
 */
export function usePetDocuments({ alreadyHeld = 0 }: { alreadyHeld?: number } = {}) {
  const { apiFetch } = useApi();
  // A pet that exists already holds some: they count towards its limit too.
  const heldRef = useRef(alreadyHeld);
  useEffect(() => {
    heldRef.current = alreadyHeld;
  }, [alreadyHeld]);
  // How many a pet can hold comes from the owner's plan (the server checks again).
  const { plan, limits } = useEntitlement();
  const limit = limits.documentsPerPet;
  const limitRef = useRef({ plan, limit });
  useEffect(() => {
    limitRef.current = { plan, limit };
  }, [plan, limit]);
  const [items, setItemsState] = useState<PetDocumentUpload[]>([]);
  // The latest list, for the async upload steps; every change goes through setItems.
  const itemsRef = useRef<PetDocumentUpload[]>([]);
  const requests = useRef(new Map<string, XMLHttpRequest>());

  const setItems = useCallback((change: (prev: PetDocumentUpload[]) => PetDocumentUpload[]) => {
    itemsRef.current = change(itemsRef.current);
    setItemsState(itemsRef.current);
  }, []);

  const update = useCallback(
    (localId: string, patch: Partial<PetDocumentUpload>) => {
      setItems((prev) => prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item)));
    },
    [setItems],
  );

  const upload = useCallback(
    async (item: PetDocumentUpload) => {
      update(item.localId, { status: "uploading", progress: 0, error: null });
      try {
        const ticket = (await apiFetch("/api/pet-documents", {
          method: "POST",
          body: JSON.stringify({ name: item.name, mimeType: item.mimeType, sizeBytes: item.sizeBytes }),
        })) as UploadTicket;
        // Removed while the ticket was on its way.
        if (!itemsRef.current.some((i) => i.localId === item.localId)) {
          void apiFetch(`/api/pet-documents/${ticket.documentId}`, { method: "DELETE" }).catch(() => {});
          return;
        }
        update(item.localId, { documentId: ticket.documentId });

        const { fileId } = await uploadFile(
          item,
          ticket,
          (fraction) => update(item.localId, { progress: Math.min(0.95, fraction) }),
          (xhr) => requests.current.set(item.localId, xhr),
        );
        await apiFetch(`/api/pet-documents/${ticket.documentId}/complete`, {
          method: "POST",
          body: JSON.stringify({ fileId }),
        });
        update(item.localId, { status: "done", progress: 1 });
      } catch (err) {
        const code = (err as { code?: string }).code;
        const error: DocumentErrorCode = isNetworkError(err)
          ? "offline"
          : code === "too_large" || code === "unsupported_type" || code === "too_many" || code === "invalid_file"
            ? code
            : "failed";
        // The reserved row (if any) is let go; a retry reserves a new one.
        const documentId = itemsRef.current.find((i) => i.localId === item.localId)?.documentId;
        if (documentId) void apiFetch(`/api/pet-documents/${documentId}`, { method: "DELETE" }).catch(() => {});
        update(item.localId, { status: "failed", error, documentId: null, progress: 0 });
      } finally {
        requests.current.delete(item.localId);
      }
    },
    [apiFetch, update],
  );

  /** Adds what the owner picked, after checking each against the limits. */
  const addPicked = useCallback(
    async (picked: Picked[]) => {
      const t = getT();
      const room = limitRef.current.limit - heldRef.current - itemsRef.current.length;
      if (picked.length > room) explainDocumentLimit(limitRef.current);
      for (const file of picked.slice(0, Math.max(0, room))) {
        const isPdf = file.mimeType === "application/pdf";
        const localId = nextLocalId();
        const placeholder: PetDocumentUpload = {
          localId,
          documentId: null,
          name: file.name,
          mimeType: file.mimeType,
          kind: isPdf ? "pdf" : "image",
          uri: file.uri,
          sizeBytes: file.sizeBytes ?? 0,
          status: "preparing",
          progress: 0,
          error: null,
        };
        // A file type or size we can't take is explained, and never added.
        // Photos are checked for size after they're shrunk.
        const early = isPdf
          ? checkDocumentFile({ mimeType: file.mimeType, sizeBytes: file.sizeBytes }, 0)
          : file.mimeType.startsWith("image/")
            ? null
            : "unsupported_type";
        if (early === "unsupported_type") {
          Alert.alert(t.healthRecords.upload.cantAddTitle, t.healthRecords.upload.errors.unsupported_type);
          continue;
        }
        if (early === "too_large") {
          Alert.alert(t.healthRecords.upload.cantAddTitle, t.healthRecords.upload.errors.too_large(MAX_DOCUMENT_BYTES / 1024 / 1024));
          continue;
        }
        setItems((prev) => [...prev, placeholder]);

        let ready: Picked = file;
        if (!isPdf) {
          try {
            ready = await prepareImage(file);
          } catch {
            // Couldn't shrink it: upload it as it is (its own type), if it fits.
            ready = { ...file, sizeBytes: file.sizeBytes ?? (await fileSize(file.uri)) };
          }
        }
        if (ready.sizeBytes != null && ready.sizeBytes > MAX_DOCUMENT_BYTES) {
          setItems((prev) => prev.filter((i) => i.localId !== localId));
          Alert.alert(t.healthRecords.upload.cantAddTitle, t.healthRecords.upload.errors.too_large(MAX_DOCUMENT_BYTES / 1024 / 1024));
          continue;
        }
        const prepared: PetDocumentUpload = {
          ...placeholder,
          uri: ready.uri,
          name: ready.name,
          mimeType: ready.mimeType,
          sizeBytes: ready.sizeBytes ?? 0,
        };
        // Removed while it was being prepared.
        if (!itemsRef.current.some((i) => i.localId === localId)) continue;
        setItems((prev) => prev.map((i) => (i.localId === localId ? prepared : i)));
        void upload(prepared);
      }
    },
    [setItems, upload],
  );

  /** Opens the camera, photos or files; a cancelled picker or denied permission changes nothing. */
  const pick = useCallback(
    async (source: DocumentSource) => {
      const t = getT();
      const room = limitRef.current.limit - heldRef.current - itemsRef.current.length;
      if (room <= 0) {
        explainDocumentLimit(limitRef.current);
        return;
      }
      try {
        if (source === "files") {
          if (!HAS_DOCUMENT_PICKER) return;
          const DocumentPicker = await import("expo-document-picker");
          const result = await DocumentPicker.getDocumentAsync({
            type: ["application/pdf", "image/*"],
            multiple: true,
            copyToCacheDirectory: true,
          });
          if (result.canceled) return;
          await addPicked(
            result.assets.map((a) => ({
              uri: a.uri,
              name: a.name,
              mimeType: a.mimeType ?? (a.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg"),
              sizeBytes: a.size ?? null,
            })),
          );
          return;
        }

        const ImagePicker = await import("expo-image-picker");
        const permission =
          source === "camera"
            ? await ImagePicker.requestCameraPermissionsAsync()
            : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (permission.status !== "granted") {
          Alert.alert(
            source === "camera" ? t.photo.cameraNeeded : t.photo.photosNeeded,
            source === "camera" ? t.photo.cameraNeededBody : t.photo.photosNeededBody,
          );
          return;
        }
        const options: import("expo-image-picker").ImagePickerOptions = {
          mediaTypes: ["images"],
          // A page stays whole: no square crop.
          allowsEditing: false,
          quality: 0.9,
          ...(source === "gallery" ? { allowsMultipleSelection: true, selectionLimit: room } : {}),
        };
        const result =
          source === "camera"
            ? await ImagePicker.launchCameraAsync(options)
            : await ImagePicker.launchImageLibraryAsync(options);
        if (result.canceled) return;
        await addPicked(
          result.assets.map((a, i) => ({
            uri: a.uri,
            name: a.fileName ?? `page-${i + 1}.jpg`,
            mimeType: a.mimeType ?? "image/jpeg",
            sizeBytes: a.fileSize ?? null,
          })),
        );
      } catch (err) {
        console.warn("[documents] Picking failed:", (err as Error).message);
        Alert.alert(t.healthRecords.upload.cantAddTitle, t.healthRecords.upload.errors.failed);
      }
    },
    [addPicked],
  );

  const retry = useCallback(
    (localId: string) => {
      const item = itemsRef.current.find((i) => i.localId === localId);
      if (item && item.status === "failed") void upload(item);
    },
    [upload],
  );

  const remove = useCallback(
    (localId: string) => {
      const item = itemsRef.current.find((i) => i.localId === localId);
      requests.current.get(localId)?.abort();
      setItems((prev) => prev.filter((i) => i.localId !== localId));
      if (item?.documentId) {
        void apiFetch(`/api/pet-documents/${item.documentId}`, { method: "DELETE" }).catch(() => {});
      }
    },
    [apiFetch, setItems],
  );

  /**
   * Starts over with no documents, e.g. when the Add a pet sheet opens again.
   * Nothing is deleted on the server: a review may already hold these, and
   * ones no pet takes are cleaned up there after a day.
   */
  const clear = useCallback(() => {
    for (const request of requests.current.values()) request.abort();
    requests.current.clear();
    setItems(() => []);
  }, [setItems]);

  // Back from the background: an upload the system cut off shows as failed
  // (with Retry) rather than spinning forever.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      for (const item of itemsRef.current) {
        if (item.status === "uploading" && !requests.current.has(item.localId) && item.progress > 0) {
          update(item.localId, { status: "failed", error: "failed", progress: 0 });
        }
      }
    });
    return () => sub.remove();
  }, [update]);

  const uploading = items.some((i) => i.status === "preparing" || i.status === "uploading");
  const documentIds = items
    .filter((i) => i.status === "done" && i.documentId)
    .map((i) => i.documentId!);

  return {
    items,
    alreadyHeld,
    /** Documents one pet can hold on the owner's plan. */
    limit,
    plan,
    pick,
    retry,
    remove,
    clear,
    uploading,
    documentIds,
    canPickFiles: HAS_DOCUMENT_PICKER,
  };
}

export type PetDocuments = ReturnType<typeof usePetDocuments>;
