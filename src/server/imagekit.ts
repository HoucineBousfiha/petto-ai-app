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
