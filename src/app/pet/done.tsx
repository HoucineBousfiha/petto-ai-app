import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type CareTask = {
  id: string;
  icon: React.ReactNode;
  title: string;
  time: string;
  done: boolean;
};

const DUMMY_CARE_TASKS: CareTask[] = [
  {
    id: "1",
    icon: (
      <MaterialCommunityIcons name="food-drumstick" size={22} color="#6B8F71" />
    ),
    title: "Breakfast",
    time: "8:00 AM",
    done: true,
  },
  {
    id: "2",
    icon: <Ionicons name="paw" size={22} color="#af674d" />,
    title: "Morning walk",
    time: "10:30 AM",
    done: false,
  },
];

export default function PetCreatedDoneScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const petName = name || "your pet";

  return (
    <View className="flex-1 bg-background-warm">
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Back button */}
          <View className="px-5 pt-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => router.back()}
              className="h-10 w-10 items-center justify-center"
            >
              <Ionicons name="chevron-back" size={24} color="#1B3A4B" />
            </Pressable>
          </View>

          {/* Title */}
          <Text
            className="mt-2 text-center font-bold"
            style={{ fontSize: 32, lineHeight: 40, color: "#1B3A4B" }}
          >
            You{"'"}re all set
          </Text>

          {/* Pet avatar with decorative accents */}
          <View className="mt-6 items-center">
            <View
              className="items-center justify-center"
              style={{ width: 220, height: 220 }}
            >
              {/* Accent spark lines — left (3 lines fanning from center-left) */}
              <View
                style={{
                  position: "absolute",
                  top: 58,
                  left: -2,
                  transform: [{ rotate: "-50deg" }],
                }}
              >
                <AccentLine length={24} />
              </View>
              <View
                style={{
                  position: "absolute",
                  top: 82,
                  left: -8,
                  transform: [{ rotate: "-30deg" }],
                }}
              >
                <AccentLine length={28} />
              </View>
              <View
                style={{
                  position: "absolute",
                  top: 110,
                  left: -2,
                  transform: [{ rotate: "-10deg" }],
                }}
              >
                <AccentLine length={24} />
              </View>

              {/* Accent spark lines — right (3 lines fanning from center-right) */}
              <View
                style={{
                  position: "absolute",
                  top: 58,
                  right: -2,
                  transform: [{ rotate: "50deg" }],
                }}
              >
                <AccentLine length={24} />
              </View>
              <View
                style={{
                  position: "absolute",
                  top: 82,
                  right: -8,
                  transform: [{ rotate: "30deg" }],
                }}
              >
                <AccentLine length={28} />
              </View>
              <View
                style={{
                  position: "absolute",
                  top: 110,
                  right: -2,
                  transform: [{ rotate: "10deg" }],
                }}
              >
                <AccentLine length={24} />
              </View>

              {/* Outer ring */}
              <View
                className="items-center justify-center rounded-full"
                style={{
                  width: 180,
                  height: 180,
                  borderWidth: 2,
                  borderColor: "#E0DDD8",
                }}
              >
                {/* Inner avatar */}
                <View
                  className="items-center justify-center overflow-hidden rounded-full"
                  style={{
                    width: 164,
                    height: 164,
                    backgroundColor: "#F0C9B8",
                  }}
                >
                  <Ionicons name="paw" size={64} color="#af674d" />
                </View>
              </View>

              {/* Heart badge */}
              <View
                className="absolute items-center justify-center rounded-full"
                style={{
                  width: 44,
                  height: 44,
                  backgroundColor: "#af674d",
                  bottom: 16,
                  right: 18,
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.12,
                  shadowRadius: 4,
                  elevation: 3,
                }}
              >
                <Ionicons name="heart-outline" size={22} color="#FFFFFF" />
              </View>
            </View>
          </View>

          {/* Subtitle */}
          <Text
            className="mt-4 px-10 text-center font-semibold"
            style={{ fontSize: 20, lineHeight: 28, color: "#1B3A4B" }}
          >
            PETTO is ready to help you care{"\n"}for {petName} every day.
          </Text>

          {/* Today's care card */}
          <View className="mx-5 mt-8">
            <View
              className="rounded-card bg-white px-5 py-5"
              style={{
                borderWidth: 1,
                borderColor: "#F0EDE8",
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.04,
                shadowRadius: 8,
                elevation: 2,
              }}
            >
              {/* Section header */}
              <View className="mb-4 flex-row items-center justify-between">
                <Text
                  className="font-bold"
                  style={{ fontSize: 20, color: "#1B3A4B" }}
                >
                  Today{"'"}s care
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="View all care tasks"
                  className="flex-row items-center gap-0.5 active:opacity-70"
                >
                  <Text
                    className="font-medium"
                    style={{ fontSize: 14, color: "#1B3A4B" }}
                  >
                    View all
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color="#1B3A4B" />
                </Pressable>
              </View>

              {/* Care tasks */}
              {DUMMY_CARE_TASKS.map((task, index) => (
                <View key={task.id}>
                  {index > 0 && (
                    <View
                      className="my-3"
                      style={{ height: 1, backgroundColor: "#F0EDE8" }}
                    />
                  )}
                  <View className="flex-row items-center">
                    <View
                      className="mr-4 h-12 w-12 items-center justify-center rounded-full"
                      style={{ backgroundColor: "#FAF0E6" }}
                    >
                      {task.icon}
                    </View>
                    <View className="flex-1">
                      <Text
                        className="font-bold"
                        style={{ fontSize: 16, color: "#1B3A4B" }}
                      >
                        {task.title}
                      </Text>
                      <Text
                        className="mt-0.5"
                        style={{ fontSize: 14, color: "#9CA3AF" }}
                      >
                        {task.time}
                      </Text>
                    </View>
                    {task.done ? (
                      <View
                        className="h-8 w-8 items-center justify-center rounded-full"
                        style={{ backgroundColor: "#6B8F71" }}
                      >
                        <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                      </View>
                    ) : (
                      <View
                        className="h-8 w-8 rounded-full"
                        style={{ borderWidth: 2, borderColor: "#D1D5DB" }}
                      />
                    )}
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* PETTO AI banner */}
          <View className="mx-5 mt-4">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Ask PETTO AI about ${petName}'s routine`}
              className="flex-row items-center rounded-card px-5 py-4 active:opacity-90"
              style={{ backgroundColor: "#FDE8E0" }}
            >
              <View
                className="mr-3 h-10 w-10 items-center justify-center rounded-full"
                style={{ backgroundColor: "rgba(175,103,77,0.15)" }}
              >
                <Ionicons name="sparkles" size={22} color="#af674d" />
              </View>
              <View className="flex-1">
                <Text
                  className="font-bold"
                  style={{ fontSize: 15, color: "#af674d" }}
                >
                  PETTO AI
                </Text>
                <Text
                  className="mt-0.5"
                  style={{ fontSize: 13, lineHeight: 18, color: "#af674d" }}
                >
                  Ask PETTO anything about{"\n"}
                  {petName}{"'"}s routine.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#af674d" />
            </Pressable>
          </View>
        </ScrollView>

        {/* Bottom CTA */}
        <View className="px-5 pb-4">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Go to ${petName}'s home`}
            onPress={() => router.replace("/(tabs)")}
            className="flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
            style={{ height: 56 }}
          >
            <Ionicons name="home-outline" size={20} color="#FFFFFF" />
            <Text className="text-button font-medium text-white">
              Go to {petName}{"'"}s home
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

function AccentLine({ length = 22 }: { length?: number }) {
  return (
    <View
      style={{
        width: 3.5,
        height: length,
        borderRadius: 2,
        backgroundColor: "#D4836B",
      }}
    />
  );
}
