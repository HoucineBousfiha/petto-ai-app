import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, TextInput, View } from "react-native";
import { ImageSourceSheet } from "@/components/ImageSourceSheet";
import { VoiceInputSheet } from "@/components/VoiceInputSheet";
import type { OwnerMessageDraft } from "@/hooks/use-assistant-chat";
import { useImagePicker } from "@/hooks/use-image-picker";
import { getT, useT } from "@/i18n";
import { READING_DIRECTION } from "@/i18n/direction";
import { useTheme } from "@/theme";

const HEIGHT = 54;
const THUMB = 64;
// The chat's photos, apart from the pets' own.
const PHOTO_FOLDER = "/assistant";

/** A photo attached to the next message: uploading until it has its `url`. */
type AttachedPhoto = { uri: string; url: string | null };

/**
 * The message field at the bottom of the assistant chat. A photo button sits
 * in the field; the round button is a mic while there's nothing to send (what's
 * said lands in the field to check) and the send button once there is.
 * The field empties as the message goes; if it can't be sent, it all comes back.
 * `waiting` holds the next message: the assistant is still answering, or
 * today's allowance is used.
 */
export function ChatComposer({
  petName,
  onSend,
  waiting = false,
}: {
  petName: string;
  onSend: (message: OwnerMessageDraft) => Promise<boolean>;
  waiting?: boolean;
}) {
  const { colors, shadows, backdrop } = useTheme();
  const t = useT();
  const imagePicker = useImagePicker();
  const [draft, setDraft] = useState("");
  const [photo, setPhoto] = useState<AttachedPhoto | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  // Which photo is attached right now, for an upload that finishes later.
  const attachedRef = useRef<string | null>(null);
  const attachPhoto = (next: AttachedPhoto | null) => {
    attachedRef.current = next?.uri ?? null;
    setPhoto(next);
  };

  const hasText = draft.trim().length > 0;
  const uploading = !!photo && !photo.url;
  const showMic = !hasText && !photo;

  const attach = () =>
    imagePicker.showImageSourcePicker(async (source) => {
      const uri = await imagePicker.pickImage(source, { crop: false });
      if (!uri) return;
      attachPhoto({ uri, url: null });
      try {
        const { url } = await imagePicker.uploadImage(uri, PHOTO_FOLDER);
        if (attachedRef.current === uri) attachPhoto({ uri, url });
      } catch {
        // A photo removed meanwhile fails quietly.
        if (attachedRef.current !== uri) return;
        attachPhoto(null);
        const t = getT();
        Alert.alert(t.photo.uploadFailed, t.photo.uploadFailedBody);
      }
    });

  const send = async () => {
    const text = draft.trim();
    if ((!text && !photo) || waiting || uploading) return;
    const sending = photo;
    setDraft("");
    attachPhoto(null);
    const sent = await onSend({
      text,
      imageUrl: sending?.url ?? null,
      localImageUri: sending?.uri ?? null,
    });
    if (!sent) {
      setDraft((current) => current || text);
      if (sending && !attachedRef.current) attachPhoto(sending);
    }
  };

  /** What was said joins anything already typed. */
  const addSpoken = async (transcript: string) => {
    setDraft((current) => (current.trim() ? `${current.trimEnd()} ${transcript}` : transcript));
  };

  return (
    <View>
      {photo && (
        <View className="mb-2.5 self-start">
          <Image
            source={{ uri: photo.uri }}
            accessibilityLabel={t.assistant.sentPhoto}
            contentFit="cover"
            className="rounded-2xl border border-card-line"
            style={{ width: THUMB, height: THUMB }}
          />
          {uploading && (
            <View
              className="absolute inset-0 items-center justify-center rounded-2xl"
              style={{ backgroundColor: backdrop }}
            >
              <ActivityIndicator size="small" color={colors.onPrimary} />
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.assistant.removePhoto}
            onPress={() => attachPhoto(null)}
            hitSlop={8}
            // right flips to the left in Arabic, the photo's end corner either way.
            className="absolute -right-2 -top-2 h-6 w-6 items-center justify-center rounded-full border border-card-line bg-card active:opacity-70"
            style={shadows.card}
          >
            <Ionicons name="close" size={14} color={colors.textPrimary} />
          </Pressable>
        </View>
      )}

      <View className="flex-row items-end gap-2.5">
        {/* Grows with the message, up to a few lines, then scrolls. */}
        <View
          className="flex-1 flex-row items-end rounded-[27px] border border-line bg-field pl-1.5 pr-5"
          style={[{ minHeight: HEIGHT }, shadows.card]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.assistant.attachPhoto}
            onPress={attach}
            className="items-center justify-center active:opacity-60"
            style={{ width: 42, height: HEIGHT - 2 }}
          >
            <Ionicons name="image-outline" size={23} color={colors.textSecondary} />
          </Pressable>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={t.assistant.messagePlaceholder}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel={t.assistant.messagePlaceholder}
            multiline
            maxLength={2000}
            textAlignVertical="center"
            className="max-h-[120px] flex-1 text-body text-text-primary"
            style={{ paddingTop: 14, paddingBottom: 14 }}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={showMic ? t.assistant.speak : t.assistant.send}
          accessibilityState={{ disabled: waiting || uploading }}
          onPress={showMic ? () => setVoiceOpen(true) : send}
          disabled={waiting || uploading}
          className="items-center justify-center rounded-full bg-primary active:opacity-80"
          style={[
            { width: HEIGHT, height: HEIGHT, opacity: waiting || uploading ? 0.55 : 1 },
            shadows.raised,
          ]}
        >
          {showMic ? (
            <Ionicons name="mic" size={24} color={colors.onPrimary} />
          ) : (
            // The plane flies along the reading direction.
            <Ionicons
              name="paper-plane"
              size={22}
              color={colors.onPrimary}
              style={{ transform: [{ scaleX: READING_DIRECTION }], marginStart: -2 }}
            />
          )}
        </Pressable>
      </View>

      <ImageSourceSheet
        visible={imagePicker.sourcePickerVisible}
        onClose={imagePicker.hideSourcePicker}
        onSelect={imagePicker.handleSourceSelected}
        subtitle={t.assistant.photoHint}
      />
      <VoiceInputSheet
        visible={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        onSubmit={addSpoken}
        copy={{
          title: t.assistant.voiceTitle,
          subtitle: t.assistant.voiceSubtitle(petName),
          example: t.assistant.voiceExample(petName),
        }}
      />
    </View>
  );
}
