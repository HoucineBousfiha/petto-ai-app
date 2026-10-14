import { useAuth } from "@clerk/expo";
import { useIsRestoring } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";
import PettoWidgets from "../../modules/petto-widgets";
import { useActivePet } from "@/hooks/use-active-pet";
import { subscribeToLanguage } from "@/i18n";
import { careQueue } from "@/offline/care-queue";
import { queryClient } from "@/offline/query-client";
import { subscribeToAppearance } from "@/theme/appearance";
import { scheduleWidgetRefresh, setWidgetSource, takeInTapsFromWidgets } from "./sync";

/** The cached data the widgets are drawn from. */
const WIDGET_QUERIES = new Set(["pets", "occurrences"]);

/**
 * Keeps the home screen widgets showing the app's pet and day (see `sync.ts`),
 * and takes in what was ticked on them. Renders nothing. Inside
 * UserDataProvider and ActivePetProvider, whose data it waits for, so a
 * launch never shows the widgets an empty or half-loaded day. After an
 * account switch they show a skeleton meanwhile (see `sync.ts`).
 */
export function WidgetSync() {
  const { isLoaded, userId } = useAuth();
  const restoring = useIsRestoring();
  const { activePetId, restored } = useActivePet();
  const owner = userId ?? null;
  const settling = !!owner && (restoring || !restored);
  const ready = isLoaded && !settling;

  // Told at once, even while the account's data is read back: switching
  // account puts a skeleton on the widgets until the new one's day is in.
  useEffect(() => {
    if (!PettoWidgets || !isLoaded) return;
    setWidgetSource({ userId: owner, activePetId, settling });
  }, [isLoaded, owner, activePetId, settling]);

  // Ticks made while the app was closed, then any made while it runs.
  useEffect(() => {
    if (!PettoWidgets || !ready || !owner) return;
    void takeInTapsFromWidgets();
    const tapped = PettoWidgets.addListener("onWidgetTap", () => void takeInTapsFromWidgets());
    const appState = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void takeInTapsFromWidgets();
      // A new 48 hours for the widgets, and a new day if it changed.
      scheduleWidgetRefresh();
    });
    return () => {
      tapped.remove();
      appState.remove();
    };
  }, [ready, owner]);

  useEffect(() => {
    if (!PettoWidgets) return;
    const offCache = queryClient.getQueryCache().subscribe((event) => {
      if (event.type === "updated" || event.type === "added" || event.type === "removed") {
        if (WIDGET_QUERIES.has(String(event.query.queryKey[0]))) scheduleWidgetRefresh();
      }
    });
    const offQueue = careQueue.subscribe(scheduleWidgetRefresh);
    const offLanguage = subscribeToLanguage(scheduleWidgetRefresh);
    const offAppearance = subscribeToAppearance(scheduleWidgetRefresh);
    return () => {
      offCache();
      offQueue();
      offLanguage();
      offAppearance();
    };
  }, []);

  return null;
}
