import { Ionicons } from "@expo/vector-icons";
import { requireOptionalNativeModule } from "expo";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, View } from "react-native";
import { MAX_FONT_SCALE, Text } from "@/components/Text";
import Animated, {
  Easing,
  FadeIn,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { BottomSheet } from "./BottomSheet";
import { PrimaryButton } from "./PrimaryButton";
import { ChoicePill, FieldLabel, SheetFooter, SheetHeader } from "./sheet";
import { getLanguage, getT, useT } from "@/i18n";
import type { Language } from "@/server/language";
import { useTheme, withAlpha } from "@/theme";

// The phone's recognizer needs the language up front; it can't guess it.
const SPEECH_LOCALES: Record<Language, string> = { en: "en-US", fr: "fr-FR", ar: "ar-SA" };
// Each language under its own name, as language pickers show them.
const LANGUAGE_CHOICES: { value: Language; label: string }[] = [
  { value: "en", label: "English" },
  { value: "fr", label: "Français" },
  { value: "ar", label: "العربية" },
];

type SpeechModule = typeof import("expo-speech-recognition");
type Phase = "idle" | "listening" | "polishing";

/**
 * Speaking instead of typing: the phone's own speech recognition shows the
 * words live as the owner talks, then `onSubmit` takes them (describing a pet,
 * the AI tidies them into the box). `copy` rewords the sheet for another use.
 * The native module loads lazily, so a build without it explains itself
 * instead of crashing.
 */
export function VoiceInputSheet({
  visible,
  onClose,
  onSubmit,
  copy,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (transcript: string, spokenLanguage: Language) => Promise<void>;
  copy?: { title: string; subtitle: string; example: string };
}) {
  const { colors } = useTheme();
  const t = useT();
  const [language, setLanguage] = useState<Language>(getLanguage());
  const [phase, setPhase] = useState<Phase>("idle");
  const [committed, setCommitted] = useState("");
  const [interim, setInterim] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const speechRef = useRef<SpeechModule | null>(null);
  const finishingRef = useRef(false);
  const textRef = useRef({ committed: "", interim: "" });
  const volume = useSharedValue(0);

  const transcript = `${committed} ${interim}`.trim();

  const reset = useCallback(() => {
    setPhase("idle");
    setCommitted("");
    setInterim("");
    setMessage(null);
    textRef.current = { committed: "", interim: "" };
    finishingRef.current = false;
  }, []);

  const finish = useCallback(async () => {
    const text = `${textRef.current.committed} ${textRef.current.interim}`.trim();
    if (!text) {
      finishingRef.current = false;
      setPhase("idle");
      setMessage(getT().addPet.voice.noSpeech);
      return;
    }
    setPhase("polishing");
    await onSubmit(text, language);
    reset();
    onClose();
  }, [language, onClose, onSubmit, reset]);

  // The listeners below live as long as the sheet is open; these keep them on the latest callbacks.
  const finishRef = useRef(finish);
  const onCloseRef = useRef(onClose);
  const startRef = useRef<(lang: Language) => Promise<void>>(async () => {});
  const languageRef = useRef(language);
  useEffect(() => {
    finishRef.current = finish;
    onCloseRef.current = onClose;
    languageRef.current = language;
  }, [finish, onClose, language]);

  // Listens to the recognizer while the sheet is open.
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const subs: { remove: () => void }[] = [];

    (async () => {
      // A build made before voice input lacks the native module. Ask first:
      // importing the library without it throws while loading, which Metro
      // reports as a crash even when caught.
      if (!requireOptionalNativeModule("ExpoSpeechRecognition")) {
        const tt = getT();
        Alert.alert(tt.addPet.voice.needsUpdateTitle, tt.addPet.voice.needsUpdateBody);
        onCloseRef.current();
        return;
      }
      const speech: SpeechModule = await import("expo-speech-recognition");
      if (cancelled) return;
      speechRef.current = speech;
      const mod = speech.ExpoSpeechRecognitionModule;

      subs.push(
        mod.addListener("result", (event) => {
          const said = event.results[0]?.transcript ?? "";
          if (event.isFinal) {
            const next = `${textRef.current.committed} ${said}`.trim();
            textRef.current = { committed: next, interim: "" };
            setCommitted(next);
            setInterim("");
          } else {
            textRef.current.interim = said;
            setInterim(said);
          }
        }),
        mod.addListener("volumechange", (event) => {
          // -2 to 10, anything below 0 is silence.
          volume.value = withSpring(Math.max(0, Math.min(1, event.value / 10)), { damping: 18 });
        }),
        mod.addListener("error", (event) => {
          const tt = getT();
          if (event.error === "aborted") return;
          if (event.error === "no-speech" || event.error === "speech-timeout") {
            setMessage(tt.addPet.voice.noSpeech);
          } else if (event.error === "language-not-supported") {
            setMessage(tt.addPet.voice.languageNotSupported);
          } else if (event.error === "not-allowed" || event.error === "service-not-allowed") {
            setMessage(tt.addPet.voice.permissionBody);
          } else {
            console.warn("[voice] Speech recognition error:", event.error, event.message);
            setMessage(tt.addPet.voice.failed);
          }
        }),
        mod.addListener("end", () => {
          volume.value = withTiming(0, { duration: 200 });
          if (finishingRef.current) void finishRef.current();
          else setPhase((p) => (p === "listening" ? "idle" : p));
        }),
      );

      // Tapping the mic is asking to talk: the system's microphone prompt
      // shows the first time, then it starts listening straight away.
      if (!cancelled) void startRef.current(languageRef.current);
    })();

    return () => {
      cancelled = true;
      subs.forEach((sub) => sub.remove());
      speechRef.current?.ExpoSpeechRecognitionModule.abort();
    };
  }, [visible, volume]);

  const startListening = useCallback(
    async (lang: Language) => {
      const speech = speechRef.current;
      if (!speech) return;
      const mod = speech.ExpoSpeechRecognitionModule;
      const before = await mod.getPermissionsAsync();
      // The first time, this shows the system's microphone and speech prompt.
      const permission = before.granted || !before.canAskAgain ? before : await mod.requestPermissionsAsync();
      if (!permission.granted) {
        const tt = getT();
        if (before.canAskAgain) {
          // Just refused in the system prompt: say why, without a second pop-up.
          setMessage(tt.addPet.voice.permissionBody);
        } else {
          // Refused before: only Settings can turn it back on.
          Alert.alert(tt.addPet.voice.permissionTitle, tt.addPet.voice.permissionBody, [
            { text: tt.common.cancel, style: "cancel" },
            { text: tt.addPet.voice.openSettings, onPress: () => Linking.openSettings() },
          ]);
        }
        return;
      }
      setMessage(null);
      setPhase("listening");
      mod.start({
        lang: SPEECH_LOCALES[lang],
        interimResults: true,
        continuous: true,
        addsPunctuation: true,
        iosTaskHint: "dictation",
        volumeChangeEventOptions: { enabled: true, intervalMillis: 100 },
      });
    },
    [],
  );

  useEffect(() => {
    startRef.current = startListening;
  }, [startListening]);

  const toggleMic = () => {
    if (phase === "listening") speechRef.current?.ExpoSpeechRecognitionModule.stop();
    else void startListening(language);
  };

  const done = () => {
    if (phase === "listening") {
      // The last words arrive with "end"; finish() runs then.
      finishingRef.current = true;
      speechRef.current?.ExpoSpeechRecognitionModule.stop();
    } else {
      void finish();
    }
  };

  const pickLanguage = (lang: Language) => {
    setLanguage(lang);
    if (phase === "listening") {
      // Restart in the new language, keeping what's been heard.
      speechRef.current?.ExpoSpeechRecognitionModule.abort();
      setTimeout(() => void startListening(lang), 250);
    }
  };

  const close = () => {
    speechRef.current?.ExpoSpeechRecognitionModule.abort();
    reset();
    onClose();
  };

  const status =
    phase === "polishing"
      ? t.addPet.voice.polishing
      : phase === "listening"
        ? t.addPet.voice.listening
        : transcript
          ? t.addPet.voice.paused
          : t.addPet.voice.tapToStart;

  return (
    <BottomSheet visible={visible} onClose={close} surface="cream">
      <SheetHeader
        title={copy?.title ?? t.addPet.voice.title}
        subtitle={copy?.subtitle ?? t.addPet.voice.subtitle}
        onClose={close}
      />

      <View className="px-4">
        <FieldLabel>{t.addPet.voice.language}</FieldLabel>
        <View className="flex-row gap-2">
          {LANGUAGE_CHOICES.map(({ value, label }) => (
            <ChoicePill
              key={value}
              label={label}
              selected={language === value}
              onPress={() => phase !== "polishing" && pickLanguage(value)}
            />
          ))}
        </View>

        <View className="items-center pb-2 pt-6">
          <MicOrb phase={phase} volume={volume} onPress={toggleMic} label={t.addPet.voice.micLabel(phase === "listening")} />
          <Text
            accessibilityLiveRegion="polite"
            className={`mt-4 text-[14px] font-semibold ${phase === "idle" ? "text-text-secondary" : "text-primary"}`}
          >
            {status}
          </Text>
          {message && (
            <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} entering={FadeIn.duration(200)} className="mt-1 px-4 text-center text-[12px] text-error">
              {message}
            </Animated.Text>
          )}
        </View>

        {/* What's been heard so far; the words still being worked out are paler. */}
        <View className="mt-2 h-[120px] rounded-input border border-line bg-field px-3.5 py-3">
          <ScrollView showsVerticalScrollIndicator={false}>
            {transcript ? (
              <Text
                className="text-[16px] leading-6 text-text-primary"
                style={{ writingDirection: language === "ar" ? "rtl" : "ltr" }}
              >
                {committed}
                {committed && interim ? " " : ""}
                <Text style={{ color: withAlpha(colors.textPrimary, 0.5) }}>{interim}</Text>
              </Text>
            ) : (
              <Text className="text-[15px] italic leading-6 text-text-muted">{copy?.example ?? t.addPet.voice.example}</Text>
            )}
          </ScrollView>
        </View>
      </View>

      <SheetFooter>
        <PrimaryButton
          label={t.common.done}
          icon="checkmark"
          onPress={done}
          loading={phase === "polishing"}
          disabled={!transcript && phase !== "listening"}
          className="flex-1"
        />
      </SheetFooter>
    </BottomSheet>
  );
}

