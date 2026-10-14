import { requireOptionalNativeModule } from "expo";

type PettoWidgetsModule = {
  /**
   * The widgets' folder as a file:// URL, ending in "/": the iOS App Group's
   * container, or the app's files on Android. Pictures go in its "images/".
   * Null when iOS can't open the App Group (a build without its entitlement).
   */
  directory: string | null;
  /** Saves what the widgets show (written whole, never half) and redraws them. */
  setSnapshot(json: string): void;
  /** The ticks made on the widgets and not yet taken in, as saved. */
  readTaps(): { name: string; json: string }[];
  /** Removes taken-in ticks by file name, and redraws the widgets. */
  removeTaps(names: string[]): void;
  /** Fires when a widget is ticked while the app is running, so it's taken in at once. */
  addListener(event: "onWidgetTap", listener: () => void): { remove(): void };
};

/** iOS and Android; null on web and in a build made before the widgets were added. */
export default requireOptionalNativeModule<PettoWidgetsModule>("PettoWidgets");
