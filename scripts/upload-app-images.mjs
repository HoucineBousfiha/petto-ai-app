// Pushes the app's own pictures (assets/app-images) and videos
// (assets/app-videos) to ImageKit and writes src/utils/app-images.json, the
// manifest the app loads them from.
//
//   npm run images:upload
//
// Add or replace a picture in assets/app-images, run this, and commit both the
// picture and the manifest. Each upload is named after its content's hash, so
// a changed picture gets a new URL: no stale CDN or on-device cache. Old
// versions stay on ImageKit, since builds already in people's hands still
// point at them.
//
// Pet avatars and care illustrations are the exception: they're managed in
// ImageKit itself, in /pets-avatar (one per pet type, "guinea-pig.png") and
// /care-activities-illustrations (one per care type, "feeding.png"). This lists
// them into the manifest; their URLs carry the file's update time, so a
// replaced one isn't served from an old cache.

import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const SOURCE_DIR = "assets/app-images";
const VIDEO_DIR = "assets/app-videos";
const MANIFEST = "src/utils/app-images.json";
const FOLDER = "/app-images";
const VIDEO_FOLDER = "/app-videos";
const AVATAR_FOLDER = "/pets-avatar";
const CARE_FOLDER = "/care-activities-illustrations";
const UPLOAD_URL = "https://upload.imagekit.io/api/v1/files/upload";
// The blurred stand-in shown on the first frame, embedded in the manifest.
const PLACEHOLDER_TRANSFORM = "tr:w-32,q-50,f-webp";
// Care illustrations are served trimmed to their drawing (see app-images.ts),
// so their stand-in is too.
const TRIMMED_PLACEHOLDER_TRANSFORM = "tr:t-true:w-32,q-50,f-webp";
// Pet avatars are served trimmed to their medallion, past any soft shadow.
const AVATAR_PLACEHOLDER_TRANSFORM = "tr:t-90:w-32,q-50,f-webp";
const IMAGE_TYPES = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };
const VIDEO_TYPES = { ".mp4": "video/mp4" };

const { IMAGEKIT_PRIVATE_KEY, IMAGEKIT_URL_ENDPOINT } = process.env;
if (!IMAGEKIT_PRIVATE_KEY || !IMAGEKIT_URL_ENDPOINT) {
  console.error("IMAGEKIT_PRIVATE_KEY and IMAGEKIT_URL_ENDPOINT must be set (see .env).");
  process.exit(1);
}
const endpoint = IMAGEKIT_URL_ENDPOINT.replace(/\/+$/, "");
const auth = `Basic ${Buffer.from(`${IMAGEKIT_PRIVATE_KEY}:`).toString("base64")}`;

async function readManifest() {
  try {
    return JSON.parse(await readFile(MANIFEST, "utf8"));
  } catch {
    return { endpoint, images: {} };
  }
}

async function upload(bytes, type, fileName, folder = FOLDER) {
  const form = new FormData();
  form.append("file", new Blob([bytes], { type }), fileName);
  form.append("fileName", fileName);
  form.append("folder", folder);
  form.append("useUniqueFileName", "false");
  form.append("overwriteFile", "true");

  const res = await fetch(UPLOAD_URL, { method: "POST", headers: { Authorization: auth }, body: form });
  if (!res.ok) throw new Error(`ImageKit upload of ${fileName} failed: ${await res.text()}`);
  return res.json();
}

async function listFolder(folder) {
  const query = new URLSearchParams({ path: folder, type: "file", limit: "1000" });
  const res = await fetch(`https://api.imagekit.io/v1/files?${query}`, { headers: { Authorization: auth } });
  if (!res.ok) throw new Error(`Listing ${folder} failed: ${await res.text()}`);
  return res.json();
}

