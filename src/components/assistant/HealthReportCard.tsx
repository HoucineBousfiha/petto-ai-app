import { MaterialCommunityIcons } from "@expo/vector-icons";
import { View } from "react-native";
import { Text } from "@/components/Text";
import { PrimaryButton } from "@/components/PrimaryButton";
import { PlusBadge } from "@/components/plus/PlusBadge";
import { useHealthReport } from "@/hooks/use-health-report";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { requireOnline } from "@/offline/require-online";

/**
 * The health record as a PDF, offered under a reply when the owner asks for
 * it. The same export as Health Records' header button: Inngest writes it in
 * the app's language, the device makes the PDF and opens the share sheet.
 * Part of Plus: on Free the button shows what Plus adds instead.
 */
export function HealthReportCard({ pet }: { pet: { id: string; name: string } }) {
  const { colors, shadows } = useTheme();
  const t = useT();
  const copy = t.assistant.healthReport;
  const report = useHealthReport(pet);

  return (
    <View className="rounded-[20px] border border-card-line bg-card p-4" style={shadows.card}>
      <View className="flex-row items-center">
        <View className="h-[58px] w-[58px] items-center justify-center rounded-2xl bg-tint">
          <MaterialCommunityIcons name="file-pdf-box" size={32} color={colors.primary} />
        </View>
        {/* text-left reads from the tile's side: React Native swaps it to the right in Arabic. */}
        <View className="ml-3.5 flex-1">
          <View className="flex-row flex-wrap items-center gap-2">
            <Text accessibilityRole="header" className="text-left text-[18px] font-bold leading-6 text-text-primary">
              {copy.title}
            </Text>
            {/* Part of Plus: on Free the button opens what Plus adds. */}
            {report.needsPlus && <PlusBadge />}
          </View>
          <Text className="mt-0.5 text-left text-[14px] leading-5 text-text-secondary">{copy.detail(pet.name)}</Text>
        </View>
      </View>
      <View className="mt-4">
        <PrimaryButton
          label={
            report.exporting
              ? t.healthRecords.report.preparing
              : report.needsPlus
                ? t.plus.seePlus
                : copy.download
          }
          onPress={() => requireOnline() && void report.exportPdf()}
          loading={report.exporting}
        />
      </View>
    </View>
  );
}
