import { Ionicons } from "@expo/vector-icons";
import { useRef } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ANDROID_TAB_BAR_RADIUS } from "@/components/AndroidTabBar";
import { ChatBubble } from "@/components/assistant/ChatBubble";
import { ChatComposer } from "@/components/assistant/ChatComposer";
import { ReminderSuggestionCard } from "@/components/assistant/ReminderSuggestionCard";
import { ScreenBackground } from "@/components/ScreenBackground";
import { TabTransitionView } from "@/components/TabTransitionView";
import { useActivePet } from "@/hooks/use-active-pet";
import { useKeyboardShown } from "@/hooks/use-keyboard-shown";
import { usePets } from "@/hooks/use-pets";
import { useT } from "@/i18n";
import { useTheme, withAlpha } from "@/theme";

// The composer sits just above the tab bar. On Android the screen runs under
// the custom bar's rounded top edge; on iOS it runs under the whole bar.
const COMPOSER_BOTTOM = Platform.OS === "android" ? ANDROID_TAB_BAR_RADIUS + 10 : 92;
// On iOS the keyboard covers the tab bar, so the composer only keeps this gap above it.
const KEYBOARD_GAP = 10;
// How far past the header and the composer the doodles fade back in.
const EDGE_FADE = 28;

// The sample reminder in the conversation below: 9 PM.
const SAMPLE_HOUR = 21;

/**
 * Fades the doodles out behind the header or the composer, so they sit on a
 * calm surface; messages fade into it as they scroll by. Put it first inside
 * the bar: it covers the bar and reaches EDGE_FADE past it, toward the messages.
 */
function EdgeFade({ edge }: { edge: "top" | "bottom" }) {
  const { colors } = useTheme();
  const clear = withAlpha(colors.backgroundWarm, 0);
  const calm = withAlpha(colors.backgroundWarm, 0.92);
  // Clear where it meets the messages, calm a little way inside the bar.
  const backgroundImage = `linear-gradient(to ${edge}, ${clear}, ${calm} ${EDGE_FADE + 20}px)`;
  return (
    <View
      pointerEvents="none"
      className="absolute inset-x-0"
      style={
        edge === "top"
          ? { top: 0, bottom: -EDGE_FADE, experimental_backgroundImage: backgroundImage }
          : { bottom: 0, top: -EDGE_FADE, experimental_backgroundImage: backgroundImage }
      }
    />
  );
}

// A static preview of the assistant chat with sample messages, until the
// assistant is wired up. Only the pet's name is live.
export default function AssistantScreen() {
  const { pets } = usePets();
  const { activePetId } = useActivePet();
  const { colors } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const keyboardShown = useKeyboardShown();
  const scrollRef = useRef<ScrollView>(null);

  const currentPet =
    pets.find((p) => p.id === activePetId) ?? pets[pets.length - 1] ?? null;

  const scrollToLatest = () => scrollRef.current?.scrollToEnd({ animated: false });

  if (!currentPet) {
    return (
      <ScreenBackground pattern="doodles" className="items-center justify-center">
        <ActivityIndicator size="large" color={colors.primary} />
      </ScreenBackground>
    );
  }

  const name = currentPet.name;
  const reminderTime = t.dates.time(SAMPLE_HOUR, 0);

  return (
    <ScreenBackground pattern="doodles">
      <TabTransitionView tabName="assistant">
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {/* Above the messages, so its fade falls over them; it runs up under the status bar. */}
          <View
            className="z-10 flex-row items-center px-5 pb-1"
            style={{ paddingTop: insets.top + 8 }}
          >
            <EdgeFade edge="top" />
            {/* text-left is the reading edge: React Native swaps it to the right in Arabic. */}
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              // A long name shrinks the title a little before it's cut short.
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              className="flex-1 text-left text-h1 font-bold text-text-primary"
            >
              {t.assistant.title(name)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.common.moreOptions}
              hitSlop={6}
              // The dots line up with the end of the messages, not the button's edge.
              className="-mr-2 ml-2 h-10 w-10 items-center justify-center rounded-full active:opacity-60"
            >
              <Ionicons name="ellipsis-vertical" size={22} color={colors.textPrimary} />
            </Pressable>
          </View>

          <ScrollView
            ref={scrollRef}
            className="flex-1"
            contentContainerClassName="gap-3.5 px-5"
            // Clear of both fades when scrolled to either end.
            contentContainerStyle={{ paddingTop: EDGE_FADE, paddingBottom: EDGE_FADE }}
            showsVerticalScrollIndicator={false}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            // The latest message stays in view as the keyboard shortens the list.
            onLayout={scrollToLatest}
            onContentSizeChange={scrollToLatest}
          >
            <ChatBubble from="owner">{t.assistant.sampleQuestion(name)}</ChatBubble>
            <ChatBubble from="assistant">
              {t.assistant.sampleAnswer(name, reminderTime)}
            </ChatBubble>
            <ReminderSuggestionCard
              type="medication"
              detail={`${t.care.types.medication} · ${t.assistant.everyDayAt(reminderTime)}`}
              confirmLabel={t.assistant.addToCare(name)}
              onConfirm={() => {}}
              onDismiss={() => {}}
            />
          </ScrollView>

          <View
            className="px-5 pt-2"
            style={{
              paddingBottom:
                Platform.OS === "ios" && keyboardShown ? KEYBOARD_GAP : COMPOSER_BOTTOM,
            }}
          >
            <EdgeFade edge="bottom" />
            <ChatComposer />
            <Text className="mt-2.5 text-center text-caption text-text-secondary">
              {t.assistant.disclaimer}
            </Text>
          </View>
        </KeyboardAvoidingView>
      </TabTransitionView>
    </ScreenBackground>
  );
}
