import { useCallback, useRef, useState } from "react";
import { Alert } from "react-native";
import { getT } from "@/i18n";
import { useApi } from "./use-api";
import { uploadImageToImageKit } from "@/utils/imagekit";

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
        const authParams = await apiFetch("/api/imagekit/auth");
        const fileName = `pet-${Date.now()}.jpg`;
        const result = await uploadImageToImageKit(
          uri,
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
        console.error("[image-picker] Upload error:", err);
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
      } catch {
        const t = getT();
        Alert.alert(t.photo.uploadFailed, t.photo.uploadFailedBody);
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
