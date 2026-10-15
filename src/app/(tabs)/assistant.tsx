import { Ionicons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { Text } from "@/components/Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ANDROID_TAB_BAR_RADIUS } from "@/components/AndroidTabBar";
import { AssistantMenu } from "@/components/assistant/AssistantMenu";
import { ChatBubble } from "@/components/assistant/ChatBubble";
import { ChatComposer } from "@/components/assistant/ChatComposer";
import { JumpToReplyPill } from "@/components/assistant/JumpToReplyPill";
import { OfferedActivities } from "@/components/assistant/OfferedActivities";
import { OfferedHealthEntries } from "@/components/assistant/OfferedHealthEntries";
import { HealthReportCard } from "@/components/assistant/HealthReportCard";
import { ScrollToTopButton } from "@/components/assistant/ScrollToTopButton";
import { TypingIndicator } from "@/components/assistant/TypingIndicator";
import { ScreenBackground } from "@/components/ScreenBackground";
import { TabTransitionView } from "@/components/TabTransitionView";
import { PettoLoader } from "@/components/PettoLoader";
import { pickActivePet, useActivePet } from "@/hooks/use-active-pet";
import { useAssistantChat, type OwnerMessageDraft } from "@/hooks/use-assistant-chat";
import { useAssistantUsage } from "@/hooks/use-assistant-usage";
import { PlusOfferCard } from "@/components/assistant/PlusOfferCard";
import { PLAN_LIMITS } from "@/server/plan/limits";
import { openPaywall } from "@/utils/paywall";
import { useKeyboardShown } from "@/hooks/use-keyboard-shown";
import { usePets } from "@/hooks/use-pets";
import { useIsOnline } from "@/offline/network";
import { requireOnline } from "@/offline/require-online";
import { useT } from "@/i18n";
import type { AssistantMessage } from "@/server/assistant/types";
import { useTheme, withAlpha } from "@/theme";
import { CONTENT_COLUMN } from "@/theme/layout";

// The composer sits just above the tab bar. On Android the screen runs under
// the custom bar's rounded top edge; on iOS it runs under the whole bar.
const COMPOSER_BOTTOM = Platform.OS === "android" ? ANDROID_TAB_BAR_RADIUS + 10 : 92;
// On iOS the keyboard covers the tab bar, so the composer only keeps this gap above it.
const KEYBOARD_GAP = 10;
// How far past the header and the composer the doodles fade back in.
const EDGE_FADE = 28;
// The back-to-top button shows while scrolling up, once this far from the top.
const TOP_BUTTON_AFTER = 300;
// Scrolls smaller than this don't count as a change of direction.
const SCROLL_JITTER = 4;
// Within this of the end, the chat counts as at the latest message and follows new ones.
const AT_BOTTOM = 48;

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
          ? {
              top: 0,
              bottom: -EDGE_FADE,
              experimental_backgroundImage: backgroundImage,
            }
          : {
              bottom: 0,
              top: -EDGE_FADE,
              experimental_backgroundImage: backgroundImage,
            }
      }
    />
  );
}

/** A reply that couldn't be written, with a way to ask again. */
function FailedReply({ onRetry }: { onRetry: () => void }) {
  const { shadows } = useTheme();
  const t = useT();
  return (
    <View
      className="max-w-[85%] self-start rounded-[22px] rounded-es-[6px] border border-card-line bg-card px-[18px] py-3"
      style={shadows.card}
    >
      <Text className="text-left text-[16px] leading-[23px] text-text-secondary">
        {t.assistant.replyFailed}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        hitSlop={8}
        className="mt-1.5 self-start active:opacity-60"
      >
        <Text className="text-[15px] font-semibold text-primary">{t.common.tryAgain}</Text>
      </Pressable>
    </View>
  );
}

