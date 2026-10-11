import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect } from "react";
import { Alert, Pressable, View } from "react-native";
import { Text } from "@/components/Text";
import { useEntitlement } from "@/hooks/use-entitlement";
import { usePlusPurchase } from "@/hooks/use-plus-purchase";
import { getT, useT } from "@/i18n";
import { FORWARD_CHEVRON } from "@/i18n/direction";
import type { SheetIconName } from "@/components/sheet";
import { useTheme } from "@/theme";
import { openManageSubscription, openPaywall } from "@/utils/paywall";
import { planDateLine } from "./ManageSubscriptionSheet";
import { PlusBadge } from "./PlusBadge";

/**
 * The owner's plan on Account: Free or Plus, the trial or renewal date, and
 * the ways to change it. Shows what the server last said (kept on the device,
 * so it reads offline too); the server decides every limit.
 */
export function PlusPlanCard() {
  const { colors, shadows } = useTheme();
  const t = useT();
  const copy = t.plus.card;
  const { entitlement, plan, limits } = useEntitlement();
  const purchase = usePlusPurchase();
  const plus = plan === "plus";
  const dateLine = entitlement ? planDateLine(t, entitlement) : null;
  const busy = purchase.state.step === "submitting" || purchase.state.step === "activating";

  // Restore and Reset end in a short note; the card itself then shows the plan.
  const { state, dismiss } = purchase;
  useEffect(() => {
    if (state.step === "done" && (state.change === "restore" || state.change === "reset")) {
      const t = getT();
      const flow = t.plus.flow;
      const view = state.entitlement;
      dismiss();
      if (state.change === "restore") {
        Alert.alert(
          flow.restoreTitle,
          view.plan === "plus" && view.accessEndsAt
            ? flow.restoredPlus(t.dates.dayMonth(new Date(view.accessEndsAt), true))
            : flow.restoredNone,
        );
      } else {
        Alert.alert(flow.resetTitle, flow.resetBody);
      }
    } else if (state.step === "failed" || state.step === "slow") {
      const t = getT();
      dismiss();
      Alert.alert(
        state.step === "slow" ? t.plus.flow.slowTitle : t.common.somethingWentWrong,
        state.step === "slow" ? t.plus.flow.slowBody : t.common.checkConnection,
      );
    }
  }, [state, dismiss]);

  return (
    <View className="rounded-[20px] border border-card-line bg-card px-3.5 py-1" style={shadows.card}>
      <View accessible className="flex-row items-center py-3">
        <View className={`h-9 w-9 items-center justify-center rounded-full ${plus ? "bg-accent-tint" : "bg-tint"}`}>
          <MaterialCommunityIcons
            name={plus ? "star-four-points" : "gift-outline"}
            size={18}
            color={plus ? colors.accentText : colors.primary}
          />
        </View>
        <View className="ml-3 flex-1">
          <View className="flex-row items-center gap-2">
            <Text className="text-body font-semibold text-text-primary">
              {plus ? t.plus.name : copy.free}
            </Text>
            {plus ? <PlusBadge /> : null}
          </View>
          <Text className="mt-0.5 text-caption text-text-secondary">
            {dateLine ??
              (plus
                ? copy.plusSummary(limits.pets, limits.assistantMessagesPerDay)
                : copy.freeSummary(limits.pets, limits.assistantMessagesPerDay))}
          </Text>
        </View>
      </View>
      <Divider />
      {plus ? (
        <CardRow icon="cog-outline" label={copy.manage} onPress={openManageSubscription} />
      ) : (
        <CardRow icon="star-four-points-outline" label={copy.seePlus} onPress={() => openPaywall()} accent />
      )}
      <Divider />
      <CardRow icon="restore" label={copy.restore} onPress={() => void purchase.restore()} busy={busy} />
      {/* Development only: back to Free through the same pipeline (mock endpoints). */}
      {__DEV__ && entitlement?.mock ? (
        <>
          <Divider />
          <CardRow icon="flask-outline" label={copy.devReset} onPress={() => void purchase.reset()} busy={busy} />
        </>
      ) : null}
    </View>
  );
}

function CardRow({
  icon,
  label,
  onPress,
  accent = false,
  busy = false,
}: {
  icon: SheetIconName;
  label: string;
  onPress: () => void;
  accent?: boolean;
  busy?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      className={`min-h-[48px] flex-row items-center py-2.5 active:opacity-70 ${busy ? "opacity-60" : ""}`}
    >
      <View className="h-9 w-9 items-center justify-center rounded-full bg-tint">
        <MaterialCommunityIcons name={icon} size={18} color={colors.primary} />
      </View>
      <Text className={`ml-3 flex-1 text-body font-medium ${accent ? "text-primary" : "text-text-primary"}`}>
        {label}
      </Text>
      <Ionicons name={FORWARD_CHEVRON} size={18} color={colors.textMuted} />
    </Pressable>
  );
}

/** Lines up with the text, past the row's icon. */
function Divider() {
  return <View className="ml-12 h-px bg-card-line" />;
}
