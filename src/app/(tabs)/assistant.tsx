import { Ionicons } from "@expo/vector-icons";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { TabTransitionView } from "@/components/TabTransitionView";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";

export default function AssistantScreen() {
  const { colors } = useTheme();
  const t = useT();
  return (
    <ScreenBackground>
      <TabTransitionView tabName="assistant">
        <SafeAreaView className="flex-1" edges={["top"]} style={{ paddingBottom: 80 }}>
          <View className="px-5 pb-4 pt-3">
            <Text className="text-h1 font-bold text-text-primary">
              {t.assistant.title}
            </Text>
          </View>
          <View className="flex-1 items-center justify-center px-8">
            <View className="h-20 w-20 items-center justify-center rounded-full bg-primary-light">
              <Ionicons name="sparkles" size={40} color={colors.primary} />
            </View>
            <Text className="mt-5 text-h2 font-semibold text-text-primary">
              {t.assistant.heading}
            </Text>
            <Text className="mt-2 text-center text-body text-text-secondary">
              {t.assistant.body}
            </Text>
          </View>
        </SafeAreaView>
      </TabTransitionView>
    </ScreenBackground>
  );
}
