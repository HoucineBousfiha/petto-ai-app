import { onlineManager } from "@tanstack/react-query";
import type * as NetworkModule from "expo-network";
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

/**
 * expo-network, or null in a build made before it was added (an older dev
 * client, or a store build reached by an OTA update): the app then counts as
 * always online, as it did before offline support, instead of crashing.
 */
const Network: typeof NetworkModule | null = (() => {
  try {
    // A plain import would throw at load time in a build without the native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("expo-network") as typeof NetworkModule;
  } catch {
    return null;
  }
})();

/**
 * Whether the device can reach the internet, from expo-network, fed to
 * TanStack Query (which pauses fetches offline and refetches on reconnect) and
 * to the offline queue. iOS only knows "connected"; Android also knows whether
 * the connection actually reaches the internet.
 */
function isOnline(state: NetworkModule.NetworkState): boolean {
  if (state.type === "NONE") return false;
  if (state.isInternetReachable === false) return false;
  return true;
}

let started = false;

/**
 * Starts following the network. Called once, at startup. Not on web: there is
 * no web app, and the web export that builds the server has no window.
 */
export function startNetworkTracking() {
  if (started || !Network || Platform.OS === "web") return;
  started = true;
  const network = Network;
  onlineManager.setEventListener((setOnline) => {
    void network
      .getNetworkStateAsync()
      .then((state) => setOnline(isOnline(state)))
      .catch(() => {});
    const subscription = network.addNetworkStateListener((state) => setOnline(isOnline(state)));
    return () => subscription.remove();
  });
}

/** True while the device is online; follows changes. */
export function useIsOnline(): boolean {
  return useSyncExternalStore(
    (listener) => onlineManager.subscribe(listener),
    () => onlineManager.isOnline(),
  );
}
