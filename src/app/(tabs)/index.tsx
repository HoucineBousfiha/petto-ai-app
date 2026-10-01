import { Ionicons } from "@expo/vector-icons";
import { Redirect, router } from "expo-router";
import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { GlassView } from "expo-glass-effect";
import { StatusBar } from "expo-status-bar";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AddPetSheet } from "@/components/AddPetSheet";
import { BottomSheet } from "@/components/BottomSheet";
import { ScreenBackground } from "@/components/ScreenBackground";
import { TabTransitionView } from "@/components/TabTransitionView";
import { useOnboarding } from "@/hooks/use-onboarding";
import { usePets } from "@/hooks/use-pets";
import { getPetImageUrl } from "@/utils/imagekit";

type TaskItem = {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  iconColor: string;
  title: string;
  subtitle: string;
  done: boolean;
};

const OVERDUE_TASKS: TaskItem[] = [
  {
    id: "1",
    icon: "medkit",
    iconBg: "#FCDCD7",
    iconColor: "#E36A5A",
    title: "Evening medication",
    subtitle: "8:00 PM",
    done: false,
  },
];

const TODAY_TASKS: TaskItem[] = [
  {
    id: "2",
    icon: "restaurant",
    iconBg: "#D6EAD9",
    iconColor: "#6B8F71",
    title: "Morning feeding",
    subtitle: "8:00 AM",
    done: true,
  },
  {
    id: "3",
    icon: "footsteps",
    iconBg: "#FAE3D0",
    iconColor: "#af674d",
    title: "Afternoon walk",
    subtitle: "5:30 PM",
    done: false,
  },
  {
    id: "4",
    icon: "brush",
    iconBg: "#FCDCD7",
    iconColor: "#E36A5A",
    title: "Brush coat",
    subtitle: "7:00 PM",
    done: false,
  },
];

type UpcomingItem = {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  iconColor: string;
  title: string;
  location: string;
  time: string;
  reminder: string;
};

const UPCOMING_EVENTS: UpcomingItem[] = [
  {
    id: "5",
    icon: "add-circle",
    iconBg: "#FCDCD7",
    iconColor: "#E36A5A",
    title: "Vet checkup",
    location: "Dr. Alvarez Clinic",
    time: "Tomorrow 10:00 AM",
    reminder: "reminder 24h before",
  },
];

