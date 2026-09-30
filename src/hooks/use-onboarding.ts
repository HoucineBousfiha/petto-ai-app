import { useAuth } from "@clerk/expo";
import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useState } from "react";

const KEY_PREFIX = "petto_onboarding_v1_";

export function useOnboarding() {
  const { userId } = useAuth();
  const [isCompleted, setIsCompleted] = useState<boolean | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    SecureStore.getItemAsync(`${KEY_PREFIX}${userId}`).then((value) => {
      if (!cancelled) setIsCompleted(value === "completed");
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const complete = useCallback(async () => {
    if (!userId) return;
    await SecureStore.setItemAsync(`${KEY_PREFIX}${userId}`, "completed");
    setIsCompleted(true);
  }, [userId]);

  return { isCompleted, complete };
}
