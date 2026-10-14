/**
 * The few words and colours the native widgets hold themselves, for before the
 * app has written its snapshot (the widget picker, the set-up message), must be
 * the app's own: `widget` in src/i18n/messages and src/theme/palette.js.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { MESSAGES } from "@/i18n/messages";
import type { Language } from "@/server/language";
import palette from "@/theme/palette";

const ROOT = join(__dirname, "..", "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

const WORDS = ["dailyName", "dailyDescription", "nextName", "nextDescription", "setUp"] as const;
const ANDROID_NAMES: Record<(typeof WORDS)[number], string> = {
  dailyName: "daily_name",
  dailyDescription: "daily_description",
  nextName: "next_name",
  nextDescription: "next_description",
  setUp: "set_up",
};
const ANDROID_FOLDERS: Record<Language, string> = { en: "values", fr: "values-fr", ar: "values-ar" };

function androidStrings(folder: string): Map<string, string> {
  const xml = read(`modules/petto-widgets/android/src/main/res/${folder}/petto_widget_strings.xml`);
  const out = new Map<string, string>();
  for (const [, name, value] of xml.matchAll(/<string name="([^"]+)">([^<]*)<\/string>/g)) {
    out.set(name, value.replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<"));
  }
  return out;
}

describe("the widgets' own words", () => {
  for (const language of ["en", "fr", "ar"] as const) {
    it(`are the app's in ${language}, on Android`, () => {
      const strings = androidStrings(ANDROID_FOLDERS[language]);
      for (const word of WORDS) {
        assert.equal(strings.get(`petto_widget_${ANDROID_NAMES[word]}`), MESSAGES[language].widget[word], word);
      }
    });

    it(`are the app's in ${language}, on iOS`, () => {
      const swift = read("targets/petto-widget/WidgetStore.swift");
      const block = new RegExp(`static let ${language} = Words\\(([\\s\\S]*?)\\)\\n`).exec(swift)?.[1];
      assert.ok(block, `FallbackStrings.${language}`);
      for (const word of WORDS) {
        const value: string | undefined = new RegExp(`${word}: "((?:[^"\\\\]|\\\\.)*)"`).exec(block)?.[1];
        assert.equal(value, MESSAGES[language].widget[word], word);
      }
    });
  }
});

describe("the widgets' own colours", () => {
  const TOKENS = {
    background: "background",
    text_primary: "textPrimary",
    text_secondary: "textSecondary",
    primary: "primary",
    track: "track",
    outline: "outline",
  } as const;

  for (const [folder, scheme] of [
    ["values", "light"],
    ["values-night", "dark"],
  ] as const) {
    it(`are the palette's ${scheme} ones, on Android`, () => {
      const xml = read(`modules/petto-widgets/android/src/main/res/${folder}/petto_widget_colors.xml`);
      for (const [name, token] of Object.entries(TOKENS)) {
        const value = new RegExp(`<color name="petto_widget_${name}">([^<]+)</color>`).exec(xml)?.[1];
        assert.equal(value?.toLowerCase(), palette[scheme][token].toLowerCase(), name);
      }
    });
  }
});
