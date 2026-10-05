import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";

// iOS reports the keyboard as it starts to rise, so a layout can change along with it.
const SHOW = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
const HIDE = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

/** Whether the keyboard is up, e.g. to tuck a decoration away while the owner types. */
export function useKeyboardShown() {
  // Not Keyboard.isVisible(): a sheet dismisses the keyboard as it opens, and its
  // content could mount after that hide was reported, then stay stuck on "shown".
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(SHOW, () => setShown(true));
    const hide = Keyboard.addListener(HIDE, () => setShown(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return shown;
}
