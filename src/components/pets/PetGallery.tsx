import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useEffect, useRef } from "react";
import { Dimensions, Pressable, View } from "react-native";
import { Text } from "@/components/Text";
import Animated, {
  Extrapolation,
  FadeIn,
  FadeOut,
  interpolate,
  LinearTransition,
  runOnJS,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  type AnimatedRef,
  type SharedValue,
} from "react-native-reanimated";
import { PetAvatarImage } from "@/components/AppImage";
import type { Pet } from "@/hooks/use-pets";
import { useT } from "@/i18n";
import { offsetFromStart } from "@/i18n/direction";
import { ON_PHOTO, useTheme, withAlpha } from "@/theme";
import { CONTENT_MAX_WIDTH, useContentWidth } from "@/theme/layout";
import { PET_PORTRAITS, usePetArt } from "@/theme/pet-art";
import { getBlurPlaceholder, getPetImageUrl } from "@/utils/imagekit";
import { formatPetDetails } from "@/utils/pet-details";

// My Pets' gallery: one tall portrait card per pet in a snapping carousel,
// ending with a card to add another. Side cards sit a little smaller and
// fainter, so the centred pet is the one the panel below is about.

// The carousel spans the content column: the screen on a phone, less on an iPad.
const CARD_WIDTH = Math.min(
  Math.round(Math.min(Dimensions.get("window").width, CONTENT_MAX_WIDTH) * 0.72),
  320,
);
const CARD_HEIGHT = Math.round(CARD_WIDTH * 1.22);
const CARD_GAP = 14;
/** One swipe moves the carousel this far. */
const STEP = CARD_WIDTH + CARD_GAP;
const CARD_RADIUS = 32;

/** Centres the focused card in a carousel `viewport` wide, leaving its neighbours peeking in. */
function sideInset(viewport: number) {
  return (viewport - CARD_WIDTH) / 2 - CARD_GAP / 2;
}

/** Where card `index` sits as the carousel scrolls: right of centre, centred, left. */
function rangeFor(index: number) {
  return [(index - 1) * STEP, index * STEP, (index + 1) * STEP];
}

/** How far the carousel scrolls from its first card to its last. */
function maxScroll(cardCount: number) {
  "worklet";
  return Math.max(0, (cardCount - 1) * STEP);
}

/**
 * Scrolls the carousel so card `index` of `cardCount` (the add card included)
 * is centred. `viewport` is the carousel's width: useContentWidth().
 */
export function scrollToCard(
  ref: AnimatedRef<Animated.ScrollView>,
  index: number,
  cardCount: number,
  viewport: number,
  animated = true,
) {
  // The content is the cards plus an inset either side that adds up to one
  // viewport less one card, so the viewport-less width is the last card's offset.
  const x = offsetFromStart(index * STEP, maxScroll(cardCount) + viewport, viewport);
  ref.current?.scrollTo({ x, animated });
}

/* ──────────────────────────────────────────────────────────────
   Carousel
   ────────────────────────────────────────────────────────────── */

