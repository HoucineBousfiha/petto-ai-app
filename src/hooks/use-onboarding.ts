import { useAuth } from "@clerk/expo";
import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useState } from "react";

const KEY_PREFIX = "petto_onboarding_v1_";

// Read once per account, so every screen asking after the first knows at once:
// the tabs check it before they show, and Home doesn't wait on it again.
const completedByUser = new Map<string, boolean>();

export function useOnboarding() {
  const { userId } = useAuth();
  // Bumped when the flag is read or changed, to show it.
  const [, setVersion] = useState(0);
  const isCompleted = userId ? (completedByUser.get(userId) ?? null) : null;

  useEffect(() => {
    if (!userId || completedByUser.has(userId)) return;
    let cancelled = false;
    SecureStore.getItemAsync(`${KEY_PREFIX}${userId}`).then((value) => {
      completedByUser.set(userId, value === "completed");
      if (!cancelled) setVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const complete = useCallback(async () => {
    if (!userId) return;
    await SecureStore.setItemAsync(`${KEY_PREFIX}${userId}`, "completed");
    completedByUser.set(userId, true);
    setVersion((v) => v + 1);
  }, [userId]);

  return { isCompleted, complete };
}
