import AsyncStorage from "@react-native-async-storage/async-storage";
import { colorScheme } from "nativewind";
import { useSyncExternalStore } from "react";

// The appearance the user picked in Settings. "system" follows the device;
// "light" and "dark" override it for the whole app, native views included
// (NativeWind's colorScheme.set goes through Appearance.setColorScheme).
// AsyncStorage rather than SecureStore: it isn't secret.

export type AppearancePreference = "system" | "light" | "dark";

const STORAGE_KEY = "petto_appearance_v1";
const PREFERENCES: readonly AppearancePreference[] = ["system", "light", "dark"];

let current: AppearancePreference = "system";
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return current;
}

function isPreference(value: string | null): value is AppearancePreference {
  return PREFERENCES.includes(value as AppearancePreference);
}

/** Applies the saved preference. Runs once at launch, before the first screen shows. */
export async function restoreAppearancePreference(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (!isPreference(saved) || saved === current) return;
    current = saved;
    colorScheme.set(saved);
    emit();
  } catch {
    // Unreadable storage leaves the app following the device.
  }
}

export function setAppearancePreference(preference: AppearancePreference): void {
  if (preference === current) return;
  current = preference;
  colorScheme.set(preference);
  emit();
  AsyncStorage.setItem(STORAGE_KEY, preference).catch(() => {
    // Still applied for this session; it just won't survive a relaunch.
  });
}

/** For code outside a component, like the home screen widgets' sync. */
export function getAppearancePreference(): AppearancePreference {
  return current;
}

/** Calls `listener` whenever the preference changes; returns the unsubscribe. */
export function subscribeToAppearance(listener: () => void): () => void {
  return subscribe(listener);
}

export function useAppearancePreference(): AppearancePreference {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
