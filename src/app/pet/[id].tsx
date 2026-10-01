import { Ionicons } from "@expo/vector-icons";
import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { useApi } from "@/hooks/use-api";
import type { Pet } from "@/hooks/use-pets";
import { getPetImageUrl, getBlurPlaceholder } from "@/utils/imagekit";

type ProfileField = {
  key: keyof Pet;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  format?: (value: string) => string;
};

const PROFILE_FIELDS: ProfileField[] = [
  { key: "species", label: "Species", icon: "happy-outline" },
  { key: "breed", label: "Breed", icon: "bonfire-outline" },
  {
    key: "birthdate",
    label: "Birthdate",
    icon: "calendar-outline",
  },
  { key: "sex", label: "Sex", icon: "male-female-outline" },
  {
    key: "weightKg",
    label: "Weight",
    icon: "scale-outline",
    format: (v: string) => `${v} kg`,
  },
  { key: "activityLevel", label: "Activity Level", icon: "flash-outline" },
  { key: "diet", label: "Diet", icon: "restaurant-outline" },
  { key: "allergies", label: "Allergies", icon: "warning-outline" },
  { key: "notes", label: "Notes", icon: "document-text-outline" },
];

export default function PetProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { apiFetch } = useApi();
  const [pet, setPet] = useState<Pet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const isInitial = useRef(true);

  const fetchPet = useCallback(async () => {
    try {
      if (isInitial.current) setLoading(true);
      const data = await apiFetch("/api/pets");
      const found = data.pets.find((p: Pet) => p.id === id);
      if (found) {
        setPet(found);
        setError(null);
      } else {
        setError("Pet not found");
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
      isInitial.current = false;
    }
  }, [id, apiFetch]);

  useFocusEffect(
    useCallback(() => {
      void fetchPet();
    }, [fetchPet]),
  );

  const handleDeletePet = useCallback(() => {
    if (!pet) return;
    Alert.alert(
      `Delete ${pet.name}?`,
      "This will remove this pet from your profile. This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await apiFetch(`/api/pets/${pet.id}`, { method: "DELETE" });
              router.replace("/(tabs)");
            } catch (err) {
              Alert.alert("Error", (err as Error).message);
            }
          },
        },
      ],
    );
  }, [pet, apiFetch]);

  if (loading) {
    return (
      <ScreenBackground className="items-center justify-center">
        <ActivityIndicator size="large" color="#af674d" />
      </ScreenBackground>
    );
  }

  if (error || !pet) {
    return (
      <ScreenBackground className="items-center justify-center px-8">
        <Ionicons name="alert-circle-outline" size={48} color="#E36A5A" />
        <Text className="mt-4 text-h2 font-semibold text-text-primary">
          {error || "Pet not found"}
        </Text>
      </ScreenBackground>
    );
  }

  const displayFields = PROFILE_FIELDS.filter(
    (f) => pet[f.key] != null && pet[f.key] !== "",
  );

  return (
    <ScreenBackground>
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Header with pet name and avatar */}
          <View className="items-center px-5 pt-8">
            <View className="h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-primary/10">
              {pet.photoUrl ? (
                <ImageWithSkeleton
                  source={{ uri: getPetImageUrl(pet.photoUrl, "avatar")! }}
                  placeholder={getBlurPlaceholder(pet.photoUrl)}
                  style={{ width: 96, height: 96, borderRadius: 48 }}
                  contentFit="cover"
                />
              ) : (
                <Ionicons name="paw" size={44} color="#af674d" />
              )}
            </View>
            <Text className="mt-4 text-h1 font-bold text-text-primary">
              {pet.name}
            </Text>
            {pet.species && (
              <Text className="mt-1 text-body text-text-secondary">
                {[pet.species, pet.breed].filter(Boolean).join(" · ")}
              </Text>
            )}
          </View>

          {/* AI Summary */}
          {pet.aiSummary && (
            <View className="mx-5 mt-6 rounded-2xl bg-primary/5 px-5 py-4">
              <View className="mb-2 flex-row items-center gap-2">
                <Ionicons name="sparkles" size={16} color="#af674d" />
                <Text className="text-caption font-semibold text-primary">
                  AI Summary
                </Text>
              </View>
              <Text className="text-body italic leading-6 text-text-primary">
                {`"${pet.aiSummary}"`}
              </Text>
            </View>
          )}

          {/* Profile fields */}
          <View className="mt-6 gap-2 px-5">
            {displayFields.map(({ key, label, icon, format }) => {
              const raw = pet[key] as string;
              const display = format ? format(raw) : raw;

              return (
                <View
                  key={key}
                  className="flex-row items-center rounded-card bg-white px-4 py-3.5"
                >
                  <View className="mr-3 h-10 w-10 items-center justify-center rounded-full bg-surface">
                    <Ionicons name={icon} size={20} color="#6B7280" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-caption text-text-secondary">
                      {label}
                    </Text>
                    <Text className="text-body text-text-primary">
                      {display}
                    </Text>
                  </View>
                </View>
              );
            })}

            {displayFields.length === 0 && (
              <View className="items-center py-8">
                <Text className="text-body text-text-secondary">
                  No additional details yet.
                </Text>
              </View>
            )}
          </View>

          {/* Actions */}
          <View className="mt-8 gap-3 px-5">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Edit ${pet.name}`}
              onPress={() => router.push({ pathname: "/pet/edit", params: { id: pet.id } })}
              className="h-14 flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
            >
              <Ionicons name="create-outline" size={20} color="#FFFFFF" />
              <Text className="text-button font-semibold text-white">
                Edit profile
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete ${pet.name}`}
              onPress={handleDeletePet}
              className="h-14 flex-row items-center justify-center gap-2 rounded-full active:opacity-80"
              style={{ borderWidth: 1.5, borderColor: "#FCDCD7" }}
            >
              <Ionicons name="trash-outline" size={20} color="#E36A5A" />
              <Text
                className="text-button font-semibold"
                style={{ color: "#E36A5A" }}
              >
                Delete {pet.name}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}
