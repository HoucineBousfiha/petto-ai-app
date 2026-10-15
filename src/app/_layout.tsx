import "../../global.css";
// The reminder's Snooze buttons: registered, and their taps handled, from the first moment.
import "@/notifications/reminder-actions";

import { ClerkProvider, useAuth, useUser } from "@clerk/expo";
import { resourceCache } from "@clerk/expo/resource-cache";
import { tokenCache } from "@clerk/expo/token-cache";
import { ErrorBoundary, Redirect, Stack, ThemeProvider, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import * as Sentry from "@sentry/react-native";
import { useEffect, useState } from "react";
import { useWindowDimensions } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import WindowControls from "../../modules/window-controls";
import { AnimatedSplash } from "@/components/AnimatedSplash";
import { PettoLoader } from "@/components/PettoLoader";
import { PlusSheets } from "@/components/plus/PlusSheets";
import { ToastViewport } from "@/components/Toast";
import { ActivePetProvider } from "@/hooks/use-active-pet";
import { UserDataProvider } from "@/offline/UserDataProvider";
import { WidgetSync } from "@/widgets/WidgetSync";
import { useLocalReminders } from "@/hooks/use-local-reminders";
import { usePushNotifications } from "@/hooks/use-push-notifications";
import { useOwnerLocale } from "@/hooks/use-owner-locale";
import { restoreLanguagePreference } from "@/i18n";
import { useTheme } from "@/theme";
import { restoreAppearancePreference } from "@/theme/appearance";
import { prefetchAppImages } from "@/utils/app-images";
import { displayNameOf } from "@/utils/user-name";
import { showNotificationsInForeground } from "@/utils/push-notifications";

showNotificationsInForeground();

// The splash stays up until the saved appearance and language are applied, so
// a dark-mode user never sees the app flash light first, nor a French speaker
// English. It stays up through a restart that flips the layout direction.
// Then the launch animation plays over it (AnimatedSplash, which hides the
// native splash), and lifts once the first screen's pictures are there, so
// they don't pop in after it.
void SplashScreen.preventAutoHideAsync();
const launchCanStart = Promise.all([restoreAppearancePreference(), restoreLanguagePreference()]).then(
  ([, restarting]) => !restarting,
);
const firstScreenImages = prefetchAppImages(1500);

Sentry.init({
  dsn: "https://38226a4bb89c1fa9a0462f7184aa8ca0@o4512257440350208.ingest.us.sentry.io/4512257460338688",
  sendDefaultPii: true,
  tracesSampleRate: 1.0,
  // Session Replay: every session in development, to test it; a tenth of them
  // in store builds. Any session with an error sends its last minute anyway.
  replaysSessionSampleRate: __DEV__ ? 1.0 : 0.1,
  replaysOnErrorSampleRate: 1.0,
  integrations: [
    // Recordings hide all text, images and drawings: owners' names, emails
    // and pet photos never leave the device.
    Sentry.mobileReplayIntegration({
      maskAllText: true,
      maskAllImages: true,
      maskAllVectors: true,
    }),
  ],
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

/** Errors, reports and replays in Sentry show who was signed in, not just the device. */
function SentryUser() {
  const { user } = useUser();
  const id = user?.id;
  const email = user?.primaryEmailAddress?.emailAddress;
  const name = displayNameOf(user) ?? undefined;

  useEffect(() => {
    Sentry.setUser(id ? { id, email, username: name } : null);
  }, [id, email, name]);

  return null;
}

function PushNotifications() {
  usePushNotifications();
  // Reminders scheduled on the phone too, so they ring with no network.
  useLocalReminders();
  // The owner's zone and language on the server, with or without notifications.
  useOwnerLocale();
  return null;
}

/**
 * The status bar and the root view's background follow the app's colour
 * scheme, and screens keep clear of the iPad's window controls.
 */
function SystemChrome() {
  const { isDark, colors } = useTheme();
  const { width, height } = useWindowDimensions();

  // Shows behind the app whenever nothing covers it: keyboard, rotation, modals.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.backgroundWarm);
  }, [colors.backgroundWarm]);

  // The controls show while the iPad app is in a resizable window, so they're
  // measured again whenever the window changes size, once it has settled.
  useEffect(() => {
    void WindowControls?.keepClear();
    const frame = requestAnimationFrame(() => void WindowControls?.keepClear());
    return () => cancelAnimationFrame(frame);
  }, [width, height]);

  return <StatusBar style={isDark ? "light" : "dark"} />;
}

/** The launch animation; it leaves once Clerk knows who's signed in and the first screen can show. */
function LaunchSplash() {
  const { isLoaded } = useAuth();
  const [canStart, setCanStart] = useState(false);
  const [imagesReady, setImagesReady] = useState(false);

  useEffect(() => {
    void launchCanStart.then(setCanStart);
    void firstScreenImages.then(() => setImagesReady(true));
  }, []);

  return <AnimatedSplash canStart={canStart} appReady={isLoaded && imagesReady} />;
}

function RootNavigation() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return <PettoLoader />;
  }

  return (
    <>
      <AuthGuard />
      <SentryUser />
      {isSignedIn && <PushNotifications />}
      <Stack
        screenOptions={{
          headerShown: false,
          gestureEnabled: false,
          animation: "slide_from_right",
        }}
      >
        <Stack.Screen name="index" />
        {/* The email screens can be swiped back, to the welcome screen or sign-in. */}
        <Stack.Screen name="auth/sign-in" options={{ gestureEnabled: true }} />
        <Stack.Screen name="auth/sign-up" options={{ gestureEnabled: true }} />
        <Stack.Screen name="auth/verify" />
        <Stack.Screen name="auth/forgot-password" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="(tabs)" redirect={!isSignedIn} />
        <Stack.Screen name="pet/new" redirect={!isSignedIn} />
        <Stack.Screen name="pet/review" redirect={!isSignedIn} />
        <Stack.Screen name="pet/done" redirect={!isSignedIn} />
        <Stack.Screen name="pet/routine-setup" redirect={!isSignedIn} />
        <Stack.Screen name="care/add" redirect={!isSignedIn} />
        <Stack.Screen name="profile" redirect={!isSignedIn} />
        <Stack.Screen name="pets" redirect={!isSignedIn} />
        <Stack.Screen name="health-records" redirect={!isSignedIn} />
        <Stack.Screen name="add-documents" redirect={!isSignedIn} />
        <Stack.Screen name="notifications" redirect={!isSignedIn} />
        <Stack.Screen name="settings" redirect={!isSignedIn} />
        <Stack.Screen name="about" redirect={!isSignedIn} />
        <Stack.Screen name="privacy-center" redirect={!isSignedIn} />
        {/* PETTO Plus covers the screen it was opened from, and closes back to it. */}
        <Stack.Screen
          name="plus"
          redirect={!isSignedIn}
          // A plain screen sliding up, not a native modal: an iOS full-screen modal reports no
          // top safe area, and the close button ended up under the Dynamic Island.
          options={{ animation: "slide_from_bottom" }}
        />
      </Stack>
      {/* Manage subscription, opened from any screen. */}
      {isSignedIn && <PlusSheets />}
    </>
  );
}

function RootLayout() {
  const { navigationTheme } = useTheme();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={navigationTheme}>
        <SystemChrome />
        {/* The resource cache lets Clerk start signed in with no network, so Home opens offline. */}
        <ClerkProvider
          publishableKey={publishableKey}
          tokenCache={tokenCache}
          __experimental_resourceCache={resourceCache}
        >
          <UserDataProvider>
            <ActivePetProvider>
              {/* The home screen widgets follow the app's pet, day, language and appearance. */}
              <WidgetSync />
              <RootNavigation />
            </ActivePetProvider>
          </UserDataProvider>
          <LaunchSplash />
        </ClerkProvider>
        {/* Over every screen; an open sheet shows toasts in its own (see ToastViewport). */}
        <ToastViewport />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

export default Sentry.wrap(RootLayout);
