import crypto from "crypto";

const PRIVATE_KEY = process.env.IMAGEKIT_PRIVATE_KEY!;
const PUBLIC_KEY = process.env.IMAGEKIT_PUBLIC_KEY!;
const URL_ENDPOINT = process.env.IMAGEKIT_URL_ENDPOINT!;

const UPLOAD_URL = "https://upload.imagekit.io/api/v1/files/upload";

export function getAuthParams() {
  const token = crypto.randomUUID();
  const expire = Math.floor(Date.now() / 1000) + 600;
  const signature = crypto
    .createHmac("sha1", PRIVATE_KEY)
    .update(token + expire)
    .digest("hex");

  return { token, expire, signature, publicKey: PUBLIC_KEY };
}

export async function uploadToImageKit(
  fileUrl: string,
  fileName: string,
  folder: string,
): Promise<{ fileId: string; url: string }> {
  const authHeader = Buffer.from(PRIVATE_KEY + ":").toString("base64");

  const form = new FormData();
  form.append("file", fileUrl);
  form.append("fileName", fileName);
  form.append("folder", folder);
  form.append("useUniqueFileName", "true");

  const res = await fetch(UPLOAD_URL, {
    method: "POST",
    headers: { Authorization: `Basic ${authHeader}` },
    body: form,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ImageKit upload failed: ${text}`);
  }

  const data = (await res.json()) as { fileId: string; url: string };
  return { fileId: data.fileId, url: data.url };
}

export async function deleteFromImageKit(fileId: string): Promise<void> {
  const authHeader = Buffer.from(PRIVATE_KEY + ":").toString("base64");

  const res = await fetch(
    `https://api.imagekit.io/v1/files/${fileId}`,
    {
      method: "DELETE",
      headers: { Authorization: `Basic ${authHeader}` },
    },
  );

  if (!res.ok && res.status !== 404) {
    const text = await res.text();
    throw new Error(`ImageKit delete failed: ${text}`);
  }
}

export function getOptimizedUrl(
  path: string,
  transforms?: { width?: number; height?: number; quality?: number },
): string {
  const parts: string[] = [];
  if (transforms?.width) parts.push(`w-${transforms.width}`);
  if (transforms?.height) parts.push(`h-${transforms.height}`);
  if (transforms?.quality) parts.push(`q-${transforms.quality}`);
  parts.push("fo-auto", "f-auto");

  const tr = parts.join(",");
  const cleanPath = path.startsWith("/") ? path.slice(1) : path;
  return `${URL_ENDPOINT}/tr:${tr}/${cleanPath}`;
}

export function getUrlEndpoint(): string {
  return URL_ENDPOINT;
}

/** Whether `url` is a file in our own ImageKit, the only pictures the server fetches. */
export function isOwnImageKitUrl(url: string): boolean {
  if (!URL_ENDPOINT) return false;
  const endpoint = URL_ENDPOINT.endsWith("/") ? URL_ENDPOINT : `${URL_ENDPOINT}/`;
  return url.startsWith(endpoint) && !url.includes("..");
}

// ─── Private files (vet documents) ─────────────────────────────────────

/** The folder the owner's documents go in, as private files. */
export const DOCUMENTS_FOLDER = "/pet-documents";

/**
 * A short-lived link to a private file, signed with the private key:
 * ImageKit refuses it after `expiresInSeconds`. `transform` resizes it on the
 * way ("w-400,h-400,c-at_max") and is signed with it.
 */
export function signedFileUrl(filePath: string, expiresInSeconds: number, transform?: string): string {
  const endpoint = URL_ENDPOINT.endsWith("/") ? URL_ENDPOINT : `${URL_ENDPOINT}/`;
  const path = filePath.replace(/^\/+/, "");
  const relative = transform ? `tr:${transform}/${path}` : path;
  const expires = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const signature = crypto
    .createHmac("sha1", PRIVATE_KEY)
    .update(relative + expires)
    .digest("hex");
  return `${endpoint}${relative}?ik-t=${expires}&ik-s=${signature}`;
}

export type ImageKitFileDetails = {
  fileId: string;
  filePath: string;
  size: number;
  mime: string;
  isPrivateFile: boolean;
};

/** What ImageKit holds for a file; null when it doesn't exist. */
export async function getFileDetails(fileId: string): Promise<ImageKitFileDetails | null> {
  const authHeader = Buffer.from(PRIVATE_KEY + ":").toString("base64");
  const res = await fetch(`https://api.imagekit.io/v1/files/${encodeURIComponent(fileId)}/details`, {
    headers: { Authorization: `Basic ${authHeader}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`ImageKit file details failed (${res.status})`);
  const data = (await res.json()) as Partial<ImageKitFileDetails>;
  return {
    fileId: String(data.fileId ?? fileId),
    filePath: String(data.filePath ?? ""),
    size: Number(data.size ?? 0),
    mime: String(data.mime ?? ""),
    isPrivateFile: data.isPrivateFile === true,
  };
}

/** The ids of files at exactly this path: an upload whose app never reported back. */
export async function findFilesByPath(filePath: string): Promise<string[]> {
  const authHeader = Buffer.from(PRIVATE_KEY + ":").toString("base64");
  const slash = filePath.lastIndexOf("/");
  const folder = filePath.slice(0, slash) || "/";
  const name = filePath.slice(slash + 1);
  const params = new URLSearchParams({ path: folder, searchQuery: `name = "${name}"` });
  const res = await fetch(`https://api.imagekit.io/v1/files?${params}`, {
    headers: { Authorization: `Basic ${authHeader}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`ImageKit file search failed (${res.status})`);
  const files = (await res.json()) as { fileId: string; filePath: string }[];
  return files.filter((f) => f.filePath === filePath).map((f) => f.fileId);
}