export function PetCarousel({
  pets,
  activePetId,
  focusedIndex,
  initialIndex,
  scrollX,
  scrollRef,
  onFocusChange,
  onOpenPet,
  onAddPet,
}: {
  pets: Pet[];
  activePetId: string | null;
  focusedIndex: number;
  /** The card to start on, e.g. the active pet. */
  initialIndex: number;
  scrollX: SharedValue<number>;
  scrollRef: AnimatedRef<Animated.ScrollView>;
  /** The card now in the centre; `pets.length` is the add card. */
  onFocusChange: (index: number) => void;
  onOpenPet: (pet: Pet) => void;
  onAddPet: () => void;
}) {
  const placed = useRef(false);
  const cardCount = pets.length + 1;
  const viewport = useContentWidth();

  // A resized window (iPad multitasking) keeps the same card centred.
  const placedViewport = useRef(viewport);
  useEffect(() => {
    if (!placed.current || placedViewport.current === viewport) return;
    placedViewport.current = viewport;
    scrollToCard(scrollRef, focusedIndex, cardCount, viewport, false);
  }, [viewport, scrollRef, focusedIndex, cardCount]);

  // Measured from the first card, which is at the right in Arabic.
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollX.set(
      offsetFromStart(event.contentOffset.x, event.contentSize.width, event.layoutMeasurement.width),
    );
  });

  // The centre card changes mid-swipe, so the panel below follows the finger.
  useAnimatedReaction(
    () => Math.round(scrollX.get() / STEP),
    (index, previous) => {
      if (index !== previous) runOnJS(onFocusChange)(index);
    },
  );

  // A tapped side card comes to the centre; a centred one opens.
  const pressCard = (index: number, open: () => void) => {
    if (index === focusedIndex) open();
    else scrollToCard(scrollRef, index, cardCount, viewport);
  };

  return (
    <Animated.ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={STEP}
      decelerationRate="fast"
      disableIntervalMomentum
      onScroll={onScroll}
      scrollEventThrottle={16}
      // Room for the cards' shadow.
      contentContainerStyle={{ paddingHorizontal: sideInset(viewport), paddingTop: 8, paddingBottom: 24 }}
      onLayout={() => {
        if (placed.current) return;
        placed.current = true;
        scrollToCard(scrollRef, initialIndex, cardCount, viewport, false);
        scrollX.set(initialIndex * STEP);
      }}
    >
      {pets.map((pet, index) => (
        <CarouselCard key={pet.id} index={index} scrollX={scrollX}>
          <PortraitCard
            pet={pet}
            active={pet.id === activePetId}
            focused={index === focusedIndex}
            onPress={() => pressCard(index, () => onOpenPet(pet))}
          />
        </CarouselCard>
      ))}
      <CarouselCard index={pets.length} scrollX={scrollX}>
        <AddPetCard
          focused={focusedIndex === pets.length}
          onPress={() => pressCard(pets.length, onAddPet)}
        />
      </CarouselCard>
    </Animated.ScrollView>
  );
}

/** How long the cards take to close the gap a deleted pet leaves. */
export const CARD_SLIDE_MS = 320;

/** Shrinks and fades a card a little as it leaves the centre. */
function CarouselCard({
  index,
  scrollX,
  children,
}: {
  index: number;
  scrollX: SharedValue<number>;
  children: React.ReactNode;
}) {
  const range = rangeFor(index);
  const style = useAnimatedStyle(() => {
    const x = scrollX.get();
    return {
      opacity: interpolate(x, range, [0.6, 1, 0.6], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(x, range, [0.92, 1, 0.92], Extrapolation.CLAMP) }],
    };
  });
  // A deleted pet's card fades away while the next one slides into its place.
  // The layout animation sits on its own view so it can't fight the scroll-driven transform.
  return (
    <Animated.View
      exiting={FadeOut.duration(200)}
      layout={LinearTransition.duration(CARD_SLIDE_MS)}
      style={{ width: CARD_WIDTH, height: CARD_HEIGHT, marginHorizontal: CARD_GAP / 2 }}
    >
      <Animated.View className="flex-1" style={style}>
        {children}
      </Animated.View>
    </Animated.View>
  );
}

