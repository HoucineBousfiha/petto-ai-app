import { getT } from "@/i18n";
import { requireOptionalNativeModule } from "expo";
import Constants from "expo-constants";
import { Alert, Linking, Platform } from "react-native";

/**
 * PETTO's store listing, from app.json: `ios.appStoreUrl` and `android.playStoreUrl`.
 * The iOS one only exists once the app has an App Store Connect record, so it's
 * added then (https://apps.apple.com/app/id<number>).
 */
function writeReviewUrls(): string[] {
  if (Platform.OS === "ios") {
    const appStoreUrl = Constants.expoConfig?.ios?.appStoreUrl;
    const appId = appStoreUrl?.match(/id(\d+)/)?.[1];
    if (!appId) return [];
    return [
      `itms-apps://apps.apple.com/app/id${appId}?action=write-review`,
      `https://apps.apple.com/app/id${appId}?action=write-review`,
    ];
  }
  if (Platform.OS === "android") {
    const playStoreUrl = Constants.expoConfig?.android?.playStoreUrl;
    const packageName = playStoreUrl?.match(/[?&]id=([\w.]+)/)?.[1];
    if (!packageName) return [];
    return [
      `market://details?id=${packageName}&showAllReviews=true`,
      `https://play.google.com/store/apps/details?id=${packageName}&showAllReviews=true`,
    ];
  }
  return [];
}

/**
 * The menu's "Rate Petto": opens PETTO's page in the App Store or Play Store,
 * ready to write a review.
 *
 * A button goes to the store rather than the system's in-app rating prompt: Apple
 * and Google both say that prompt isn't for buttons, and it may silently not show
 * once it's been seen a few times. The prompt is only the fallback for when the
 * store page isn't set yet (iOS before its App Store record exists).
 */
export async function rateApp(): Promise<void> {
  for (const url of writeReviewUrls()) {
    try {
      await Linking.openURL(url);
      return;
    } catch {
      // No store app on this device (e.g. a simulator): try the web page next.
    }
  }

  // Loaded only when its native half is in this build: a build made before it was
  // added throws while loading it, and in development that's a red screen even if caught.
  if (requireOptionalNativeModule("ExpoStoreReview")) {
    try {
      const StoreReview = await import("expo-store-review");
      if (await StoreReview.isAvailableAsync()) {
        await StoreReview.requestReview();
        return;
      }
    } catch {
      // The prompt failed: say so below.
    }
  }

  const t = getT();
  Alert.alert(t.menu.rateUnavailableTitle, t.menu.rateUnavailableMessage);
}
