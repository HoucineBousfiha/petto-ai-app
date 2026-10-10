import { useUser } from "@clerk/expo";
import { Ionicons } from "@expo/vector-icons";
import * as Sentry from "@sentry/react-native";
import { File } from "expo-file-system";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Text } from "@/components/Text";
import { getLanguage, getT, useT } from "@/i18n";
import { useTheme } from "@/theme";
import { BottomSheet } from "./BottomSheet";
import { FormScrollView } from "./FormScrollView";
import { PrimaryButton } from "./PrimaryButton";
import {
  ActionRow,
  ChoiceGrid,
  ChoiceTile,
  SheetCard,
  SheetFooter,
  SheetHeader,
  SheetTextField,
  TipCard,
  type SheetIconName,
} from "./sheet";

const KINDS = [
  { value: "bug", icon: "bug-outline" },
  { value: "display", icon: "palette-outline" },
  { value: "idea", icon: "lightbulb-on-outline" },
  { value: "other", icon: "dots-horizontal" },
] as const satisfies readonly { value: string; icon: SheetIconName }[];

type IssueKind = (typeof KINDS)[number]["value"];

type Screenshot = {
  uri: string;
  filename: string;
  contentType: string;
  data: Uint8Array;
};

type MobileReplay = ReturnType<typeof Sentry.mobileReplayIntegration>;

/** This session's Session Replay recording, if one is being recorded. */
function currentReplayId(): string | undefined {
  return (
    Sentry.getClient()?.getIntegrationByName<MobileReplay>("MobileReplay")?.getReplayId() ??
    undefined
  );
}

// A phone screenshot is about twice as tall as it is wide.
const THUMB_WIDTH = 64;
const THUMB_HEIGHT = 128;

type ReportIssueSheetProps = {
  visible: boolean;
  onClose: () => void;
};

/**
 * "Report App Issue" from the menu. The report lands in Sentry's User Feedback,
 * with the device, app version and recent breadcrumbs Sentry already keeps.
 */
export function ReportIssueSheet({ visible, onClose }: ReportIssueSheetProps) {
  return (
    <BottomSheet visible={visible} onClose={onClose} fullScreen>
      {/* Mounted only while open, so each report starts blank. */}
      <ReportForm onClose={onClose} />
    </BottomSheet>
  );
}

function ReportForm({ onClose }: { onClose: () => void }) {
  const { user } = useUser();
  const { colors, shadows } = useTheme();
  const t = useT();
  const [kind, setKind] = useState<IssueKind>("bug");
  const [message, setMessage] = useState("");
  const [screenshot, setScreenshot] = useState<Screenshot | null>(null);

  const pickScreenshot = async () => {
    try {
      // The library needs no permission; quality re-encodes big photos as JPEG
      // (iOS keeps PNG screenshots as they are).
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.7,
      });
      const asset = result.canceled ? null : result.assets[0];
      if (!asset) return;
      const data = await new File(asset.uri).bytes();
      const contentType = asset.mimeType ?? "image/jpeg";
      setScreenshot({
        uri: asset.uri,
        filename: asset.fileName ?? `screenshot.${contentType === "image/png" ? "png" : "jpg"}`,
        contentType,
        data,
      });
    } catch (err) {
      Sentry.captureException(err);
      const t = getT();
      Alert.alert(t.reportIssue.screenshotFailed, t.common.pleaseTryAgain);
    }
  };

  const handleSend = () => {
    const t = getT();
    const text = message.trim();
    if (!text) {
      Alert.alert(t.reportIssue.messageRequired, t.reportIssue.messageRequiredBody);
      return;
    }
    const replayId = currentReplayId();
    try {
      // Queued by the native SDK, which sends it once there's a connection.
      Sentry.captureFeedback(
        {
          message: text,
          name: user?.fullName ?? user?.firstName ?? undefined,
          email: user?.primaryEmailAddress?.emailAddress,
          // Links the report to the last error this session sent, if any.
          associatedEventId: Sentry.lastEventId(),
          source: "menu-report-issue",
          tags: { "feedback.kind": kind, "app.language": getLanguage() },
        },
        {
          // Shows the session's recording on the report in Sentry.
          captureContext: replayId ? { contexts: { replay: { replay_id: replayId } } } : undefined,
          attachments: screenshot
            ? [
                {
                  filename: screenshot.filename,
                  data: screenshot.data,
                  contentType: screenshot.contentType,
                },
              ]
            : undefined,
        },
      );
    } catch {
      Alert.alert(t.common.somethingWentWrong, t.common.pleaseTryAgain);
      return;
    }
    onClose();
    Alert.alert(t.reportIssue.sentTitle, t.reportIssue.sentBody);
  };

  return (
    <View className="flex-1">
      <SheetHeader title={t.reportIssue.title} subtitle={t.reportIssue.subtitle} onClose={onClose} />
      <FormScrollView
        className="flex-1"
        contentContainerClassName="gap-2.5 px-4 pb-4 pt-1"
        showsVerticalScrollIndicator={false}
      >
        <SheetCard icon="shape-outline" title={t.reportIssue.kind}>
          <ChoiceGrid
            items={[...KINDS]}
            perRow={4}
            renderItem={(item) => (
              <ChoiceTile
                icon={item.icon}
                label={t.reportIssue.kinds[item.value]}
                selected={kind === item.value}
                onPress={() => setKind(item.value)}
              />
            )}
          />
        </SheetCard>

        <SheetCard
          icon="message-text-outline"
          title={t.reportIssue.whatHappened}
          subtitle={t.reportIssue.whatHappenedHint}
        >
          <SheetTextField
            multiline
            value={message}
            onChangeText={setMessage}
            placeholder={t.reportIssue.placeholder}
            accessibilityLabel={t.reportIssue.whatHappened}
          />
        </SheetCard>

        <SheetCard
          icon="cellphone-screenshot"
          title={t.reportIssue.screenshot}
          subtitle={t.reportIssue.screenshotHint}
        >
          {screenshot ? (
            <View className="flex-row items-center">
              <View className="overflow-hidden rounded-xl border border-line bg-field">
                <Image
                  source={{ uri: screenshot.uri }}
                  style={{ width: THUMB_WIDTH, height: THUMB_HEIGHT }}
                  contentFit="cover"
                  accessibilityIgnoresInvertColors
                />
              </View>
              <Pressable
                hitSlop={5}
                accessibilityRole="button"
                accessibilityLabel={t.reportIssue.removeScreenshot}
                onPress={() => setScreenshot(null)}
                className="ml-3 h-10 flex-row items-center gap-1.5 rounded-full border border-danger-line bg-card px-4 active:opacity-80"
                style={shadows.card}
              >
                <Ionicons name="trash-outline" size={16} color={colors.error} />
                <Text className="text-caption font-semibold text-error">
                  {t.reportIssue.removeScreenshot}
                </Text>
              </Pressable>
            </View>
          ) : (
            <ActionRow
              icon="image-plus-outline"
              title={t.reportIssue.addScreenshot}
              description={t.reportIssue.addScreenshotHint}
              dashed
              onPress={() => void pickScreenshot()}
            />
          )}
        </SheetCard>

        <TipCard icon="shield-check-outline" body={t.reportIssue.privacyTip} />
      </FormScrollView>
      <SheetFooter>
        <PrimaryButton label={t.reportIssue.send} className="flex-1" onPress={handleSend} />
      </SheetFooter>
    </View>
  );
}
