import { router, type Href } from "expo-router";

/**
 * Turns a completed sign-in or sign-up into the session, then closes the email
 * screens: the welcome screen under them sees the session and opens the app.
 */
export async function finishAuth(resource: {
  finalize: () => Promise<{ error: unknown }>;
}): Promise<{ error: unknown }> {
  const { error } = await resource.finalize();
  if (!error) {
    if (router.canDismiss()) router.dismissAll();
    else router.replace("/");
  }
  return { error };
}

/**
 * Back to the previous screen, or to `fallback` when there's none: an email
 * screen can be the first one, after a reload on it or when a link opened it.
 */
export function goBackOr(fallback: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
