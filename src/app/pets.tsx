import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { AddPetSheet } from "@/components/AddPetSheet";
import { EditPetSheet } from "@/components/EditPetSheet";
import { ActivePetBadge, PetDetailsSheet, PetFactChips } from "@/components/PetDetailsSheet";
import { PetPhoto } from "@/components/PetPhoto";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ScreenBackground } from "@/components/ScreenBackground";
import { ActionRow, CARD_SHADOW, SHEET_COLORS, type SheetIconName } from "@/components/sheet";
import { useActivePet } from "@/hooks/use-active-pet";
import { useApi } from "@/hooks/use-api";
import { usePets, type Pet } from "@/hooks/use-pets";
import { formatPetDetails } from "@/utils/pet-details";

/** One sheet closes before the next opens. */
const SHEET_SWAP_DELAY = 400;

export default function MyPetsScreen() {
  const { pets, loading, error, refetch, updatePets } = usePets();
  const { activePetId } = useActivePet();
  const { apiFetch } = useApi();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  // Each sheet keeps its pet after closing, so it doesn't empty while it slides away.
  const [viewedPet, setViewedPet] = useState<Pet | null>(null);
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [editedPet, setEditedPet] = useState<Pet | null>(null);
  const [editVisible, setEditVisible] = useState(false);
  const [addPetVisible, setAddPetVisible] = useState(false);

  // The pet Home shows: the one picked there, or else the newest.
  const activePet = pets.find((p) => p.id === activePetId) ?? pets[pets.length - 1] ?? null;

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
    } catch {
      Alert.alert("Couldn't delete", `${pet.name} is still here. Please try again.`);
      void refetch();
    }
  };

  const confirmDelete = (pet: Pet) => {
    Alert.alert(
      `Delete ${pet.name}?`,
      `${pet.name}'s profile, care activities and reminders will be removed. This can't be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            setDetailsVisible(false);
            void deletePet(pet);
          },
        },
      ],
    );
  };

  const count = pets.length;

  return (
    <ScreenBackground>
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Header */}
        <View className="flex-row items-center justify-between px-5 pb-3 pt-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            className="h-10 w-10 items-center justify-center active:opacity-70"
          >
            <Ionicons name="chevron-back" size={24} color="#1F2937" />
          </Pressable>
          <View className="items-center">
            <Text accessibilityRole="header" className="text-h1 font-bold text-text-primary">
              My Pets
            </Text>
            {count > 0 && (
              <Text className="text-caption text-text-secondary">
                {count === 1 ? "1 pet" : `${count} pets`}
              </Text>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add a new pet"
            onPress={() => setAddPetVisible(true)}
            className="h-10 w-10 items-center justify-center rounded-full border border-card-line bg-white active:opacity-70"
            style={CARD_SHADOW}
          >
            <Ionicons name="add" size={22} color={SHEET_COLORS.primary} />
          </Pressable>
        </View>

        {loading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" color={SHEET_COLORS.primary} />
          </View>
        ) : error && count === 0 ? (
          <View className="flex-1 items-center justify-center px-8">
            <Ionicons name="alert-circle-outline" size={48} color={SHEET_COLORS.error} />
            <Text className="mt-4 text-h2 font-semibold text-text-primary">
              Couldn&apos;t load your pets
            </Text>
            <PrimaryButton label="Try again" onPress={() => void refetch()} className="mt-6 px-8" />
          </View>
        ) : count === 0 ? (
          <Animated.View entering={FadeIn.duration(220)} className="flex-1 items-center justify-center px-8">
            <View className="h-24 w-24 items-center justify-center rounded-full border-2 border-dashed border-primary-light bg-tint">
              <MaterialCommunityIcons name="heart-plus-outline" size={40} color={SHEET_COLORS.primary} />
            </View>
            <Text className="mt-5 text-h2 font-semibold text-text-primary">No pets yet</Text>
            <Text className="mt-2 text-center text-body text-text-secondary">
              Add your pet to start tracking their care, reminders and routine.
            </Text>
            <PrimaryButton
              label="Add a pet"
              icon="add"
              onPress={() => setAddPetVisible(true)}
              className="mt-6 px-8"
            />
          </Animated.View>
        ) : (
          <ScrollView
            className="flex-1"
            contentContainerClassName="gap-3 px-5 pt-1"
            contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={SHEET_COLORS.primary}
                colors={[SHEET_COLORS.primary]}
              />
            }
          >
            {pets.map((pet) => (
              <Animated.View
                key={pet.id}
                layout={LinearTransition.duration(220)}
                exiting={FadeOut.duration(180)}
              >
                <PetCard
                  pet={pet}
                  active={pet.id === activePet?.id}
                  onView={() => openDetails(pet)}
                  onEdit={() => openEdit(pet)}
                  onDelete={() => confirmDelete(pet)}
                />
              </Animated.View>
            ))}
            <Animated.View layout={LinearTransition.duration(220)}>
              <ActionRow
                dashed
                icon="plus"
                title="Add a new pet"
                onPress={() => setAddPetVisible(true)}
              />
            </Animated.View>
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
        onPetCreated={refetch}
      />
    </ScreenBackground>
  );
}

/** A pet at a glance, with its three quick actions. */
function PetCard({
  pet,
  active,
  onView,
  onEdit,
  onDelete,
}: {
  pet: Pet;
  active: boolean;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const details = formatPetDetails(pet);
  return (
    <View className="rounded-[20px] border border-card-line bg-white p-3.5" style={CARD_SHADOW}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[pet.name, details, active ? "active pet" : null]
          .filter(Boolean)
          .join(", ")}
        accessibilityHint="Shows all of their details"
        onPress={onView}
        className="flex-row items-center active:opacity-80"
      >
        <PetPhoto photoUrl={pet.photoUrl} species={pet.species} size={60} ring={active} />
        <View className="ml-3 flex-1">
          <View className="flex-row items-center gap-2">
            <Text numberOfLines={1} className="shrink text-h3 font-bold text-text-primary">
              {pet.name}
            </Text>
            {active && <ActivePetBadge />}
          </View>
          <Text numberOfLines={1} className="mt-0.5 text-caption text-text-secondary">
            {details || "Add their type and breed"}
          </Text>
          <PetFactChips pet={pet} className="mt-2" />
        </View>
      </Pressable>

      <View className="mt-3.5 flex-row gap-2 border-t border-card-line pt-3.5">
        <CardAction
          icon="eye-outline"
          label="View"
          accessibilityLabel={`View ${pet.name}`}
          tone="tint"
          onPress={onView}
        />
        <CardAction
          icon="pencil-outline"
          label="Edit"
          accessibilityLabel={`Edit ${pet.name}`}
          onPress={onEdit}
        />
        <CardAction
          icon="trash-can-outline"
          label="Delete"
          accessibilityLabel={`Delete ${pet.name}`}
          tone="danger"
          onPress={onDelete}
        />
      </View>
    </View>
  );
}

const ACTION_TONES = {
  tint: { box: "border-tint-line bg-tint", text: "text-primary", icon: SHEET_COLORS.primary },
  plain: { box: "border-line bg-field", text: "text-text-primary", icon: SHEET_COLORS.ink },
  danger: { box: "border-danger-line bg-danger-tint", text: "text-error", icon: SHEET_COLORS.error },
} as const;

function CardAction({
  icon,
  label,
  accessibilityLabel,
  tone = "plain",
  onPress,
}: {
  icon: SheetIconName;
  label: string;
  accessibilityLabel: string;
  tone?: keyof typeof ACTION_TONES;
  onPress: () => void;
}) {
  const colors = ACTION_TONES[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      className={`h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-full border active:opacity-70 ${colors.box}`}
    >
      <MaterialCommunityIcons name={icon} size={17} color={colors.icon} />
      <Text className={`text-caption font-semibold ${colors.text}`}>{label}</Text>
    </Pressable>
  );
}
