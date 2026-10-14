import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { Text } from "@/components/Text";
import Animated, { FadeIn, useAnimatedRef, useSharedValue } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { AddPetSheet } from "@/components/AddPetSheet";
import { EditPetSheet } from "@/components/EditPetSheet";
import { PetDetailsSheet } from "@/components/PetDetailsSheet";
import {
  CARD_SLIDE_MS,
  PageDots,
  PetCarousel,
  PortraitRow,
  scrollToCard,
} from "@/components/pets/PetGallery";
import { PetList } from "@/components/pets/PetList";
import { PetSpotlight } from "@/components/pets/PetSpotlight";
import type { SheetIconName } from "@/components/sheet";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ScreenBackground } from "@/components/ScreenBackground";
import { PettoLoader } from "@/components/PettoLoader";
import { pickActivePet, useActivePet, useSwitchPet } from "@/hooks/use-active-pet";
import { useApi } from "@/hooks/use-api";
import { usePets, type Pet } from "@/hooks/use-pets";
import { OfflineBanner } from "@/components/OfflineBanner";
import { requireOnline } from "@/offline/require-online";
import { setPetsViewMode, usePetsViewMode, type PetsViewMode } from "@/hooks/use-pets-view-mode";
import { getT, useT } from "@/i18n";
import { BACK_CHEVRON } from "@/i18n/direction";
import { useTheme } from "@/theme";
import { CONTENT_COLUMN, useContentWidth } from "@/theme/layout";
import { useCanAddPet } from "@/hooks/use-entitlement";
import { toast } from "@/utils/toast";

/** One sheet closes before the next opens. */
const SHEET_SWAP_DELAY = 400;

