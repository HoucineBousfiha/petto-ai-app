import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, View } from "react-native";
import { Text } from "@/components/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApi } from "@/hooks/use-api";
import { getT, useT } from "@/i18n";
import { useTheme } from "@/theme";
import { ALL_ORIENTATIONS } from "@/theme/layout";

type Viewing = { url: string; name: string } | null;

/**
 * Opens an original document beside what was read from it: a photo in a
 * zoomable full-screen view, a PDF in the in-app browser. The link is signed
 * and expires; nothing is saved on the phone.
 */
export function useDocumentViewer() {
  const { apiFetch } = useApi();
  const [viewing, setViewing] = useState<Viewing>(null);
  const [opening, setOpening] = useState<string | null>(null);

  const open = useCallback(
    async (documentId: string) => {
      setOpening(documentId);
      try {
        const file = (await apiFetch(`/api/pet-documents/${documentId}/file`)) as {
          url: string;
          kind: "image" | "pdf";
          displayName: string;
        };
        if (file.kind === "pdf") {
          await WebBrowser.openBrowserAsync(file.url);
        } else {
          setViewing({ url: file.url, name: file.displayName });
        }
      } catch {
        const t = getT();
        Alert.alert(t.healthRecords.viewer.failedTitle, t.healthRecords.viewer.failedBody);
      } finally {
        setOpening(null);
      }
    },
    [apiFetch],
  );

  const viewer = <DocumentViewerModal viewing={viewing} onClose={() => setViewing(null)} />;
  return { open, opening, viewer };
}

function DocumentViewerModal({ viewing, onClose }: { viewing: Viewing; onClose: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const [loaded, setLoaded] = useState(false);
  return (
    <Modal
      visible={!!viewing}
      animationType="fade"
      onRequestClose={onClose}
      onShow={() => setLoaded(false)}
      presentationStyle="fullScreen"
      supportedOrientations={ALL_ORIENTATIONS}
    >
      {/* The page on black in both themes, like a photo viewer. */}
      <SafeAreaView className="flex-1 bg-photo-backdrop" edges={["top", "bottom"]}>
        <View className="flex-row items-center px-3 py-2">
          <Text numberOfLines={1} className="flex-1 px-2 text-[15px] font-semibold text-on-photo-backdrop">
            {viewing?.name}
          </Text>
          <Pressable
            hitSlop={3}
            accessibilityRole="button"
            accessibilityLabel={t.common.close}
            onPress={onClose}
            className="h-11 w-11 items-center justify-center rounded-full active:opacity-60"
          >
            <Ionicons name="close" size={26} color={colors.onPhotoBackdrop} />
          </Pressable>
        </View>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ flexGrow: 1 }}
          maximumZoomScale={4}
          minimumZoomScale={1}
          centerContent
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
        >
          {viewing && (
            <Image
              source={{ uri: viewing.url }}
              contentFit="contain"
              onLoad={() => setLoaded(true)}
              accessibilityLabel={viewing.name}
              style={{ flex: 1, minHeight: 400 }}
            />
          )}
        </ScrollView>
        {!loaded && (
          <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
            <ActivityIndicator color={colors.onPhotoBackdrop} />
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}
