import { onlineManager } from "@tanstack/react-query";
import { Alert } from "react-native";
import { getT } from "@/i18n";

/**
 * For what only works online (adding or editing pets and care, chat, documents,
 * settings): true when there's a connection; offline, says so calmly and returns
 * false, so the action doesn't start and fail halfway.
 */
export function requireOnline(): boolean {
  if (onlineManager.isOnline()) return true;
  const t = getT();
  Alert.alert(t.offline.needsConnectionTitle, t.offline.needsConnectionBody);
  return false;
}
