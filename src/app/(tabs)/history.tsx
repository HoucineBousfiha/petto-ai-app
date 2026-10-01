import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { TabTransitionView } from "@/components/TabTransitionView";

export default function HistoryScreen() {
  return (
    <ScreenBackground>
      <TabTransitionView tabName="history">
        <StatusBar style="dark" />
        <SafeAreaView className="flex-1" edges={["top"]}>
          <View className="px-5 pb-4 pt-3">
            <Text className="text-h1 font-bold text-text-primary">History</Text>
          </View>
          <View className="flex-1 items-center justify-center px-8">
            <View
              className="h-20 w-20 items-center justify-center rounded-full"
              style={{ backgroundColor: "#F0C9B8" }}
            >
              <Ionicons name="time-outline" size={40} color="#af674d" />
            </View>
            <Text className="mt-5 text-h2 font-semibold text-text-primary">
              No history yet
            </Text>
            <Text className="mt-2 text-center text-body text-text-secondary">
              {"Completed tasks and past events\nwill appear here."}
            </Text>
          </View>
        </SafeAreaView>
      </TabTransitionView>
    </ScreenBackground>
  );
}
