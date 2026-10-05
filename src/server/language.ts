// The languages PETTO speaks. Shared by the server (which words reminders,
// suggestions and AI output in the owner's language) and the app (which picks
// one in Settings). Keep it free of server-only imports.

export const LANGUAGES = ["en", "fr", "ar"] as const;

export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = "en";

/** The request header the app sends its language in. */
export const LANGUAGE_HEADER = "X-Petto-Language";

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}

/** "fr-CA" or "fr_CA" → "fr"; null for a language PETTO doesn't speak. */
export function toLanguage(tag: string | null | undefined): Language | null {
  const code = tag?.split(/[-_]/)[0]?.toLowerCase();
  return isLanguage(code) ? code : null;
}

/** Each language's name in English, for telling the AI which to write in. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  en: "English",
  fr: "French",
  ar: "Modern Standard Arabic",
};

/** Arabic is written, and laid out, right to left. */
export function isRTLLanguage(language: Language): boolean {
  return language === "ar";
}
