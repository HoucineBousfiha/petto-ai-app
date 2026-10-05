import * as FileSystem from "expo-file-system/legacy";

const UPLOAD_URL = "https://upload.imagekit.io/api/v1/files/upload";

type AuthParams = {
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
};

type UploadResult = {
  fileId: string;
  url: string;
  name: string;
  filePath: string;
};

export async function uploadImageToImageKit(
  fileUri: string,
  fileName: string,
  folder: string,
  authParams: AuthParams,
  onProgress?: (stage: "reading" | "uploading" | "finalizing") => void,
): Promise<UploadResult> {
  onProgress?.("reading");
  const base64 = await FileSystem.readAsStringAsync(fileUri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  onProgress?.("uploading");
  const body = new URLSearchParams({
    file: `data:image/jpeg;base64,${base64}`,
    fileName,
    folder,
    useUniqueFileName: "true",
    publicKey: authParams.publicKey,
    signature: authParams.signature,
    expire: String(authParams.expire),
    token: authParams.token,
  });

  const res = await fetch(UPLOAD_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: body.toString(),
  });

  onProgress?.("finalizing");

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Upload failed: ${text}`);
  }

  const data = await res.json();
  return {
    fileId: data.fileId,
    url: data.url,
    name: data.name,
    filePath: data.filePath,
  };
}

function insertTransform(url: string, transform: string): string {
  try {
    const urlObj = new URL(url);
    const segments = urlObj.pathname.split("/").filter(Boolean);
    const clean = segments.filter((s) => !s.startsWith("tr:"));
    clean.splice(1, 0, transform);
    urlObj.pathname = "/" + clean.join("/");
    urlObj.search = "";
    return urlObj.toString();
  } catch {
    return url;
  }
}

export function getOptimizedImageUrl(
  url: string,
  options?: { width?: number; height?: number; quality?: number },
): string {
  if (!url) return url;

  if (url.includes("ik.imagekit.io")) {
    const parts: string[] = [];
    if (options?.width) parts.push(`w-${options.width}`);
    if (options?.height) parts.push(`h-${options.height}`);
    if (options?.quality) parts.push(`q-${options.quality}`);
    parts.push("fo-auto", "f-auto");

    return insertTransform(url, `tr:${parts.join(",")}`);
  }

  return url;
}

export function getBlurPlaceholder(
  url: string | null | undefined,
): { uri: string } | undefined {
  if (!url || !url.includes("ik.imagekit.io")) return undefined;
  return { uri: insertTransform(url, "tr:w-20,h-20,bl-30,q-20,f-auto") };
}

export function getPetImageUrl(
  photoUrl: string | null | undefined,
  size: "thumbnail" | "avatar" | "full" | "portrait" = "avatar",
): string | null {
  if (!photoUrl) return null;

  const sizeMap = {
    thumbnail: { width: 80, height: 80, quality: 70 },
    avatar: { width: 200, height: 200, quality: 80 },
    full: { width: 600, height: 600, quality: 85 },
    // My Pets' tall cards, sharp at 3x.
    portrait: { width: 960, height: 1200, quality: 82 },
  };

  return getOptimizedImageUrl(photoUrl, sizeMap[size]);
}

export function getUserImageUrl(
  imageUrl: string | null | undefined,
  size: "small" | "medium" = "medium",
): string | null {
  if (!imageUrl) return null;

  const sizeMap = {
    small: { width: 52, height: 52, quality: 75 },
    medium: { width: 104, height: 104, quality: 80 },
  };

  return getOptimizedImageUrl(imageUrl, sizeMap[size]);
}
