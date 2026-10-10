import { useCallback, useEffect, useRef, type Ref, type RefObject } from "react";
import { Keyboard, ScrollView, View, type ScrollViewProps } from "react-native";
import { TextInput } from "@/components/Text";

// Room kept between the field being typed in and the bottom of the form.
const FIELD_MARGIN = 16;

/**
 * A ScrollView for forms. When the keyboard comes up, the form gets shorter to
 * keep its buttons above it, which can hide the field being typed in; this
 * scrolls that field back into view.
 */
export function FormScrollView({
  ref,
  onScroll,
  onLayout,
  ...props
}: ScrollViewProps & { ref?: Ref<ScrollView> }) {
  const scrollRef = useRef<ScrollView>(null);
  const contentRef = useRef<View>(null);
  const offset = useRef(0);
  const visibleHeight = useRef(0);

  const revealFocusedField = useCallback(() => {
    const field = TextInput.State.currentlyFocusedInput();
    const content = contentRef.current;
    if (!field || !content) return;
    // Fails for a field outside this form, e.g. in a sheet open over it.
    field.measureLayout(
      content,
      (_x, top, _width, height) => {
        const bottom = top + height + FIELD_MARGIN;
        if (bottom <= offset.current + visibleHeight.current) return;
        // A field taller than the space left keeps its top in view.
        const y = Math.min(bottom - visibleHeight.current, top - FIELD_MARGIN);
        scrollRef.current?.scrollTo({ y, animated: true });
      },
      () => {},
    );
  }, []);

  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () => {
      // A frame later, once the form has finished making room.
      requestAnimationFrame(revealFocusedField);
    });
    return () => shown.remove();
  }, [revealFocusedField]);

  return (
    <ScrollView
      ref={(node) => {
        scrollRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      }}
      // Typed without the null every ref starts as.
      innerViewRef={contentRef as RefObject<View>}
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={16}
      {...props}
      onScroll={(e) => {
        offset.current = e.nativeEvent.contentOffset.y;
        onScroll?.(e);
      }}
      onLayout={(e) => {
        const height = e.nativeEvent.layout.height;
        const shrank = height < visibleHeight.current;
        visibleHeight.current = height;
        // On iOS the form gets shorter as the keyboard starts to rise.
        if (shrank) revealFocusedField();
        onLayout?.(e);
      }}
    />
  );
}
