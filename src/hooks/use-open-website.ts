import * as WebBrowser from "expo-web-browser";
import { Linking } from "react-native";
import { getLanguage } from "@/i18n";
import { useTheme } from "@/theme";

/** PETTO's website, built from legal/ in this repo. */
const WEBSITE_URL = "https://www.petto.workers.dev";

export type WebsitePage = "terms" | "privacy" | "help" | "contact" | "about";

/**
 * Opens a page of PETTO's website in the in-app browser, in the app's language
 * (/fr/terms/, /ar/terms/) and its light or dark appearance (?theme=dark).
 */
export function useOpenWebsitePage(): (page: WebsitePage) => void {
  const { colors, scheme } = useTheme();

  return (page) => {
    const language = getLanguage();
    const prefix = language === "en" ? "" : `/${language}`;
    const url = `${WEBSITE_URL}${prefix}/${page}/?theme=${scheme}`;
    WebBrowser.openBrowserAsync(url, {
      controlsColor: colors.primary,
      toolbarColor: colors.background,
      dismissButtonStyle: "close",
    }).catch((err: Error) => {
      // No in-app browser available: hand the page to the system browser instead.
      console.warn("[website] In-app browser failed:", err.message);
      void Linking.openURL(url);
    });
  };
}
