import { useNavigation } from "expo-router";
import { useEffect, type RefObject } from "react";

type Scrollable = {
  scrollTo?: (options: { x?: number; y?: number; animated?: boolean }) => void;
  scrollToOffset?: (options: { offset: number; animated?: boolean }) => void;
};

/**
 * Tapping the tab of the screen already showing glides its list back to the top.
 * iOS native tabs do this by themselves; Android's custom bar (and any iOS tab
 * whose list native code can't find) gets it here. Tapping another tab only
 * switches, as before.
 */
export function useScrollToTopOnTabPress(ref: RefObject<Scrollable | null>) {
  const navigation = useNavigation();

  useEffect(() => {
    // The tabs navigator sends each tab's press to that tab's own screen.
    // @ts-expect-error tabPress belongs to the tab navigators' event maps, not the generic one.
    return navigation.addListener("tabPress", () => {
      // Pressed from another tab, this screen isn't focused yet: it only switches.
      if (!navigation.isFocused()) return;
      const list = ref.current;
      if (!list) return;
      if (list.scrollToOffset) list.scrollToOffset({ offset: 0, animated: true });
      else list.scrollTo?.({ y: 0, animated: true });
    });
  }, [navigation, ref]);
}
