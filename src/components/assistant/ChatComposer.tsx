import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { useT } from "@/i18n";
import { READING_DIRECTION } from "@/i18n/direction";
import { useTheme } from "@/theme";

const HEIGHT = 54;

/** The message field at the bottom of the assistant chat, with its send button. */
export function ChatComposer({ onSend }: { onSend?: (text: string) => void }) {
  const { colors, shadows } = useTheme();
  const t = useT();
  const [draft, setDraft] = useState("");

  const send = () => {
    const text = draft.trim();
    if (!text || !onSend) return;
    onSend(text);
    setDraft("");
  };

  return (
    <View className="flex-row items-end gap-2.5">
      {/* Grows with the message, up to a few lines, then scrolls. */}
      <View
        className="flex-1 justify-center rounded-[27px] border border-line bg-field px-5"
        style={[{ minHeight: HEIGHT }, shadows.card]}
      >
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={t.assistant.messagePlaceholder}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={t.assistant.messagePlaceholder}
          multiline
          textAlignVertical="center"
          className="max-h-[120px] text-body text-text-primary"
          style={{ paddingTop: 14, paddingBottom: 14 }}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.assistant.send}
        onPress={send}
        className="items-center justify-center rounded-full bg-primary active:opacity-80"
        style={[{ width: HEIGHT, height: HEIGHT }, shadows.raised]}
      >
        {/* The plane flies along the reading direction. */}
        <Ionicons
          name="paper-plane"
          size={22}
          color={colors.onPrimary}
          style={{ transform: [{ scaleX: READING_DIRECTION }], marginStart: -2 }}
        />
      </Pressable>
    </View>
  );
}
