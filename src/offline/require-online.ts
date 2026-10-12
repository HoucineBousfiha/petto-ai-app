import { onlineManager } from "@tanstack/react-query";
import { getT } from "@/i18n";
import { toast } from "@/utils/toast";

/**
 * For what only works online (adding or editing pets and care, chat, documents,
 * settings): true when there's a connection; offline, says so calmly and returns
 * false, so the action doesn't start and fail halfway.
 */
export function requireOnline(): boolean {
  if (onlineManager.isOnline()) return true;
  // One id, so tapping several actions offline shows the note once.
  toast.warning(getT().toast.offline, { id: "offline" });
  return false;
}
