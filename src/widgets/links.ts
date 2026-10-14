/**
 * The widgets' links (`WIDGET_LINKS` in snapshot.ts): petto://widget/home,
 * /pets, /assistant and /task?petId=…&planId=…&date=…&time=…. Each opens a screen the
 * app already has, through Expo Router (`+native-intent.tsx`), signed-in
 * screens behind the usual sign-in redirects.
 */

export type WidgetLink =
  | { kind: "home" }
  | { kind: "pets" }
  | { kind: "assistant" }
  | { kind: "task"; petId: string; planId: string; date: string; time: string };

/** A widget's link, from a full URL or the path the system hands over; null for any other. */
export function parseWidgetLink(path: string): WidgetLink | null {
  // "petto://widget/home", "/widget/home" or "widget/home", with or without a query.
  const match = /^(?:[a-z][a-z0-9+.-]*:\/\/)?\/?widget\/([a-z]+)\/?(?:\?(.*))?$/i.exec(path.trim());
  if (!match) return null;
  const [, kind, query = ""] = match;
  if (kind === "home" || kind === "pets" || kind === "assistant") return { kind };
  if (kind !== "task") return null;

  const params = new Map<string, string>();
  for (const pair of query.split("&")) {
    const [k, v = ""] = pair.split("=");
    try {
      params.set(decodeURIComponent(k), decodeURIComponent(v));
    } catch {
      return null;
    }
  }
  const petId = params.get("petId") ?? "";
  const planId = params.get("planId") ?? "";
  const date = params.get("date") ?? "";
  const time = params.get("time") ?? "";
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(petId) || !uuid.test(planId) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
    // An activity it can't name: Home still opens.
    return { kind: "home" };
  }
  return { kind: "task", petId, planId, date, time };
}
