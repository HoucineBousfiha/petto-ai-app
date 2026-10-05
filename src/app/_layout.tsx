import "../../global.css";

import { ClerkProvider, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { ErrorBoundary, Redirect, Stack, useSegments } from "expo-router";
import * as Sentry from "@sentry/react-native";
import { ActivityIndicator, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { ScreenBackground } from "@/components/ScreenBackground";
import { ActivePetProvider } from "@/hooks/use-active-pet";
import { usePushNotifications } from "@/hooks/use-push-notifications";
import { showNotificationsInForeground } from "@/utils/push-notifications";

showNotificationsInForeground();

Sentry.init({
  dsn: "https://566ba1be5a264331180fd7646636ef21@o4511897418203136.ingest.us.sentry.io/4512160622968832",
  sendDefaultPii: true,
  tracesSampleRate: 1.0,
});

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;

if (!publishableKey) {
  throw new Error("Add your Clerk Publishable Key to the .env file");
}

export { ErrorBoundary };

function AuthGuard() {
  const { isSignedIn } = useAuth();
  const segments = useSegments();

  const isProtectedRoute =
    segments[0] === "(tabs)" ||
    segments[0] === "pet" ||
    segments[0] === "onboarding";

  if (!isSignedIn && isProtectedRoute) {
    return <Redirect href="/" />;
  }

  return null;
}

function PushNotifications() {
  usePushNotifications();
  return null;
}

function RootNavigation() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return (
      <ScreenBackground className="items-center justify-center">
        <ActivityIndicator size="large" color="#af674d" />
      </ScreenBackground>
    );
  }

  return (
    <>
      <AuthGuard />
      {isSignedIn && <PushNotifications />}
      <Stack
        screenOptions={{
          headerShown: false,
          gestureEnabled: false,
          animation: "slide_from_right",
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="(tabs)" redirect={!isSignedIn} />
        <Stack.Screen name="pet/new" redirect={!isSignedIn} />
        <Stack.Screen name="pet/review" redirect={!isSignedIn} />
        <Stack.Screen name="pet/done" redirect={!isSignedIn} />
        <Stack.Screen name="pet/routine-setup" redirect={!isSignedIn} />
        <Stack.Screen name="care/add" redirect={!isSignedIn} />
        <Stack.Screen name="profile" redirect={!isSignedIn} />
        <Stack.Screen name="pets" redirect={!isSignedIn} />
        <Stack.Screen name="notifications" redirect={!isSignedIn} />
      </Stack>
    </>
  );
}

function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
        <ActivePetProvider>
          <RootNavigation />
        </ActivePetProvider>
      </ClerkProvider>
    </GestureHandlerRootView>
  );
}

export default Sentry.wrap(RootLayout);