export default function MyPetsScreen() {
  const { pets, loading, error, refetch, updatePets } = usePets();
  const { activePetId } = useActivePet();
  const switchPet = useSwitchPet(pets);
  const { apiFetch } = useApi();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const t = useT();
  const viewMode = usePetsViewMode();
  const [refreshing, setRefreshing] = useState(false);
  // Each sheet keeps its pet after closing, so it doesn't empty while it slides away.
  const [viewedPet, setViewedPet] = useState<Pet | null>(null);
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [editedPet, setEditedPet] = useState<Pet | null>(null);
  const [editVisible, setEditVisible] = useState(false);
  const [addPetVisible, setAddPetVisible] = useState(false);

  const canAddPet = useCanAddPet();
  // Checked against the owner's plan before Add a pet opens: past it, Free sees Plus.
  const openAddPet = useCallback(async () => {
    if (!requireOnline()) return;
    if (await canAddPet(pets.length)) setAddPetVisible(true);
  }, [pets.length, canAddPet]);

  const scrollX = useSharedValue(0);
  const carouselRef = useAnimatedRef<Animated.ScrollView>();
  const carouselWidth = useContentWidth();
  const [focusedIndex, setFocusedIndex] = useState(0);

  // The pet Home shows: the one picked there, or else the newest.
  const activePet = pickActivePet(pets, activePetId);
  const count = pets.length;
  // `count` is the add card at the end of the carousel.
  const focus = Math.min(Math.max(focusedIndex, 0), count);
  const focusedPet = focus < count ? pets[focus] : null;

  // A newly added pet comes to the front.
  const previousCount = useRef(count);
  useEffect(() => {
    if (previousCount.current > 0 && count > previousCount.current) {
      scrollToCard(carouselRef, count - 1, count + 1, carouselWidth);
    }
    previousCount.current = count;
  }, [count, carouselRef, carouselWidth]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  const openDetails = (pet: Pet) => {
    setViewedPet(pet);
    setDetailsVisible(true);
  };

  const openEdit = (pet: Pet) => {
    if (!requireOnline()) return;
    setEditedPet(pet);
    setEditVisible(true);
  };

  const editFromDetails = (pet: Pet) => {
    setDetailsVisible(false);
    setTimeout(() => openEdit(pet), SHEET_SWAP_DELAY);
  };

  const handleSaved = (saved: Pet) => {
    updatePets((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
  };

  const deletePet = async (pet: Pet) => {
    updatePets((prev) => prev.filter((p) => p.id !== pet.id));
    try {
      await apiFetch(`/api/pets/${pet.id}`, { method: "DELETE" });
      toast.success(getT().toast.petDeleted);
    } catch {
      toast.error(getT().toast.petDeleteFailed);
      void refetch();
    }
  };

  // In the cards view, the next pet slides into the deleted one's place. The
  // last pet has no next one, so the carousel slides back to the one before
  // instead of landing on the add card.
  const deleteFromCarousel = (pet: Pet) => {
    const index = pets.findIndex((p) => p.id === pet.id);
    if (viewMode !== "cards" || index < 0) {
      void deletePet(pet);
      return;
    }
    const target = index === count - 1 ? index - 1 : index;
    if (target < index) {
      scrollToCard(carouselRef, target, count + 1, carouselWidth);
      setTimeout(() => void deletePet(pet), CARD_SLIDE_MS);
      return;
    }
    void deletePet(pet);
    // Keeps the card centred where the scroll offset counts from the left (Android, Arabic).
    requestAnimationFrame(() => scrollToCard(carouselRef, target, count, carouselWidth));
  };

  const confirmDelete = (pet: Pet) => {
    if (!requireOnline()) return;
    Alert.alert(
      t.pets.deleteTitle(pet.name),
      t.pets.deleteBody(pet.name),
      [
        { text: t.common.cancel, style: "cancel" },
        {
          text: t.common.delete,
          style: "destructive",
          onPress: () => {
            setDetailsVisible(false);
            deleteFromCarousel(pet);
          },
        },
      ],
    );
  };

  return (
    <ScreenBackground fullWidth>
      <SafeAreaView className="flex-1" edges={["top"]}>
        <View className={`flex-row items-center justify-between px-5 pb-2 pt-3 ${CONTENT_COLUMN}`}>
          {/* Both sides share a width, so the title stays centred. */}
          <View className="w-[76px] items-start">
            <Pressable
              hitSlop={5}
              accessibilityRole="button"
              accessibilityLabel={t.common.goBack}
              onPress={() => router.back()}
              className="h-10 w-10 items-center justify-center active:opacity-70"
            >
              <Ionicons name={BACK_CHEVRON} size={24} color={colors.textPrimary} />
            </Pressable>
          </View>
          <View className="items-center">
            <Text accessibilityRole="header" className="text-h1 font-bold text-text-primary">
              {t.pets.title}
            </Text>
            {count > 0 && (
              <Text className="text-caption text-text-secondary">{t.pets.count(count)}</Text>
            )}
          </View>
          <View className="w-[76px] items-end">
            {count > 0 && <ViewModeToggle mode={viewMode} onChange={setPetsViewMode} />}
          </View>
        </View>

        <OfflineBanner className="mb-2" />

        {loading ? (
          <PettoLoader inline />
        ) : error === "offline" && count === 0 ? (
          <View className={`flex-1 items-center justify-center px-8 ${CONTENT_COLUMN}`}>
            <Ionicons name="cloud-offline-outline" size={48} color={colors.tipIcon} />
            <Text className="mt-4 text-h2 font-semibold text-text-primary">
              {t.offline.noPetsTitle}
            </Text>
            <Text className="mt-2 text-center text-body text-text-secondary">
              {t.offline.noPetsBody}
            </Text>
          </View>
        ) : error && count === 0 ? (
          <View className={`flex-1 items-center justify-center px-8 ${CONTENT_COLUMN}`}>
            <Ionicons name="alert-circle-outline" size={48} color={colors.error} />
            <Text className="mt-4 text-h2 font-semibold text-text-primary">
              {t.pets.loadFailed}
            </Text>
            <PrimaryButton label={t.common.tryAgain} onPress={() => void refetch()} className="mt-6 px-8" />
          </View>
        ) : count === 0 ? (
          <EmptyPack onAdd={() => requireOnline() && setAddPetVisible(true)} />
        ) : (
          <ScrollView
            className="flex-1"
            contentContainerClassName={CONTENT_COLUMN}
            contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            }
          >
            {viewMode === "list" ? (
              <PetList
                pets={pets}
                activePetId={activePet?.id ?? null}
                onOpenPet={openDetails}
                onMakeActive={(pet) => switchPet(pet.id)}
                onAddPet={() => void openAddPet()}
              />
            ) : (
              <Animated.View entering={FadeIn.duration(180)}>
                <PetCarousel
                  pets={pets}
                  activePetId={activePet?.id ?? null}
                  focusedIndex={focus}
                  initialIndex={Math.max(0, pets.findIndex((p) => p.id === activePet?.id))}
                  scrollX={scrollX}
                  scrollRef={carouselRef}
                  onFocusChange={setFocusedIndex}
                  onOpenPet={openDetails}
                  onAddPet={() => void openAddPet()}
                />
                <PageDots count={count + 1} scrollX={scrollX} />
                <View className="px-5 pt-5">
                  {/* The add card speaks for itself, so it has no panel. */}
                  {focusedPet ? (
                    <PetSpotlight
                      pet={focusedPet}
                      active={focusedPet.id === activePet?.id}
                      onMakeActive={() => switchPet(focusedPet.id)}
                      onEdit={() => openEdit(focusedPet)}
                      onDelete={() => confirmDelete(focusedPet)}
                    />
                  ) : null}
                </View>
              </Animated.View>
            )}
          </ScrollView>
        )}
      </SafeAreaView>

      <PetDetailsSheet
        visible={detailsVisible}
        pet={viewedPet}
        isActive={!!viewedPet && viewedPet.id === activePet?.id}
        onClose={() => setDetailsVisible(false)}
        onEdit={editFromDetails}
        onDelete={confirmDelete}
      />

      <EditPetSheet
        visible={editVisible}
        pet={editedPet}
        onClose={() => setEditVisible(false)}
        onSaved={handleSaved}
      />

      <AddPetSheet
        visible={addPetVisible}
        onClose={() => setAddPetVisible(false)}
      />
    </ScreenBackground>
  );
}

/** No pets yet: the portraits waiting for the first one. */
function EmptyPack({ onAdd }: { onAdd: () => void }) {
  const t = useT();
  return (
    <Animated.View entering={FadeIn.duration(260)} className="flex-1 items-center justify-center px-8 pb-16">
      <PortraitRow size={88} />
      <Text className="mt-6 text-h2 font-bold text-text-primary">{t.pets.noPets}</Text>
      <Text className="mt-2 text-center text-body text-text-secondary">{t.pets.noPetsBody}</Text>
      <PrimaryButton label={t.pets.addPet} icon="add" onPress={onAdd} className="mt-6 self-stretch" />
    </Animated.View>
  );
}

const VIEW_MODES: { mode: PetsViewMode; icon: SheetIconName; label: "cardView" | "listView" }[] = [
  { mode: "cards", icon: "view-carousel-outline", label: "cardView" },
  { mode: "list", icon: "format-list-bulleted", label: "listView" },
];

/** Switches My Pets between the big cards and a compact list. */
function ViewModeToggle({
  mode,
  onChange,
}: {
  mode: PetsViewMode;
  onChange: (mode: PetsViewMode) => void;
}) {
  const { colors, shadows } = useTheme();
  const t = useT();
  return (
    <View className="flex-row rounded-full border border-card-line bg-card p-[3px]" style={shadows.card}>
      {VIEW_MODES.map((option) => {
        const selected = option.mode === mode;
        return (
          <Pressable
            hitSlop={{ top: 6, bottom: 6 }}
            key={option.mode}
            accessibilityRole="button"
            accessibilityLabel={t.pets[option.label]}
            accessibilityState={{ selected }}
            onPress={() => onChange(option.mode)}
            className="h-[32px] w-[34px] items-center justify-center"
          >
            {/* Mounted only when selected: Android can draw a rounded view square
                when its background switches from transparent to a colour. */}
            {selected && <View className="absolute inset-0 rounded-full bg-primary" />}
            <MaterialCommunityIcons
              name={option.icon}
              size={18}
              color={selected ? colors.onPrimary : colors.textSecondary}
            />
          </Pressable>
        );
      })}
    </View>
  );
}
