import { requestCareFocus } from "@/hooks/use-care-focus";
import { requestPetSwitcher } from "@/hooks/use-pet-switcher-request";
import { parseWidgetLink } from "@/widgets/links";

/**
 * Links coming into the app. The home screen widgets' links (src/widgets/links.ts)
 * become the screen they name: Home ("/", which sends a signed-out owner to
 * sign in), Home with its pet switcher open, Home on one activity, or the
 * assistant. Anything else goes through unchanged. Runs before the app's
 * screens, also when the link launched the app; it must never throw.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const link = parseWidgetLink(path);
    if (!link) return path;
    switch (link.kind) {
      case "home":
        return "/";
      case "pets":
        requestPetSwitcher();
        return "/";
      case "assistant":
        return "/assistant";
      case "task":
        requestCareFocus({
          petId: link.petId,
          planId: link.planId,
          occurrenceDate: link.date,
          occurrenceTime: link.time,
        });
        return "/";
    }
  } catch {
    return "/";
  }
}
