import { requireOptionalNativeModule } from "expo";
import * as FileSystem from "expo-file-system/legacy";
import { useCallback, useRef, useState } from "react";
import { Alert } from "react-native";
import { getT } from "@/i18n";
import { useApi } from "./use-api";
import { uploadImageToImageKit } from "@/utils/imagekit";
import { MAX_PHOTO_BYTES, PHOTO_COMPRESS, photoFits, photoResize } from "@/utils/photo-limits";

type UploadStage = "idle" | "reading" | "uploading" | "finalizing" | "done";

type ImagePickerState = {
  uri: string | null;
  uploading: boolean;
  uploadStage: UploadStage;
  uploadResult: { fileId: string; url: string } | null;
};

async function getImagePicker() {
  return await import("expo-image-picker");
}

// A native module: a build made before it was added doesn't have it, and then
// photos go up as the picker gives them (still checked for size).
const HAS_IMAGE_MANIPULATOR = !!requireOptionalNativeModule("ExpoImageManipulator");

/** A photo still too big to upload after shrinking: refused, with a calm message. */
export class PhotoTooLargeError extends Error {
  code = "photo_too_large" as const;
  constructor() {
    super("Photo too large to upload");
    this.name = "PhotoTooLargeError";
  }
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
 * The photo as it's uploaded: its long edge shrunk to PHOTO_MAX_EDGE and saved
 * as a JPEG. One that couldn't be shrunk goes as it is. Either way, one still
 * over MAX_PHOTO_BYTES is refused.
 */
async function preparePhoto(uri: string): Promise<string> {
  let ready = uri;
  if (HAS_IMAGE_MANIPULATOR) {
    try {
      const { ImageManipulator, SaveFormat } = await import("expo-image-manipulator");
      const context = ImageManipulator.manipulate(uri);
      const original = await context.renderAsync();
      const resize = photoResize(original.width, original.height);
      const image = resize ? await context.resize(resize).renderAsync() : original;
      ready = (await image.saveAsync({ compress: PHOTO_COMPRESS, format: SaveFormat.JPEG })).uri;
    } catch (err) {
      console.warn("[image-picker] Couldn't shrink the photo:", (err as Error).message);
    }
  }
  if (!photoFits(await fileSize(ready))) throw new PhotoTooLargeError();
  return ready;
}

/** The alert for a photo that couldn't be uploaded: "too large", or the caller's own message. */
export function alertPhotoUploadFailed(err: unknown, title?: string, body?: string) {
  const t = getT();
  if (err instanceof PhotoTooLargeError) {
    Alert.alert(t.photo.tooLargeTitle, t.photo.tooLargeBody(MAX_PHOTO_BYTES / 1024 / 1024));
    return;
  }
  Alert.alert(title ?? t.photo.uploadFailed, body ?? t.photo.uploadFailedBody);
}

export function useImagePicker() {
  const { apiFetch } = useApi();
  const [state, setState] = useState<ImagePickerState>({
    uri: null,
    uploading: false,
    uploadStage: "idle",
    uploadResult: null,
  });
  const doneTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const requestPermission = useCallback(
    async (type: "camera" | "gallery"): Promise<boolean> => {
      const ImagePicker = await getImagePicker();
      if (type === "camera") {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== "granted") {
          const t = getT();
          Alert.alert(t.photo.cameraNeeded, t.photo.cameraNeededBody);
          return false;
        }
      } else {
        const { status } =
          await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== "granted") {
          const t = getT();
          Alert.alert(t.photo.photosNeeded, t.photo.photosNeededBody);
          return false;
        }
      }
      return true;
    },
    [],
  );

  /** `crop` has the owner frame a square, as pet photos are; off, the photo stays whole. */
  const pickImage = useCallback(
    async (source: "camera" | "gallery", { crop = true }: { crop?: boolean } = {}) => {
      const hasPermission = await requestPermission(source);
      if (!hasPermission) return null;

      const ImagePicker = await getImagePicker();
      const options: import("expo-image-picker").ImagePickerOptions = {
        mediaTypes: ["images"],
        allowsEditing: crop,
        ...(crop ? { aspect: [1, 1] as [number, number] } : {}),
        quality: 0.8,
      };

      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);

      if (result.canceled || !result.assets[0]) return null;

      const asset = result.assets[0];
      setState((prev) => ({
        ...prev,
        uri: asset.uri,
        uploadResult: null,
        uploadStage: "idle",
      }));
      return asset.uri;
    },
    [requestPermission],
  );

  const uploadImage = useCallback(
    async (uri: string, folder = "/pets") => {
      setState((prev) => ({ ...prev, uploading: true, uploadStage: "reading" }));
      try {
        // Shrunk on the phone first: a 12 MP photo never goes up whole.
        const photo = await preparePhoto(uri);
        const authParams = await apiFetch("/api/imagekit/auth");
        const fileName = `pet-${Date.now()}.jpg`;
        const result = await uploadImageToImageKit(
          photo,
          fileName,
          folder,
          authParams,
          (stage) => {
            setState((prev) => ({ ...prev, uploadStage: stage }));
          },
        );
        setState((prev) => ({
          ...prev,
          uploading: false,
          uploadStage: "done",
          uploadResult: { fileId: result.fileId, url: result.url },
        }));
        clearTimeout(doneTimer.current);
        doneTimer.current = setTimeout(() => {
          setState((prev) => {
            if (prev.uploadStage === "done") return { ...prev, uploadStage: "idle" };
            return prev;
          });
        }, 1500);
        return { fileId: result.fileId, url: result.url };
      } catch (err) {
        if (!(err instanceof PhotoTooLargeError)) console.error("[image-picker] Upload error:", err);
        setState((prev) => ({ ...prev, uploading: false, uploadStage: "idle" }));
        throw err;
      }
    },
    [apiFetch],
  );

  const pickAndUpload = useCallback(
    async (source: "camera" | "gallery", folder = "/pets") => {
      const uri = await pickImage(source);
      if (!uri) return null;

      try {
        return await uploadImage(uri, folder);
      } catch (err) {
        alertPhotoUploadFailed(err);
        return null;
      }
    },
    [pickImage, uploadImage],
  );

  const [sourcePickerVisible, setSourcePickerVisible] = useState(false);
  const sourcePickerCallback = useRef<((source: "camera" | "gallery") => void) | null>(null);
  const pendingSource = useRef<"camera" | "gallery" | null>(null);

  const showImageSourcePicker = useCallback(
    (onPick: (source: "camera" | "gallery") => void) => {
      sourcePickerCallback.current = onPick;
      setSourcePickerVisible(true);
    },
    [],
  );

  const hideSourcePicker = useCallback(() => {
    setSourcePickerVisible(false);
    if (pendingSource.current) {
      const source = pendingSource.current;
      pendingSource.current = null;
      setTimeout(() => sourcePickerCallback.current?.(source), 100);
    }
  }, []);

  const handleSourceSelected = useCallback((source: "camera" | "gallery") => {
    pendingSource.current = source;
    setSourcePickerVisible(false);
  }, []);

  const reset = useCallback(() => {
    clearTimeout(doneTimer.current);
    setState({ uri: null, uploading: false, uploadStage: "idle", uploadResult: null });
  }, []);

  return {
    uri: state.uri,
    uploading: state.uploading,
    uploadStage: state.uploadStage,
    uploadResult: state.uploadResult,
    sourcePickerVisible,
    pickImage,
    uploadImage,
    pickAndUpload,
    showImageSourcePicker,
    hideSourcePicker,
    handleSourceSelected,
    reset,
  };
}
