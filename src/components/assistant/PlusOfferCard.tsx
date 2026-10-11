import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { View } from "react-native";
import { PrimaryButton } from "@/components/PrimaryButton";
import { Text } from "@/components/Text";
import { planDateLine } from "@/components/plus/ManageSubscriptionSheet";
import type { SheetIconName } from "@/components/sheet";
import { useEntitlement } from "@/hooks/use-entitlement";
import { usePlusOffer } from "@/hooks/use-plus-offer";
import { useT } from "@/i18n";
import { PLAN_LIMITS } from "@/server/plan/limits";
import { useTheme } from "@/theme";
import { openManageSubscription, openPaywall } from "@/utils/paywall";

const PLUS = PLAN_LIMITS.plus;

/**
 * Under a reply about PETTO Plus (the assistant set `plusOffer`): what Plus
 * adds, its prices (the store's, or the list prices), and a button to the Plus page. A Plus owner gets their plan's date
 * and Manage subscription instead. Nothing is bought from the chat.
 */
export function PlusOfferCard() {
  const { colors, shadows } = useTheme();
  const t = useT();
  const copy = t.plus.chatCard;
  const benefits = t.plus.paywall.benefits;
  const { entitlement, plan } = useEntitlement();
  const { prices } = usePlusOffer();
  const plus = plan === "plus";
  const dateLine = plus && entitlement ? planDateLine(t, entitlement) : null;

  const rows: { icon: SheetIconName; text: string }[] = [
    { icon: "paw", text: benefits.pets(PLUS.pets) },
    { icon: "chat-processing-outline", text: benefits.assistant(PLUS.assistantMessagesPerDay) },
    { icon: "file-document-multiple-outline", text: benefits.documents(PLUS.documentsPerPet) },
    { icon: "file-pdf-box", text: benefits.pdf },
  ];

  return (
    <View className="rounded-[20px] border border-card-line bg-card p-4" style={shadows.card}>
      <View className="flex-row items-center">
        <View className="h-[58px] w-[58px] items-center justify-center rounded-2xl bg-accent-tint">
          <Ionicons name="sparkles" size={28} color={colors.accentText} />
        </View>
        {/* text-left reads from the tile's side: React Native swaps it to the right in Arabic. */}
        <View className="ml-3.5 flex-1">
          <Text accessibilityRole="header" className="text-left text-[18px] font-bold leading-6 text-text-primary">
            {plus ? copy.activeTitle : t.plus.name}
          </Text>
          <Text className="mt-0.5 text-left text-[14px] leading-5 text-text-secondary">
            {dateLine ?? copy.detail}
          </Text>
        </View>
      </View>
      {!plus && (
        <Text className="mt-3 text-left text-caption font-semibold text-text-primary">
          {copy.prices(prices.annual, prices.monthly)}
        </Text>
      )}
      {!plus && (
        <View className="mt-3 gap-2">
          {rows.map((row) => (
            <View key={row.text} className="flex-row items-center gap-2.5">
              <View className="h-7 w-7 items-center justify-center rounded-full bg-tint">
                <MaterialCommunityIcons name={row.icon} size={15} color={colors.primary} />
              </View>
              <Text className="flex-1 text-left text-caption text-text-primary">{row.text}</Text>
            </View>
          ))}
        </View>
      )}
      <View className="mt-4">
        <PrimaryButton
          label={plus ? t.plus.card.manage : copy.seePlans}
          onPress={() => (plus ? openManageSubscription() : openPaywall())}
        />
      </View>
    </View>
  );
}