/** Questions the owner can tap to start an empty chat. */
function Starters({ name, onPick }: { name: string; onPick: (text: string) => void }) {
  const t = useT();
  return (
    <View className="items-end gap-2">
      {t.assistant.starters(name).map((text) => (
        <Pressable
          key={text}
          accessibilityRole="button"
          onPress={() => onPick(text)}
          className="max-w-[85%] rounded-full border border-primary/30 bg-primary/10 px-4 py-2.5 active:opacity-70"
        >
          <Text className="text-left text-[15px] text-text-primary">{text}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// The assistant chat about the selected pet: it knows the pet's profile and
// care, answers as a vet would, and can offer care activities to add.
export default function AssistantScreen() {
  const { pets } = usePets();
  const { activePetId } = useActivePet();
  const { colors } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const keyboardShown = useKeyboardShown();
  const scrollRef = useRef<ScrollView>(null);

  const currentPet = pickActivePet(pets, activePetId);
  const chat = useAssistantChat(currentPet?.id ?? null);
  const { usage } = useAssistantUsage();
  const online = useIsOnline();
  const [menuOpen, setMenuOpen] = useState(false);

  // At the latest message the chat follows what's new (a reply typing itself
  // out, the keyboard opening); scrolled up, it stays where the owner is reading.
  // Only the owner's own scrolling moves it away, not the app's.
  const [showTopButton, setShowTopButton] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const atBottomRef = useRef(true);
  const ownerScrollingRef = useRef(false);
  // Set by sending, so the next new content glides into view instead of jumping.
  const glideNextRef = useRef(false);

  const markAtBottom = (value: boolean) => {
    atBottomRef.current = value;
    setAtBottom(value);
  };

  /** Scrolls to the latest message on the app's behalf. */
  const goToLatest = (animated: boolean) => {
    ownerScrollingRef.current = false;
    markAtBottom(true);
    setShowTopButton(false);
    scrollRef.current?.scrollToEnd({ animated });
  };

  const followLatest = () => {
    if (!atBottomRef.current) return;
    const animated = glideNextRef.current;
    glideNextRef.current = false;
    goToLatest(animated);
  };

  /** Sends and glides down to the message, from wherever the owner was. */
  const sendAndFollow = (message: OwnerMessageDraft) => {
    // The chat is online-only; the draft stays in the field.
    if (!requireOnline()) return Promise.resolve(false);
    glideNextRef.current = true;
    markAtBottom(true);
    return chat.send(message);
  };

  // Scrolling up through the conversation offers a way straight to its start;
  // scrolling down (or a new message) puts it away.
  const lastScrollY = useRef(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const y = contentOffset.y;
    const nearEnd = contentSize.height - (y + layoutMeasurement.height) < AT_BOTTOM;
    if (nearEnd) {
      if (!atBottomRef.current) markAtBottom(true);
    } else if (ownerScrollingRef.current && atBottomRef.current) {
      markAtBottom(false);
    }

    const moved = y - lastScrollY.current;
    if (Math.abs(moved) < SCROLL_JITTER) return;
    lastScrollY.current = y;
    if (ownerScrollingRef.current) setShowTopButton(y > TOP_BUTTON_AFTER && moved < 0);
  };
  const scrollToTop = () => {
    ownerScrollingRef.current = false;
    setShowTopButton(false);
    markAtBottom(false);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  if (!currentPet) {
    return <PettoLoader />;
  }

  const name = currentPet.name;
  const waiting = chat.messages.some((m) => m.role === "assistant" && m.status === "pending");
  // The assistant is still answering: its reply is on its way or typing itself out.
  const replying = waiting || chat.fresh.size > 0;

  const confirmClear = () =>
    requireOnline() &&
    Alert.alert(t.assistant.clearChatTitle, t.assistant.clearChatBody(name), [
      { text: t.common.cancel, style: "cancel" },
      {
        text: t.common.clear,
        style: "destructive",
        onPress: () => {
          setMenuOpen(false);
          void chat.clear();
        },
      },
    ]);

  const toggleMenu = () => {
    Keyboard.dismiss();
    setMenuOpen((open) => !open);
  };

  // Today's allowance is used: the field waits for tomorrow.
  const limitReached = usage?.remaining === 0;

  const renderMessage = (message: AssistantMessage) => {
    if (message.role === "owner") {
      return (
        <ChatBubble key={message.id} from="owner" imageUrl={message.imageUrl}>
          {message.content}
        </ChatBubble>
      );
    }
    if (message.status === "pending") return <TypingIndicator key={message.id} />;
    if (message.status === "failed") {
      return <FailedReply key={message.id} onRetry={() => void chat.retry(message.id)} />;
    }
    const typing = chat.fresh.has(message.id);
    return (
      <View key={message.id} className="gap-3.5">
        <ChatBubble from="assistant" typing={typing} onTyped={() => chat.markShown(message.id)}>
          {message.content}
        </ChatBubble>
        {/* The cards wait for the reply to finish typing. */}
        {!typing && message.activities.length > 0 && (
          <OfferedActivities
            activities={message.activities}
            petName={name}
            animateIn={chat.revealed.has(message.id)}
            onAnswer={async (ids, action) => {
              if (requireOnline()) await chat.answerActivities(message.id, ids, action);
            }}
          />
        )}
        {!typing && message.healthReport && <HealthReportCard pet={{ id: currentPet.id, name }} />}
        {!typing && message.plusOffer && <PlusOfferCard />}
        {!typing && (message.healthEntries?.length ?? 0) > 0 && (
          <OfferedHealthEntries
            entries={message.healthEntries}
            petName={name}
            onAnswer={async (ids, action) => {
              if (requireOnline()) await chat.answerHealthEntries(message.id, ids, action);
            }}
          />
        )}
      </View>
    );
  };

  const empty = chat.messages.length === 0;

  return (
    <ScreenBackground pattern="doodles" fullWidth>
      <TabTransitionView tabName="assistant">
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {/* Above the messages, so its fade falls over them; it runs up under the status bar. */}
          <View className="z-10" style={{ paddingTop: insets.top + 8 }}>
            <EdgeFade edge="top" />
            <View className={`flex-row items-center px-5 pb-1 ${CONTENT_COLUMN}`}>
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
                accessibilityState={{ expanded: menuOpen }}
                onPress={toggleMenu}
                hitSlop={6}
                // The dots line up with the end of the messages, not the button's edge.
                className="-mr-2 ml-2 h-10 w-10 items-center justify-center rounded-full active:opacity-60"
              >
                <Ionicons name="ellipsis-vertical" size={22} color={colors.textPrimary} />
              </Pressable>
            </View>
          </View>

          {/* Over the header's fade while the menu dims the conversation. */}
          <View className="flex-1" style={{ zIndex: menuOpen ? 20 : 0 }}>
            <ScrollView
              ref={scrollRef}
              className="flex-1"
              contentContainerClassName={`gap-3.5 px-5 ${CONTENT_COLUMN}`}
              // Clear of both fades when scrolled to either end.
              contentContainerStyle={{
                paddingTop: EDGE_FADE,
                paddingBottom: EDGE_FADE,
              }}
              showsVerticalScrollIndicator={false}
              keyboardDismissMode="interactive"
              keyboardShouldPersistTaps="handled"
              // The latest message stays in view as the keyboard shortens the list.
              onLayout={followLatest}
              onContentSizeChange={followLatest}
              onScroll={onScroll}
              onScrollBeginDrag={() => {
                ownerScrollingRef.current = true;
              }}
              scrollEventThrottle={32}
            >
              {empty && chat.loading ? (
                <ActivityIndicator className="mt-10" color={colors.primary} />
              ) : empty && chat.error ? (
                <View className="mt-10 items-center gap-3">
                  <Text className="text-center text-body text-text-secondary">
                    {online ? t.assistant.loadFailed : t.offline.assistantOffline}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void chat.reload()}
                    hitSlop={8}
                    className="active:opacity-60"
                  >
                    <Text className="text-[15px] font-semibold text-primary">
                      {t.common.tryAgain}
                    </Text>
                  </Pressable>
                </View>
              ) : empty ? (
                <>
                  <ChatBubble from="assistant">{t.assistant.welcome(name)}</ChatBubble>
                  <Starters name={name} onPick={(text) => void sendAndFollow({ text })} />
                </>
              ) : (
                chat.messages.map(renderMessage)
              )}
            </ScrollView>
            {/* Clear of the composer's fade, which reaches up over the messages. */}
            <ScrollToTopButton visible={showTopButton} bottom={EDGE_FADE} onPress={scrollToTop} />
            <JumpToReplyPill
              visible={replying && !atBottom && !menuOpen}
              bottom={EDGE_FADE}
              onPress={() => goToLatest(true)}
            />
            <AssistantMenu
              visible={menuOpen}
              usage={usage}
              canClear={!empty}
              onClear={confirmClear}
              onClose={() => setMenuOpen(false)}
            />
          </View>

          <View
            className="pt-2"
            style={{
              paddingBottom:
                Platform.OS === "ios" && keyboardShown ? KEYBOARD_GAP : COMPOSER_BOTTOM,
            }}
          >
            <EdgeFade edge="bottom" />
            <View className={`px-5 ${CONTENT_COLUMN}`}>
              <ChatComposer petName={name} onSend={sendAndFollow} waiting={waiting || limitReached} />
              {online && limitReached && usage?.plan === "free" ? (
                // Free's messages for today are used: a calm way to more, never an error.
                <Pressable
                  accessibilityRole="button"
                  accessibilityHint={t.plus.seePlus}
                  onPress={() => openPaywall("assistantMessagesPerDay")}
                  className="mt-1 min-h-[44px] justify-center active:opacity-70"
                >
                  <Text className="text-center text-caption font-semibold text-primary">
                    {t.plus.assistantLimitNote(PLAN_LIMITS.plus.assistantMessagesPerDay)}
                  </Text>
                </Pressable>
              ) : (
                <Text
                  className={`mt-2.5 text-center text-caption ${limitReached ? "font-semibold text-primary" : "text-text-secondary"}`}
                >
                  {!online
                    ? t.offline.assistantOffline
                    : limitReached
                      ? t.assistant.limitNote
                      : t.assistant.disclaimer}
                </Text>
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </TabTransitionView>
    </ScreenBackground>
  );
}
