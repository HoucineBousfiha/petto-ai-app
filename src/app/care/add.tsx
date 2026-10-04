import { Stack, router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { AddCareForm } from "@/components/AddCareSheet";
import { ScreenBackground } from "@/components/ScreenBackground";
import type { CareType } from "@/server/care/types";

export default function AddCarePlanScreen() {
  const { petId, type: preselectedType } = useLocalSearchParams<{
    petId: string;
    type?: string;
  }>();

  return (
    <ScreenBackground>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        {petId ? (
          <AddCareForm
            petId={petId}
            preselectedType={preselectedType as CareType | undefined}
            onClose={() => router.back()}
          />
        ) : null}
      </SafeAreaView>
    </ScreenBackground>
  );
}