async function placeholderFor(filePath, transform = PLACEHOLDER_TRANSFORM) {
  const res = await fetch(`${endpoint}/${transform}${filePath}`);
  if (!res.ok) throw new Error(`Placeholder for ${filePath} failed: ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  return `data:image/webp;base64,${bytes.toString("base64")}`;
}

const manifest = await readManifest();
const sameEndpoint = manifest.endpoint === endpoint;
const files = (await readdir(SOURCE_DIR))
  .filter((file) => IMAGE_TYPES[path.extname(file).toLowerCase()])
  .sort();

const images = {};
for (const file of files) {
  const ext = path.extname(file).toLowerCase();
  const name = path.basename(file, path.extname(file));
  const bytes = await readFile(path.join(SOURCE_DIR, file));
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 10);

  const known = manifest.images?.[name];
  if (sameEndpoint && known?.hash === hash) {
    images[name] = known;
    console.log(`  unchanged  ${name}`);
    continue;
  }

  const uploaded = await upload(bytes, IMAGE_TYPES[ext], `${name}_${hash}${ext}`);
  images[name] = {
    path: uploaded.filePath,
    hash,
    width: uploaded.width,
    height: uploaded.height,
    placeholder: await placeholderFor(uploaded.filePath),
  };
  console.log(`  uploaded   ${name}  ${uploaded.width}×${uploaded.height}  ${(bytes.length / 1024).toFixed(0)} KB`);
}

// Videos are played as encoded (no ImageKit re-encoding), named after their
// content like the pictures, and downloaded once by the app to play from disk.
const videoFiles = await readdir(VIDEO_DIR)
  .then((all) => all.filter((file) => VIDEO_TYPES[path.extname(file).toLowerCase()]).sort())
  .catch(() => []);

const videos = {};
for (const file of videoFiles) {
  const ext = path.extname(file).toLowerCase();
  const name = path.basename(file, path.extname(file));
  const bytes = await readFile(path.join(VIDEO_DIR, file));
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 10);

  const known = manifest.videos?.[name];
  if (sameEndpoint && known?.hash === hash) {
    videos[name] = known;
    console.log(`  unchanged  video ${name}`);
    continue;
  }

  const uploaded = await upload(bytes, VIDEO_TYPES[ext], `${name}_${hash}${ext}`, VIDEO_FOLDER);
  videos[name] = { path: uploaded.filePath, hash, bytes: bytes.length };
  console.log(`  uploaded   video ${name}  ${(bytes.length / 1024).toFixed(0)} KB`);
}

/**
 * A folder managed on ImageKit, one picture per key, named after it:
 * "Guinea Pig.png" → "guinea-pig", the form the app looks it up in.
 */
async function listManaged(folder, known, label, placeholderTransform) {
  const entries = {};
  const files = (await listFolder(folder)).sort((a, b) => a.name.localeCompare(b.name));
  for (const file of files) {
    const key = path.basename(file.name, path.extname(file.name)).trim().toLowerCase().replace(/\s+/g, "-");
    const version = String(new Date(file.updatedAt).getTime());

    if (sameEndpoint && known?.[key]?.path === file.filePath && known[key].version === version) {
      entries[key] = known[key];
      console.log(`  unchanged  ${label} ${key}`);
      continue;
    }

    entries[key] = {
      path: file.filePath,
      version,
      width: file.width,
      height: file.height,
      placeholder: await placeholderFor(file.filePath, placeholderTransform),
    };
    console.log(`  listed     ${label} ${key}  ${file.width}×${file.height}`);
  }
  return entries;
}

const petAvatars = await listManaged(AVATAR_FOLDER, manifest.petAvatars, "avatar", AVATAR_PLACEHOLDER_TRANSFORM);
const careIllustrations = await listManaged(
  CARE_FOLDER,
  manifest.careIllustrations,
  "care",
  TRIMMED_PLACEHOLDER_TRANSFORM,
);

await writeFile(MANIFEST, `${JSON.stringify({ endpoint, images, videos, petAvatars, careIllustrations }, null, 2)}\n`);
console.log(
  `\n${files.length} pictures, ${videoFiles.length} videos, ${Object.keys(petAvatars).length} pet avatars and ` +
    `${Object.keys(careIllustrations).length} care illustrations in ${MANIFEST}`,
);
