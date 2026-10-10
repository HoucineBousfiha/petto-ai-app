import { useAuth } from "@clerk/expo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { onlineManager } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";
import { useApi } from "./use-api";
import { useLanguage, type Language } from "@/i18n";
import { userKey } from "@/offline/user-storage";

type SavedLocale = { timezone: string; language: Language };

let inFlight: Promise<void> | null = null;

async function readSaved(key: string): Promise<SavedLocale | null> {
  try {
    return JSON.parse((await AsyncStorage.getItem(key)) ?? "null") as SavedLocale | null;
  } catch {
    return null;
  }
}

/**
 * Keeps the owner's time zone and language on the server in line with this
 * device, whether or not they allowed notifications: the server works out
 * their dates in that zone and words reminders in that language. Sent only
 * when they differ from what this device last saved for the owner.
 */
export function useOwnerLocale() {
  const { apiFetch } = useApi();
  const { userId } = useAuth();
  const language = useLanguage();

  useEffect(() => {
    if (!userId) return;
    const key = userKey(userId, "saved-locale");

    const sync = () => {
      if (inFlight) return;
      inFlight = (async () => {
        const wanted: SavedLocale = { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, language };
        const saved = await readSaved(key);
        if (saved?.timezone === wanted.timezone && saved.language === wanted.language) return;
        await apiFetch("/api/me", { method: "PATCH", body: JSON.stringify(wanted) });
        await AsyncStorage.setItem(key, JSON.stringify(wanted)).catch(() => {});
      })()
        // Offline or a server hiccup: tried again on the next foreground or reconnect.
        .catch(() => {})
        .finally(() => {
          inFlight = null;
        });
    };

    sync();
    // A trip abroad moves the zone; coming back online sends what couldn't be sent.
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") sync();
    });
    const offOnline = onlineManager.subscribe((online) => {
      if (online) sync();
    });
    return () => {
      appState.remove();
      offOnline();
    };
  }, [userId, language, apiFetch]);
}