function PortraitCard({
  pet,
  active,
  focused,
  onPress,
}: {
  pet: Pet;
  active: boolean;
  focused: boolean;
  onPress: () => void;
}) {
  const { colors, shadows } = useTheme();
  const t = useT();
  const art = usePetArt(pet.species);
  const photo = getPetImageUrl(pet.photoUrl, "portrait");
  const details = formatPetDetails(pet, t);

  const ink = photo ? ON_PHOTO.text : colors.textPrimary;
  const inkSoft = photo ? ON_PHOTO.textSoft : colors.textSecondary;
  const chipBg = photo ? ON_PHOTO.glass : withAlpha(colors.card, 0.85);

  return (
    // The shadow sits outside the clipped card, so the clipping can't cut it off.
    <View className="flex-1" style={[{ borderRadius: CARD_RADIUS }, shadows.hero]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[pet.name, details, active ? t.pets.activePet : null]
          .filter(Boolean)
          .join(", ")}
        accessibilityHint={focused ? t.pets.opensProfile : t.pets.bringsToFront}
        onPress={onPress}
        className="flex-1 overflow-hidden active:opacity-95"
        style={{ borderRadius: CARD_RADIUS, backgroundColor: art.wash }}
      >
        {photo ? (
          <Image
            source={{ uri: photo }}
            placeholder={getBlurPlaceholder(pet.photoUrl)}
            contentFit="cover"
            transition={250}
            style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
          />
        ) : (
          <View className="absolute inset-0 items-center pt-[12%]">
            <PetAvatarImage
              type={art.avatar}
              contentFit="contain"
              style={{ width: CARD_WIDTH * 0.74, height: CARD_WIDTH * 0.74 }}
            />
          </View>
        )}

        {photo ? (
          <View className="absolute inset-0" style={{ experimental_backgroundImage: ON_PHOTO.scrim }} />
        ) : null}

        {/* Only the pet on Home gets a pill. */}
        <View className="flex-row p-4">
          {active ? (
            <Animated.View
              entering={FadeIn.duration(180)}
              className="flex-row items-center gap-1.5 rounded-full px-3 py-1.5"
              style={{ backgroundColor: chipBg }}
            >
              <View className="h-[8px] w-[8px] rounded-full bg-success" />
              <Text className="text-[12px] font-bold" style={{ color: ink }}>
                {t.pets.active}
              </Text>
            </Animated.View>
          ) : null}
        </View>

        <View className="absolute inset-x-0 bottom-0 flex-row items-end px-5 pb-5">
          <View className="flex-1">
            <Text numberOfLines={1} className="text-[30px] font-bold leading-9" style={{ color: ink }}>
              {pet.name}
            </Text>
            {details ? (
              <Text numberOfLines={1} className="mt-0.5 text-body font-medium" style={{ color: inkSoft }}>
                {details}
              </Text>
            ) : null}
          </View>
          {/* Says the card opens: it's the way into the full profile. */}
          <View
            className="ml-3 h-[36px] w-[36px] items-center justify-center rounded-full"
            style={{ backgroundColor: chipBg }}
          >
            <Ionicons name="information" size={22} color={photo ? ON_PHOTO.text : colors.primary} />
          </View>
        </View>
      </Pressable>
    </View>
  );
}

function AddPetCard({ focused, onPress }: { focused: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.pets.addNewPet}
      accessibilityHint={focused ? undefined : t.pets.bringsItToFront}
      onPress={onPress}
      className="flex-1 items-center justify-center rounded-[32px] border-2 border-dashed border-primary-light bg-card/60 px-6 active:opacity-80"
    >
      <PortraitRow size={60} />
      <View className="mt-6 h-12 w-12 items-center justify-center rounded-full bg-primary">
        <Ionicons name="add" size={26} color={colors.onPrimary} />
      </View>
      <Text className="mt-4 text-h2 font-bold text-text-primary">{t.pets.addNewPet}</Text>
      <Text className="mt-1 text-center text-caption text-text-secondary">
        {t.pets.addNewPetBody}
      </Text>
    </Pressable>
  );
}

/** The dog, cat and bird avatars side by side, slightly overlapping. */
export function PortraitRow({ size }: { size: number }) {
  return (
    <View className="flex-row">
      {PET_PORTRAITS.map((type, i) => (
        // A ring in the card's colour keeps the overlapping circles apart.
        <View
          key={type}
          className="rounded-full border-[3px] border-card"
          style={{ marginLeft: i === 0 ? 0 : -size * 0.22 }}
        >
          <PetAvatarImage type={type} contentFit="contain" style={{ width: size, height: size }} />
        </View>
      ))}
    </View>
  );
}

/* ──────────────────────────────────────────────────────────────
   Page dots
   ────────────────────────────────────────────────────────────── */

/** One dot per card; the centred one stretches into a pill as it arrives. */
export function PageDots({ count, scrollX }: { count: number; scrollX: SharedValue<number> }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="flex-row items-center justify-center gap-1.5"
    >
      {Array.from({ length: count }, (_, index) => (
        <Dot key={index} index={index} scrollX={scrollX} />
      ))}
    </View>
  );
}

function Dot({ index, scrollX }: { index: number; scrollX: SharedValue<number> }) {
  const range = rangeFor(index);
  const style = useAnimatedStyle(() => {
    const x = scrollX.get();
    return {
      width: interpolate(x, range, [7, 22, 7], Extrapolation.CLAMP),
      opacity: interpolate(x, range, [0.35, 1, 0.35], Extrapolation.CLAMP),
    };
  });
  return <Animated.View className="h-[7px] rounded-full bg-primary" style={style} />;
}
