import AsyncStorage from "@react-native-async-storage/async-storage";
import { reloadAppAsync } from "expo";
import type * as Localization from "expo-localization";
import { useSyncExternalStore } from "react";
import { I18nManager, Platform } from "react-native";
import {
  DEFAULT_LANGUAGE,
  isLanguage,
  isRTLLanguage,
  toLanguage,
  type Language,
} from "@/server/language";
import { MESSAGES, type Messages } from "./messages";

// The language PETTO speaks. The first time the app opens, it takes the
// device's language (the first of its preferred languages that PETTO speaks,
// else English) and keeps it: from then on only Settings changes it, whatever
// the device does. AsyncStorage rather than SecureStore: it isn't secret.
//
// English and French switch in place. Arabic also flips the layout to right to
// left, which React Native only applies at launch, so switching to or from it
// restarts the app.

export type { Language, Messages };

const STORAGE_KEY = "petto_language_v1";
// Written just before a restart that applies a direction. Where the direction
// can't be changed (Expo Go resets it on every launch), the launch after the
// restart finds this and gives up instead of restarting again and again.
const DIRECTION_RESTART_KEY = "petto_direction_restart_v1";
const RESTART_GRACE_MS = 15_000;

/**
 * expo-localization, or null in a build from before it was added. An
 * over-the-air update can reach those builds (the runtime version follows the
 * SDK), and importing a missing native module would crash the app at launch.
 */
function loadLocalization(): typeof Localization | null {
  try {
    // A static import would throw before anything could catch it.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("expo-localization");
  } catch {
    return null;
  }
}

/**
 * The first of the device's preferred languages that PETTO speaks, English if
 * none; null when this build can't ask the device (see loadLocalization).
 */
function deviceLanguage(): Language | null {
  const localization = loadLocalization();
  if (!localization) return null;
  for (const locale of localization.getLocales()) {
    const language = toLanguage(locale.languageTag);
    if (language) return language;
  }
  return DEFAULT_LANGUAGE;
}

const detected = deviceLanguage();
let current: Language = detected ?? DEFAULT_LANGUAGE;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** Calls `listener` whenever the language changes; returns the unsubscribe. */
export function subscribeToLanguage(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return current;
}

/** Whether picking `language` restarts the app, to lay it out in the other direction. */
export function languageNeedsRestart(language: Language): boolean {
  return Platform.OS !== "web" && isRTLLanguage(language) !== I18nManager.isRTL;
}

/** Saves the direction `language` reads in, for the next launch. */
function setDirectionFor(language: Language) {
  if (Platform.OS === "web") return;
  const rtl = isRTLLanguage(language);
  // Both: allowRTL alone would still follow an Arabic device into RTL.
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
}

async function restart(): Promise<void> {
  await AsyncStorage.setItem(DIRECTION_RESTART_KEY, String(Date.now())).catch(() => {});
  await reloadAppAsync("Switching the layout direction for the language");
}

/**
 * Applies the saved language, or on the first launch saves the device's.
 * Runs once at launch, before the first screen shows. Resolves to true when
 * the app is restarting to lay itself out in the language's direction, so the
 * splash screen can stay up.
 */
export async function restoreLanguagePreference(): Promise<boolean> {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (isLanguage(saved)) {
      if (saved !== current) {
        current = saved;
        emit();
      }
    } else if (detected) {
      // The first launch: keep the device's language from now on. A build that
      // can't tell what it is saves nothing, rather than English by mistake.
      await AsyncStorage.setItem(STORAGE_KEY, detected);
    }
  } catch {
    // Unreadable storage leaves the app in the device's language.
  }

  // Usually already right: an Arabic device opens right to left by itself. It
  // isn't after a build that couldn't read the device's language, or one that
  // didn't yet list Arabic as a language the app has.
  const needsRestart = languageNeedsRestart(current);
  setDirectionFor(current);
  if (!needsRestart) return false;
  try {
    const restartedAt = Number(await AsyncStorage.getItem(DIRECTION_RESTART_KEY));
    if (Date.now() - restartedAt < RESTART_GRACE_MS) return false;
    await restart();
    return true;
  } catch {
    return false;
  }
}

/**
 * Switches the app's language and saves it. To or from Arabic, this restarts
 * the app: ask the owner first (see `languageNeedsRestart`).
 */
export async function setLanguage(language: Language): Promise<void> {
  if (language === current) return;
  const needsRestart = languageNeedsRestart(language);
  current = language;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, language);
  } catch {
    // Still applied for this session; it just won't survive a relaunch.
  }
  if (needsRestart) {
    setDirectionFor(language);
    try {
      await restart();
      return;
    } catch {
      // Shown in the old direction until the next launch.
    }
  }
  emit();
}

export function useLanguage(): Language {
  return useSyncExternalStore(subscribeToLanguage, getSnapshot, getSnapshot);
}

/** The current language's messages; the component re-renders when it changes. */
export function useT(): Messages {
  return MESSAGES[useLanguage()];
}

/** For code outside a component, like an alert raised in a callback. */
export function getT(): Messages {
  return MESSAGES[current];
}

export function getLanguage(): Language {
  return current;
}
