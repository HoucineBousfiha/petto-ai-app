import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Text } from "@/components/Text";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { getBlurPlaceholder, getOptimizedImageUrl } from "@/utils/imagekit";

// A reply types itself out at about 65 characters a second, and never takes
// longer than about four seconds, however long it is.
const TYPE_STEP_MS = 30;
const MAX_STEPS = 135;
// A photo in the chat, square, sharp at 3x.
const PHOTO_SIZE = 220;

/** `text`, typing itself out from the start; `onTyped` once it's all there. */
function TypedText({ text, onTyped }: { text: string; onTyped?: () => void }) {
  // By character, so an emoji isn't cut in half along the way.
  const [chars] = useState(() => Array.from(text));
  const [shown, setShown] = useState(0);
  const onTypedRef = useRef(onTyped);
  useEffect(() => {
    onTypedRef.current = onTyped;
  }, [onTyped]);

  useEffect(() => {
    const perStep = Math.max(2, Math.ceil(chars.length / MAX_STEPS));
    let count = 0;
    const timer = setInterval(() => {
      count = Math.min(chars.length, count + perStep);
      setShown(count);
      if (count >= chars.length) {
        clearInterval(timer);
        onTypedRef.current?.();
      }
    }, TYPE_STEP_MS);
    return () => clearInterval(timer);
  }, [chars]);

  return (
    <Text
      // Screen readers get the whole reply, not each step of it.
      accessibilityLabel={text}
      className="text-left text-[16px] leading-[23px] text-text-primary"
    >
      {chars.slice(0, shown).join("")}
    </Text>
  );
}

/**
 * One message in the assistant chat. The owner's sit at the end edge on the
 * brand colour, the assistant's at the start edge on a card; each has a
 * tighter bottom corner on its own side, which flips with the layout in Arabic.
 * `text-left` starts the lines at the reading edge: React Native swaps it to
 * the right in Arabic, where the default would follow the device's language.
 * A reply that just arrived `typing` types itself out. An owner's message can
 * carry a photo (`imageUrl`, or the phone's copy while it sends), above its text.
 */
export function ChatBubble({
  from,
  children,
  imageUrl,
  typing = false,
  onTyped,
}: {
  from: "owner" | "assistant";
  children: string;
  imageUrl?: string | null;
  typing?: boolean;
  onTyped?: () => void;
}) {
  const { shadows } = useTheme();
  const t = useT();
  if (from === "owner") {
    const remote = !!imageUrl && /^https?:/.test(imageUrl);
    return (
      <View className="max-w-[80%] items-end gap-1.5 self-end">
        {imageUrl && (
          <Image
            source={{
              uri: remote ? getOptimizedImageUrl(imageUrl, { width: PHOTO_SIZE * 3 }) : imageUrl,
            }}
            placeholder={remote ? getBlurPlaceholder(imageUrl) : undefined}
            accessibilityLabel={t.assistant.sentPhoto}
            contentFit="cover"
            transition={150}
            className="rounded-[22px] rounded-ee-[6px] border border-card-line"
            style={{ width: PHOTO_SIZE, height: PHOTO_SIZE }}
          />
        )}
        {children ? (
          <View className="rounded-[22px] rounded-ee-[6px] bg-primary px-[18px] py-3">
            <Text selectable className="text-left text-[16px] leading-[23px] text-on-primary">
              {children}
            </Text>
          </View>
        ) : null}
      </View>
    );
  }
  return (
    <View
      className="max-w-[85%] self-start rounded-[22px] rounded-es-[6px] border border-card-line bg-card px-[18px] py-3"
      style={shadows.card}
    >
      {typing ? (
        <TypedText text={children} onTyped={onTyped} />
      ) : (
        <Text selectable className="text-left text-[16px] leading-[23px] text-text-primary">
          {children}
        </Text>
      )}
    </View>
  );
}