export default function HomeScreen() {
  const { pets, loading, error, refetch, hasPets } = usePets();
  const { isCompleted: onboardingCompleted } = useOnboarding();
  const [selectedPetId, setSelectedPetId] = useState<string | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [addPetSheetVisible, setAddPetSheetVisible] = useState(false);

  const currentPet =
    pets.find((p) => p.id === selectedPetId) ?? pets[pets.length - 1] ?? null;

  const handlePetSwitcherPress = useCallback(() => {
    setSheetVisible(true);
  }, []);

  const handleSelectPet = useCallback((petId: string) => {
    setSelectedPetId(petId);
    setSheetVisible(false);
  }, []);

  if (onboardingCompleted === null) {
    return (
      <ScreenBackground className="items-center justify-center">
        <ActivityIndicator size="large" color="#af674d" />
      </ScreenBackground>
    );
  }

  if (!onboardingCompleted) {
    return <Redirect href="/onboarding" />;
  }

  if (loading) {
    return (
      <ScreenBackground className="items-center justify-center">
        <ActivityIndicator size="large" color="#af674d" />
      </ScreenBackground>
    );
  }

  if (error === "provisioning") {
    return (
      <ScreenBackground className="items-center justify-center px-8">
        <Ionicons name="paw" size={48} color="#af674d" />
        <Text className="mt-4 text-h2 font-semibold text-text-primary">
          Setting up your account
        </Text>
        <Text className="mt-2 text-center text-body text-text-secondary">
          {"This usually takes just a moment."}
        </Text>
        <ActivityIndicator
          size="small"
          color="#af674d"
          style={{ marginTop: 24 }}
        />
        <Pressable
          accessibilityRole="button"
          onPress={refetch}
          className="mt-6 rounded-full bg-primary px-8 py-3 active:opacity-80"
        >
          <Text className="text-button font-semibold text-white">
            Try again
          </Text>
        </Pressable>
      </ScreenBackground>
    );
  }

  if (error) {
    return (
      <ScreenBackground className="items-center justify-center px-8">
        <Ionicons name="alert-circle-outline" size={48} color="#E36A5A" />
        <Text className="mt-4 text-h2 font-semibold text-text-primary">
          Something went wrong
        </Text>
        <Text className="mt-2 text-center text-body text-text-secondary">
          {error}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={refetch}
          className="mt-6 rounded-full bg-primary px-8 py-3 active:opacity-80"
        >
          <Text className="text-button font-semibold text-white">
            Try again
          </Text>
        </Pressable>
      </ScreenBackground>
    );
  }

  if (!hasPets) {
    return <Redirect href="/pet/new" />;
  }

  return (
    <ScreenBackground>
      <TabTransitionView tabName="index">
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1" edges={["top"]}>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Pet Switcher Header */}
          <View className="flex-row items-center justify-between px-5 pb-4 pt-3">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Switch pet, current: ${currentPet.name}`}
              onPress={handlePetSwitcherPress}
              className="flex-1 flex-row items-center gap-3 active:opacity-70"
            >
              <View
                className="h-12 w-12 items-center justify-center overflow-hidden rounded-full"
                style={{ backgroundColor: "#F0C9B8" }}
              >
                {currentPet.photoUrl ? (
                  <ImageWithSkeleton
                    source={{ uri: getPetImageUrl(currentPet.photoUrl, "thumbnail")! }}
                    style={{ width: 48, height: 48, borderRadius: 24 }}
                    contentFit="cover"
                  />
                ) : (
                  <Ionicons name="paw" size={24} color="#af674d" />
                )}
              </View>
              <View>
                <View className="flex-row items-center gap-1">
                  <Text className="text-h1 font-bold text-text-primary">
                    {currentPet.name}
                  </Text>
                  <Ionicons
                    name="chevron-down"
                    size={20}
                    color="#1F2937"
                  />
                </View>
                {[currentPet.species, currentPet.breed].filter(Boolean)
                  .length > 0 && (
                  <Text className="text-caption text-text-secondary">
                    {[currentPet.species, currentPet.breed]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                )}
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Notifications"
              className="active:opacity-70"
            >
              <GlassView
                glassEffectStyle="regular"
                style={{
                  height: 40,
                  width: 40,
                  borderRadius: 20,
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                }}
              >
                <Ionicons
                  name="notifications-outline"
                  size={22}
                  color="#6B7280"
                />
              </GlassView>
            </Pressable>
          </View>

          {/* Overdue Section */}
          <View className="px-5 pt-2">
            <View className="mb-3 flex-row items-center justify-between">
              <Text
                className="text-h3 font-semibold"
                style={{ color: "#C0392B" }}
              >
                Overdue
              </Text>
              <Text className="text-body text-text-secondary">
                {OVERDUE_TASKS.length}
              </Text>
            </View>
            {OVERDUE_TASKS.map((task) => (
              <View
                key={task.id}
                className="mb-2 flex-row items-center rounded-card px-4 py-3.5"
                style={{ backgroundColor: "#FDF0ED" }}
              >
                <View
                  className="mr-3 h-10 w-10 items-center justify-center rounded-full"
                  style={{ backgroundColor: task.iconBg }}
                >
                  <Ionicons name={task.icon} size={20} color={task.iconColor} />
                </View>
                <View className="flex-1">
                  <Text className="text-body font-medium text-text-primary">
                    {task.title}
                  </Text>
                  <Text className="text-caption text-text-secondary">
                    {task.subtitle}
                  </Text>
                </View>
                <CheckCircle done={task.done} />
              </View>
            ))}
          </View>

          {/* Today Section */}
          <View className="px-5 pt-5">
            <View className="mb-3 flex-row items-center justify-between">
              <Text className="text-h3 font-semibold text-text-primary">
                Today
              </Text>
              <Text className="text-body text-text-secondary">
                {TODAY_TASKS.filter((t) => !t.done).length}
              </Text>
            </View>
            {TODAY_TASKS.map((task) => (
              <View
                key={task.id}
                className="mb-2 flex-row items-center rounded-card bg-white px-4 py-3.5"
                style={{
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 1 },
                  shadowOpacity: 0.04,
                  shadowRadius: 3,
                  elevation: 1,
                }}
              >
                <View
                  className="mr-3 h-10 w-10 items-center justify-center rounded-full"
                  style={{ backgroundColor: task.iconBg }}
                >
                  <Ionicons name={task.icon} size={20} color={task.iconColor} />
                </View>
                <View className="flex-1">
                  <Text className="text-body font-medium text-text-primary">
                    {task.title}
                  </Text>
                  <Text className="text-caption text-text-secondary">
                    {task.subtitle}
                  </Text>
                </View>
                <CheckCircle done={task.done} />
              </View>
            ))}
          </View>

          {/* Upcoming Section */}
          <View className="px-5 pt-5">
            <View className="mb-3 flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                <Text className="text-h3 font-semibold text-text-primary">
                  Upcoming
                </Text>
                <View
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: "#af674d" }}
                />
              </View>
              <Text className="text-body text-text-secondary">
                {UPCOMING_EVENTS.length}
              </Text>
            </View>
            {UPCOMING_EVENTS.map((event) => (
              <View
                key={event.id}
                className="mb-2 flex-row items-center rounded-card px-4 py-3.5"
                style={{ backgroundColor: "#FDF0ED" }}
              >
                <View
                  className="mr-3 h-10 w-10 items-center justify-center rounded-full"
                  style={{ backgroundColor: event.iconBg }}
                >
                  <Ionicons
                    name={event.icon}
                    size={20}
                    color={event.iconColor}
                  />
                </View>
                <View className="flex-1">
                  <Text className="text-body font-medium text-text-primary">
                    {event.title}
                  </Text>
                  <Text className="text-caption text-text-secondary">
                    {event.location}
                  </Text>
                  <Text className="text-caption text-text-secondary">
                    {event.time}
                  </Text>
                  <Text className="text-caption text-text-secondary">
                    {event.reminder}
                  </Text>
                </View>
                <CheckCircle done={false} />
              </View>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>

      {/* Pet Switcher Bottom Sheet */}
      <BottomSheet visible={sheetVisible} onClose={() => setSheetVisible(false)}>
        <View className="px-5 pb-2">
          <Text className="mb-4 text-h2 font-bold text-text-primary">
            Your pets
          </Text>
          {pets.map((pet) => {
            const isActive = pet.id === currentPet.id;
            const subtitle = [pet.species, pet.breed]
              .filter(Boolean)
              .join(" · ");

            return (
              <Pressable
                key={pet.id}
                accessibilityRole="button"
                accessibilityLabel={`Select ${pet.name}`}
                accessibilityState={{ selected: isActive }}
                onPress={() => handleSelectPet(pet.id)}
                className="mb-2 flex-row items-center rounded-card px-4 py-3.5 active:opacity-90"
                style={{
                  backgroundColor: isActive ? "#FDF0ED" : "#FFFFFF",
                  borderWidth: isActive ? 1.5 : 1,
                  borderColor: isActive ? "#af674d" : "#F3F2EF",
                }}
              >
                <View
                  className="items-center justify-center overflow-hidden rounded-full"
                  style={{
                    width: 44,
                    height: 44,
                    backgroundColor: isActive ? "#F0C9B8" : "#F6F4EE",
                  }}
                >
                  {pet.photoUrl ? (
                    <ImageWithSkeleton
                      source={{ uri: getPetImageUrl(pet.photoUrl, "thumbnail")! }}
                      style={{ width: 44, height: 44, borderRadius: 22 }}
                      contentFit="cover"
                    />
                  ) : (
                    <Ionicons
                      name="paw"
                      size={22}
                      color={isActive ? "#af674d" : "#9CA3AF"}
                    />
                  )}
                </View>
                <View className="ml-3 flex-1">
                  <Text className="text-h3 font-semibold text-text-primary">
                    {pet.name}
                  </Text>
                  {subtitle ? (
                    <Text className="mt-0.5 text-caption text-text-secondary">
                      {subtitle}
                    </Text>
                  ) : null}
                </View>
                {isActive && (
                  <Ionicons name="checkmark-circle" size={24} color="#af674d" />
                )}
              </Pressable>
            );
          })}

          {/* Add new pet */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add a new pet"
            onPress={() => {
              setSheetVisible(false);
              setTimeout(() => setAddPetSheetVisible(true), 400);
            }}
            className="mt-1 flex-row items-center rounded-card px-4 py-3.5 active:opacity-90"
            style={{
              borderWidth: 1.5,
              borderColor: "#F0C9B8",
              borderStyle: "dashed",
              backgroundColor: "#FFFCFA",
            }}
          >
            <View
              className="items-center justify-center rounded-full"
              style={{
                width: 44,
                height: 44,
                backgroundColor: "#FDF0ED",
              }}
            >
              <Ionicons name="add" size={24} color="#af674d" />
            </View>
            <View className="ml-3 flex-1">
              <Text className="text-h3 font-semibold text-primary">
                Add a new pet
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#af674d" />
          </Pressable>
        </View>
      </BottomSheet>

      <AddPetSheet
        visible={addPetSheetVisible}
        onClose={() => setAddPetSheetVisible(false)}
        onPetCreated={refetch}
      />
      </TabTransitionView>
    </ScreenBackground>
  );
}

function CheckCircle({ done }: { done: boolean }) {
  if (done) {
    return (
      <View
        className="h-7 w-7 items-center justify-center rounded-full"
        style={{ backgroundColor: "#6B8F71" }}
      >
        <Ionicons name="checkmark" size={16} color="#FFFFFF" />
      </View>
    );
  }
  return (
    <View
      className="h-7 w-7 rounded-full"
      style={{ borderWidth: 2, borderColor: "#D1D5DB" }}
    />
  );
}
