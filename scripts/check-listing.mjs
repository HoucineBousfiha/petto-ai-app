// Checks the App Store texts in docs/app-store-listing.md against Apple's limits.
//   node scripts/check-listing.mjs

import { readFileSync } from "node:fs";

const LIMITS = {
  Name: 30, Nom: 30, "الاسم": 30,
  Subtitle: 30, "Sous-titre": 30, "العنوان الفرعي": 30,
  "Promotional text": 170, "Texte promotionnel": 170, "النص الترويجي": 170,
  Keywords: 100, "Mots-clés": 100, "الكلمات المفتاحية": 100,
  Description: 4000, "الوصف": 4000,
};

const text = readFileSync(new URL("../docs/app-store-listing.md", import.meta.url), "utf8");
let failed = 0;
for (const block of text.split(/^## /m).slice(1)) {
  const language = block.split("\n")[0].trim();
  for (const section of block.split(/^### /m).slice(1)) {
    const [title, ...body] = section.split("\n");
    const limit = LIMITS[title.trim()];
    if (!limit) continue;
    const value = body.join("\n").replace(/\n---\s*$/, "").trim();
    const length = [...value].length;
    const ok = length <= limit;
    if (!ok) failed++;
    console.log(`${ok ? "✓" : "✗"} ${language} · ${title.trim()}: ${length}/${limit}`);
  }
}
process.exit(failed ? 1 : 0);