/** The mic: a solid circle with rings that breathe while listening and swell with the voice. */
function MicOrb({
  phase,
  volume,
  onPress,
  label,
}: {
  phase: Phase;
  volume: ReturnType<typeof useSharedValue<number>>;
  onPress: () => void;
  label: string;
}) {
  const { colors } = useTheme();
  const breath = useSharedValue(0);
  const listening = phase === "listening";

  useEffect(() => {
    if (phase === "idle") {
      cancelAnimation(breath);
      breath.value = withTiming(0, { duration: 250 });
    } else {
      breath.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.sin) }), -1, true);
    }
    return () => cancelAnimation(breath);
  }, [phase, breath]);

  const outer = useAnimatedStyle(() => ({
    opacity: 0.12 + 0.18 * volume.value,
    transform: [{ scale: 1 + 0.12 * breath.value + 0.35 * volume.value }],
  }));
  const inner = useAnimatedStyle(() => ({
    opacity: 0.22 + 0.2 * volume.value,
    transform: [{ scale: 1 + 0.06 * breath.value + 0.18 * volume.value }],
  }));

  return (
    <View className="h-[150px] w-[150px] items-center justify-center">
      <Animated.View className="absolute h-[150px] w-[150px] rounded-full bg-primary" style={outer} />
      <Animated.View className="absolute h-[118px] w-[118px] rounded-full bg-primary" style={inner} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        disabled={phase === "polishing"}
        className="h-[88px] w-[88px] items-center justify-center rounded-full bg-primary active:opacity-85"
        style={{ boxShadow: `0px 6px 18px ${withAlpha(colors.primary, 0.4)}` }}
      >
        <Ionicons
          name={phase === "polishing" ? "sparkles" : listening ? "stop" : "mic"}
          size={listening ? 30 : 36}
          color={colors.onPrimary}
        />
      </Pressable>
    </View>
  );
}
