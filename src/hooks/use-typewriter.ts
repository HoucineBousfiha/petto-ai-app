import { useCallback, useEffect, useRef, useState } from "react";

// The AI's text types itself into the box over about a second and a half.
const TYPE_STEP_MS = 30;
const TYPE_STEPS = 45;

/**
 * Types `text` into the description between `before` and `after`, a few
 * characters at a time, so the AI's words appear as if written. `writing`
 * is true until it's done.
 */
export function useTypewriter(onChange: (text: string) => void) {
  const [writing, setWriting] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => () => clearInterval(timerRef.current), []);

  const typeInto = useCallback(
    (before: string, text: string, after: string) => {
      clearInterval(timerRef.current);
      setWriting(true);
      const perStep = Math.max(1, Math.ceil(text.length / TYPE_STEPS));
      let shown = 0;
      onChange(before + after);
      timerRef.current = setInterval(() => {
        shown = Math.min(shown + perStep, text.length);
        onChange(before + text.slice(0, shown) + after);
        if (shown >= text.length) {
          clearInterval(timerRef.current);
          setWriting(false);
        }
      }, TYPE_STEP_MS);
    },
    [onChange],
  );

  return { writing, typeInto };
}
